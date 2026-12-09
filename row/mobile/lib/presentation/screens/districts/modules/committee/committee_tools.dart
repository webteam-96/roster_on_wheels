import 'package:flutter/material.dart' hide Text;
import '../../../../../core/network/api_client.dart';
import '../../../../../core/network/api_exceptions.dart';
import '../../../../widgets/common/custom_app_bar.dart';
import '../../../moderation/review_queue_screen.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

// District committee extras the web has (parity D4): drag to reorder a list (PUT .../reorder {orderedIds}) and
// re-add people removed because their club went non-sync (GET .../non-sync-removed, POST .../{id}/add-as-non-member).

/// One list the manager can put in order: its menu label, the reorder URL and its rows as (id, name).
typedef ReorderList = ({String label, String url, List<(int, String)> items});

/// The body the reorder endpoints take: the ids in their new order.
Map<String, dynamic> reorderBody(List<(int, String)> items) => {'orderedIds': [for (final i in items) i.$1]};

/// The committee level's "More" menu. Empty lists are left out; [onChanged] runs after a save.
class CommitteeToolsMenu extends StatelessWidget {
  const CommitteeToolsMenu(
      {super.key, required this.lists, required this.removedUrl, required this.addBackUrl, required this.onChanged});
  final List<ReorderList> lists;
  final String removedUrl;
  final String Function(Object? id) addBackUrl;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final lists = this.lists.where((l) => l.items.length > 1).toList();
    return PopupMenuButton<int>(
      tooltip: 'More',
      icon: const Icon(Icons.more_vert),
      onSelected: (i) async {
        final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(
          builder: (_) => i < lists.length
              ? CommitteeReorderScreen(title: lists[i].label, url: lists[i].url, items: lists[i].items)
              : nonSyncRemovedScreen(removedUrl, addBackUrl),
        ));
        if (changed != false) onChanged();
      },
      itemBuilder: (_) => [
        for (var i = 0; i < lists.length; i++) PopupMenuItem(value: i, child: Text(lists[i].label)),
        PopupMenuItem(value: lists.length, child: const Text('Removed with a non-sync club')),
      ],
    );
  }
}

/// People soft-deleted because their club stopped syncing from Rotary.org; each can come back as a non-member.
Widget nonSyncRemovedScreen(String listUrl, String Function(Object? id) addBackUrl) => ReviewQueueScreen(
      title: 'Removed with a non-sync club',
      filters: const [('All', '')],
      listUrl: (_) => listUrl,
      itemTitle: (r) => (r['name'] ?? '').toString(),
      itemLines: (r) => [
        for (final k in ['districtDesignation', 'designation', 'clubName', 'mobile', 'email'])
          if ((r[k] ?? '').toString().isNotEmpty) r[k].toString(),
      ],
      actions: (r, _) => [QueueAction('Add as non-member', addBackUrl(r['id']), confirm: true)],
      emptyText: 'No one was removed with a non-sync club.',
    );

class CommitteeReorderScreen extends StatefulWidget {
  const CommitteeReorderScreen({super.key, required this.title, required this.url, required this.items, this.api});
  final String title;
  final String url;
  final List<(int, String)> items;
  final ApiClient? api;

  @override
  State<CommitteeReorderScreen> createState() => _CommitteeReorderScreenState();
}

class _CommitteeReorderScreenState extends State<CommitteeReorderScreen> {
  late final List<(int, String)> _items = [...widget.items];
  bool _busy = false;

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await (widget.api ?? ApiClient()).put<dynamic>(widget.url, body: reorderBody(_items));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Order saved.')));
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: !_busy,
        child: Scaffold(
          appBar: CustomAppBar(title: widget.title, actions: [
            TextButton(onPressed: _busy ? null : _save, child: const Text('Save')),
          ]),
          body: Column(children: [
            if (_busy) const LinearProgressIndicator(),
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 12, 16, 4),
              child: Text('Drag the handle to change the order, then Save.'),
            ),
            Expanded(
              child: ReorderableListView.builder(
                buildDefaultDragHandles: false,
                itemCount: _items.length,
                onReorderItem: (from, to) => setState(() => _items.insert(to, _items.removeAt(from))),
                itemBuilder: (_, i) => ListTile(
                  key: ValueKey(_items[i].$1),
                  leading: Text('${i + 1}'),
                  title: Text(_items[i].$2, maxLines: 2, overflow: TextOverflow.ellipsis),
                  trailing: ReorderableDragStartListener(index: i, child: const Icon(Icons.drag_handle)),
                ),
              ),
            ),
          ]),
        ),
      );
}
