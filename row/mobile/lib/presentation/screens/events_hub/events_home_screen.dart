import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/constants/feature_flags.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_links.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/badge_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/engagement_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/event_detail_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_link_opener.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/exhibitor_console_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/inbox_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registrations_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/scanner_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/stall_scan_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/wallet_screens.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// Events tab (M06): the Kaizen Events my clubs and district run, plus my registrations, badges, inbox and,
/// for event volunteers and exhibitor staff, scanner mode and the exhibitor area.
class EventsHomeScreen extends StatefulWidget {
  const EventsHomeScreen({super.key, this.openLink, this.notificationId});

  /// A tapped Events push: the screen to open on top once this one is shown, and the inbox row to mark read.
  final EventsLink? openLink;
  final String? notificationId;

  @override
  State<EventsHomeScreen> createState() => _EventsHomeScreenState();
}

class _EventsHomeScreenState extends State<EventsHomeScreen> {
  final service = EventsService();

  @override
  void initState() {
    super.initState();
    final id = widget.notificationId;
    if (id != null && id.isNotEmpty) service.markRead([id]).catchError((_) {}); // best effort
    final link = widget.openLink;
    if (link != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) openEventsLink(context, link, service: service);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(
          title: 'Events',
          bottom: TabBar(
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            indicatorColor: AppColors.secondary,
            tabs: [
              Tab(text: tr(context, 'My events')),
              Tab(text: tr(context, 'Discover')),
              Tab(text: tr(context, 'My area')),
            ],
          ),
        ),
        body: TabBarView(children: [
          _EventList(load: service.joinedEvents, emptyTitle: 'No events yet', emptySubtitle: 'Events you register for or join show here.'),
          _EventList(load: service.discoverEvents, emptyTitle: 'No upcoming events', emptySubtitle: 'Events from your clubs and district will show here.'),
          _MyArea(service: service),
        ]),
      ),
    );
  }
}

class _EventList extends StatelessWidget {
  const _EventList({required this.load, required this.emptyTitle, required this.emptySubtitle});
  final Future<List<EventCard>> Function() load;
  final String emptyTitle;
  final String emptySubtitle;

  @override
  Widget build(BuildContext context) => EventsLoader<List<EventCard>>(
        load: load,
        isEmpty: (l) => l.isEmpty,
        emptyTitle: emptyTitle,
        emptySubtitle: emptySubtitle,
        builder: (context, events, _) => ListView.builder(
          padding: const EdgeInsets.symmetric(vertical: 8),
          itemCount: events.length,
          itemBuilder: (context, i) => _EventCardTile(events[i]),
        ),
      );
}

class _EventCardTile extends StatelessWidget {
  const _EventCardTile(this.e);
  final EventCard e;

  @override
  Widget build(BuildContext context) {
    final where = [e.venue, e.city].whereType<String>().join(', ');
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      elevation: 0,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14), side: const BorderSide(color: AppColors.border)),
      child: InkWell(
        onTap: () => Navigator.of(context)
            .push(MaterialPageRoute(builder: (_) => EventDetailScreen(slug: e.slug, title: e.name))),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (e.bannerUrl != null)
            AspectRatio(
              aspectRatio: 3,
              child: CachedNetworkImage(
                imageUrl: e.bannerUrl!,
                fit: BoxFit.cover,
                errorWidget: (_, __, ___) => const ColoredBox(color: AppColors.muted),
              ),
            ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(e.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(eventDateRange(e.startDate, e.endDate), style: const TextStyle(color: AppColors.textSecondary)),
              if (where.isNotEmpty) Text(where, style: const TextStyle(color: AppColors.textSecondary)),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _MyArea extends StatefulWidget {
  const _MyArea({required this.service});
  final EventsService service;

  @override
  State<_MyArea> createState() => _MyAreaState();
}

class _MyAreaState extends State<_MyArea> {
  bool _scanner = false;
  List<MyCompany> _companies = const [];

  @override
  void initState() {
    super.initState();
    _roles();
  }

  /// Scanner mode and the exhibitor area show only for people who hold those roles; a failure just hides them.
  Future<void> _roles() async {
    try {
      final m = await widget.service.memberships();
      if (mounted) setState(() => _scanner = m.any((x) => x.role == 'scanner' || x.role == 'event_admin' || x.role == 'org_admin'));
    } catch (_) {}
    try {
      final c = await widget.service.myCompanies();
      if (mounted) setState(() => _companies = c);
    } catch (_) {}
  }

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
        EventsTile(
            title: 'My registrations',
            leading: const Icon(Icons.assignment_turned_in_outlined),
            onTap: () => _open(const MyRegistrationsScreen())),
        if (kEventsWalletEnabled)
          EventsTile(
              title: 'My wallet',
              subtitle: 'Balance, history and receipts',
              leading: const Icon(Icons.account_balance_wallet_outlined),
              onTap: () => _open(const MyWalletsScreen())),
        EventsTile(
            title: 'My badges',
            leading: const Icon(Icons.qr_code_2_rounded),
            onTap: () => _open(const MyBadgesScreen())),
        EventsTile(
            title: 'Event inbox',
            leading: const Icon(Icons.notifications_none_rounded),
            onTap: () => _open(const EventsInboxScreen())),
        EventsTile(
            title: 'My enquiries',
            leading: const Icon(Icons.forum_outlined),
            onTap: () => _open(const MyEnquiriesScreen())),
        EventsTile(
            title: 'Saved stalls',
            leading: const Icon(Icons.bookmark_border_rounded),
            onTap: () => _open(const BookmarksScreen())),
        EventsTile(
            title: 'Scan a stall QR',
            subtitle: 'Open an exhibitor''s stall page',
            leading: const Icon(Icons.qr_code_scanner_rounded),
            onTap: () => _open(const StallScanScreen())),
        if (_scanner)
          EventsTile(
              title: 'Scanner mode',
              subtitle: 'Check in attendees at the gate',
              leading: const Icon(Icons.qr_code_scanner_rounded),
              onTap: () => _open(const GateScannerScreen())),
        for (final c in _companies)
          EventsTile(
              title: c.name,
              subtitle: 'Exhibitor area',
              leading: const Icon(Icons.storefront_outlined),
              onTap: () => _open(ExhibitorConsoleScreen(company: c))),
      ]);
}
