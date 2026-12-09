import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import '../../../core/utils/file_download_utils.dart';
import 'admin_form.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

/// One action on a queue item: a POST, PUT or DELETE to [path] with [body]. [askNote] asks the manager for an
/// optional note, sent as `note` in the body. With [form] the body is what the manager fills in, starting from
/// [initial] (or the object at [loadUrl]), over [keep]; [shape] can reshape it for the API. [open] instead of a call
/// opens another screen. A DELETE asks to confirm.
class QueueAction {
  const QueueAction(this.label, this.path,
      {this.put = false,
      this.delete = false,
      this.body = const {},
      this.askNote = false,
      this.danger = false,
      this.confirm = false,
      this.form,
      this.initial = const {},
      this.keep = const {},
      this.keepKeys = const [],
      this.loadUrl,
      this.shape,
      this.open});
  final String label;
  final String path;
  final bool put;
  final bool delete;
  final Map<String, dynamic> body;
  final bool askNote;
  final bool danger;
  /// Ask to confirm first (a DELETE always asks).
  final bool confirm;
  final List<FormFieldSpec>? form;
  final Map<String, dynamic> initial;
  final Map<String, dynamic> keep;
  /// Keys copied from the starting object into the body unchanged (links the form does not edit).
  final List<String> keepKeys;
  final String? loadUrl;
  final Map<String, dynamic> Function(Map<String, dynamic>)? shape;
  final void Function(BuildContext)? open;
}

/// A manager's review queue, as the web's moderation pages (service hours, job board, chat reports): filter chips,
/// a list loaded from `listUrl(filter)`, and per item the actions the API offers.
class ReviewQueueScreen extends StatefulWidget {
  const ReviewQueueScreen({
    super.key,
    required this.title,
    required this.filters,
    required this.listUrl,
    required this.itemTitle,
    required this.itemLines,
    required this.actions,
    this.emptyText = 'Nothing here.',
    this.api,
    this.create,
    this.rows,
    this.exportUrl,
    this.exportName,
  });

  final String title;
  /// Label to API value, in chip order. The first is selected first.
  final List<(String, String)> filters;
  final String Function(String filter) listUrl;
  final String Function(Map<String, dynamic>) itemTitle;
  final List<String> Function(Map<String, dynamic>) itemLines;
  final List<QueueAction> Function(Map<String, dynamic>, String filter) actions;
  final String emptyText;
  final ApiClient? api;
  /// The add button's action (a form POST), when the manager can add items here.
  final QueueAction? create;
  /// Picks the rows out of the loaded data for [filter]; default: the data as a list, or a paged `{items}`.
  final List<dynamic> Function(dynamic data, String filter)? rows;
  /// A file the API builds (Excel), opened from the app bar's download button.
  final String Function(String filter)? exportUrl;
  final String? exportName;

  @override
  State<ReviewQueueScreen> createState() => _ReviewQueueScreenState();
}

class _ReviewQueueScreenState extends State<ReviewQueueScreen> {
  late final ApiClient _api = widget.api ?? ApiClient();
  late String _filter = widget.filters.first.$2;
  List<Map<String, dynamic>>? _rows;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _rows = null; _error = null; });
    try {
      final r = await _api.get<dynamic>(widget.listUrl(_filter), fromJson: (j) => j);
      final d = r.data;
      final rows = widget.rows?.call(d, _filter) ?? queueRows(d);
      if (mounted) setState(() => _rows = [for (final r in rows.whereType<Map>()) Map<String, dynamic>.from(r)]);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _run(QueueAction a) async {
    if (a.open != null) return a.open!(context);
    var body = Map<String, dynamic>.of(a.body);
    if (a.form != null) {
      var initial = a.initial;
      if (a.loadUrl != null) {
        try {
          final r = await _api.get<Map<String, dynamic>>(a.loadUrl!, fromJson: (j) => j as Map<String, dynamic>);
          initial = r.data ?? initial;
        } on ApiException catch (e) {
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
          return;
        }
      }
      if (!mounted) return;
      final out = await showAdminForm(context,
          title: a.label,
          fields: a.form!,
          initial: initial,
          keep: {...a.keep, for (final k in a.keepKeys) k: initial[k]},
          api: _api);
      if (out == null) return;
      body = {...body, ...(a.shape?.call(out) ?? out)};
    }
    if ((a.delete || a.confirm) && !await _confirm(a.label)) return;
    if (a.askNote) {
      final note = await _askNote(a.label);
      if (note == null) return;
      if (note.isNotEmpty) body['note'] = note;
    }
    setState(() => _busy = true);
    try {
      if (a.delete) {
        await _api.delete<dynamic>(a.path);
      } else if (a.put) {
        await _api.put<dynamic>(a.path, body: body);
      } else {
        await _api.post<dynamic>(a.path, body: body);
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved.')));
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool> _confirm(String label) async =>
      await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(label),
          content: const Text('This cannot be undone.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(label)),
          ],
        ),
      ) ==
      true;

  Future<String?> _askNote(String label) {
    final ctrl = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(label),
        content: TextField(
          controller: ctrl,
          maxLength: 300,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Note (optional)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text.trim()), child: Text(label)),
        ],
      ),
    ).whenComplete(ctrl.dispose);
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    final create = widget.create;
    return Scaffold(
      appBar: CustomAppBar(title: widget.title, actions: [
        if (widget.exportUrl != null)
          IconButton(
            tooltip: 'Download Excel',
            icon: const Icon(Icons.download_outlined),
            onPressed: () => downloadAndOpenServerFile(context,
                filePath: widget.exportUrl!(_filter), fileName: widget.exportName ?? 'export.xlsx'),
          ),
      ]),
      floatingActionButton: create == null
          ? null
          : FloatingActionButton.extended(
              onPressed: _busy ? null : () => _run(create),
              icon: const Icon(Icons.add),
              label: Text(create.label),
            ),
      body: Column(children: [
        if (widget.filters.length > 1)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
            child: Row(children: [
              for (final f in widget.filters)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(f.$1),
                    selected: _filter == f.$2,
                    onSelected: (_) { if (_filter != f.$2) { _filter = f.$2; _load(); } },
                  ),
                ),
            ]),
          ),
        if (_busy) const LinearProgressIndicator(),
        Expanded(
          child: _error != null
              ? EmptyStateWidget(icon: Icons.fact_check_outlined, title: 'Not available', subtitle: _error!)
              : rows == null
                  ? const LoadingWidget()
                  : rows.isEmpty
                      ? EmptyStateWidget(icon: Icons.inbox_outlined, title: widget.emptyText)
                      : RowRefresh(
                          onRefresh: _load,
                          child: ListView.separated(
                            padding: EdgeInsets.fromLTRB(12, 12, 12, create == null ? 12 : 88),
                            itemCount: rows.length,
                            separatorBuilder: (_, __) => const Divider(height: 1),
                            itemBuilder: (_, i) => _item(rows[i]),
                          ),
                        ),
        ),
      ]),
    );
  }

  Widget _item(Map<String, dynamic> r) {
    final actions = widget.actions(r, _filter);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text.rich(TextSpan(text: widget.itemTitle(r)), style: Theme.of(context).textTheme.titleSmall),
        for (final l in widget.itemLines(r).where((l) => l.isNotEmpty))
          Padding(padding: const EdgeInsets.only(top: 2), child: Text.rich(TextSpan(text: l))),
        if (actions.isNotEmpty)
          Wrap(spacing: 8, children: [
            for (final a in actions)
              TextButton(
                onPressed: _busy ? null : () => _run(a),
                style: a.danger ? TextButton.styleFrom(foregroundColor: Theme.of(context).colorScheme.error) : null,
                child: Text(a.label),
              ),
          ]),
      ]),
    );
  }
}

/// A list, or the `items` of a paged result.
List<dynamic> queueRows(Object? d) => d is Map ? (d['items'] as List? ?? const []) : (d as List? ?? const []);

/// A server date as the viewer's local date and time; "" when missing. A value with no zone at midnight is a
/// calendar date (a DateTime column such as a term end): the date only, not "12:00 AM".
String queueWhen(Object? v) {
  final d = DateTime.tryParse(v as String? ?? '');
  if (d == null) return '';
  if (!d.isUtc && d.hour == 0 && d.minute == 0 && d.second == 0 && d.millisecond == 0) return DateFormatter.toDisplay(d);
  return DateFormatter.toDisplayWithTime(d.toLocal());
}

/// Service hours a club's members logged, for the club's managers to approve or reject
/// (api/clubs/{id}/service-hours, POST {id}/review). Hours from volunteer sheets are already counted.
Widget serviceHoursReviewScreen(int clubId) {
  final base = '/api/clubs/$clubId/service-hours';
  return ReviewQueueScreen(
    title: 'Service hours review',
    filters: const [('Pending', 'pending'), ('Approved', 'approved'), ('Rejected', 'rejected')],
    listUrl: (f) => '$base?status=$f',
    itemTitle: (r) => '${r['memberName'] ?? ''}: ${r['hours']} h',
    itemLines: (r) => [
      (r['projectTitle'] ?? r['otherService'] ?? '') as String,
      DateFormatter.toDisplay(DateTime.tryParse(r['serviceDate'] as String? ?? '')),
      (r['note'] ?? '') as String,
      if (r['reviewNote'] != null) 'Review note: ${r['reviewNote']}',
    ],
    actions: (r, f) => r['source'] == 'volunteer' || f != 'pending'
        ? const []
        : [
            QueueAction('Approve', '$base/${r['id']}/review', body: const {'approve': true}),
            QueueAction('Reject', '$base/${r['id']}/review', body: const {'approve': false}, askNote: true, danger: true),
          ],
    emptyText: 'No entries.',
  );
}

/// Job and offer posts of the district's members waiting for review, reported or live
/// (api/districts/{id}/job-board, PUT {id}/review with approve | reject | remove).
Widget jobBoardReviewScreen(int districtId) {
  final base = '/api/districts/$districtId/job-board';
  return ReviewQueueScreen(
    title: 'Job board review',
    filters: const [('Pending', 'pending'), ('Reported', 'reported'), ('Live', 'live'), ('Closed', 'closed')],
    listUrl: (f) => '$base?filter=$f',
    itemTitle: (r) => '${r['kind'] == 'offer' ? 'Offer' : 'Job'}: ${r['title'] ?? ''}',
    itemLines: (r) => [
      [r['company'], r['location']].whereType<String>().where((s) => s.isNotEmpty).join(', '),
      (r['description'] ?? '') as String,
      'Posted by ${r['postedBy'] ?? ''}${r['clubName'] == null ? '' : ' (${r['clubName']})'}',
      'Contact: ${r['contact'] ?? ''}',
      for (final rep in ((r['reports'] as List<dynamic>?) ?? const []).cast<Map<String, dynamic>>())
        'Reported by ${rep['reporterName'] ?? 'a member'}: ${rep['reason'] ?? ''}',
    ],
    actions: (r, f) => switch (f) {
      'pending' => [
          QueueAction('Approve', '$base/${r['id']}/review', put: true, body: const {'action': 'approve'}),
          QueueAction('Reject', '$base/${r['id']}/review', put: true, body: const {'action': 'reject'}, askNote: true, danger: true),
        ],
      'reported' || 'live' => [
          QueueAction('Remove', '$base/${r['id']}/review', put: true, body: const {'action': 'remove'}, askNote: true, danger: true),
        ],
      _ => const [],
    },
    emptyText: 'No posts.',
  );
}

/// Chat messages members reported in a club's or district's chats (api/{clubs|districts}/{id}/chat-moderation):
/// hide or show the message, mute or unmute the sender in that chat, resolve the report.
Widget chatModerationScreen({required bool isDistrict, required int id}) {
  final base = '/api/${isDistrict ? 'districts' : 'clubs'}/$id/chat-moderation';
  return ReviewQueueScreen(
    title: 'Chat moderation',
    filters: const [('Open', 'open'), ('Resolved', 'resolved')],
    listUrl: (f) => '$base/reports?status=$f',
    itemTitle: (r) => '${r['senderName'] ?? ''}: ${r['messageBody'] ?? ''}',
    itemLines: (r) => [
      'Reported by ${r['reporterName'] ?? 'a member'} ${queueWhen(r['reportedAt'])}',
      if ((r['reason'] as String?)?.isNotEmpty ?? false) 'Reason: ${r['reason']}',
      if (r['hidden'] == true) 'Message hidden',
      if (r['senderMuted'] == true) 'Sender muted in this chat',
    ],
    actions: (r, f) => [
      r['hidden'] == true
          ? QueueAction('Show message', '$base/messages/${r['messageId']}/unhide')
          : QueueAction('Hide message', '$base/messages/${r['messageId']}/hide', danger: true),
      r['senderMuted'] == true
          ? QueueAction('Unmute sender', '$base/conversations/${r['conversationId']}/unmute/${r['senderId']}')
          : QueueAction('Mute sender', '$base/conversations/${r['conversationId']}/mute/${r['senderId']}', danger: true),
      if (f == 'open') QueueAction('Resolve', '$base/reports/${r['id']}/resolve', askNote: true),
    ],
    emptyText: 'No reports.',
  );
}
