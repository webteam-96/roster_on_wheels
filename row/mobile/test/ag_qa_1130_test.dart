// Assistant Governor QA of 30 Nov 2026 (release build, live site).
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/project_type_label.dart';
import 'package:rotary_flutter_app/data/models/ag_dashboard_models.dart';
import 'package:rotary_flutter_app/presentation/screens/ag/widgets/ag_format.dart';
import 'package:rotary_flutter_app/presentation/screens/notifications/notifications_screen.dart';

void main() {
  test('AG-02 My Clubs and Membership read the meetings the API now sends', () {
    final club = AgClubSummary.fromJson({'clubId': 1, 'meetings': 2});
    final row = AgMembershipClubRow.fromJson({'clubId': 1, 'meetings': 1});
    final membership = AgMembershipResponse.fromJson({
      'clubs': [
        {'clubId': 1, 'meetings': 2},
        {'clubId': 2, 'meetings': 1},
      ],
      'totalMeetings': 3,
    });
    expect(club.meetings, 2);
    expect(row.meetings, 1);
    expect(membership.totalMeetings, 3);
  });

  test('AG-14 counts use the right noun number', () {
    expect(agCount(1, 'project'), '1 project');
    expect(agCount(2, 'project'), '2 projects');
    expect(agCount(0, 'meeting'), '0 meetings');
    expect(agCount(1.0, 'meeting'), '1 meeting');
  });

  test('AG-12 project type shows a readable label', () {
    expect(projectTypeLabel('one_time'), 'One-time project');
    expect(projectTypeLabel('ongoing_repeat'), 'Ongoing project');
    expect(projectTypeLabel(null), isNull);
    expect(projectTypeLabel(' '), isNull);
  });

  group('AG-18 notification groups use the calendar week', () {
    final monday = DateTime(2026, 11, 30, 10); // Monday 30 Nov 2026

    test('last Monday is Earlier, not This Week', () {
      expect(notificationGroup(DateTime(2026, 11, 23, 9), monday),
          NotificationGroup.earlier);
    });

    test('today is Today', () {
      expect(notificationGroup(DateTime(2026, 11, 30, 8), monday),
          NotificationGroup.today);
    });

    test('earlier days of the current week are This Week', () {
      final thursday = DateTime(2026, 12, 3, 10);
      expect(notificationGroup(DateTime(2026, 11, 30, 9), thursday),
          NotificationGroup.thisWeek);
      expect(notificationGroup(DateTime(2026, 11, 29, 23), thursday),
          NotificationGroup.earlier);
    });

    test('no date is Earlier', () {
      expect(notificationGroup(null, monday), NotificationGroup.earlier);
    });
  });
}
