import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// M23 CCT: contact and referral exchange between members of an event. Received / sent, and send a referral.
class CctScreen extends StatefulWidget {
  const CctScreen({super.key, required this.slug});
  final String slug;

  @override
  State<CctScreen> createState() => _CctScreenState();
}

class _CctScreenState extends State<CctScreen> {
  final _service = EventsService();
  Key _key = UniqueKey();

  @override
  void initState() {
    super.initState();
    _service.markReferralsRead(widget.slug).catchError((_) {}); // best effort
  }

  Future<void> _send() async {
    final sent = await Navigator.of(context)
        .push<bool>(MaterialPageRoute(builder: (_) => SendReferralScreen(slug: widget.slug)));
    if (sent == true && mounted) setState(() => _key = UniqueKey());
  }

  Widget _list(bool received) => EventsPagedList<Referral>(
        key: ValueKey('$_key$received'),
        emptyTitle: received ? 'No referrals received yet' : 'No referrals sent yet',
        emptyIcon: Icons.connect_without_contact_outlined,
        loadPage: (cursor) async {
          final p = await _service.referrals(widget.slug, received: received, cursor: cursor);
          return (items: p.items, next: p.nextCursor);
        },
        itemBuilder: (context, r) => EventsTile(
          title: r.referredName,
          subtitle: [
            received ? r.fromName : r.toName,
            r.referredCompany,
            r.referredPhone,
            r.referredEmail,
            r.note,
          ].whereType<String>().join('\n'),
          leading: Icon(r.unread ? Icons.fiber_new_rounded : Icons.person_outline,
              color: r.unread ? AppColors.primary : AppColors.textSecondary),
        ),
      );

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 2,
        child: Scaffold(
          backgroundColor: AppColors.background,
          appBar: CustomAppBar(
            title: 'Contacts and referrals',
            bottom: TabBar(
              labelColor: Colors.white,
              unselectedLabelColor: Colors.white70,
              indicatorColor: AppColors.secondary,
              tabs: [Tab(text: tr(context, 'Received')), Tab(text: tr(context, 'Sent'))],
            ),
          ),
          floatingActionButton: FloatingActionButton.extended(
            onPressed: _send,
            icon: const Icon(Icons.send_rounded),
            label: const Text('Send referral'),
          ),
          body: TabBarView(children: [_list(true), _list(false)]),
        ),
      );
}

class SendReferralScreen extends StatefulWidget {
  const SendReferralScreen({super.key, required this.slug});
  final String slug;

  @override
  State<SendReferralScreen> createState() => _SendReferralScreenState();
}

class _SendReferralScreenState extends State<SendReferralScreen> {
  final _service = EventsService();
  final _name = TextEditingController();
  final _company = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _note = TextEditingController();
  EventMember? _to;
  bool _sending = false;

  @override
  void dispose() {
    for (final c in [_name, _company, _phone, _email, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickRecipient() async {
    final m = await showModalBottomSheet<EventMember>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => SizedBox(height: MediaQuery.sizeOf(context).height * 0.75, child: _MemberPicker(slug: widget.slug)),
    );
    if (m != null) setState(() => _to = m);
  }

  Future<void> _send() async {
    final to = _to;
    if (to == null || _name.text.trim().isEmpty || _note.text.trim().isEmpty) {
      showEventsSnack(context, tr(context, 'Choose who it is for, and fill in the name and the note.'));
      return;
    }
    setState(() => _sending = true);
    try {
      await _service.sendReferral(widget.slug,
          toUserId: to.userId, name: _name.text, company: _company.text, phone: _phone.text, email: _email.text, note: _note.text);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Widget _field(TextEditingController c, String label, {int lines = 1, TextInputType? type}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(
          controller: c,
          maxLines: lines,
          keyboardType: type,
          decoration: InputDecoration(labelText: tr(context, label), border: const OutlineInputBorder()),
        ),
      );

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: const CustomAppBar(title: 'Send referral'),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          EventsTile(
            title: _to?.name ?? tr(context, 'Choose a member'),
            subtitle: _to?.company ?? tr(context, 'Who is this referral for?'),
            leading: const Icon(Icons.person_search_outlined),
            onTap: _pickRecipient,
          ),
          const SizedBox(height: 12),
          const Text('The person you refer', style: TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          _field(_name, 'Name *'),
          _field(_company, 'Company'),
          _field(_phone, 'Phone', type: TextInputType.phone),
          _field(_email, 'Email', type: TextInputType.emailAddress),
          _field(_note, 'Note *', lines: 3),
          FilledButton(onPressed: _sending ? null : _send, child: const Text('Send referral')),
        ]),
      );
}

class _MemberPicker extends StatefulWidget {
  const _MemberPicker({required this.slug});
  final String slug;

  @override
  State<_MemberPicker> createState() => _MemberPickerState();
}

class _MemberPickerState extends State<_MemberPicker> {
  String _q = '';

  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: TextField(
            decoration: InputDecoration(
              hintText: tr(context, 'Search members'),
              prefixIcon: const Icon(Icons.search),
              border: const OutlineInputBorder(),
              isDense: true,
            ),
            onSubmitted: (v) => setState(() => _q = v.trim()),
          ),
        ),
        Expanded(
          child: EventsPagedList<EventMember>(
            key: ValueKey(_q),
            emptyTitle: 'No members found',
            emptyIcon: Icons.person_search_outlined,
            loadPage: (cursor) async {
              final p = await EventsService().members(widget.slug, q: _q.isEmpty ? null : _q, cursor: cursor);
              return (items: p.items, next: p.nextCursor);
            },
            itemBuilder: (context, m) => EventsTile(
              title: m.name,
              subtitle: m.company,
              onTap: () => Navigator.of(context).pop(m),
            ),
          ),
        ),
      ]);
}
