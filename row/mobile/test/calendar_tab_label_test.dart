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

  // QA 30 Nov F17: at 1.3 only "Anniversaries" shrank, so the tabs read in two sizes.
  testWidgets('calendar tab labels share one size at text scale 1.3', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    const labels = ['Birthdays', 'Anniversaries', 'Events'];
    await tester.pumpWidget(const MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(size: Size(360, 640), textScaler: TextScaler.linear(1.3)),
        child: DefaultTabController(
          length: 3,
          child: Scaffold(
            body: TabBar(tabs: [
              CalendarTabLabel('Birthdays', 2, siblings: labels),
              CalendarTabLabel('Anniversaries', 3, siblings: labels),
              CalendarTabLabel('Events', 0, siblings: labels),
            ]),
          ),
        ),
      ),
    ));
    expect(tester.takeException(), isNull);
    // Rendered height of each visible label (the last of its text: ghosts come first).
    double h(String t) => tester.getRect(find.text(t).last).height;
    expect(h('Birthdays'), moreOrLessEquals(h('Anniversaries'), epsilon: 0.01));
    expect(h('Events'), moreOrLessEquals(h('Anniversaries'), epsilon: 0.01));
  });
}
