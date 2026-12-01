import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:share_plus/share_plus.dart';

import 'package:rotary_flutter_app/core/brand/brand.dart';

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/cct_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/content_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/engagement_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registration_form_screen.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// Event detail (M06) with the way into registration (M09) and the programme and engagement areas (M20-M23).
class EventDetailScreen extends StatelessWidget {
  const EventDetailScreen({super.key, required this.slug, required this.title});
  final String slug;
  final String title;

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: CustomAppBar(title: title, actions: [
        // Share ROW's own public page for the event, never an Events site.
        if (Brand.current.webUrl('/e/x').isNotEmpty)
          IconButton(
            tooltip: tr(context, 'Share event'),
            icon: const Icon(Icons.share_outlined),
            onPressed: () => Share.share('$title: ${Brand.current.webUrl('/e/${Uri.encodeComponent(slug)}')}'),
          ),
      ]),
      body: EventsLoader<EventDetail>(
        load: () => service.event(slug),
        isEmpty: (_) => false,
        emptyTitle: 'Event not found',
        builder: (context, e, _) => _Body(e),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body(this.e);
  final EventDetail e;

  void _open(BuildContext context, Widget screen) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final where = [e.venue, e.city].whereType<String>().join(', ');
    final tiles = <(String, IconData, Widget)>[
      ('Agenda', Icons.calendar_view_day_outlined, ScheduleScreen(slug: e.slug)),
      ('Sessions', Icons.mic_none_rounded, SessionsScreen(slug: e.slug)),
      ('Speakers', Icons.record_voice_over_outlined, SpeakersScreen(slug: e.slug)),
      ('Sponsors', Icons.handshake_outlined, SponsorsScreen(slug: e.slug)),
      ('Venue map', Icons.map_outlined, VenueMapScreen(slug: e.slug, floorPlanUrl: e.floorPlanUrl)),
      ('Exhibitors', Icons.storefront_outlined, ExhibitorDirectoryScreen(slug: e.slug)),
      ('Contacts and referrals', Icons.connect_without_contact_outlined, CctScreen(slug: e.slug)),
    ];
    return ListView(padding: const EdgeInsets.only(bottom: 32), children: [
      if (e.bannerUrl != null)
        AspectRatio(
          aspectRatio: 2.4,
          child: CachedNetworkImage(
            imageUrl: e.bannerUrl!,
            fit: BoxFit.cover,
            errorWidget: (_, __, ___) => const ColoredBox(color: AppColors.muted),
          ),
        ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(e.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          if (e.tagline != null) ...[
            const SizedBox(height: 4),
            Text(e.tagline!, style: const TextStyle(color: AppColors.textSecondary)),
          ],
          const SizedBox(height: 10),
          _Line(Icons.event_outlined, eventDateRange(e.startDate, e.endDate)),
          if (where.isNotEmpty) _Line(Icons.place_outlined, where),
          if (e.organizerName != null) _Line(Icons.groups_outlined, e.organizerName!),
          if (e.chiefGuest != null) _Line(Icons.star_border_rounded, e.chiefGuest!),
          if (e.contactEmail != null) _Line(Icons.mail_outline, e.contactEmail!),
          if (e.contactPhone != null) _Line(Icons.phone_outlined, e.contactPhone!),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: () => _open(context, RegistrationFormScreen(slug: e.slug, eventName: e.name)),
              icon: const Icon(Icons.how_to_reg_outlined),
              label: const Text('Register'),
            ),
          ),
          if (e.description != null) ...[
            const SizedBox(height: 18),
            const Text('About', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            const SizedBox(height: 6),
            Text(e.description!, style: const TextStyle(height: 1.45)),
          ],
          if (e.highlights != null) ...[
            const SizedBox(height: 14),
            const Text('Highlights', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            const SizedBox(height: 6),
            Text(e.highlights!, style: const TextStyle(height: 1.45)),
          ],
        ]),
      ),
      for (final t in tiles)
        EventsTile(title: t.$1, leading: Icon(t.$2), onTap: () => _open(context, t.$3)),
    ]);
  }
}

class _Line extends StatelessWidget {
  const _Line(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Row(children: [
          Icon(icon, size: 18, color: AppColors.textSecondary),
          const SizedBox(width: 8),
          Expanded(child: Text(text)),
        ]),
      );
}
