import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/engagement_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// M21 exhibitor area for a company's staff: leads (enquiries + reply), visitors who scanned the stall,
/// meeting requests, and stall details editing.
class ExhibitorConsoleScreen extends StatelessWidget {
  const ExhibitorConsoleScreen({super.key, required this.company, this.initialTab = 0});
  final MyCompany company;

  /// 0 leads, 1 scanned visitors, 2 meetings, 3 stall (a push about a meeting opens on 2).
  final int initialTab;

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return DefaultTabController(
      length: 4,
      initialIndex: initialTab,
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(
          title: company.name,
          bottom: TabBar(
            isScrollable: true,
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            indicatorColor: AppColors.secondary,
            tabs: [
              Tab(text: tr(context, 'Leads')),
              Tab(text: tr(context, 'Scanned visitors')),
              Tab(text: tr(context, 'Meetings')),
              Tab(text: tr(context, 'Stall')),
            ],
          ),
        ),
        body: TabBarView(children: [
          EventsPagedList<Enquiry>(
            emptyTitle: 'No leads yet',
            emptyIcon: Icons.forum_outlined,
            loadPage: (cursor) async {
              final p = await service.companyLeads(company.id, cursor: cursor);
              return (items: p.items, next: p.nextCursor);
            },
            itemBuilder: (context, e) => EventsTile(
              title: e.title,
              subtitle: [e.subtitle, e.purpose, eventDateTime(e.createdAt)].whereType<String>().where((s) => s.isNotEmpty).join('\n'),
              trailing: e.replied ? const Icon(Icons.mark_chat_read_outlined, color: AppColors.success) : null,
              onTap: () => Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => ChatThreadScreen(
                  title: e.title,
                  mySide: 'exhibitor',
                  load: () => service.companyThread(company.id, e.id),
                  send: (m) => service.companyReply(company.id, e.id, m),
                ),
              )),
            ),
          ),
          EventsPagedList<Json>(
            emptyTitle: 'No visitors have scanned your stall yet',
            emptyIcon: Icons.qr_code_scanner_rounded,
            loadPage: (cursor) async {
              final p = await service.companyScans(company.id, cursor: cursor);
              return (items: p.items, next: p.nextCursor);
            },
            itemBuilder: (context, v) => EventsTile(
              title: nonEmpty(v['name']) ?? strOr(v['label']),
              subtitle: [nonEmpty(v['company']), nonEmpty(v['phone']), nonEmpty(v['email']), eventDateTime(dateOf(v['lastScannedAt']))]
                  .whereType<String>()
                  .where((s) => s.isNotEmpty)
                  .join('\n'),
              leading: const Icon(Icons.person_outline),
              trailing: Text('${intOf(v['scans']) ?? 1}x'),
            ),
          ),
          EventsPagedList<Json>(
            emptyTitle: 'No meeting requests yet',
            emptyIcon: Icons.event_available_outlined,
            loadPage: (cursor) async {
              final p = await service.companyMeetings(company.id, cursor: cursor);
              return (items: p.items, next: p.nextCursor);
            },
            itemBuilder: (context, m) => EventsTile(
              title: strOr(m['visitorName']),
              subtitle: [nonEmpty(m['visitorCompany']), nonEmpty(m['message']), nonEmpty(m['preferredSlot']), nonEmpty(m['event'])]
                  .whereType<String>()
                  .join('\n'),
              trailing: EventsStatusChip(strOr(m['status'])),
            ),
          ),
          _StallEditor(companyId: company.id, service: service),
        ]),
      ),
    );
  }
}

/// Edits the company's stall details. Only changed fields are sent; an emptied field is sent as "" (cleared).
class _StallEditor extends StatefulWidget {
  const _StallEditor({required this.companyId, required this.service});
  final String companyId;
  final EventsService service;

  @override
  State<_StallEditor> createState() => _StallEditorState();
}

class _StallEditorState extends State<_StallEditor> {
  static const _fields = <(String, String, int)>[
    ('name', 'Company name', 1),
    ('about', 'About', 5),
    ('website', 'Website', 1),
    ('contactPhone', 'Contact phone', 1),
    ('contactEmail', 'Contact email', 1),
  ];
  final _controllers = {for (final f in _fields) f.$1: TextEditingController()};
  final _tags = TextEditingController();
  Json _original = const {};
  bool _saving = false;

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    _tags.dispose();
    super.dispose();
  }

  Future<Json> _load() async {
    final j = await widget.service.company(widget.companyId);
    _original = j;
    for (final f in _fields) {
      _controllers[f.$1]!.text = strOr(j[f.$1]);
    }
    _tags.text = strList(j['tags']).join(', ');
    return j;
  }

  Future<void> _save() async {
    final changes = <String, Object?>{
      for (final f in _fields)
        if (_controllers[f.$1]!.text.trim() != strOr(_original[f.$1])) f.$1: _controllers[f.$1]!.text.trim(),
    };
    final tags = [for (final t in _tags.text.split(',')) if (t.trim().isNotEmpty) t.trim()];
    if (tags.join(',') != strList(_original['tags']).join(',')) changes['tags'] = tags;
    if (changes.isEmpty) {
      showEventsSnack(context, tr(context, 'Nothing to save'));
      return;
    }
    if (changes['name'] == '') {
      showEventsSnack(context, tr(context, 'Company name is required'));
      return;
    }
    setState(() => _saving = true);
    try {
      await widget.service.saveCompany(widget.companyId, changes);
      _original = {..._original, ...changes};
      if (mounted) showEventsSnack(context, tr(context, 'Saved'));
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => EventsLoader<Json>(
        load: _load,
        isEmpty: (_) => false,
        emptyTitle: 'Company not found',
        builder: (context, _, __) => ListView(padding: const EdgeInsets.all(16), children: [
          for (final f in _fields) ...[
            TextField(
              controller: _controllers[f.$1],
              maxLines: f.$3,
              decoration: InputDecoration(labelText: tr(context, f.$2), border: const OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
          ],
          TextField(
            controller: _tags,
            decoration: InputDecoration(
              labelText: tr(context, 'Tags'),
              helperText: tr(context, 'Separate tags with commas'),
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          FilledButton(onPressed: _saving ? null : _save, child: const Text('Save stall details')),
        ]),
      );
}
