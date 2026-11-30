import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

void main() {
  setUpAll(DateFormatter.init);

  test('a stored UTC time shows in device time, in the device locale', () {
    final utc = DateTime.utc(2026, 10, 23, 18, 30);
    final local = utc.toLocal();
    expect(DateFormatter.toDisplayWithTime(utc),
        '${DateFormat('d MMM y', 'en_US').format(local)}, ${DateFormat.jm('en_US').format(local)}');
    expect(DateFormatter.toDisplay(DateTime(2026, 10, 23)), '23 Oct 2026'); // the test device is en_US; day-month-year (F18)
    expect(DateFormatter.toTimeDisplay('18:05'), '6:05 PM'); // CLDR puts a narrow space before AM/PM
  });

  group('event times (spec 3.3)', () {
    const ny = 'America/New_York';
    test('wall-clock is the event zone; same-zone viewer sees it once', () {
      DateFormatter.eventDateTime('2026-10-30T19:00:00', ny, locale: 'en_US'); // loads the zone data
      final v = tz.getLocation(ny);
      expect(DateFormatter.eventDateTime('2026-10-30T19:00:00', ny, viewer: v, locale: 'en_US'),
          '30 Oct 2026, 7:00 PM EDT');
    });
    test('another zone adds the viewer time, with the date when it differs', () {
      final tokyo = tz.getLocation('Asia/Tokyo');
      expect(DateFormatter.eventDateTime('2026-10-30T19:00:00', ny, viewer: tokyo, locale: 'en_US'),
          '30 Oct 2026, 7:00 PM EDT (31 Oct 2026, 8:00 AM your time)');
      final london = tz.getLocation('Europe/London');
      expect(DateFormatter.eventDateTime('2026-10-30T19:00:00', ny, viewer: london, locale: 'en_US'),
          '30 Oct 2026, 7:00 PM EDT (11:00 PM your time)');
    });
    test('a UTC instant and winter time', () {
      final v = tz.getLocation(ny);
      expect(DateFormatter.eventDateTime('2026-10-30T23:00:00Z', ny, viewer: v, locale: 'en_US'),
          '30 Oct 2026, 7:00 PM EDT');
      expect(DateFormatter.eventDateTime('2026-12-01T19:00:00', ny, viewer: v, locale: 'en_US'),
          '1 Dec 2026, 7:00 PM EST');
    });
    test('empty and unknown zone', () {
      expect(DateFormatter.eventDateTime(null, ny), '-');
      expect(DateFormatter.eventDateTime('2026-10-30T19:00:00', 'Not/AZone'),
          DateFormatter.toDisplayWithTime(DateTime(2026, 10, 30, 19)));
    });
  });

  test('API dates stay ISO and zero dates stay empty', () {
    expect(DateFormatter.toApiFormat(DateTime(2026, 1, 5)), '2026-01-05');
    expect(DateFormatter.toDisplay(DateTime(1)), '-');
  });

  // QA F1: edit forms showed UTC hours and every save moved publish/expiry 5h30 earlier.
  group('edit forms round-trip API UTC times (F1)', () {
    setUpAll(tzdata.initializeTimeZones);
    for (final zoneId in ['Asia/Kolkata', 'America/Bogota']) { // UTC+5:30 and UTC-5, no DST
      test('$zoneId: API value -> picker wall-clock -> API value is unchanged, save after save', () {
        final zone = tz.getLocation(zoneId);
        var api = '2026-11-30T11:08:00.000Z';
        for (var save = 0; save < 3; save++) {
          final shown = DateFormatter.fromApiString(api, zone: zone)!;
          // What the date and time pickers hold: plain wall-clock fields.
          final picked = DateTime(shown.year, shown.month, shown.day, shown.hour, shown.minute);
          api = DateFormatter.toApiDateTime(picked, zone: zone);
          expect(api, '2026-11-30T11:08:00.000Z');
        }
      });
    }
    test('the picker shows the viewer wall-clock, not UTC hours', () {
      final ist = DateFormatter.fromApiString('2026-11-30T11:08:00Z', zone: tz.getLocation('Asia/Kolkata'))!;
      expect([ist.hour, ist.minute], [16, 38]);
      final bogota = DateFormatter.fromApiString('2026-11-30T11:08:00Z', zone: tz.getLocation('America/Bogota'))!;
      expect([bogota.hour, bogota.minute], [6, 8]);
    });
    test('a picked wall-clock is sent as the UTC instant', () {
      expect(DateFormatter.toApiDateTime(DateTime(2026, 11, 30, 16, 38), zone: tz.getLocation('Asia/Kolkata')),
          '2026-11-30T11:08:00.000Z');
      expect(DateFormatter.toApiDateTime(DateTime(2026, 11, 30, 23, 30), zone: tz.getLocation('America/Bogota')),
          '2026-12-01T04:30:00.000Z');
    });
    test('zone-less values are wall-clock; zero dates are empty', () {
      final d = DateFormatter.fromApiString('2026-07-01T00:00:00', zone: tz.getLocation('Asia/Kolkata'))!;
      expect([d.year, d.month, d.day, d.hour], [2026, 7, 1, 0]);
      expect(DateFormatter.fromApiString('0001-01-01T00:00:00'), isNull);
      expect(DateFormatter.fromApiString('not a date'), isNull);
    });
  });
}
