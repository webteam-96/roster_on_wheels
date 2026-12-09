import 'dart:ui' show PlatformDispatcher;

import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';
import '../i18n/live_translator.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

/// Dates for display in the device's locale and time zone (N12): the API sends stored UTC times with "Z", so a
/// time is shown in device time. API values ([toApiFormat]) stay ISO, whatever the locale.
/// shortcut: screens that build their own DateFormat('...') keep fixed English patterns; move them here when a
/// screen with one is reported in another language.
class DateFormatter {
  static final DateFormat _api = DateFormat('yyyy-MM-dd', 'en_US');

  /// Loads the date names of every locale intl ships; call once before runApp.
  static Future<void> init() => initializeDateFormatting();

  /// The locale dates are written in: the app's chosen language (QA 7 Dec: French screens showed "25 Nov 2026,
  /// 2:20 PM"); in English the device's English variant (its clock style), else US English.
  static String get _locale =>
      localeFor(LiveTranslator.instance.language, PlatformDispatcher.instance.locale.toLanguageTag());

  /// [_locale] for an app language code and a device language tag; a locale intl has no date names for is English.
  static String localeFor(String appLanguage, String deviceTag) {
    final wanted = appLanguage != 'en' ? appLanguage : (deviceTag.startsWith('en') ? deviceTag : 'en_US');
    return Intl.verifiedLocale(wanted, DateFormat.localeExists, onFailure: (_) => 'en_US')!;
  }

  /// MySQL "zero" dates now deserialize to `0001-01-01` on the backend (after
  /// the `ConvertZeroDateTime=true` connection-string change) instead of
  /// erroring. They are a "no value" sentinel, not a real date, so we treat any
  /// year <= 1 as empty everywhere — never render "01 Jan 0001".
  static bool isZeroDate(DateTime? date) => date == null || date.year <= 1;

  /// The app's one date style (QA F18): day, month, year ("12 Nov 2026"). English locales get it from a fixed
  /// pattern (en_US would say "Nov 12, 2026"); other languages use their own medium date, which already reads
  /// day-month-year (fr "12 nov. 2026") or their native order (ja, ko).
  static DateFormat _date(String locale) =>
      locale.startsWith('en') ? DateFormat('d MMM y', locale) : DateFormat.yMMMd(locale);

  /// Date and time in the app's style: "12 Nov 2026, 3:07 PM" (the time in the locale's own clock).
  static String _dateTime(DateTime d, String locale) => '${_date(locale).format(d)}, ${DateFormat.jm(locale).format(d)}';

  static String toDisplay(DateTime? date) {
    if (isZeroDate(date)) return '-';
    return _date(_locale).format(date!.toLocal());
  }

  static String toDisplayWithTime(DateTime? date) {
    if (isZeroDate(date)) return '-';
    return _dateTime(date!.toLocal(), _locale);
  }

  static bool _zonesLoaded = false;

  /// An event or meeting time from the API (build spec 3.3), shown in the event's zone (its district's IANA id,
  /// from /api/time-zone) with the zone's abbreviation, plus the device's own time when its zone differs at that
  /// moment. [raw] is the API string: with an offset ("Z") it is an instant; without one it is the event zone's
  /// wall-clock. No [zone] (not loaded yet) shows the value as the device-time display does. [viewer] is for tests.
  static String eventDateTime(String? raw, String? zone, {tz.Location? viewer, String? locale}) {
    if (raw == null || raw.isEmpty) return '-';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null || parsed.year <= 1) return '-';
    final at = _inZone(parsed, zone);
    if (at == null) return toDisplayWithTime(parsed);
    final l = locale ?? _locale;
    final shown = '${_dateTime(at, l)} ${at.timeZoneName}';
    // Not at.toLocal(): on a TZDateTime that is the timezone package's own default zone, which is UTC.
    final DateTime mine = viewer != null
        ? tz.TZDateTime.from(at, viewer)
        : DateTime.fromMillisecondsSinceEpoch(at.millisecondsSinceEpoch);
    if (mine.timeZoneOffset == at.timeZoneOffset) return shown;
    final sameDay = mine.year == at.year && mine.month == at.month && mine.day == at.day;
    final yours = sameDay ? DateFormat.jm(l).format(mine) : _dateTime(mine, l);
    return '$shown (${LiveTranslator.instance.lookup('{time} your time').replaceAll('{time}', yours)})';
  }

  /// [parsed] as a moment in [zone] (see [eventDateTime] for how [raw] values read); null without a known zone.
  static tz.TZDateTime? _inZone(DateTime parsed, String? zone) {
    if (zone == null || zone.isEmpty) return null;
    if (!_zonesLoaded) {
      tzdata.initializeTimeZones();
      _zonesLoaded = true;
    }
    final tz.Location loc;
    try {
      loc = tz.getLocation(zone);
    } catch (_) {
      return null;
    }
    return parsed.isUtc
        ? tz.TZDateTime.from(parsed, loc)
        : tz.TZDateTime(loc, parsed.year, parsed.month, parsed.day, parsed.hour, parsed.minute, parsed.second);
  }

  /// True once an event has started: the API gives no end time, so the start is the cut-off for registering.
  /// [raw] and [zone] as for [eventDateTime]; without a zone a wall-clock value is read as device time.
  static bool isPastEvent(String? raw, String? zone, {DateTime? now}) {
    final parsed = raw == null ? null : DateTime.tryParse(raw);
    if (parsed == null || parsed.year <= 1) return false;
    final DateTime at = _inZone(parsed, zone) ?? parsed;
    return at.isBefore(now ?? DateTime.now());
  }

  /// The events that have not started yet, for "upcoming" lists (QA N18: a past event was listed).
  static List<T> upcomingOnly<T>(Iterable<T> items, String? Function(T) raw, String? zone, {DateTime? now}) =>
      items.where((e) => !isPastEvent(raw(e), zone, now: now)).toList();

  /// Admin event lists (DA-08): events still to come first, soonest first, then past ones, latest first.
  /// Undated events count as upcoming and go last among them.
  static List<T> upcomingFirst<T>(Iterable<T> items, String? Function(T) raw, String? zone, {DateTime? now}) {
    DateTime? at(T e) {
      final p = DateTime.tryParse(raw(e) ?? '');
      return p == null || p.year <= 1 ? null : p;
    }

    final upcoming = <T>[], past = <T>[];
    for (final e in items) {
      (isPastEvent(raw(e), zone, now: now) ? past : upcoming).add(e);
    }
    upcoming.sort((a, b) {
      final x = at(a), y = at(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      return x.compareTo(y);
    });
    past.sort((a, b) => at(b)!.compareTo(at(a)!));
    return [...upcoming, ...past];
  }

  static String toApiFormat(DateTime? date) {
    if (isZeroDate(date)) return '';
    return _api.format(date!);
  }

  static String toTimeDisplay(String? timeStr) {
    if (timeStr == null || timeStr.isEmpty) return '-';
    try {
      final parts = timeStr.split(':');
      final hour = int.parse(parts[0]);
      final minute = int.parse(parts[1]);
      final dt = DateTime(2000, 1, 1, hour, minute);
      return DateFormat.jm(_locale).format(dt);
    } catch (_) {
      return timeStr;
    }
  }

  static String toMonthYear(DateTime? date) {
    if (isZeroDate(date)) return '-';
    return DateFormat.yMMM(_locale).format(date!.toLocal());
  }

  /// An API date-time as the viewer's wall-clock, for display and for prefilling date/time pickers (QA F1: a "…Z"
  /// value read without converting showed UTC hours in edit forms and drifted on every save). A zone-less value is
  /// already wall-clock (a date or midnight). [zone] stands in for the device zone in tests.
  static DateTime? fromApiString(String? dateStr, {tz.Location? zone}) {
    if (dateStr == null || dateStr.isEmpty) return null;
    final raw = DateTime.tryParse(dateStr);
    // A backend zero date (`0001-01-01…`) means "no value": null, so callers need not special-case it.
    if (raw == null || raw.year <= 1) return null;
    if (zone == null) return raw.toLocal();
    return raw.isUtc
        ? tz.TZDateTime.from(raw, zone)
        : tz.TZDateTime(zone, raw.year, raw.month, raw.day, raw.hour, raw.minute, raw.second);
  }

  /// A date and time the viewer picked (wall-clock in the device zone, or [zone] in tests) as the UTC instant the
  /// API stores ("2026-11-30T11:08:00.000Z"), so the server never guesses the sender's zone.
  static String toApiDateTime(DateTime wallClock, {tz.Location? zone}) {
    final utc = (zone == null
            ? DateTime(wallClock.year, wallClock.month, wallClock.day, wallClock.hour, wallClock.minute, wallClock.second)
            : tz.TZDateTime(zone, wallClock.year, wallClock.month, wallClock.day, wallClock.hour, wallClock.minute,
                wallClock.second))
        .toUtc();
    // The API writes any 00:00:00 back as a zone-less date, so a time landing exactly on UTC midnight
    // (7:00 PM US Eastern, 5:30 AM India) would return as "midnight, next day". One second later stays a time.
    final safe = utc.hour == 0 && utc.minute == 0 && utc.second == 0 && utc.millisecond == 0
        ? utc.add(const Duration(seconds: 1))
        : utc;
    return safe.toIso8601String();
  }

  static String relativeTime(DateTime? date) {
    if (isZeroDate(date)) return '-';
    final now = DateTime.now();
    final diff = now.difference(date!);
    if (diff.inDays > 365) return '${(diff.inDays / 365).floor()}y ago';
    if (diff.inDays > 30) return '${(diff.inDays / 30).floor()}mo ago';
    if (diff.inDays > 0) return '${diff.inDays}d ago';
    if (diff.inHours > 0) return '${diff.inHours}h ago';
    if (diff.inMinutes > 0) return '${diff.inMinutes}m ago';
    return 'Just now';
  }
}
