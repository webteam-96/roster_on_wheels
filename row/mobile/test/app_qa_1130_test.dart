import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/club_ids.dart';
import 'package:rotary_flutter_app/core/utils/display_case.dart';
import 'package:rotary_flutter_app/presentation/screens/clubs/modules/attendance/my_attendance_screen.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/double_back_to_exit.dart';

// App QA of 30 Nov 2026: F21 (back on home), F14 (attendance empty text), F02 (club finder ids), F11 (caps).
void main() {
  group('F21 double back to exit', () {
    Future<List<int>> pumpHome(WidgetTester tester, {bool Function()? ignore}) async {
      final exits = <int>[];
      await tester.pumpWidget(MaterialApp(
        home: DoubleBackToExit(
          ignore: ignore,
          onExit: () => exits.add(1),
          child: const Scaffold(body: Text('home')),
        ),
      ));
      return exits;
    }

    testWidgets('first back shows the hint and stays', (tester) async {
      final exits = await pumpHome(tester);
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(find.text('Press back again to exit'), findsOneWidget);
      expect(find.text('home'), findsOneWidget);
      expect(exits, isEmpty);
    });

    testWidgets('second back within the window leaves the app', (tester) async {
      final exits = await pumpHome(tester);
      await tester.binding.handlePopRoute();
      await tester.pump();
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(exits, [1]);
    });

    testWidgets('back that belongs to the drawer neither hints nor exits', (tester) async {
      final exits = await pumpHome(tester, ignore: () => true);
      await tester.binding.handlePopRoute();
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(find.text('Press back again to exit'), findsNothing);
      expect(exits, isEmpty);
    });
  });

  group('F14 my attendance with nothing counted', () {
    test('0 of 0 never claims presence at every meeting', () {
      final none = {'counted': 0, 'present': 0, 'madeUp': 0, 'excused': 0};
      expect(myAttendanceLine(none), 'No meetings have been counted for you this year.');
      expect(noMissedSubtitle(none), 'There are no meetings to show for you this year.');
      expect(noMissedSubtitle(null), 'There are no meetings to show for you this year.');
    });

    test('counted meetings keep the figures and the all-present line', () {
      final me = {'counted': 3, 'present': 3, 'madeUp': 0, 'excused': 1};
      expect(myAttendanceLine(me), 'Present 3 of 3 meetings. Made up 0. Excused 1.');
      expect(noMissedSubtitle(me), 'You were present at every meeting this year.');
    });
  });

  test('F02 a club name in the Rotary ID column and zone 0 are hidden', () {
    expect(realClubRotaryId('Thane City View'), isNull);
    expect(realClubRotaryId(' 31045 '), '31045');
    expect(realClubRotaryId('0'), isNull);
    expect(realZoneName('Zone 0'), isNull);
    expect(realZoneName('0'), isNull);
    expect(realZoneName(''), isNull);
    expect(realZoneName('Zone 6'), 'Zone 6');
  });

  test('F11 shouted data reads in sentence case, acronyms and mixed case stay', () {
    expect(sentenceCaseIfAllCaps('PEACE BUILDING AND CONFLICT PREVENTION'), 'Peace building and conflict prevention');
    expect(sentenceCaseIfAllCaps('WASH'), 'WASH');
    expect(sentenceCaseIfAllCaps('Basic education and literacy'), 'Basic education and literacy');
  });
}
