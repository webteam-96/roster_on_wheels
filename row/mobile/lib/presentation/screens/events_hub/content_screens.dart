import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/full_screen_image_view.dart';

// M20 content and programme: agenda, sessions, speakers, sponsors, venue map.

Widget _scaffold(String title, Widget body) =>
    Scaffold(backgroundColor: AppColors.background, appBar: CustomAppBar(title: title), body: body);

Widget _avatar(String? url, IconData fallback) => CircleAvatar(
      backgroundColor: AppColors.primaryLight,
      backgroundImage: url == null ? null : CachedNetworkImageProvider(url),
      child: url == null ? Icon(fallback, color: AppColors.primary) : null,
    );

String _when(EventSession s) {
  final a = eventDateTime(s.startAt);
  if (s.endAt == null) return a;
  final end = s.endAt!;
  return '$a - ${end.hour.toString().padLeft(2, '0')}:${end.minute.toString().padLeft(2, '0')}';
}

class ScheduleScreen extends StatelessWidget {
  const ScheduleScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) => _scaffold(
        'Agenda',
        EventsLoader<List<EventSession>>(
          load: () => EventsService().schedule(slug),
          isEmpty: (l) => l.isEmpty,
          emptyTitle: 'The agenda is not out yet',
          emptyIcon: Icons.calendar_view_day_outlined,
          builder: (context, items, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
            for (final s in items) EventsTile(title: s.title, subtitle: [_when(s), s.description].whereType<String>().join('\n')),
          ]),
        ),
      );
}

class SessionsScreen extends StatelessWidget {
  const SessionsScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) => _scaffold(
        'Sessions',
        EventsLoader<List<EventSession>>(
          load: () => EventsService().sessions(slug),
          isEmpty: (l) => l.isEmpty,
          emptyTitle: 'No sessions yet',
          emptyIcon: Icons.mic_none_rounded,
          builder: (context, items, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
            for (final s in items)
              EventsTile(
                title: s.title,
                subtitle: [_when(s), s.speakerName, s.zone].whereType<String>().where((x) => x.isNotEmpty).join('  ·  '),
                leading: _avatar(s.speakerPhotoUrl, Icons.mic_none_rounded),
                onTap: s.description == null ? null : () => _details(context, s.title, s.description!),
              ),
          ]),
        ),
      );
}

void _details(BuildContext context, String title, String text) => showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (_) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 10),
            Text(text, style: const TextStyle(height: 1.45)),
          ]),
        ),
      ),
    );

/// Speakers come from the sessions (Events has no separate speaker list for the app).
class SpeakersScreen extends StatelessWidget {
  const SpeakersScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) => _scaffold(
        'Speakers',
        EventsLoader<List<(EventSession, List<String>)>>(
          load: () async {
            final byName = <String, (EventSession, List<String>)>{};
            for (final s in await EventsService().sessions(slug)) {
              final name = s.speakerName;
              if (name == null) continue;
              byName.putIfAbsent(name, () => (s, <String>[])).$2.add(s.title);
            }
            return byName.values.toList();
          },
          isEmpty: (l) => l.isEmpty,
          emptyTitle: 'No speakers announced yet',
          emptyIcon: Icons.record_voice_over_outlined,
          builder: (context, items, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
            for (final (s, talks) in items)
              EventsTile(
                title: s.speakerName!,
                subtitle: [s.speakerTitle, talks.join(', ')].whereType<String>().join('\n'),
                leading: _avatar(s.speakerPhotoUrl, Icons.person_outline),
              ),
          ]),
        ),
      );
}

class SponsorsScreen extends StatelessWidget {
  const SponsorsScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) => _scaffold(
        'Sponsors',
        EventsLoader<List<Sponsor>>(
          load: () => EventsService().sponsors(slug),
          isEmpty: (l) => l.isEmpty,
          emptyTitle: 'No sponsors yet',
          emptyIcon: Icons.handshake_outlined,
          builder: (context, items, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
            for (final s in items)
              EventsTile(
                title: s.name,
                subtitle: s.tier,
                leading: _avatar(s.logoUrl, Icons.business_outlined),
                onTap: s.description == null ? null : () => _details(context, s.name, s.description!),
              ),
          ]),
        ),
      );
}

/// Floor plan image (tap to zoom) and the zones / halls.
class VenueMapScreen extends StatelessWidget {
  const VenueMapScreen({super.key, required this.slug, this.floorPlanUrl});
  final String slug;
  final String? floorPlanUrl;

  @override
  Widget build(BuildContext context) => _scaffold(
        'Venue map',
        EventsLoader<List<VenueZone>>(
          load: () => EventsService().zones(slug),
          isEmpty: (l) => l.isEmpty && floorPlanUrl == null,
          emptyTitle: 'The venue map is not out yet',
          emptyIcon: Icons.map_outlined,
          builder: (context, zones, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
            if (floorPlanUrl != null)
              Padding(
                padding: const EdgeInsets.all(16),
                child: GestureDetector(
                  onTap: () => Navigator.of(context)
                      .push(MaterialPageRoute(builder: (_) => FullScreenImageView(imageUrl: floorPlanUrl!, heroTag: 'floor-plan-$slug'))),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: CachedNetworkImage(imageUrl: floorPlanUrl!, fit: BoxFit.contain),
                  ),
                ),
              ),
            for (final z in zones)
              EventsTile(
                title: z.name,
                subtitle: [z.hall, if (z.stallCount != null) '${z.stallCount} stalls'].whereType<String>().join('  ·  '),
                leading: const Icon(Icons.place_outlined),
              ),
          ]),
        ),
      );
}
