import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/admin_more.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/review_queue_screen.dart';

void main() {
  test('contactMergeBody keeps the survivor and merges the others', () {
    final contacts = [
      {'id': 90, 'name': 'A'},
      {'id': 91, 'name': 'A'},
      {'id': 92, 'name': 'A'},
    ];
    expect(contactMergeBody(contacts, 91), {'survivorId': 91, 'mergeIds': [90, 92]});
  });

  test('uniqueMembers lists a member once even when in several clubs', () {
    final d = {
      'items': [
        {'id': 1, 'clubName': 'X'},
        {'id': 1, 'clubName': 'Y'},
        {'id': 2, 'clubName': 'X'},
      ],
    };
    expect(uniqueMembers(d).map((m) => (m as Map)['id']), [1, 2]);
  });

  test('accountsReportQuery uses the Rotary year of the label', () {
    expect(accountsReportQuery('profit-loss', '47', '2026-27'), 'from=2026-07-01&to=2027-06-30');
    expect(accountsReportQuery('budget', '47', '2026-27'), 'yearId=47');
    expect(accountsReportQuery('aged', '47', '2026-27'), '');
  });

  test('accountsReportRows flattens lists, totals and the nested budget report', () {
    final rows = accountsReportRows({
      'income': [
        {'code': '4000', 'name': 'Dues', 'amount': 100},
      ],
      'net': 100,
      'totalIncome': 100,
      'year': {'id': 47, 'yearLabel': '2026-27'},
      'report': {
        'lines': [
          {'code': '5000', 'name': 'Meals', 'actual': 20, 'budget': 50},
        ],
      },
    });
    expect(rows.map((r) => r['_t']), ['4000 Dues', 'Net', 'Total income', '5000 Meals']);
    expect(rows.last['_l'], ['Lines: 20 of budget 50']);
  });

  test('queueWhen shows a zone-less midnight value as a date only', () {
    expect(queueWhen('2027-11-29T00:00:00'), isNot(contains(':')));
    expect(queueWhen('2027-11-29'), isNot(contains(':')));
    expect(queueWhen('2027-11-29T14:30:00'), contains(':'));
    expect(queueWhen(null), '');
  });
}
