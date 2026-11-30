import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/calendar/calendar_widgets.dart';

// QA 30 Nov: the club calendar's "Anniversaries" tab overflowed by 23 px at text scale 1.3.
void main() {
  for (final scale in [1.0, 1.3, 1.5]) {
    testWidgets('calendar tabs fit a 360 px phone at text scale $scale', (tester) async {
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(size: const Size(360, 640), textScaler: TextScaler.linear(scale)),
          child: const DefaultTabController(
            length: 3,
            child: Scaffold(
              body: TabBar(tabs: [
                CalendarTabLabel('Birthdays', 2),
                CalendarTabLabel('Anniversaries', 3),
                CalendarTabLabel('Events', 1),
              ]),
            ),
          ),
        ),
      ));
      expect(tester.takeException(), isNull);
    });
  }
}
