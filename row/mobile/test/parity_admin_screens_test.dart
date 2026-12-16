import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/member_insights/member_insights_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/review_queue_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/admin_form.dart';
import 'package:rotary_flutter_app/presentation/screens/goal_setting/district_set_goals_club_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/admin_lists.dart';

void main() {
  test('age band share is relative to the largest band', () {
    expect(ageBandShare(5, [5, 10, 0]), 0.5);
    expect(ageBandShare(10, [5, 10, 0]), 1);
    expect(ageBandShare(0, [0, 0]), 0);
  });

  test('service hours: only pending logged entries can be reviewed', () {
    final q = serviceHoursReviewScreen(7) as ReviewQueueScreen;
    expect(q.listUrl('pending'), '/api/clubs/7/service-hours?status=pending');
    final acts = q.actions({'id': 3, 'source': 'logged'}, 'pending');
    expect(acts.map((a) => a.label), ['Approve', 'Reject']);
    expect(acts.first.path, '/api/clubs/7/service-hours/3/review');
    expect(acts.first.body, {'approve': true});
    expect(q.actions({'id': 3, 'source': 'volunteer'}, 'pending'), isEmpty);
    expect(q.actions({'id': 3, 'source': 'logged'}, 'approved'), isEmpty);
  });

  test('job board: actions follow the filter', () {
    final q = jobBoardReviewScreen(9) as ReviewQueueScreen;
    expect(q.actions({'id': 1}, 'pending').map((a) => a.body['action']), ['approve', 'reject']);
    expect(q.actions({'id': 1}, 'reported').single.body['action'], 'remove');
    expect(q.actions({'id': 1}, 'closed'), isEmpty);
    expect(q.actions({'id': 1}, 'pending').every((a) => a.put), isTrue);
  });

  test('chat moderation: toggles follow the report state', () {
    final q = chatModerationScreen(isDistrict: true, id: 4) as ReviewQueueScreen;
    final r = {'id': 2, 'messageId': 11, 'conversationId': 5, 'senderId': 8, 'hidden': true, 'senderMuted': false};
    final labels = q.actions(r, 'open').map((a) => a.label).toList();
    expect(labels, ['Show message', 'Mute sender', 'Resolve']);
    expect(q.actions(r, 'resolved').length, 2);
    expect(q.actions(r, 'open')[1].path, '/api/districts/4/chat-moderation/conversations/5/mute/8');
  });

  test('form values round-trip to API values', () {
    const wall = FormFieldSpec('s', 'S', kind: FieldKind.wallClock, from: 'startsLocal');
    expect(formOut(wall, formIn(wall, '2026-12-20T09:30')), '2026-12-20T09:30:00');
    const day = FormFieldSpec('d', 'D', kind: FieldKind.date);
    expect(formOut(day, DateTime(2026, 1, 5)), '2026-01-05');
    const lines = FormFieldSpec('o', 'O', kind: FieldKind.lines);
    expect(formOut(lines, formIn(lines, ['Yes', 'No'])), ['Yes', 'No']);
    expect(formOut(lines, ' \n'), isEmpty);
    expect(formOut(const FormFieldSpec('n', 'N', kind: FieldKind.number), '4'), 4);
    expect(formOut(const FormFieldSpec('t', 'T'), '  '), isNull);
    final instant = formOut(const FormFieldSpec('i', 'I', kind: FieldKind.instant), DateTime.utc(2026, 3, 1, 10).toLocal());
    expect(instant, '2026-03-01T10:00:00.000Z');
  });

  test('group rows keep their id and convert each field', () {
    final slots = volunteerSheetForm.firstWhere((f) => f.key == 'slots');
    final ui = formIn(slots, [
      {'id': 7, 'task': 'Gate', 'startsAt': '2026-12-20T04:00:00Z', 'startsLocal': '2026-12-20T09:30', 'capacity': 3},
    ]);
    final out = formOut(slots, ui) as List;
    expect(out.single, {'id': 7, 'task': 'Gate', 'startsAt': '2026-12-20T09:30:00', 'endsAt': null, 'capacity': 3});
  });

  test('required fields are listed, inside groups too', () {
    final missing = formMissing(volunteerSheetForm, {
      'title': '',
      'status': 'open',
      'slots': [
        {'task': 'x', 'startsAt': null, 'capacity': '2'},
      ],
    });
    expect(missing, ['Title', 'Starts']);
  });

  test('smart list edit keeps filter parts the app does not edit', () {
    final body = smartListBody({'name': 'A', 'tagIds': [1], 'tagMode': 'all'}, {'joinedFrom': '2020-01-01', 'search': 'old'});
    expect(body['filter'], {'joinedFrom': '2020-01-01', 'search': null, 'tagIds': [1], 'tagMode': 'all', 'memberType': null});
  });

  test('surveys: actions follow the state', () {
    final q = surveysAdminScreen(isDistrict: false, id: 5) as ReviewQueueScreen;
    expect(q.actions({'id': 1, 'state': 'draft'}, '').map((a) => a.label), ['Edit', 'Publish', 'Delete']);
    expect(q.actions({'id': 1, 'state': 'open'}, '').map((a) => a.label), ['Results', 'Edit', 'Close']);
    expect(q.actions({'id': 1, 'state': 'open'}, '')[2].path, '/api/clubs/5/surveys/1/close');
    expect(q.create?.path, '/api/clubs/5/surveys');
  });

  test('district set goals: only changed answers and goals are sent', () {
    final lines = [
      {'lineType': 'manual', 'lineId': 1, 'answerValue': '5', 'goalValue': 10},
      {'lineType': 'auto', 'lineId': 2, 'answerValue': null, 'goalValue': null},
    ];
    final c = setGoalsChanges(lines, {'manual:1': '5', 'auto:2': '3'}, {'manual:1': '10', 'auto:2': '4'}, 9);
    expect(c.answers, [{'lineId': 2, 'answerValue': '3'}]);
    expect(c.goals, [{'lineType': 'auto', 'lineId': 2, 'clubId': 9, 'goalValue': 4}]);
  });

  test('privacy requests: only waiting requests have actions, approve asks to confirm', () {
    final q = privacyRequestsScreen(1) as ReviewQueueScreen;
    expect(q.listUrl(''), '/api/privacy/requests?districtId=1');
    final erase = q.actions({'id': 5, 'kind': 'erase', 'status': 'awaiting_approval'}, '');
    expect(erase.map((a) => a.label), ['Approve erasure', 'Reject']);
    expect(erase.first.confirm, isTrue);
    expect(q.actions({'id': 5, 'kind': 'export', 'status': 'pending'}, '').map((a) => a.label), ['Reject']);
    expect(q.actions({'id': 5, 'kind': 'erase', 'status': 'completed'}, ''), isEmpty);
  });

  test('engagement settings send milestone years as whole numbers', () {
    final s = engagementSettingsScreen(1) as AdminSettingsScreen;
    expect(s.shape!({'milestoneYears': ['1', '5', 'x'], 'governorMessage': null}), {'milestoneYears': [1, 5], 'governorMessage': null});
  });

  test('district committees: sub-groups open as sub-groups, no Move', () {
    final q = (committeesAdminScreen(isDistrict: true, id: 5656) as YearsGate).child(const [('2026-27', '47')]) as ReviewQueueScreen;
    final row = {'kind': 'subgroup', 'id': 7, 'name': 'Team', 'parentId': 3};
    expect(q.actions(row, '47').map((a) => a.label), ['Open']);
    expect(q.itemLines(row).first, 'Sub-group');
  });

  test('committee move lists the same year', () {
    final q = (committeesAdminScreen(isDistrict: false, id: 31753) as YearsGate).child(const [('2026-27', '47')]) as ReviewQueueScreen;
    expect(q.listUrl('47'), '/api/committees/tree?kind=club&scopeId=31753&yearId=47');
    final move = q.actions({'id': 7, 'parentId': null}, '47')[1];
    expect(move.path, '/api/committees/club/7/parent');
    expect(move.form!.single.optionsUrl, q.listUrl('47'));
  });
}
