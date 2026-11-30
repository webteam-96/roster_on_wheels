import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/services/club_admin_dashboard_api.dart';
import 'package:rotary_flutter_app/data/models/club_admin_dashboard_models.dart';

// Club admin QA, 30 Nov 2026.
void main() {
  group('F4: one "upcoming" rule for Overview and Communication', () {
    final now = DateTime(2026, 11, 30, 12);

    test('keeps only events not started yet, soonest first', () {
      final rows = [
        {'id': 3, 'title': 'Later', 'eventDate': '2026-12-20T18:00:00', 'eventVenue': 'Hall'},
        {'id': 1, 'title': 'Past (28 Nov)', 'eventDate': '2026-11-28T10:00:00'},
        {'id': 2, 'title': 'Today, started', 'eventDate': '2026-11-30T09:00:00'},
        {'id': 4, 'title': 'Today, later', 'eventDate': '2026-11-30T19:00:00'},
      ];
      final up = ClubAdminDashboardApi.upcomingClubEvents(rows, null, now: now);
      expect(up.map((e) => e.id), [4, 3]);
      expect(up.last.date, '2026-12-20');
      expect(up.last.venue, 'Hall');
    });

    test('reads the wall clock in the club zone', () {
      // 11:18 in India is 05:48 UTC: past at noon UTC, so not upcoming.
      final rows = [
        {'id': 1, 'title': 'x', 'eventDate': '2026-11-30T11:18:00'},
      ];
      expect(
          ClubAdminDashboardApi.upcomingClubEvents(rows, 'Asia/Kolkata',
              now: DateTime.utc(2026, 11, 30, 12)),
          isEmpty);
    });
  });

  test('F7: Total Projects counts the four service avenues, like the Overview', () {
    SpAvenueSummary a(String key, int n) => SpAvenueSummary(
        avenueKey: key, avenueName: key, projects: n, beneficiaries: 0, cost: 0, manHours: 0);
    final ov = ServiceProjectsOverview(
      selectedYearLabel: '2026-27',
      selectedYearId: 1,
      years: const [],
      totalProjects: 10,
      totalBeneficiaries: 0,
      totalCost: 0,
      totalManHours: 0,
      meetingsHeld: 4,
      targetCurrency: 'USD',
      avenues: [
        a('club_service', 4),
        a('community_service', 6),
        a('vocational_service', 1),
        a('international_service', 1),
        a('new_generation_service', 1),
        a('public_image_initiative', 1),
      ],
    );
    expect(ov.serviceProjects, 9);
  });
}
