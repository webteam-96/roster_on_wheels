/// Super Admin > Menus (admin `lib/menuSwitches.ts`, API `api/menu-switches`): a feature the Super Admin keeps off the
/// club or district menu on the web has no tile in the app either, and comes back with the same switch (owner
/// 2026-12-15). The API stores only the changes, so the entries hidden by default are listed here;
/// test/menu_switches_test.dart fails when they differ from the admin's menu files.
///
/// Screens that came with the RIZones app (attendance, goal setting, district set goals, anniversaries) are not listed:
/// RIZones is the standard for those, and the web opens them from other pages.
library;

/// Club tiles (`/clubs/{id}/{tile}`) and the club menu entry each belongs to.
const clubTileEntry = <String, String>{
  'targets': 'targets',
  'accounts': 'accounts',
  'accounts-chart': 'accounts',
  'accounts-vendors': 'accounts',
  'accounts-reports': 'accounts',
  'speakers': 'speakers',
  'meeting-duties': 'speakers',
  'speaker-bureau': 'speaker-bureau',
  'custom-reports': 'custom-reports',
  'ri-officers': 'ri-data',
  'ri-transfer-in': 'ri-data',
  'member-insights': 'member-insights',
  'profile-updates': 'profile-updates',
  'engagement': 'engagement',
  'service-hours-review': 'service-hours',
  'service-hours-report': 'service-hours',
  'service-contributions': 'service-hours',
  'chat-moderation': 'chat-moderation',
  'surveys-admin': 'surveys',
  'volunteer-sheets': 'volunteers',
  'member-lists': 'member-lists',
  'tags': 'member-lists',
  'profile-fields': 'member-lists',
  'contacts': 'contacts',
  'contact-groups': 'contacts',
  'contact-duplicates': 'contacts',
  'committees-admin': 'committees',
  'youth-admin': 'youth-programs',
  'participation-rules': 'participation-points',
  'participation-awards': 'participation-points',
};

/// District tiles (`/districts/{id}/{tile}`) and the district menu entry each belongs to.
const districtTileEntry = <String, String>{
  'targets': 'targets',
  'engagement': 'engagement',
  'engagement-settings': 'engagement',
  'job-board': 'job-board',
  'chat-moderation': 'chat-moderation',
  'surveys-admin': 'surveys',
  'contacts': 'contacts',
  'contact-groups': 'contacts',
  'contact-duplicates': 'contacts',
  'meeting-compliance': 'meeting-compliance',
  'escalation-alerts': 'escalation',
  'escalation-settings': 'escalation',
  'service-hours-report': 'service-hours',
  'rotary-sync': 'goal-setting-rotary',
  'speaker-bureau-admin': 'speaker-bureau',
  'youth-admin': 'youth-programs',
  'custom-reports': 'custom-reports',
};

/// The member's own drawer items: a member cannot use a feature whose officers have no screen for it.
/// Chat is not here: only its moderation page is a menu entry. Nor are committees: files and email of the district ones
/// are part of the District Committee page, which is always in the menu (owner 2026-12-16).
const memberItemEntry = <String, ({String menu, String entry})>{
  'volunteers': (menu: 'club', entry: 'volunteers'),
  'duties': (menu: 'club', entry: 'speakers'),
  'surveys': (menu: 'club', entry: 'surveys'),
  'youth_programs': (menu: 'club', entry: 'youth-programs'),
  'service_hours': (menu: 'club', entry: 'service-hours'),
  'participation_points': (menu: 'club', entry: 'participation-points'),
  'member_map': (menu: 'club', entry: 'member-map'),
  'business_directory': (menu: 'club', entry: 'business-directory'),
  'job_board': (menu: 'district', entry: 'job-board'),
};

/// The Super Admin's saved changes, `menu:/menu-admin-dashboard/entry` to shown or hidden.
Map<String, bool> parseMenuSwitches(List<dynamic> rows) => {
      for (final r in rows.cast<Map<String, dynamic>>()) '${r['menu']}:${r['path']}': r['visible'] == true,
    };

/// Every entry named in this file is hidden until a Super Admin shows it.
bool isMenuEntryShown(Map<String, bool> switches, String menu, String entry) =>
    switches['$menu:/$menu-admin-dashboard/$entry'] ?? false;

/// The tile of [route] (`/clubs/3/surveys-admin`): shown unless it belongs to an entry that is hidden.
bool isTileShown(Map<String, bool> switches, String route) {
  final m = RegExp(r'^/(clubs|districts)/[^/]+/([^/?]+)').firstMatch(route);
  if (m == null) return true;
  final club = m.group(1) == 'clubs';
  final entry = (club ? clubTileEntry : districtTileEntry)[m.group(2)];
  return entry == null || isMenuEntryShown(switches, club ? 'club' : 'district', entry);
}
