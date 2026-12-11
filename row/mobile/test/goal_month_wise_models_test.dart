// The month-wise goal form as ROW's API sends it (DTOs/GoalSettingDtos.cs, GoalMonthlyFormDto): period maps arrive
// with string keys, the running Target and running Achieved both start from 0, and the split sheet posts
// {fieldId, values} per metric.
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/data/models/goal_setting_models.dart';
import 'package:rotary_flutter_app/presentation/screens/goal_setting/widgets/goal_target_split_sheet.dart';

void main() {
  final form = GoalMonthlyForm.fromJson({
    'categoryId': 1,
    'categoryName': 'Membership',
    'entityName': '5656',
    'yearId': 9,
    'yearLabel': '2026-27',
    'isEditable': true,
    'months': [
      {'month': 7, 'label': 'Jul', 'calendarYear': 2026, 'isAvailable': true},
      {'month': 8, 'label': 'Aug', 'calendarYear': 2026, 'isAvailable': true},
      {'month': 9, 'label': 'Sep', 'calendarYear': 2026, 'isAvailable': false},
    ],
    'fields': [
      {
        'fieldId': 12,
        'groupName': 'Total Members',
        'fieldLabel': 'Achieved',
        'annualTarget': 135,
        'baseline': 122,
        'monthly': {'7': 5, '8': 3, '9': null},
        'monthlyTargets': {'7': 1, '8': 1, '9': 1},
        'monthlyTargetsRunning': {'7': 1, '8': 2, '9': 3},
        'monthlyAchievedRunning': {'7': 5, '8': 8, '9': null},
        'quarterlyTargets': {'1': 3},
        'quarterlyAchieved': {'1': 8},
        'splitBase': 13,
      },
      {'fieldId': 13, 'fieldLabel': 'Old API', 'baseline': 10, 'monthly': {'7': 2, '8': 1}},
    ],
  });
  final f = form.fields.first;

  test('running target and running achieved come from the server, both from 0', () {
    expect(form.isEditable, isTrue);
    expect(f.runningTargets(form.months), [1, 2, 3]);
    expect(f.runningAchieved(form.months), [5, 8, null]);
    expect(f.quarterlyTargets[1], 3);
    expect(f.splitBase, 13);
  });

  test('year Achieved keeps the July 1st figure and the % is growth over growth', () {
    expect(f.achieved(form.months), 130);
    expect(f.pctAchievedText(130), '61.54%');
  });

  test('an API without the running achieved falls back to baseline plus additions', () {
    expect(form.fields[1].runningAchieved(form.months), [12, 13, null]);
  });

  test('split save body is fieldId plus values keyed by period', () {
    expect(const GoalSplitFieldValues(fieldId: 12, values: {7: 1.0, 8: null}).toJson(), {
      'fieldId': 12,
      'values': {'7': 1.0, '8': null},
    });
    expect(SplitPeriod.quarter.wire, 'quarter');
    expect(SplitPeriod.month.keys.first, 7);
  });

  test('club month-wise picker tells repeated labels apart by group', () {
    final m = GoalClubMonthlyMatrix.fromJson({
      'fields': [
        {'fieldKey': 'a', 'groupName': 'Total Members', 'fieldLabel': 'Achieved'},
      ],
      'clubs': [
        {
          'clubId': 1,
          'clubName': 'Thane City View',
          'values': {
            'a': {'7': '5'},
          },
          'totals': {'a': '5'},
        },
      ],
    });
    expect(m.fields.first.pickerLabel, 'Total Members: Achieved');
    expect(m.clubs.first.valueFor('a', 7), '5');
  });
}
