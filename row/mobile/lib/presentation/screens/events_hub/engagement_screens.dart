import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/empty_state_widget.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/skeleton_list.dart';

// M22 visitor engagement: exhibitor directory, stall pages, enquiries + chat, meetings, reviews, saved stalls.

Widget _logo(String? url) => CircleAvatar(
      backgroundColor: AppColors.primaryLight,
      backgroundImage: url == null ? null : CachedNetworkImageProvider(url),
      child: url == null ? const Icon(Icons.storefront_outlined, color: AppColors.primary) : null,
    );

String _where(String? zone, String? stall) =>
    [zone, if (stall != null) 'Stall $stall'].whereType<String>().join('  ·  ');

class ExhibitorDirectoryScreen extends StatefulWidget {
  const ExhibitorDirectoryScreen({super.key, required this.slug});
  final String slug;

  @override
  State<ExhibitorDirectoryScreen> createState() => _ExhibitorDirectoryScreenState();
}

class _ExhibitorDirectoryScreenState extends State<ExhibitorDirectoryScreen> {
  final _service = EventsService();
  String _q = '';

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: const CustomAppBar(title: 'Exhibitors'),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: TextField(
              decoration: InputDecoration(
                hintText: tr(context, 'Search exhibitors'),
                prefixIcon: const Icon(Icons.search),
                border: const OutlineInputBorder(),
                isDense: true,
              ),
              textInputAction: TextInputAction.search,
              onSubmitted: (v) => setState(() => _q = v.trim()),
            ),
          ),
          Expanded(
            child: EventsPagedList<ExhibitorCard>(
              key: ValueKey(_q),
              emptyTitle: 'No exhibitors found',
              emptyIcon: Icons.storefront_outlined,
              loadPage: (cursor) async {
                final p = await _service.exhibitors(widget.slug, q: _q.isEmpty ? null : _q, cursor: cursor);
                return (items: p.items, next: p.nextCursor);
              },
              itemBuilder: (context, c) => EventsTile(
                title: c.name,
                subtitle: _where(c.zone, c.stall),
                leading: _logo(c.logoUrl),
                onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => StallScreen(eventSlug: widget.slug, exhibitorSlug: c.slug, title: c.name))),
              ),
            ),
          ),
        ]),
      );
}

/// A stall page: about, products, reviews, and the visitor's actions.
class StallScreen extends StatefulWidget {
  const StallScreen({super.key, required this.eventSlug, required this.exhibitorSlug, required this.title});
  final String eventSlug;
  final String exhibitorSlug;
  final String title;

  @override
  State<StallScreen> createState() => _StallScreenState();
}

class _StallScreenState extends State<StallScreen> {
  final _service = EventsService();
  bool? _bookmarked;

  Future<void> _toggleBookmark(bool now) async {
    setState(() => _bookmarked = !now);
    try {
      await _service.bookmark(widget.eventSlug, widget.exhibitorSlug, !now);
    } catch (e) {
      if (!mounted) return;
      setState(() => _bookmarked = now);
      showEventsSnack(context, eventsErrorMessage(e));
    }
  }

  Future<void> _sheet(Widget Function(BuildContext) builder) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (ctx) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 20), child: builder(ctx))),
        ),
      );

  void _enquire() => _sheet((ctx) => _TextActionForm(
        title: 'Send an enquiry',
        label: 'What would you like to know?',
        withCallback: true,
        submitLabel: 'Send enquiry',
        onSubmit: (text, callback, _) => _service.createEnquiry(widget.eventSlug, widget.exhibitorSlug, purpose: text, callback: callback),
      ));

  void _meeting() => _sheet((ctx) => _TextActionForm(
        title: 'Request a meeting',
        label: 'Message',
        secondLabel: 'Preferred time (optional)',
        submitLabel: 'Send request',
        onSubmit: (text, _, slot) => _service.requestMeeting(widget.eventSlug, widget.exhibitorSlug, message: text, slot: slot),
      ));

  void _review() => _sheet((ctx) => _ReviewForm(
        onSubmit: (rating, comment) => _service.saveReview(widget.eventSlug, widget.exhibitorSlug, rating, comment),
      ));

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(title: widget.title),
        body: EventsLoader<StallDetail>(
          load: () => _service.stall(widget.eventSlug, widget.exhibitorSlug),
          isEmpty: (_) => false,
          emptyTitle: 'Stall not found',
          builder: (context, s, _) {
            final saved = _bookmarked ?? s.bookmarked;
            return ListView(padding: const EdgeInsets.all(16), children: [
              Row(children: [
                _logo(s.logoUrl),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(s.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    Text(_where(s.zone, s.stall), style: const TextStyle(color: AppColors.textSecondary)),
                    if (s.rating != null) Text('${s.rating!.toStringAsFixed(1)} / 5  (${s.reviews ?? 0})'),
                  ]),
                ),
                IconButton(
                  tooltip: tr(context, saved ? 'Remove from saved' : 'Save stall'),
                  icon: Icon(saved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded, color: AppColors.primary),
                  onPressed: () => _toggleBookmark(saved),
                ),
              ]),
              const SizedBox(height: 14),
              Wrap(spacing: 8, runSpacing: 8, children: [
                FilledButton.icon(onPressed: _enquire, icon: const Icon(Icons.forum_outlined), label: const Text('Enquire')),
                OutlinedButton.icon(onPressed: _meeting, icon: const Icon(Icons.event_available_outlined), label: const Text('Meet')),
                OutlinedButton.icon(onPressed: _review, icon: const Icon(Icons.star_border_rounded), label: const Text('Review')),
              ]),
              if (s.blurb != null) ...[
                const SizedBox(height: 16),
                Text(s.blurb!, style: const TextStyle(height: 1.45)),
              ],
              if (s.tags.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(spacing: 6, runSpacing: 6, children: [for (final t in s.tags) Chip(label: Text(t))]),
              ],
              if (s.products.isNotEmpty) ...[
                const SizedBox(height: 16),
                const Text('Products', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                for (final p in s.products) ListTile(contentPadding: EdgeInsets.zero, dense: true, title: Text(p)),
              ],
              if (s.reviewsList.isNotEmpty) ...[
                const SizedBox(height: 16),
                const Text('Reviews', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                for (final r in s.reviewsList)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text('${r.author}  ·  ${r.rating} / 5'),
                    subtitle: r.comment == null ? null : Text(r.comment!),
                  ),
              ],
            ]);
          },
        ),
      );
}

/// A short form in a sheet: one text, an optional second line, an optional "call me back" switch.
class _TextActionForm extends StatefulWidget {
  const _TextActionForm({
    required this.title,
    required this.label,
    required this.submitLabel,
    required this.onSubmit,
    this.secondLabel,
    this.withCallback = false,
  });
  final String title;
  final String label;
  final String? secondLabel;
  final String submitLabel;
  final bool withCallback;
  final Future<void> Function(String text, bool callback, String? second) onSubmit;

  @override
  State<_TextActionForm> createState() => _TextActionFormState();
}

class _TextActionFormState extends State<_TextActionForm> {
  final _text = TextEditingController();
  final _second = TextEditingController();
  bool _callback = false;
  bool _sending = false;

  @override
  void dispose() {
    _text.dispose();
    _second.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    try {
      await widget.onSubmit(_text.text, _callback, widget.secondLabel == null ? null : _second.text);
      if (!mounted) return;
      Navigator.of(context).pop();
      showEventsSnack(context, tr(context, 'Sent'));
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(widget.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        TextField(
          controller: _text,
          maxLines: 4,
          decoration: InputDecoration(labelText: tr(context, widget.label), border: const OutlineInputBorder()),
        ),
        if (widget.secondLabel != null) ...[
          const SizedBox(height: 10),
          TextField(
            controller: _second,
            decoration: InputDecoration(labelText: tr(context, widget.secondLabel!), border: const OutlineInputBorder()),
          ),
        ],
        if (widget.withCallback)
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _callback,
            onChanged: (v) => setState(() => _callback = v),
            title: const Text('Ask them to call me back'),
          ),
        const SizedBox(height: 12),
        FilledButton(onPressed: _sending ? null : _send, child: Text(widget.submitLabel)),
      ]);
}

class _ReviewForm extends StatefulWidget {
  const _ReviewForm({required this.onSubmit});
  final Future<void> Function(int rating, String? comment) onSubmit;

  @override
  State<_ReviewForm> createState() => _ReviewFormState();
}

class _ReviewFormState extends State<_ReviewForm> {
  final _comment = TextEditingController();
  int _rating = 0;
  bool _sending = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    try {
      await widget.onSubmit(_rating, _comment.text);
      if (!mounted) return;
      Navigator.of(context).pop();
      showEventsSnack(context, tr(context, 'Thank you for your review'));
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('Write a review', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 1; i <= 5; i++)
            IconButton(
              tooltip: '$i',
              onPressed: () => setState(() => _rating = i),
              icon: Icon(i <= _rating ? Icons.star_rounded : Icons.star_border_rounded, color: AppColors.goldDark, size: 32),
            ),
        ]),
        TextField(
          controller: _comment,
          maxLines: 3,
          decoration: InputDecoration(labelText: tr(context, 'Comment (optional)'), border: const OutlineInputBorder()),
        ),
        const SizedBox(height: 12),
        FilledButton(onPressed: _sending || _rating == 0 ? null : _send, child: const Text('Send review')),
      ]);
}

/// Saved stalls across events.
class BookmarksScreen extends StatelessWidget {
  const BookmarksScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Saved stalls'),
      body: EventsPagedList<ExhibitorCard>(
        emptyTitle: 'No saved stalls',
        emptyIcon: Icons.bookmark_border_rounded,
        loadPage: (cursor) async {
          final p = await service.bookmarks(cursor: cursor);
          return (items: p.items, next: p.nextCursor);
        },
        itemBuilder: (context, c) => EventsTile(
          title: c.name,
          subtitle: [c.eventName, _where(c.zone, c.stall)].whereType<String>().where((s) => s.isNotEmpty).join('\n'),
          leading: _logo(c.logoUrl),
          onTap: c.eventSlug == null
              ? null
              : () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) => StallScreen(eventSlug: c.eventSlug!, exhibitorSlug: c.slug, title: c.name))),
        ),
      ),
    );
  }
}

/// My enquiries to exhibitors; each opens its chat.
class MyEnquiriesScreen extends StatelessWidget {
  const MyEnquiriesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'My enquiries'),
      body: EventsPagedList<Enquiry>(
        emptyTitle: 'No enquiries yet',
        emptyIcon: Icons.forum_outlined,
        loadPage: (cursor) async {
          final p = await service.myEnquiries(cursor: cursor);
          return (items: p.items, next: p.nextCursor);
        },
        itemBuilder: (context, e) => EventsTile(
          title: e.title,
          subtitle: [e.subtitle, e.purpose].whereType<String>().join('\n'),
          trailing: e.replied ? const Icon(Icons.mark_chat_read_outlined, color: AppColors.success) : null,
          onTap: () => Navigator.of(context).push(MaterialPageRoute(
            builder: (_) => ChatThreadScreen(
              title: e.title,
              mySide: 'visitor',
              load: () => service.enquiryThread(e.id),
              send: (m) => service.sendEnquiryMessage(e.id, m),
            ),
          )),
        ),
      ),
    );
  }
}

/// A lead's message thread (visitor side or exhibitor side).
class ChatThreadScreen extends StatefulWidget {
  const ChatThreadScreen({super.key, required this.title, required this.mySide, required this.load, required this.send});
  final String title;

  /// The `senderRole` of my own messages: visitor or exhibitor.
  final String mySide;
  final Future<List<LeadMessage>> Function() load;
  final Future<void> Function(String message) send;

  @override
  State<ChatThreadScreen> createState() => _ChatThreadScreenState();
}

class _ChatThreadScreenState extends State<ChatThreadScreen> {
  final _text = TextEditingController();
  List<LeadMessage>? _messages;
  String? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final m = await widget.load();
      if (mounted) {
        setState(() {
          _messages = m;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = eventsErrorMessage(e));
    }
  }

  Future<void> _send() async {
    final m = _text.text.trim();
    if (m.isEmpty) return;
    setState(() => _sending = true);
    try {
      await widget.send(m);
      _text.clear();
      await _load();
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final msgs = _messages;
    Widget list;
    if (msgs == null && _error == null) {
      list = const RowSkeletonList(rows: 4);
    } else if (msgs == null) {
      list = ErrorStateWidget(message: _error!, onRetry: _load);
    } else if (msgs.isEmpty) {
      list = const EmptyStateWidget(title: 'No messages yet', icon: Icons.chat_bubble_outline);
    } else {
      list = ListView.builder(
        padding: const EdgeInsets.all(12),
        itemCount: msgs.length,
        itemBuilder: (context, i) {
          final m = msgs[i];
          final mine = m.senderRole == widget.mySide;
          return Align(
            alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              margin: const EdgeInsets.symmetric(vertical: 4),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
              decoration: BoxDecoration(
                color: mine ? AppColors.primary : AppColors.card,
                borderRadius: BorderRadius.circular(12),
                border: mine ? null : Border.all(color: AppColors.border),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(m.message, style: TextStyle(color: mine ? Colors.white : AppColors.textPrimary)),
                Text(eventDateTime(m.createdAt),
                    style: TextStyle(fontSize: 11, color: mine ? Colors.white70 : AppColors.textSecondary)),
              ]),
            ),
          );
        },
      );
    }
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: CustomAppBar(title: widget.title),
      body: Column(children: [
        Expanded(child: RefreshIndicator(onRefresh: _load, child: list)),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 6, 12, 10),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _text,
                  minLines: 1,
                  maxLines: 4,
                  decoration: InputDecoration(hintText: tr(context, 'Write a message'), border: const OutlineInputBorder(), isDense: true),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                tooltip: tr(context, 'Send'),
                onPressed: _sending ? null : _send,
                icon: const Icon(Icons.send_rounded),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}
