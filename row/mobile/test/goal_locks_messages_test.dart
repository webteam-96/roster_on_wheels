// Goal locks and district goal messages as ROW's API sends them (DTOs/GoalSettingDtos.cs:
// GoalCategoryFormDto lock fields, GoalLockStatusDto, GoalDistrictMessagesDto) and the routes the app calls.
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/constants/api_constants.dart';
import 'package:rotary_flutter_app/data/models/goal_setting_models.dart';

void main() {
  test('form carries the lock state and whether the caller may lock', () {
    final f = GoalCategoryForm.fromJson({
      'categoryId': 1, 'entityType': 'Club', 'clubId': 7, 'yearId': 9, 'isEditable': false,
      'isLocked': true, 'lockedByName': 'A Admin', 'lockedDate': '2026-12-01', 'canLock': true, 'fields': [],
    });
    expect([f.isLocked, f.lockedByName, f.lockedDate, f.canLock], [true, 'A Admin', '2026-12-01', true]);

    // A form without the lock fields (older server) reads as unlocked and not lockable.
    final old = GoalCategoryForm.fromJson({'categoryId': 1, 'yearId': 9, 'fields': []});
    expect([old.isLocked, old.canLock], [false, false]);
    expect(GoalLockStatus.fromJson({'isLocked': false}).isLocked, false);
  });

  test('district messages parse and a sent message is appended', () {
    final d = GoalDistrictMessages.fromJson({
      'districtId': 3, 'districtNumber': '5656', 'categoryId': 1, 'categoryName': 'Membership',
      'canPost': true, 'posterRole': 'District Admin',
      'messages': [
        {'id': 1, 'commentText': 'Hello', 'postedByName': 'B', 'isMine': true, 'postedByRoleLabel': 'District Admin'},
      ],
    });
    expect(d.canPost, true);
    expect(d.messages.single.commentText, 'Hello');
    final more = d.withAppended(GoalComment.fromJson({'id': 2, 'commentText': 'Again', 'postedByName': 'B'}));
    expect(more.messages.map((m) => m.id), [1, 2]);
    expect(d.messages.length, 1);
  });

  test('routes match the ROW API controllers', () {
    // Lock routes live on the web GoalSettingController only.
    expect(ApiConstants.goalClubLock(1, 9, 7, true), '/api/goal-setting/clubs/1/lock?yearId=9&clubId=7');
    expect(ApiConstants.goalDistrictLock(1, 9, 3, false), '/api/goal-setting/districts/1/unlock?yearId=9&districtId=3');
    // District messages are on the mobile controller.
    expect(ApiConstants.goalDistrictMessages(1, 3, 9), '/api/mobile/goal-setting/district-messages/1/3?yearId=9');
  });
}
