// District admin QA of 30 Nov 2026 (release build, live site).
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:rotary_flutter_app/data/models/goal_setting_models.dart';
import 'package:rotary_flutter_app/presentation/screens/goal_setting/widgets/goal_form_fields.dart';

void main() {
  group('DA-07 goal percentages', () {
    GoalCategoryForm form(num? pct) => GoalCategoryForm.fromJson({
          'categoryId': 1,
          'categoryName': 'Membership',
          'entityType': 'District',
          'districtId': 1,
          'entityName': 'District 5656',
          'yearId': 9,
          'yearLabel': '2026-27',
          'isEditable': true,
          'fields': [
            {
              'fieldId': 12,
              'groupName': 'Women Membership',
              'fieldKey': 'women_percentage_achievement',
              'fieldLabel': 'Percentage Achieved',
              'dataType': 'Percentage',
              'fieldRole': 'Computed',
              'numericValue': pct,
            },
          ],
        });

    test('a computed percentage with no value reads 0, never blank', () {
      expect(goalBuffersFromForm(form(null))[12]!.text, '0');
    });

    test('a one-decimal server percentage is shown as sent', () {
      expect(goalBuffersFromForm(form(0.8))[12]!.text, '0.8');
      expect(goalBuffersFromForm(form(25))[12]!.text, '25');
    });
  });

  group('DA-08 admin event order', () {
    final now = DateTime.utc(2026, 11, 30, 12);
    const events = [
      '2026-10-24T09:35:00Z', // past
      '2026-12-20T09:00:00Z', // upcoming, later
      '2026-09-30T11:40:00Z', // past, older
      '2026-12-02T09:00:00Z', // upcoming, sooner
    ];

    test('upcoming first soonest first, then past latest first', () {
      final out = DateFormatter.upcomingFirst<String>(events, (e) => e, null, now: now);
      expect(out, [
        '2026-12-02T09:00:00Z',
        '2026-12-20T09:00:00Z',
        '2026-10-24T09:35:00Z',
        '2026-09-30T11:40:00Z',
      ]);
    });
  });

  test('meeting times drop the seconds', () {
    expect(DateFormatter.toTimeDisplay('17:07:00'), isNot(contains(':00 ')));
    expect(DateFormatter.toTimeDisplay('17:07:00'), contains('07'));
    expect(DateFormatter.toTimeDisplay('17:07:00').split(':').length, 2);
  });
}
