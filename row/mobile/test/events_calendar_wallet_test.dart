import 'package:flutter/material.dart' hide Text;
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/constants/feature_flags.dart';
import 'package:rotary_flutter_app/data/models/calendar_model.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/calendar/calendar_widgets.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registrations_screens.dart';

Map<String, dynamic> _club({List<dynamic>? eventsEvents}) => {
      'month': 12,
      'year': 2026,
      'monthLabel': 'December 2026',
      'timeZone': 'Asia/Kolkata',
      'upcomingEvents': [
        {'id': 7, 'title': 'Club meeting', 'eventDate': '2026-12-03T18:30:00'},
      ],
      if (eventsEvents != null) 'eventsEvents': eventsEvents,
    };

const _conference = {
  'title': 'District conference',
  'startsOn': '2026-12-30',
  'endsOn': '2027-01-02',
  'venue': 'Expo hall',
  'slug': 'dist-conf-2026',
  'source': 'events',
  'url': 'https://row.example/e/dist-conf-2026',
};

RegistrationReceipt _receipt() => RegistrationReceipt.fromJson({
      'registrationId': 'r1',
      'reference': 'REF-1',
      'eventSlug': 'x',
      'eventName': 'Gala',
      'status': 'confirmed',
      'total': 500,
      'currency': 'INR',
      'payments': [
        {'paymentId': 'p1', 'gateway': 'stripe', 'status': 'paid', 'amountPaise': 50000},
        {'paymentId': 'p2', 'gateway': 'stripe', 'status': 'failed', 'amountPaise': 50000},
      ],
    });

void main() {
  group('calendar merges Events events', () {
    test('an old answer without eventsEvents still parses (club and district)', () {
      final club = ClubCalendarData.fromJson(_club());
      expect(club.upcomingEvents.map((e) => e.title), ['Club meeting']);
      expect(club.upcomingEvents.single.isEventsItem, isFalse);
      final district = DistrictCalendarData.fromJson(_club());
      expect(district.upcomingEvents, hasLength(1));
    });

    test('Events items follow ROW items, keep their slug, and items without a slug or not a map are dropped', () {
      final d = ClubCalendarData.fromJson(_club(eventsEvents: [
        _conference,
        {'title': 'No slug', 'startsOn': '2026-12-05'},
        'junk',
      ]));
      expect(d.upcomingEvents.map((e) => e.title), ['Club meeting', 'District conference']);
      final e = d.upcomingEvents.last;
      expect(e.isEventsItem, isTrue);
      expect(e.eventsSlug, 'dist-conf-2026');
      expect(e.eventVenue, 'Expo hall');
      expect(e.registrationLink, isNull); // the web url is never used in the app
      expect(e.canRegister, isFalse);
    });

    test('a multi-day Events item marks each of its days, across a month end', () {
      final e = CalendarEvent.fromEventsJson(_conference);
      expect(e.daysIn(2026, 12), [30, 31]);
      expect(e.daysIn(2027, 1), [1, 2]);
      expect(e.isOnDay(DateTime(2027, 1, 2)), isTrue);
      expect(e.isOnDay(DateTime(2027, 1, 3)), isFalse);
      final oneDay = CalendarEvent.fromEventsJson({'title': 'x', 'startsOn': '2026-12-05', 'slug': 's'});
      expect(oneDay.daysIn(2026, 12), [5]);
    });

    testWidgets('an Events tile carries the Events marker; a ROW tile does not', (tester) async {
      Future<void> pump(CalendarEvent e) => tester.pumpWidget(
          MaterialApp(home: Scaffold(body: ListView(children: [CalendarEventTile(event: e)]))));
      await pump(CalendarEvent.fromEventsJson(_conference));
      expect(find.text('Events & registrations'), findsOneWidget);
      await pump(ClubCalendarData.fromJson(_club()).upcomingEvents.single);
      expect(find.text('Events & registrations'), findsNothing);
    });
  });

  group('Events money flag', () {
    test('is off by default', () => expect(kEventsWalletEnabled, isFalse));

    Future<void> pump(WidgetTester tester, {required bool enabled}) => tester.pumpWidget(MaterialApp(
        home: Scaffold(body: ReceiptInvoiceActions(receipt: _receipt(), enabled: enabled))));

    testWidgets('off: no invoice download on a receipt', (tester) async {
      await pump(tester, enabled: false);
      expect(find.text('Download invoice'), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
    });

    testWidgets('on: one download per paid payment only', (tester) async {
      await pump(tester, enabled: true);
      expect(find.byType(OutlinedButton), findsOneWidget);
      expect(find.text('Download invoice'), findsOneWidget);
    });

    test('wallet answers parse paise to units; a wallet without an id is dropped', () {
      final list = EventsWallet.listOf({
        'items': [
          {'walletId': 'w1', 'eventName': 'Expo', 'appAccess': true, 'balancePaise': 12345, 'currency': 'INR'},
          {'eventName': 'no id'},
        ],
      });
      expect(list, hasLength(1));
      expect(list.single.balance, 123.45);
      final t = WalletTxn.fromJson({'id': 't1', 'type': 'top_up', 'direction': 'credit', 'amountPaise': 1000,
          'fee': {'feePaise': 20, 'gstPaise': 4, 'chargedPaise': 1024}});
      expect((t.credit, t.amount, t.typeLabel, t.charged), (true, 10, 'Top up', 10.24));
    });
  });
}
