import 'package:flutter/material.dart' hide Text;
import '../../../core/utils/file_download_utils.dart';
import '../../widgets/common/custom_app_bar.dart';
import 'admin_form.dart';
import 'admin_lists.dart';
import 'review_queue_screen.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

// Managers' pages from the web admin that the app lacked (web-to-app parity, round 5). Built on the same
// ReviewQueueScreen / AdminSettingsScreen / admin form blocks as admin_lists.dart.

String _scope(bool isDistrict) => isDistrict ? 'districts' : 'clubs';

String _join(Iterable<Object?> parts) => parts.whereType<Object>().map((p) => '$p').where((s) => s.isNotEmpty).join(', ');

// ── Contacts: duplicates and merge (api/{scope}/{id}/contacts/duplicates, merge) ──

/// The merge body for one duplicate group: [survivorId] stays, every other contact of [contacts] is folded into it.
Map<String, dynamic> contactMergeBody(List<Map<String, dynamic>> contacts, Object? survivorId) => {
      'survivorId': survivorId,
      'mergeIds': [for (final c in contacts) if (c['id'] != survivorId) c['id']],
    };

Widget contactDuplicatesScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/contacts';
  return ReviewQueueScreen(
    title: 'Duplicate contacts',
    filters: const [('All', '')],
    listUrl: (_) => '$base/duplicates',
    itemTitle: (g) => _contacts(g).map((c) => c['name'] ?? '').join(' / '),
    itemLines: (g) => [
      'Why: ${((g['reasons'] as List?) ?? const []).join(', ')}',
      for (final c in _contacts(g)) '${c['name'] ?? ''}: ${_join([c['email'], c['mobile'], c['organisation']])}',
    ],
    actions: (g, _) {
      final contacts = _contacts(g);
      return [
        QueueAction('Merge', '$base/merge',
            danger: true,
            confirm: true,
            initial: {'survivorId': contacts.isEmpty ? null : contacts.first['id']},
            form: [
              FormFieldSpec('survivorId', 'Contact to keep (the others are merged into it)',
                  kind: FieldKind.choice,
                  required: true,
                  options: [for (final c in contacts) ('${c['name'] ?? ''} ${c['email'] ?? ''}'.trim(), c['id'])]),
            ],
            shape: (o) => contactMergeBody(contacts, o['survivorId'])),
      ];
    },
    emptyText: 'No duplicate contacts found.',
  );
}

List<Map<String, dynamic>> _contacts(Map<String, dynamic> g) => ((g['contacts'] as List?) ?? const []).cast<Map<String, dynamic>>();

/// Turns an upcoming event into a mass email draft to one contact group (api/{scope}/{id}/contacts/invite-event).
/// The draft is reviewed and sent from Mass Email.
QueueAction inviteGroupToEventAction({required bool isDistrict, required int id, required Map<String, dynamic> group}) {
  final scope = '/api/${_scope(isDistrict)}/$id';
  return QueueAction('Invite to event', '$scope/contacts/invite-event', keep: {
    'contactGroupIds': [group['id']],
  }, form: [
    FormFieldSpec('eventId', 'Event', kind: FieldKind.choice, required: true, optionsUrl: '$scope/upcoming-events?page=1&pageSize=100'),
    const FormFieldSpec('fromName', 'From name (optional)'),
  ]);
}

// ── RI data: transfer in (api/clubs/{id}/ri-tools/transfer-in) ──

Widget riTransferInScreen(int clubId) {
  final base = '/api/clubs/$clubId/ri-tools/transfer-in';
  return ReviewQueueScreen(
    title: 'Transfer in from RI',
    filters: const [('In RI, not in the club', '')],
    listUrl: (_) => base,
    rows: (d, _) => d is Map ? (d['missing'] as List? ?? const []) : const [],
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => [
      _join([r['memberType'], r['email']]),
      'RI id ${r['rotaryMemberId'] ?? ''}',
    ],
    actions: (r, _) => [
      QueueAction('Bring into club', base, keep: {'rotaryMemberId': r['rotaryMemberId']}, initial: const {'mode': 'add'}, form: [
        const FormFieldSpec('mode', 'How', kind: FieldKind.choice, required: true, options: [
          ('The ROW member with this RI id joins the club', 'add'),
          ('Create a new ROW member from the RI record', 'create'),
          ('Give this RI id to a club member who has none', 'link'),
        ]),
        FormFieldSpec('memberId', 'Club member (only for giving the RI id)',
            kind: FieldKind.choice, options: const [('None', null)], optionsUrl: '/api/clubs/$clubId/members?page=1&pageSize=500'),
      ]),
    ],
    emptyText: 'Everyone in the RI list is in the club.',
  );
}

// ── Subscription status (api/subscriptions/{club|district}/{id}) ──

String _term(Map<String, dynamic>? s) =>
    s == null ? '' : _join([s['state'], if (s['termEnd'] != null) 'until ${queueWhen(s['termEnd'])}']);

/// The plan the club or district is on. Buying a plan is a card payment and waits for the payment go-live.
Widget subscriptionScreen({required bool isDistrict, required int id}) => ReviewQueueScreen(
      title: 'Subscription',
      filters: const [('Status', '')],
      listUrl: (_) => '/api/subscriptions/${isDistrict ? 'district' : 'club'}/$id',
      rows: (d, _) {
        if (d is! Map<String, dynamic>) return const [];
        final enforced = d['enforced'] == true ? 'Access is locked when it runs out' : 'Not enforced yet';
        if (isDistrict) {
          return [
            {'_t': 'District ${d['districtNumber'] ?? ''}', '_l': [_term(d), enforced, 'Grace days: ${d['graceDays'] ?? 0}']},
            for (final c in ((d['flaggedClubs'] as List?) ?? const []).cast<Map<String, dynamic>>())
              {'_t': c['clubName'] ?? '', '_l': [_join([c['reason'], if (c['syncedAt'] != null) 'checked ${queueWhen(c['syncedAt'])}'])]},
          ];
        }
        return [
          {'_t': (d['clubName'] ?? '') as String, '_l': ['Level: ${d['level'] ?? ''}', enforced, 'Grace days: ${d['graceDays'] ?? 0}']},
          {'_t': 'Club plan', '_l': [_term(d['clubSubscription'] as Map<String, dynamic>?)]},
          {'_t': 'District plan', '_l': [_term(d['districtSubscription'] as Map<String, dynamic>?)]},
        ];
      },
      itemTitle: (r) => '${r['_t']}',
      itemLines: (r) => (r['_l'] as List).cast<String>(),
      actions: (_, __) => const [],
      emptyText: 'No subscription.',
    );

// ── Club accounts: chart, vendors, reports (api/clubs/{id}/accounts/...) ──

const _accountTypes = [('Asset', 'asset'), ('Liability', 'liability'), ('Income', 'income'), ('Expense', 'expense'), ('Equity', 'equity')];

Widget chartOfAccountsScreen(int clubId) {
  final base = '/api/clubs/$clubId/accounts';
  const form = [
    FormFieldSpec('code', 'Code', required: true),
    FormFieldSpec('name', 'Name', required: true),
    FormFieldSpec('type', 'Type', kind: FieldKind.choice, required: true, options: _accountTypes),
    FormFieldSpec('isBank', 'Bank account', kind: FieldKind.toggle),
    FormFieldSpec('bankName', 'Bank name'),
    FormFieldSpec('accountLast4', 'Last 4 digits'),
    FormFieldSpec('isActive', 'Active', kind: FieldKind.toggle),
  ];
  return ReviewQueueScreen(
    title: 'Chart of accounts',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => '${r['code'] ?? ''} ${r['name'] ?? ''}',
    itemLines: (r) => [_join([r['type'], 'balance ${r['balance'] ?? 0}', if (r['isActive'] == false) 'inactive'])],
    actions: (r, _) => [QueueAction('Edit', '$base/chart/${r['id']}', put: true, form: form, initial: r)],
    create: QueueAction('New account', '$base/chart', form: form, initial: const {'type': 'expense', 'isActive': true}),
    emptyText: 'No accounts.',
  );
}

Widget vendorsScreen(int clubId) {
  final base = '/api/clubs/$clubId/accounts/vendors';
  const form = [
    FormFieldSpec('name', 'Name', required: true),
    FormFieldSpec('email', 'Email'),
    FormFieldSpec('phone', 'Phone'),
    FormFieldSpec('address', 'Address', kind: FieldKind.multiline),
    FormFieldSpec('notes', 'Notes', kind: FieldKind.multiline),
    FormFieldSpec('isActive', 'Active', kind: FieldKind.toggle),
  ];
  return ReviewQueueScreen(
    title: 'Vendors',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => [_join([r['email'], r['phone']]), 'Paid this year: ${r['paidThisYear'] ?? 0}${r['isActive'] == false ? ', inactive' : ''}'],
    actions: (r, _) => [QueueAction('Edit', '$base/${r['id']}', put: true, form: form, initial: r)],
    create: QueueAction('New vendor', base, form: form, initial: const {'isActive': true}),
    emptyText: 'No vendors yet.',
  );
}

/// Report lines out of one accounts report object: every list in it, each line as a name and an amount.
List<Map<String, dynamic>> accountsReportRows(Object? d) {
  if (d is! Map) return const [];
  final out = <Map<String, dynamic>>[];
  d.forEach((k, v) {
    if (v is List) {
      for (final l in v.whereType<Map>()) {
        out.add({'_t': '${l['code'] ?? ''} ${l['name'] ?? l['accountName'] ?? l['memberName'] ?? ''}'.trim(), '_l': ['${reportKeyLabel(k)}: ${l['amount'] ?? l['balance'] ?? l['actual'] ?? l['total'] ?? 0}${l['budget'] != null ? ' of budget ${l['budget']}' : ''}']});
      }
    } else if (v is num) {
      out.add({'_t': reportKeyLabel(k), '_l': ['$v']});
    } else if (v is Map && k != 'year') {
      out.addAll(accountsReportRows(v)); // the budget report nests its lines under `report`
    }
  });
  return out;
}

/// An API field name as a label: "totalIncome" reads "Total income".
String reportKeyLabel(Object? key) {
  final words = '$key'.replaceAllMapped(RegExp('(?<=[a-z0-9])([A-Z])'), (m) => ' ${m[1]!.toLowerCase()}');
  return words.isEmpty ? words : words[0].toUpperCase() + words.substring(1);
}

/// The query for one accounts report in the Rotary year [label] ("2026-27": 1 July 2026 to 30 June 2027).
String accountsReportQuery(String report, String yearId, String label) {
  final start = int.tryParse(label.split('-').first) ?? DateTime.now().year;
  return switch (report) {
    'profit-loss' => 'from=$start-07-01&to=${start + 1}-06-30',
    'budget' => 'yearId=$yearId',
    _ => '',
  };
}

Widget accountsReportsScreen(int clubId) {
  final base = '/api/clubs/$clubId/accounts';
  return YearsGate(
    title: 'Accounts reports',
    child: (years) {
      final (label, yearId) = years.first;
      return ReviewQueueScreen(
        title: 'Accounts reports $label',
        filters: const [('Income and expenses', 'profit-loss'), ('Balance sheet', 'balance-sheet'), ('Budget', 'budget'), ('Money owed', 'aged')],
        listUrl: (f) => '$base/reports/$f?${accountsReportQuery(f, yearId, label)}',
        rows: (d, _) => accountsReportRows(d),
        itemTitle: (r) => '${r['_t']}',
        itemLines: (r) => (r['_l'] as List).cast<String>(),
        actions: (_, __) => const [],
        exportUrl: (f) => '$base/export/$f?format=xlsx&${accountsReportQuery(f, yearId, label)}',
        exportName: 'accounts.xlsx',
        emptyText: 'Nothing in this report yet.',
      );
    },
  );
}

// ── District CMR email settings (api/districts/{id}/cmr-email-settings?yearId=) ──

Widget cmrEmailSettingsScreen(int districtId) => YearsGate(
      title: 'Monthly report emails',
      child: (years) => AdminSettingsScreen(
        title: 'Monthly report emails',
        url: '/api/districts/$districtId/cmr-email-settings?yearId=${years.first.$2}',
        notes: (_) => ['Who gets a copy when a club sends its monthly report, ${years.first.$1}.'],
        fields: const [
          FormFieldSpec('sendToDistrictGovernor', 'Send to the District Governor', kind: FieldKind.toggle),
          FormFieldSpec('ccEmails', 'Copy to (emails, comma separated)'),
        ],
      ),
    );

// ── District admins (api/districts/{id}/members, assign-admin, admin-years, remove-admin) ──

/// The district's members once each (the API lists a member once per club).
List<dynamic> uniqueMembers(Object? d) {
  final seen = <Object?>{};
  return [for (final m in queueRows(d).whereType<Map>()) if (seen.add(m['id'])) m];
}

Widget districtAdminsScreen(int districtId) {
  final years = [
    const FormFieldSpec('allYears', 'Every Rotary year', kind: FieldKind.toggle),
    const FormFieldSpec('yearIds', 'Or only these years', kind: FieldKind.multiChoice, optionsUrl: '/api/rotary-years'),
  ];
  return ReviewQueueScreen(
    title: 'District admins',
    filters: const [('Admins', 'admins'), ('All members', 'all')],
    listUrl: (_) => '/api/districts/$districtId/members?page=1&pageSize=1000',
    rows: (d, f) => uniqueMembers(d).where((m) => f == 'all' || m['hasDistrictAdminRole'] == true).toList(),
    itemTitle: (r) => (r['memberName'] ?? '') as String,
    itemLines: (r) => [_join([r['clubName'], r['emailId']]), ((r['roleNames'] ?? '') as String).split(',').map((s) => s.trim()).join(', ')],
    actions: (r, _) => r['isSuperAdmin'] == true
        ? const []
        : r['hasDistrictAdminRole'] == true
            ? [
                QueueAction('Admin years', '/api/districts/$districtId/members/${r['id']}/admin-years', form: years),
                QueueAction('Remove admin', '/api/districts/$districtId/members/${r['id']}/remove-admin', danger: true, confirm: true),
              ]
            : [
                QueueAction('Make district admin', '/api/district-admin/districts/$districtId/members/${r['id']}/assign-admin',
                    form: years, initial: const {'allYears': true}),
              ],
    emptyText: 'No members.',
  );
}

// ── Downloads (Excel reports the API builds) ──

/// A list of server-built files, each opened with one tap.
class ReportDownloadsScreen extends StatelessWidget {
  const ReportDownloadsScreen({super.key, required this.title, required this.items});
  final String title;
  /// Title, description, API path, file name.
  final List<(String, String, String, String)> items;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: CustomAppBar(title: title),
        body: ListView.separated(
          padding: const EdgeInsets.all(12),
          itemCount: items.length,
          separatorBuilder: (_, __) => const Divider(height: 1),
          itemBuilder: (_, i) {
            final it = items[i];
            return ListTile(
              title: Text(it.$1),
              subtitle: Text(it.$2),
              trailing: const Icon(Icons.download_outlined),
              onTap: () => downloadAndOpenServerFile(context, filePath: it.$3, fileName: it.$4),
            );
          },
        ),
      );
}

Widget districtGoalReportsScreen(int districtId) => ReportDownloadsScreen(title: 'Goal reports', items: [
      ('District set goals', 'Every club\'s goals and progress against the district\'s goals, this year',
          '/api/goal-flow/district-set-goals/district/$districtId/report', 'district-set-goals.xlsx'),
      ('Rotary.org goals, all clubs', 'Goals and achievements read from Rotary.org for every club',
          '/api/goal-setting-rotary/report/clubs-all?districtId=$districtId', 'rotary-goals-clubs.xlsx'),
      ('RCC goals, all clubs', 'The Rotary Club Central goals only',
          '/api/goal-setting-rotary/report/clubs-all?districtId=$districtId&rccOnly=true', 'rcc-goals-clubs.xlsx'),
      ('Rotary.org goals, district', 'The district\'s totals',
          '/api/goal-setting-rotary/report/districts?districtIds=$districtId', 'rotary-goals-district.xlsx'),
      ('Goal oversight', 'Every club\'s goals by category, for the district\'s oversight',
          '/api/goal-setting/goals-excel/clubs-all/oversight?districtId=$districtId', 'goal-oversight.xlsx'),
    ]);

Widget clubGoalReportsScreen(int clubId) => ReportDownloadsScreen(title: 'Goal reports', items: [
      ('Rotary.org goals', 'The club\'s goals and achievements read from Rotary.org',
          '/api/goal-setting-rotary/report/clubs/$clubId', 'rotary-goals.xlsx'),
      ('RCC goals', 'The Rotary Club Central goals only', '/api/goal-setting-rotary/report/clubs/$clubId?rccOnly=true', 'rcc-goals.xlsx'),
      ('District set goals', 'The club\'s answers to the goals the district set',
          '/api/goal-flow/district-set-goals/club/$clubId/report', 'district-set-goals.xlsx'),
    ]);

// ── Rotary.org goals sync (api/goal-setting-rotary/sync/...) ──

Object? _k(Map? m, String key) => m == null ? null : m[key] ?? m[key[0].toUpperCase() + key.substring(1)];

/// A district's sync, or one club's own sync with that officer's own My Rotary login ([clubId] > 0). The server decides
/// who may: canSync is true for the club's admin, current president and secretary.
Widget rotarySyncScreen({int districtId = 0, int clubId = 0}) {
  final scope = {'districtId': districtId, 'clubId': clubId};
  const base = '/api/goal-setting-rotary/sync';
  return ReviewQueueScreen(
    title: 'Rotary.org sync',
    filters: const [('Status', '')],
    listUrl: (_) => '$base/status?districtId=$districtId&clubId=$clubId',
    rows: (d, _) => d is Map ? [d] : const [],
    itemTitle: (s) => s['asOn'] == null ? 'Not synced yet' : 'Data as on ${queueWhen(s['asOn'])}',
    itemLines: (s) {
      final cur = s['current'] as Map?;
      final last = s['last'] as Map?;
      final login = s['savedLogin'] as Map?;
      return [
        if (cur != null) 'Running: ${cur['status']}, ${cur['clubsDone'] ?? 0} of ${cur['clubsTotal'] ?? 0} clubs',
        if (last != null) 'Last: ${_k(last, 'status')} ${queueWhen(_k(last, 'finishedAt'))} ${_k(last, 'error') ?? ''}'.trim(),
        if (login != null) 'Saved login: ${login['email']} (${login['status']})${login['statusMessage'] == null ? '' : ', ${login['statusMessage']}'}',
        if (s['districtAuto'] == true) 'The district\'s weekly sync already covers this club.',
        if (s['nextSyncAt'] != null) 'Next automatic sync: ${queueWhen(s['nextSyncAt'])}',
      ];
    },
    actions: (s, _) => [
      if (s['canSync'] == true && s['current'] == null)
        QueueAction('Start sync', '$base/start', keep: {...scope, 'yearId': 0}, form: const [
          FormFieldSpec('email', 'Rotary.org email (empty: the saved login)'),
          FormFieldSpec('password', 'Rotary.org password (empty: the saved login)', obscure: true),
          FormFieldSpec('savePassword', 'Save this login', kind: FieldKind.toggle),
          FormFieldSpec('allowNightly', 'Sync automatically', kind: FieldKind.toggle),
        ]),
      if ((s['current'] as Map?)?['canCancel'] == true)
        QueueAction('Cancel sync', '$base/cancel', body: scope, danger: true, confirm: true),
      if (s['canSync'] == true && s['savedLogin'] != null) ...[
        (s['savedLogin'] as Map)['allowNightly'] == true
            ? QueueAction('Stop automatic sync', '$base/nightly', body: {...scope, 'allowNightly': false}, confirm: true)
            : QueueAction('Sync automatically', '$base/nightly', body: {...scope, 'allowNightly': true}),
        QueueAction('Remove saved login', '$base/remove-login', body: scope, danger: true, confirm: true),
      ],
    ],
    emptyText: 'Not available.',
  );
}

// ── Youth programs (api/youth/{clubs|districts}/{id}/...) ──

const _youthStatuses = [
  ('Applied', 'applied'),
  ('Approved', 'approved'),
  ('Declined', 'declined'),
  ('Attended', 'attended'),
  ('Completed', 'completed'),
  ('Withdrawn', 'withdrawn'),
];

Widget youthAdminScreen({required bool isDistrict, required int id}) {
  final base = '/api/youth/${_scope(isDistrict)}/$id';
  String day(Object? v) => v == null ? 'not set' : queueWhen(v).split(' ').first;
  return ReviewQueueScreen(
    title: 'Youth programs',
    filters: const [('Officers', 'officers'), ('Participants', 'participants'), ('Clearances', 'clearances')],
    listUrl: (f) => '$base/$f',
    itemTitle: (r) => (r['memberName'] ?? r['fullName'] ?? '') as String,
    itemLines: (r) => [
      if (r['program'] != null) _join([(r['program'] as String).toUpperCase(), r['yearLabel'], r['sponsorClubName'], r['status']]),
      if (r['contactEmail'] != null) '${r['contactEmail']}',
      if (r.containsKey('state'))
        '${r['state']}: training ${day(r['trainingDate'])}, check ${day(r['checkDate'])}, expires ${day(r['expiryDate'])}',
      if (r['clubName'] != null && r['program'] == null) '${r['clubName']}',
    ],
    actions: (r, f) => switch (f) {
      'officers' => [QueueAction('Remove', '$base/officers/${r['memberId']}', delete: true, danger: true)],
      'participants' => [
          QueueAction('Status', '$base/participants/${r['id']}/status', put: true, initial: r, form: const [
            FormFieldSpec('status', 'Status', kind: FieldKind.choice, required: true, options: _youthStatuses),
          ]),
        ],
      _ => [
          QueueAction('Edit dates', '$base/clearances/${r['memberId']}', put: true, initial: r, form: const [
            FormFieldSpec('trainingDate', 'Youth protection training', kind: FieldKind.date),
            FormFieldSpec('checkDate', 'Background check', kind: FieldKind.date),
            FormFieldSpec('expiryDate', 'Clearance expires', kind: FieldKind.date),
          ]),
        ],
    },
    create: QueueAction('Add officer', '$base/officers', form: [
      FormFieldSpec('memberId', 'Member', kind: FieldKind.choice, required: true, optionsUrl: '$base/members'),
    ]),
    emptyText: 'Nothing here.',
  );
}

// ── Participation points rules and awards (api/clubs/{id}/participation-points/...) ──

Widget participationRulesScreen(int clubId) => AdminSettingsScreen(
      title: 'Participation points rules',
      url: '/api/clubs/$clubId/participation-points/rules',
      fields: const [
        FormFieldSpec('meetingPoints', 'Points per meeting attended', kind: FieldKind.number, required: true),
        FormFieldSpec('dutyPoints', 'Points per meeting duty', kind: FieldKind.number, required: true),
        FormFieldSpec('volunteerPoints', 'Points per volunteer slot', kind: FieldKind.number, required: true),
        FormFieldSpec('serviceHourPoints', 'Points per service hour', kind: FieldKind.number, required: true),
      ],
      shape: (o) => {for (final e in o.entries) e.key: int.tryParse('${e.value}') ?? 0},
    );

Widget participationAwardsScreen(int clubId) {
  final base = '/api/clubs/$clubId/participation-points/awards';
  return YearsGate(
    title: 'Points awards',
    child: (years) => ReviewQueueScreen(
      title: 'Points awards',
      filters: years,
      listUrl: (y) => '$base?yearId=$y',
      itemTitle: (r) => '${r['memberName'] ?? ''}: ${r['points'] ?? 0} points',
      itemLines: (r) => [_join([r['reason'], queueWhen(r['awardDate']).split(' ').first])],
      actions: (r, _) => [QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true)],
      create: QueueAction('Award points', base, keep: {'yearId': int.parse(years.first.$2)}, form: [
        FormFieldSpec('memberId', 'Member', kind: FieldKind.choice, required: true, optionsUrl: '/api/clubs/$clubId/members?page=1&pageSize=500'),
        const FormFieldSpec('points', 'Points', kind: FieldKind.number, required: true),
        const FormFieldSpec('reason', 'Reason', required: true),
        const FormFieldSpec('awardDate', 'Date', kind: FieldKind.date),
      ], shape: (o) => {...o, 'points': int.tryParse('${o['points']}') ?? 0}),
      emptyText: 'No points awarded this year.',
    ),
  );
}

// ── District speaker bureau management (api/districts/{id}/speaker-bureau) ──

Widget districtSpeakerBureauScreen(int districtId) {
  final base = '/api/districts/$districtId/speaker-bureau';
  const form = [
    FormFieldSpec('name', 'Name', required: true),
    FormFieldSpec('topics', 'Topics', required: true),
    FormFieldSpec('languages', 'Languages', required: true),
    FormFieldSpec('bio', 'About', kind: FieldKind.multiline),
    FormFieldSpec('email', 'Email'),
    FormFieldSpec('phone', 'Phone'),
    FormFieldSpec('city', 'City'),
    FormFieldSpec('availableOnline', 'Talks online', kind: FieldKind.toggle),
    FormFieldSpec('availableInPerson', 'Talks in person', kind: FieldKind.toggle),
  ];
  return ReviewQueueScreen(
    title: 'Speaker bureau',
    filters: const [('Waiting', 'pending'), ('Listed', 'approved'), ('Rejected', 'rejected')],
    listUrl: (f) => '$base?status=$f',
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => [
      _join([r['topics'], r['languages'], r['city']]),
      if (r['proposedByClubName'] != null) 'Proposed by ${r['proposedByClubName']}',
      if (r['averageRating'] != null) 'Rating ${(r['averageRating'] as num).toStringAsFixed(1)}',
    ],
    actions: (r, f) => [
      if (f != 'approved') QueueAction('List', '$base/${r['id']}/status', body: const {'status': 'approved'}),
      if (f != 'rejected') QueueAction('Reject', '$base/${r['id']}/status', body: const {'status': 'rejected'}, danger: true),
      QueueAction('Edit', '$base/${r['id']}', put: true, form: form, initial: r),
      QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('Add speaker', base, form: form, initial: const {'availableOnline': true, 'availableInPerson': true}),
    emptyText: 'No speakers here.',
  );
}

// ── Email settings (api/{scope}/{id}/comms/...) ──

Widget commsSettingsScreen({required bool isDistrict, required int id}) => AdminSettingsScreen(
      title: 'Email settings',
      url: '/api/${_scope(isDistrict)}/$id/comms/settings',
      fields: const [
        FormFieldSpec('senderFromName', 'From name'),
        FormFieldSpec('senderFromEmail', 'From email (a verified domain)'),
        FormFieldSpec('senderReplyTo', 'Reply-to email'),
        FormFieldSpec('defaultLanguage', 'Email language', kind: FieldKind.choice, options: [
          ('Same as each member', null),
          ('English', 'en'),
          ('French', 'fr'),
          ('German', 'de'),
          ('Italian', 'it'),
          ('Japanese', 'ja'),
          ('Korean', 'ko'),
          ('Portuguese', 'pt'),
          ('Spanish', 'es'),
        ]),
        FormFieldSpec('governorNoteEnabled', 'Add the Governor note', kind: FieldKind.toggle),
        FormFieldSpec('governorMessage', 'Governor note', kind: FieldKind.multiline),
        FormFieldSpec('foundationGivingUrl', 'Foundation giving link'),
      ],
    );

Widget commsDeliveryScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/comms';
  return ReviewQueueScreen(
    title: 'Email delivery',
    filters: const [('Usage', 'usage'), ('Sender domains', 'domains'), ('Blocked addresses', 'suppressions'), ('Opt-outs', 'opt-outs')],
    listUrl: (f) => '$base/$f',
    rows: (d, f) => f == 'usage' && d is Map
        ? [
            {'_usage': true, ...d},
            ...((d['campaigns'] as List?) ?? const []),
          ]
        : queueRows(d),
    itemTitle: (r) => r['_usage'] == true
        ? 'Month ${r['month'] ?? ''}: ${r['used'] ?? 0} sent'
        : (r['subject'] ?? r['domain'] ?? r['email'] ?? r['memberName'] ?? '') as String,
    itemLines: (r) => [
      if (r['_usage'] == true) 'Allowance ${r['allowance'] ?? 'no limit'}, left ${r['remaining'] ?? 'no limit'}',
      if (r['sent'] != null)
        '${queueWhen(r['sentDate'])}: sent ${r['sent']}, delivered ${r['delivered']}, opened ${r['opened']}, bounced ${r['bounced']}',
      if (r['domain'] != null)
        'Owner ${r['ownershipOk'] == true ? 'OK' : 'not verified'}, SPF ${r['spfOk'] == true ? 'OK' : 'missing'}, '
            'DKIM ${r['dkimOk'] == true ? 'OK' : 'missing'}, DMARC ${r['dmarcOk'] == true ? 'OK' : 'missing'}',
      for (final rec in ((r['records'] as List?) ?? const []).whereType<Map>()) _join([rec['type'], rec['host'] ?? rec['name'], rec['value']]),
      if (r['reason'] != null) _join([r['reason'], queueWhen(r['createdDate'])]),
      if (r['channel'] != null) _join([r['channel'], r['source'], queueWhen(r['changedAtUtc'])]),
    ],
    actions: (r, f) => switch (f) {
      'domains' => [
          QueueAction('Check DNS', '$base/domains/${r['id']}/verify'),
          QueueAction('Delete', '$base/domains/${r['id']}', delete: true, danger: true),
        ],
      'suppressions' => [QueueAction('Unblock', '$base/suppressions/${r['id']}', delete: true, danger: true)],
      _ => const <QueueAction>[],
    },
    create: QueueAction('Add sender domain', '$base/domains', form: const [
      FormFieldSpec('domain', 'Domain (example.org)', required: true),
      FormFieldSpec('dkimSelector', 'DKIM selector (optional)'),
    ]),
    emptyText: 'Nothing here.',
  );
}

// ── Donation campaigns (api/{scope}/{id}/donation-campaigns) ──

Widget donationCampaignsScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/donation-campaigns';
  const form = [
    FormFieldSpec('title', 'Title', required: true),
    FormFieldSpec('description', 'Description', kind: FieldKind.multiline),
    FormFieldSpec('goalAmount', 'Goal amount', kind: FieldKind.number, required: true),
    FormFieldSpec('tiers', 'Suggested amounts (one per line)', kind: FieldKind.lines),
    FormFieldSpec('allowCustom', 'Donors may type their own amount', kind: FieldKind.toggle),
    FormFieldSpec('minAmount', 'Smallest amount', kind: FieldKind.number, required: true),
    FormFieldSpec('startDate', 'Starts', kind: FieldKind.date),
    FormFieldSpec('endDate', 'Ends', kind: FieldKind.date),
    FormFieldSpec('isActive', 'Active', kind: FieldKind.toggle),
  ];
  Map<String, dynamic> shape(Map<String, dynamic> o) => {
        ...o,
        'goalAmount': num.tryParse('${o['goalAmount']}') ?? 0,
        'minAmount': num.tryParse('${o['minAmount'] ?? ''}') ?? 0,
        'tiers': [for (final t in (o['tiers'] as List? ?? const [])) num.tryParse('$t')].whereType<num>().toList(),
      };
  return ReviewQueueScreen(
    title: 'Donation campaigns',
    filters: const [('All', '')],
    listUrl: (_) => base,
    rows: (d, _) => d is Map ? (d['campaigns'] as List? ?? const []) : const [],
    itemTitle: (r) => (r['title'] ?? '') as String,
    itemLines: (r) {
      final p = r['progress'] as Map?;
      return [
        _join(['Goal ${r['goalAmount'] ?? 0}', if (p != null) 'raised ${p['raised'] ?? 0}', if (p != null) 'donors ${p['donors'] ?? 0}']),
        _join([r['isOpen'] == true ? 'Open' : 'Closed', r['startDate'], r['endDate']]),
        (r['givingUrl'] ?? '') as String,
      ];
    },
    actions: (r, _) => [
      QueueAction('Donations (Excel)', '',
          open: (c) => downloadAndOpenServerFile(c, filePath: '$base/${r['id']}/export', fileName: 'donations-${r['id']}.xlsx')),
      QueueAction('Edit', '$base/${r['id']}', put: true, form: form, initial: r, shape: shape),
      QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New campaign', base, form: form, initial: const {'allowCustom': true, 'isActive': true, 'minAmount': '10'}, shape: shape),
    emptyText: 'No campaigns yet.',
  );
}
