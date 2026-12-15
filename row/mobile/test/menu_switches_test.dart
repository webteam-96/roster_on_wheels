import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/features/menu_switches.dart';

/// Entries of an admin menu file that are hidden by default, by the last part of their path.
Set<String> _hiddenByDefault(String menu) {
  final nav = File('../admin/src/app/$menu-admin-dashboard/nav.ts').readAsStringSync();
  return {
    for (final line in nav.split('\n'))
      if (line.contains('defaultOff: true')) RegExp(r'to: `\$\{B\}/([^`]+)`').firstMatch(line)!.group(1)!,
  };
}

void main() {
  test('every entry the app follows is hidden by default in the web menu too', () {
    final club = _hiddenByDefault('club'), district = _hiddenByDefault('district');
    expect(club, isNotEmpty);
    expect(clubTileEntry.values.toSet().difference(club), isEmpty);
    expect(districtTileEntry.values.toSet().difference(district), isEmpty);
    for (final e in memberItemEntry.values) {
      expect(e.menu == 'club' ? club : district, contains(e.entry));
    }
  });

  test('a tile is hidden until the Super Admin shows its entry, and only in that menu', () {
    expect(isTileShown(const {}, '/clubs/3/surveys-admin'), isFalse);
    expect(isTileShown(const {}, '/clubs/3/club-monthly-report'), isTrue);
    expect(isTileShown(const {}, '/settings'), isTrue);
    final on = parseMenuSwitches([
      {'menu': 'club', 'path': '/club-admin-dashboard/surveys', 'visible': true},
      {'menu': 'club', 'path': '/club-admin-dashboard/accounts', 'visible': false},
    ]);
    expect(isTileShown(on, '/clubs/3/surveys-admin'), isTrue);
    expect(isTileShown(on, '/clubs/3/accounts-chart'), isFalse);
    expect(isTileShown(on, '/districts/7/surveys-admin'), isFalse);
  });
}
