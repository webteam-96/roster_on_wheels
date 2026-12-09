import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/districts/modules/committee/committee_tools.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/admin_goals.dart';
import 'package:rotary_flutter_app/presentation/screens/planning/next_year_screen.dart';

void main() {
  test('reorderBody sends the ids in the new order', () {
    expect(reorderBody(const [(3, 'C'), (1, 'A'), (2, 'B')]), {
      'orderedIds': [3, 1, 2]
    });
  });

  group('District set goals', () {
    final data = {
      'yearId': 47,
      'canEdit': true,
      'clubs': [
        {'id': 31753, 'name': 'ROW Test Club'},
      ],
      'lines': [
        {
          'lineType': 'rcc',
          'lineId': 4701,
          'answerType': 'number',
          'clubGoals': {'31753': 12},
        },
        {'lineType': 'manual', 'lineId': 9, 'answerType': 'yesno', 'clubGoals': {}},
      ],
    };

    test('one row per club with its goals for Number lines only', () {
      final rows = dsgClubRows(data);
      expect(rows, hasLength(1));
      expect(rows.first['rcc:4701'], 12);
      expect(rows.first.containsKey('manual:9'), isFalse);
      expect(rows.first['_canEdit'], isTrue);
    });

    test('save body has one goal per Number line, empty means no goal', () {
      final club = dsgClubRows(data).first;
      expect(dsgGoalsBody(club, {'rcc:4701': null}), {
        'yearId': 47,
        'goals': [
          {'lineType': 'rcc', 'lineId': 4701, 'clubId': 31753, 'goalValue': null},
        ],
        'links': const [],
      });
    });

    test('monthly line follows the year month order', () {
      expect(dsgMonthlyLine({'monthly': null}, const [7, 8]), 'No monthly figures yet');
      expect(dsgMonthlyLine({'monthly': {'8': 2, '7': 1.5}}, const [7, 8]), '7: 1.5, 8: 2');
    });
  });

  test('membersOfClub keeps one club when asked', () {
    final d = [
      {'memberId': 1, 'clubId': 10},
      {'memberId': 2, 'clubId': 20},
    ];
    expect(membersOfClub(d, 20).map((m) => m['memberId']), [2]);
    expect(membersOfClub({'items': d}, null), hasLength(2));
  });
}
