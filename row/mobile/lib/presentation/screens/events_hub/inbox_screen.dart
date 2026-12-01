import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_links.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_link_opener.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// M16: event inbox (announcements and notifications sent by the event team). Read only; opening one marks it read.
class EventsInboxScreen extends StatefulWidget {
  const EventsInboxScreen({super.key});

  @override
  State<EventsInboxScreen> createState() => _EventsInboxScreenState();
}

class _EventsInboxScreenState extends State<EventsInboxScreen> {
  final _service = EventsService();
  final _read = <String>{};
  Key _listKey = UniqueKey();

  Future<void> _open(InboxItem item) async {
    if (!item.read && !_read.contains(item.id)) {
      setState(() => _read.add(item.id));
      _service.markRead([item.id]).catchError((_) {}); // best effort; the server keeps the truth
    }
    // A row about an enquiry, meeting, referral and so on opens that screen; a plain message opens here.
    final link = parseEventsLink(item.deepLink);
    if (link.kind != EventsLinkKind.inbox) return openEventsLink(context, link, service: _service);
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(item.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(eventDateTime(item.createdAt), style: const TextStyle(color: AppColors.textSecondary)),
            const SizedBox(height: 12),
            Text(item.body ?? '', style: const TextStyle(height: 1.45)),
          ]),
        ),
      ),
    );
  }

  Future<void> _readAll() async {
    try {
      await _service.markAllRead();
      if (mounted) setState(() => _listKey = UniqueKey());
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(title: 'Event inbox', actions: [
          IconButton(tooltip: tr(context, 'Mark all as read'), icon: const Icon(Icons.done_all_rounded), onPressed: _readAll),
        ]),
        body: EventsPagedList<InboxItem>(
          key: _listKey,
          emptyTitle: 'No messages yet',
          emptyIcon: Icons.notifications_none_rounded,
          loadPage: (cursor) async {
            final p = await _service.inbox(cursor: cursor);
            return (items: p.items, next: p.nextCursor);
          },
          itemBuilder: (context, item) {
            final unread = !item.read && !_read.contains(item.id);
            return EventsTile(
              title: item.title,
              subtitle: [item.body, eventDateTime(item.createdAt)].whereType<String>().where((s) => s.isNotEmpty).join('\n'),
              leading: Icon(unread ? Icons.mark_email_unread_outlined : Icons.drafts_outlined,
                  color: unread ? AppColors.primary : AppColors.textSecondary),
              onTap: () => _open(item),
            );
          },
        ),
      );
}
