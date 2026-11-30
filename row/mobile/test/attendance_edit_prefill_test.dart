import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/clubs/modules/attendance/attendance_screen.dart';

// QA F2: the edit form read `memberIds` / `attendees`, but GET /attendance/{id} returns `members`, so nobody was
// ticked and saving with a name change wiped the meeting's attendance.
void main() {
  test('present members come from the detail endpoint members rows', () {
    final detail = <String, dynamic>{
      'id': 7,
      'eventName': 'QA30 Meeting',
      'members': [
        {'id': 91, 'memberId': 2060, 'memberName': 'Club Tester'},
        {'id': 92, 'memberId': 2061, 'memberName': 'Other'},
      ],
      'anns': [],
    };
    expect(attendanceMemberIds(detail), {2060, 2061});
  });

  test('older shapes still work and row ids are never taken for member ids', () {
    expect(attendanceMemberIds({'memberIds': [1, 2]}), {1, 2});
    expect(attendanceMemberIds({'attendees': [{'id': 5, 'memberId': 3}]}), {3});
    expect(attendanceMemberIds({'members': [{'id': 5}]}), isEmpty);
    expect(attendanceMemberIds(const {}), isEmpty);
  });
}
