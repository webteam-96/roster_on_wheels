import 'package:flutter/material.dart' hide Text;
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:rotary_flutter_app/presentation/screens/calendar/calendar_widgets.dart';

// QA 2026-11-30: the Today / prev / next row overflowed by 23 px at text scale 1.3.
void main() {
  setUpAll(DateFormatter.init);

  for (final scale in [1.0, 1.3, 1.5]) {
    testWidgets('day picker header fits a 360 px phone at text scale $scale', (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      // Not today, so the "Today" button shows: the widest case.
      final day = DateTime.now().subtract(const Duration(days: 30));
      await tester.pumpWidget(MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(size: const Size(360, 800), textScaler: TextScaler.linear(scale)),
          child: Scaffold(body: DayPicker(date: day, onChanged: (_) {})),
        ),
      ));
      expect(tester.takeException(), isNull); // a RenderFlex overflow is reported here
      expect(find.text('Today'), findsOneWidget);
      expect(find.text(DateFormatter.toDisplay(day)), findsOneWidget);
    });
  }
}
