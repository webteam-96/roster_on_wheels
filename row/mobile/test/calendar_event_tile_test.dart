import 'package:flutter/material.dart' hide Text;
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:rotary_flutter_app/data/models/calendar_model.dart';
import 'package:rotary_flutter_app/presentation/screens/calendar/calendar_widgets.dart';

// QA 2026-11-30 F01 (date badge overflowed) and past events still offering "Register".
CalendarEvent _event(DateTime at) => CalendarEvent(
      id: 1,
      title: 'upcoming event_1',
      description: 'An illustrative paragraph about the event.',
      eventDate: at,
      eventRaw: at.toUtc().toIso8601String(),
      eventVenue: 'Test meeting venue (ROW testing only), Test City',
      registrationLink: 'https://example.org/register',
    );

Future<void> _pump(WidgetTester tester, CalendarEvent e, double scale) => tester.pumpWidget(MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(size: const Size(360, 800), textScaler: TextScaler.linear(scale)),
        child: Scaffold(body: ListView(children: [CalendarEventTile(event: e)])),
      ),
    ));

void main() {
  setUpAll(DateFormatter.init);

  for (final scale in [1.0, 1.3]) {
    testWidgets('date badge fits at text scale $scale', (tester) async {
      final at = DateTime(2026, 11, 28, 11, 18);
      await _pump(tester, _event(at), scale);
      expect(tester.takeException(), isNull); // a RenderFlex overflow is reported here
      expect(find.text('28'), findsOneWidget);
      expect(find.text('NOV'), findsOneWidget);
    });
  }

  testWidgets('Register shows for an upcoming event only', (tester) async {
    await _pump(tester, _event(DateTime.now().add(const Duration(days: 2))), 1.0);
    expect(find.text('Register'), findsOneWidget);

    await _pump(tester, _event(DateTime.now().subtract(const Duration(hours: 2))), 1.0);
    expect(find.text('Register'), findsNothing);
  });

  test('isPastEvent reads a zone wall-clock in that zone', () {
    final now = DateTime.utc(2026, 11, 28, 6, 0); // 11:30 in Kolkata, 01:00 in New York
    expect(DateFormatter.isPastEvent('2026-11-28T11:18:00', 'Asia/Kolkata', now: now), isTrue);
    expect(DateFormatter.isPastEvent('2026-11-28T11:18:00', 'America/New_York', now: now), isFalse);
    expect(DateFormatter.isPastEvent('2026-11-28T05:00:00Z', null, now: now), isTrue);
    expect(DateFormatter.isPastEvent(null, null, now: now), isFalse);
  });
}
