import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

// 7:00 PM in New York (November, UTC-5) is exactly 00:00 UTC; the API would read it back as a plain date.
void main() {
  setUpAll(tzdata.initializeTimeZones);

  test('a time on UTC midnight is sent one second later', () {
    final ny = tz.getLocation('America/New_York');
    expect(DateFormatter.toApiDateTime(DateTime(2026, 11, 30, 19, 0), zone: ny), '2026-12-01T00:00:01.000Z');
  });

  test('other times are sent unchanged', () {
    final ny = tz.getLocation('America/New_York');
    expect(DateFormatter.toApiDateTime(DateTime(2026, 11, 30, 19, 30), zone: ny), '2026-12-01T00:30:00.000Z');
  });
}
