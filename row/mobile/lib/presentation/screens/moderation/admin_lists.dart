import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import '../clubs/modules/grants/grant_application_screen.dart';
import '../committees/my_committees_screen.dart';
import '../surveys/surveys_screen.dart';
import 'admin_form.dart';
import 'admin_more.dart';
import 'review_queue_screen.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

// Managers' list pages that the web admin has and the app lacked (web-to-app parity, round 2). Each is a
// ReviewQueueScreen: a list from the API, an add button with a form, and per item the edit, delete and other actions.

String _scope(bool isDistrict) => isDistrict ? 'districts' : 'clubs';

String _day(Object? v) => DateFormatter.toDisplay(DateTime.tryParse(v as String? ?? ''));

void _push(BuildContext context, Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

// ── Surveys and polls (api/{clubs|districts}/{id}/surveys) ──

List<FormFieldSpec> surveyForm({required bool isDistrict, required int id}) => [
      const FormFieldSpec('title', 'Title', required: true),
      const FormFieldSpec('description', 'Description', kind: FieldKind.multiline),
      if (!isDistrict)
        FormFieldSpec('subGroupId', 'Who is asked',
            kind: FieldKind.choice, options: const [('Whole club', null)], optionsUrl: '/api/clubs/$id/surveys/sub-groups'),
      const FormFieldSpec('isAnonymous', 'Anonymous answers', kind: FieldKind.toggle),
      const FormFieldSpec('showResults', 'Show results to members', kind: FieldKind.toggle),
      const FormFieldSpec('opensAt', 'Opens', kind: FieldKind.instant, required: true),
      const FormFieldSpec('closesAt', 'Closes', kind: FieldKind.instant, required: true),
      const FormFieldSpec('questions', 'Questions', kind: FieldKind.group, sub: [
        FormFieldSpec('text', 'Question', required: true),
        FormFieldSpec('type', 'Answer type', kind: FieldKind.choice, required: true, options: [
          ('One choice', 'single'),
          ('Several choices', 'multiple'),
          ('Text', 'text'),
          ('Rating 1 to 5', 'rating'),
        ]),
        FormFieldSpec('required', 'Answer required', kind: FieldKind.toggle),
        FormFieldSpec('options', 'Options (choice questions)', kind: FieldKind.lines),
      ]),
    ];

Widget surveysAdminScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/surveys';
  final form = surveyForm(isDistrict: isDistrict, id: id);
  return ReviewQueueScreen(
    title: 'Surveys and polls',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['title'] ?? '') as String,
    itemLines: (r) => [
      'State: ${r['state'] ?? ''}',
      '${queueWhen(r['opensAt'])} to ${queueWhen(r['closesAt'])}',
      if (r['subGroupName'] != null) 'Asked: ${r['subGroupName']}',
      'Answers: ${r['responseCount'] ?? 0}${r['audienceCount'] == null ? '' : ' of ${r['audienceCount']}'}',
    ],
    actions: (r, _) => [
      if (r['state'] != 'draft')
        QueueAction('Results', '',
            open: (c) => _push(c, SurveyResultsScreen(title: (r['title'] ?? '') as String, url: '$base/${r['id']}/results'))),
      // a published survey keeps its questions, audience and start; the API ignores those parts
      QueueAction('Edit', '$base/${r['id']}', put: true, form: form, loadUrl: '$base/${r['id']}'),
      if (r['state'] == 'draft') QueueAction('Publish', '$base/${r['id']}/publish'),
      if (r['state'] == 'open' || r['state'] == 'scheduled') QueueAction('Close', '$base/${r['id']}/close', danger: true),
      if (r['state'] == 'draft') QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New survey', base, form: form),
    emptyText: 'No surveys yet.',
  );
}

/// A survey's results for its managers (names included unless anonymous).
class SurveyResultsScreen extends StatefulWidget {
  const SurveyResultsScreen({super.key, required this.title, required this.url});
  final String title;
  final String url;

  @override
  State<SurveyResultsScreen> createState() => _SurveyResultsScreenState();
}

class _SurveyResultsScreenState extends State<SurveyResultsScreen> {
  Map<String, dynamic>? _r;
  String? _error;

  @override
  void initState() {
    super.initState();
    ApiClient().get<Map<String, dynamic>>(widget.url, fromJson: (j) => j as Map<String, dynamic>).then(
      (r) { if (mounted) setState(() => _r = r.data ?? const {}); },
      onError: (Object e) { if (mounted) setState(() => _error = e is ApiException ? e.message : '$e'); },
    );
  }

  @override
  Widget build(BuildContext context) {
    final r = _r;
    return Scaffold(
      appBar: CustomAppBar(title: widget.title),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.poll_outlined, title: 'Not available', subtitle: _error!)
          : r == null
              ? const LoadingWidget()
              : ListView(padding: const EdgeInsets.all(16), children: surveyResultsWidgets(context, r)),
    );
  }
}

// ── Volunteer sign-up sheets (api/clubs/{id}/volunteer-sheets) ──

const volunteerSheetForm = [
  FormFieldSpec('title', 'Title', required: true),
  FormFieldSpec('description', 'Description', kind: FieldKind.multiline),
  FormFieldSpec('isPublic', 'Public sign-up link for guests', kind: FieldKind.toggle),
  FormFieldSpec('status', 'Status', kind: FieldKind.choice, required: true, options: [('Open', 'open'), ('Closed', 'closed')]),
  FormFieldSpec('slots', 'Slots', kind: FieldKind.group, sub: [
    FormFieldSpec('task', 'Task', required: true),
    FormFieldSpec('startsAt', 'Starts', kind: FieldKind.wallClock, required: true, from: 'startsLocal'),
    FormFieldSpec('endsAt', 'Ends', kind: FieldKind.wallClock, from: 'endsLocal'),
    FormFieldSpec('capacity', 'People needed', kind: FieldKind.number, required: true),
  ]),
];

Widget volunteerSheetsAdminScreen(int clubId) {
  final base = '/api/clubs/$clubId/volunteer-sheets';
  return ReviewQueueScreen(
    title: 'Volunteer sheets',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => '${r['title'] ?? ''} (${r['status'] ?? ''})',
    // the list is a summary (slotCount, capacity, filled, hours, firstStart); slots come with the sheet itself
    itemLines: (r) => [
      (r['eventTitle'] ?? '') as String,
      if (r['firstStart'] != null) 'From ${queueWhen(r['firstStart'])}',
      'Slots: ${r['slotCount'] ?? 0}, filled ${r['filled'] ?? 0} of ${r['capacity'] ?? 0}, hours: ${r['hours'] ?? 0}',
      if (r['archivedAt'] != null) 'Archived',
    ],
    actions: (r, _) => [
      QueueAction('Edit', '$base/${r['id']}',
          put: true,
          form: volunteerSheetForm,
          loadUrl: '$base/${r['id']}',
          keepKeys: const ['eventId', 'yearId', 'projectId']),
      QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New sheet', base,
        form: volunteerSheetForm, initial: const {'isPublic': true, 'status': 'open'}),
    emptyText: 'No volunteer sheets yet.',
  );
}

// ── Meeting duties (api/clubs/{id}/meeting-duties) ──

Widget meetingDutiesScreen(int clubId) {
  final base = '/api/clubs/$clubId/meeting-duties';
  return ReviewQueueScreen(
    title: 'Meeting duties',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => '${r['duty'] ?? ''}: ${r['memberName'] ?? ''}',
    itemLines: (r) => [_day(r['meetingDate']), (r['note'] ?? '') as String],
    actions: (r, _) => [QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true)],
    create: QueueAction('Assign duty', base, form: [
      const FormFieldSpec('meetingDate', 'Meeting date', kind: FieldKind.date, required: true),
      const FormFieldSpec('duty', 'Duty', required: true),
      FormFieldSpec('memberId', 'Member',
          kind: FieldKind.choice, required: true, optionsUrl: '/api/clubs/$clubId/members?page=1&pageSize=500'),
      const FormFieldSpec('note', 'Note'),
    ]),
    emptyText: 'No duties assigned.',
  );
}

// ── Member lists: tags, smart lists, custom profile fields (api/clubs/{id}/...) ──

const tagColors = [
  ('Navy', '#17458F'),
  ('Teal', '#0F766E'),
  ('Green', '#16A34A'),
  ('Gold', '#B45309'),
  ('Red', '#B91C1C'),
  ('Slate', '#475569'),
];

Widget tagsScreen(int clubId) {
  final base = '/api/clubs/$clubId/tags';
  const form = [
    FormFieldSpec('name', 'Name', required: true),
    FormFieldSpec('color', 'Colour', kind: FieldKind.choice, required: true, options: tagColors),
  ];
  return ReviewQueueScreen(
    title: 'Tags',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => ['Members: ${r['memberCount'] ?? 0}, contacts: ${r['contactCount'] ?? 0}'],
    actions: (r, _) => [
      QueueAction('Edit', '$base/${r['id']}', put: true, form: form, initial: r),
      QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New tag', base, form: form, initial: const {'color': '#17458F'}),
    emptyText: 'No tags yet.',
  );
}

List<FormFieldSpec> smartListForm(int clubId) => [
      const FormFieldSpec('name', 'Name', required: true),
      const FormFieldSpec('search', 'Name or email contains'),
      FormFieldSpec('tagIds', 'Tags', kind: FieldKind.multiChoice, optionsUrl: '/api/clubs/$clubId/tags'),
      const FormFieldSpec('tagMode', 'Match tags', kind: FieldKind.choice, options: [('Any tag', 'any'), ('All tags', 'all')]),
      const FormFieldSpec('memberType', 'Members',
          kind: FieldKind.choice, options: [('All', null), ('Active', 'active'), ('Honorary', 'honorary')]),
    ];

/// The smart list body from the form: the filter parts the app edits over the ones it does not (joined dates,
/// sub groups, field conditions set on the web).
Map<String, dynamic> smartListBody(Map<String, dynamic> form, Map<String, dynamic> oldFilter) => {
      'name': form['name'],
      'filter': {
        ...oldFilter,
        'search': form['search'],
        'tagIds': form['tagIds'],
        'tagMode': form['tagMode'],
        'memberType': form['memberType'],
      },
    };

Widget smartListsScreen(int clubId) {
  final base = '/api/clubs/$clubId/smart-lists';
  final form = smartListForm(clubId);
  return ReviewQueueScreen(
    title: 'Member lists',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => ['Saved ${_day(r['modifiedDate'] ?? r['createdDate'])}'],
    actions: (r, _) {
      final filter = Map<String, dynamic>.of((r['filter'] as Map?)?.cast<String, dynamic>() ?? const {});
      return [
        QueueAction('Members', '', open: (c) => _push(c, smartListMembersScreen(clubId, r['id'] as int, (r['name'] ?? '') as String))),
        QueueAction('Edit', '$base/${r['id']}',
            put: true, form: form, initial: {'name': r['name'], ...filter}, shape: (o) => smartListBody(o, filter)),
        QueueAction('Mass email draft', '$base/${r['id']}/mass-email', form: const [
          FormFieldSpec('subject', 'Subject', required: true),
          FormFieldSpec('fromName', 'From name'),
        ]),
        QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
      ];
    },
    create: QueueAction('New list', base, form: form, initial: const {'tagMode': 'any'}, shape: (o) => smartListBody(o, const {})),
    emptyText: 'No member lists yet.',
  );
}

Widget smartListMembersScreen(int clubId, int listId, String name) => ReviewQueueScreen(
      title: name,
      filters: const [('All', '')],
      listUrl: (_) => '/api/clubs/$clubId/smart-lists/$listId/members?page=1&pageSize=200',
      itemTitle: (r) => '${r['name'] ?? ''}${r['isHonorary'] == true ? ' (honorary)' : ''}',
      itemLines: (r) => [
        [r['email'], r['mobile']].whereType<String>().join(', '),
      ],
      actions: (r, _) => [
        QueueAction('Tags', '/api/clubs/$clubId/members/${r['memberId']}/tags',
            put: true,
            form: [FormFieldSpec('tagIds', 'Tags', kind: FieldKind.multiChoice, optionsUrl: '/api/clubs/$clubId/tags')],
            initial: {'tagIds': r['tagIds']}),
      ],
      emptyText: 'No members match this list.',
    );

const profileFieldForm = [
  FormFieldSpec('label', 'Label', required: true),
  FormFieldSpec('fieldType', 'Type', kind: FieldKind.choice, required: true, options: [
    ('Text', 'text'),
    ('Number', 'number'),
    ('Date', 'date'),
    ('Choice', 'choice'),
    ('Yes or no', 'yesno'),
  ]),
  FormFieldSpec('options', 'Options (choice fields)', kind: FieldKind.lines),
  FormFieldSpec('visibility', 'Who sees it',
      kind: FieldKind.choice, required: true, options: [('Admins only', 'admins'), ('Members too', 'members')]),
  FormFieldSpec('sortOrder', 'Order', kind: FieldKind.number),
];

Widget profileFieldsScreen(int clubId) {
  final base = '/api/clubs/$clubId/profile-fields';
  return ReviewQueueScreen(
    title: 'Profile fields',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['label'] ?? '') as String,
    itemLines: (r) => [
      'Type: ${r['fieldType'] ?? ''}, seen by: ${r['visibility'] ?? ''}',
      ((r['options'] as List?) ?? const []).join(', '),
    ],
    actions: (r, _) => [
      QueueAction('Edit', '$base/${r['id']}', put: true, form: profileFieldForm, initial: r),
      QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New field', base,
        form: profileFieldForm, initial: const {'fieldType': 'text', 'visibility': 'admins', 'sortOrder': 0}),
    emptyText: 'No custom fields yet.',
  );
}

// ── Contacts and contact groups (api/{clubs|districts}/{id}/contacts, contact-groups) ──

const contactTypes = [
  ('Guest', 'guest'),
  ('Speaker', 'speaker'),
  ('Sponsor', 'sponsor'),
  ('Partner', 'partner'),
  ('Volunteer', 'volunteer'),
  ('Friend of the club', 'friend'),
];

Widget contactsScreen({required bool isDistrict, required int id}) {
  final scope = '/api/${_scope(isDistrict)}/$id';
  final form = [
    const FormFieldSpec('name', 'Name', required: true),
    const FormFieldSpec('email', 'Email'),
    const FormFieldSpec('mobile', 'Mobile'),
    const FormFieldSpec('contactType', 'Type', kind: FieldKind.choice, required: true, options: contactTypes),
    const FormFieldSpec('organisation', 'Organisation'),
    const FormFieldSpec('notes', 'Notes', kind: FieldKind.multiline),
    FormFieldSpec('groupIds', 'Groups', kind: FieldKind.multiChoice, optionsUrl: '$scope/contact-groups'),
  ];
  return ReviewQueueScreen(
    title: 'Contacts',
    filters: const [('All', ''), ...contactTypes],
    listUrl: (f) => '$scope/contacts?page=1&pageSize=200${f.isEmpty ? '' : '&type=$f'}',
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => [
      [r['email'], r['mobile'], r['organisation']].whereType<String>().where((s) => s.isNotEmpty).join(', '),
      (r['notes'] ?? '') as String,
    ],
    actions: (r, _) => [
      QueueAction('Edit', '$scope/contacts/${r['id']}', put: true, form: form, initial: r),
      if (!isDistrict)
        QueueAction('Tags', '$scope/contacts/${r['id']}/tags',
            put: true,
            form: [FormFieldSpec('tagIds', 'Tags', kind: FieldKind.multiChoice, optionsUrl: '$scope/tags')],
            initial: {'tagIds': r['tagIds']}),
      QueueAction('Delete', '$scope/contacts/${r['id']}', delete: true, danger: true),
    ],
    create: QueueAction('New contact', '$scope/contacts', form: form, initial: const {'contactType': 'guest'}),
    exportUrl: (f) => '$scope/contacts/export?format=xlsx${f.isEmpty ? '' : '&type=$f'}',
    exportName: 'contacts.xlsx',
    emptyText: 'No contacts.',
  );
}

Widget contactGroupsScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/contact-groups';
  const form = [FormFieldSpec('name', 'Name', required: true)];
  return ReviewQueueScreen(
    title: 'Contact groups',
    filters: const [('All', '')],
    listUrl: (_) => base,
    itemTitle: (r) => (r['name'] ?? '') as String,
    itemLines: (r) => ['Contacts: ${r['contactCount'] ?? 0}'],
    // built-in groups (systemKey) are kept by the API
    actions: (r, _) => r['systemKey'] != null
        ? [inviteGroupToEventAction(isDistrict: isDistrict, id: id, group: r)]
        : [
            QueueAction('Rename', '$base/${r['id']}', put: true, form: form, initial: r),
            inviteGroupToEventAction(isDistrict: isDistrict, id: id, group: r),
            QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true),
          ],
    create: QueueAction('New group', base, form: form),
    emptyText: 'No groups yet.',
  );
}

// ── Committees admin (api/committees/tree, {kind}/{id}/parent) ──

/// Loads the Rotary years (current first, then the latest others) and builds [child] with them as filter chips.
class YearsGate extends StatefulWidget {
  const YearsGate({super.key, required this.title, required this.child});
  final String title;
  final Widget Function(List<(String, String)> years) child;

  @override
  State<YearsGate> createState() => _YearsGateState();
}

class _YearsGateState extends State<YearsGate> {
  List<(String, String)>? _years;
  String? _error;

  @override
  void initState() {
    super.initState();
    ApiClient().get<dynamic>('/api/rotary-years', fromJson: (j) => j).then((r) {
      final all = ((r.data as List?) ?? const []).cast<Map<String, dynamic>>();
      final current = all.where((y) => y['isCurrent'] == true);
      final rest = all.where((y) => y['isCurrent'] != true).toList()
        ..sort((a, b) => (b['id'] as int).compareTo(a['id'] as int));
      if (mounted) {
        setState(() => _years = [
              for (final y in [...current, ...rest.take(3)]) ((y['yearLabel'] ?? '') as String, '${y['id']}'),
            ]);
      }
    }, onError: (Object e) {
      if (mounted) setState(() => _error = e is ApiException ? e.message : '$e');
    });
  }

  @override
  Widget build(BuildContext context) {
    final y = _years;
    if (y != null && y.isNotEmpty) return widget.child(y);
    return Scaffold(
      appBar: CustomAppBar(title: widget.title),
      body: _error != null || y != null
          ? EmptyStateWidget(icon: Icons.account_tree_outlined, title: 'Not available', subtitle: _error ?? '')
          : const LoadingWidget(),
    );
  }
}

/// Every committee of a club or district per Rotary year, for its managers: open one (documents, messages,
/// members). Club committees can move under another one; a district's sub-groups are made on its District Committee.
Widget committeesAdminScreen({required bool isDistrict, required int id}) {
  final kind = isDistrict ? 'district' : 'club';
  String tree(String year) => '/api/committees/tree?kind=$kind&scopeId=$id&yearId=$year';
  return YearsGate(
    title: 'Committees',
    child: (years) => ReviewQueueScreen(
      title: 'Committees',
      filters: years,
      listUrl: tree,
      itemTitle: (r) => (r['name'] ?? '') as String,
      itemLines: (r) => [
        if (r['parentId'] != null) isDistrict ? 'Sub-group' : 'Subcommittee',
        'Members: ${r['memberCount'] ?? 0}, documents: ${r['documentCount'] ?? 0}, messages: ${r['messageCount'] ?? 0}',
      ],
      actions: (r, year) => [
        QueueAction('Open', '', open: (c) => _push(c, CommitteeDetailScreen(kind: (r['kind'] ?? kind) as String, id: r['id'] as int))),
        if (!isDistrict) QueueAction('Move', '/api/committees/$kind/${r['id']}/parent', put: true, initial: r, form: [
          FormFieldSpec('parentId', 'Under', kind: FieldKind.choice, options: const [('Top level', null)], optionsUrl: tree(year)),
        ]),
      ],
      emptyText: 'No committees in this year.',
    ),
  );
}

// ── One settings object (GET and PUT the same url) ──

/// A settings page: the values of [fields] from GET [url], and an Edit button that PUTs the form ([shape] can
/// reshape it). [notes] are lines from the loaded object shown above the values.
class AdminSettingsScreen extends StatefulWidget {
  const AdminSettingsScreen(
      {super.key, required this.title, required this.url, required this.fields, this.shape, this.notes, this.api});
  final String title;
  final String url;
  final List<FormFieldSpec> fields;
  final Map<String, dynamic> Function(Map<String, dynamic>)? shape;
  final List<String> Function(Map<String, dynamic>)? notes;
  final ApiClient? api;

  @override
  State<AdminSettingsScreen> createState() => _AdminSettingsScreenState();
}

class _AdminSettingsScreenState extends State<AdminSettingsScreen> {
  late final ApiClient _api = widget.api ?? ApiClient();
  Map<String, dynamic>? _v;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await _api.get<Map<String, dynamic>>(widget.url, fromJson: (j) => j as Map<String, dynamic>);
      if (mounted) setState(() { _v = r.data ?? const {}; _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _edit() async {
    final out = await showAdminForm(context, title: widget.title, fields: widget.fields, initial: _v ?? const {}, api: _api);
    if (out == null) return;
    try {
      await _api.put<dynamic>(widget.url, body: widget.shape?.call(out) ?? out);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved.')));
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  String _show(FormFieldSpec f, Object? raw) {
    if (f.kind == FieldKind.toggle) return raw == true ? 'Yes' : 'No';
    if (f.kind == FieldKind.choice) {
      for (final o in f.options) {
        if (o.$2 == raw) return o.$1;
      }
    }
    if (raw is List) return raw.join(', ');
    return raw == null || '$raw'.isEmpty ? 'Not set' : '$raw';
  }

  @override
  Widget build(BuildContext context) {
    final v = _v;
    return Scaffold(
      appBar: CustomAppBar(title: widget.title),
      floatingActionButton: v == null
          ? null
          : FloatingActionButton.extended(onPressed: _edit, icon: const Icon(Icons.edit_outlined), label: const Text('Edit')),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.tune, title: 'Not available', subtitle: _error!)
          : v == null
              ? const LoadingWidget()
              : ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 88), children: [
                  for (final n in widget.notes?.call(v) ?? const <String>[])
                    Padding(padding: const EdgeInsets.only(bottom: 8), child: Text.rich(TextSpan(text: n))),
                  for (final f in widget.fields)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(f.label),
                      subtitle: Text.rich(TextSpan(text: _show(f, v[f.key]))),
                    ),
                ]),
    );
  }
}

// ── District escalation (api/districts/{id}/escalation/settings, alerts) ──

Widget escalationSettingsScreen(int districtId) => AdminSettingsScreen(
      title: 'Escalation settings',
      url: '/api/districts/$districtId/escalation/settings',
      notes: (v) => [
        if (v['targetRuleActive'] != true) 'The target rule needs the Targets module switched on.',
        if (v['meetingRuleActive'] != true) 'The meetings rule needs the Meetings module switched on.',
      ],
      fields: const [
        FormFieldSpec('targetStatus', 'Alert when a club target is',
            kind: FieldKind.choice, options: [('Off', null), ('Red', 'red'), ('Amber or red', 'amber')]),
        FormFieldSpec('meetingShortfall', 'Alert after this many missed meetings (empty: off)', kind: FieldKind.number),
        FormFieldSpec('agDelayDays', 'Days before the AG is told', kind: FieldKind.number, required: true),
        FormFieldSpec('dgDelayDays', 'Days after that before the DG is told', kind: FieldKind.number, required: true),
      ],
    );

Widget escalationAlertsScreen(int districtId) => ReviewQueueScreen(
      title: 'Escalation alerts',
      filters: const [('All', ''), ('Targets', 'target'), ('Meetings', 'meetings')],
      listUrl: (f) => '/api/districts/$districtId/escalation/alerts${f.isEmpty ? '' : '?rule=$f'}',
      itemTitle: (r) => '${r['clubName'] ?? ''}: ${r['rule'] ?? ''} ${r['period'] ?? ''}',
      itemLines: (r) => [
        'To ${r['recipientName'] ?? ''} (${r['role'] ?? ''}), email ${r['emailStatus'] ?? ''}',
        (r['reason'] ?? '') as String,
        queueWhen(r['createdDate']),
      ],
      actions: (_, __) => const [],
      emptyText: 'No alerts sent.',
    );

// ── District engagement settings (api/districts/{id}/engagement/settings) ──

Widget engagementSettingsScreen(int districtId) => AdminSettingsScreen(
      title: 'Engagement settings',
      url: '/api/districts/$districtId/engagement/settings',
      notes: (v) => [if (v['governorName'] != null) 'Governor: ${v['governorName']}'],
      fields: const [
        FormFieldSpec('milestoneYears', 'Membership milestones in years (one per line)', kind: FieldKind.lines),
        FormFieldSpec('governorMessage', 'Governor message on milestone cards', kind: FieldKind.multiline),
      ],
      // the API takes whole numbers
      shape: (o) => {...o, 'milestoneYears': [for (final y in (o['milestoneYears'] as List)) int.tryParse('$y')].whereType<int>().toList()},
    );

// ── District grant review (api/districts/{id}/grants/applications) ──

Widget districtGrantsScreen(int districtId) => ReviewQueueScreen(
      title: 'Grant applications',
      filters: const [
        ('All', ''),
        ('Submitted', 'submitted'),
        ('Information provided', 'information_provided'),
        ('Approved', 'approved'),
        ('Paid', 'paid'),
        ('Report submitted', 'report_submitted'),
      ],
      listUrl: (f) => '/api/districts/$districtId/grants/applications${f.isEmpty ? '' : '?status=$f'}',
      itemTitle: (r) => '${r['clubName'] ?? ''}: ${r['title'] ?? ''}',
      itemLines: (r) => [
        '${grantStatusLabel(r['status'] as String?)}, ${r['yearLabel'] ?? ''}',
        'Requested ${r['amountRequested'] ?? 0}${r['amountApproved'] == null ? '' : ', approved ${r['amountApproved']}'}',
      ],
      actions: (r, _) => [
        QueueAction('Open', '',
            open: (c) => _push(c, GrantApplicationScreen(clubId: r['clubId'] as int, applicationId: r['id'] as int, districtId: districtId))),
      ],
      emptyText: 'No applications.',
    );

// ── Privacy: district requests, club former members (api/privacy/...) ──

Widget privacyRequestsScreen(int districtId) => ReviewQueueScreen(
      title: 'Privacy requests',
      filters: const [('All', '')],
      listUrl: (_) => '/api/privacy/requests?districtId=$districtId',
      itemTitle: (r) => '${r['kind'] == 'erase' ? 'Erase' : 'Export'}: ${r['memberName'] ?? ''}',
      itemLines: (r) => [
        [r['clubName'], r['status']].whereType<String>().join(', '),
        'Asked by ${r['requestedBy'] ?? ''} ${queueWhen(r['requestedAt'])}',
        if ((r['reason'] as String?)?.isNotEmpty ?? false) 'Reason: ${r['reason']}',
      ],
      actions: (r, _) => [
        if (r['kind'] == 'erase' && r['status'] == 'awaiting_approval')
          QueueAction('Approve erasure', '/api/privacy/requests/${r['id']}/approve', danger: true, confirm: true),
        if (r['status'] == 'awaiting_approval' || r['status'] == 'pending')
          QueueAction('Reject', '/api/privacy/requests/${r['id']}/reject'),
      ],
      emptyText: 'No privacy requests.',
    );

Widget formerMembersScreen(int clubId) => ReviewQueueScreen(
      title: 'Former members',
      filters: const [('All', '')],
      listUrl: (_) => '/api/privacy/clubs/$clubId/former-members',
      itemTitle: (r) => (r['name'] ?? '') as String,
      itemLines: (r) => [if (r['leftOn'] != null) 'Left ${_day(r['leftOn'])}'],
      actions: (r, _) => [
        // the API checks the typed name against the member's and asks the district when its rules say so
        QueueAction('Erase personal data', '/api/privacy/members/${r['memberId']}/erase', danger: true, form: const [
          FormFieldSpec('reason', 'Reason', required: true),
          FormFieldSpec('confirm', "Type the member's name to confirm", required: true),
        ]),
      ],
      emptyText: 'No former members.',
    );

// ── Service hours report and contributions (api/{clubs|districts}/{id}/service-hours/...) ──

/// Money amounts per currency as one line ("USD 120, INR 5000").
String moneyLine(Object? v) =>
    ((v as List?) ?? const []).cast<Map<String, dynamic>>().map((m) => '${m['currency']} ${m['amount']}').join(', ');

/// This Rotary year's approved service hours and money by project, member or club, with the Excel download.
Widget serviceHoursReportScreen({required bool isDistrict, required int id}) {
  final base = '/api/${_scope(isDistrict)}/$id/service-hours/report';
  return ReviewQueueScreen(
    title: 'Service hours report',
    filters: [
      if (isDistrict) ('By club', 'byClub'),
      ('By project', 'byProject'),
      if (!isDistrict) ('By member', 'byMember'),
    ],
    listUrl: (_) => base,
    // one report object; the chip picks its list, the totals come first
    rows: (d, f) => [
      if (d is Map) <String, dynamic>{...((d['totals'] as Map?) ?? const {}), '_totals': d['yearLabel'] ?? ''},
      ...((d is Map ? d[f] as List? : null) ?? const []),
    ],
    itemTitle: (r) => r.containsKey('_totals')
        ? 'Totals ${r['_totals']}'
        : (r['title'] ?? r['name'] ?? r['clubName'] ?? '') as String,
    itemLines: (r) => [
      'Hours ${r['hours'] ?? 0}, from volunteer sheets ${r['volunteerHours'] ?? 0}'
          '${r['members'] != null ? ', members ${r['members']}' : ''}${r['entries'] != null ? ', entries ${r['entries']}' : ''}',
      if (r['pendingEntries'] != null) 'Waiting for review: ${r['pendingEntries']}',
      if (moneyLine(r['cash']).isNotEmpty) 'Cash: ${moneyLine(r['cash'])}',
      if (moneyLine(r['inKind']).isNotEmpty) 'In kind: ${moneyLine(r['inKind'])}',
    ],
    actions: (_, __) => const [],
    exportUrl: (_) => '$base/export',
    exportName: 'service-hours.xlsx',
    emptyText: 'No service hours this year.',
  );
}

/// Cash and in-kind contributions the club recorded against its service projects, per Rotary year.
Widget serviceContributionsScreen(int clubId) {
  final base = '/api/clubs/$clubId/service-hours/contributions';
  return YearsGate(
    title: 'Project contributions',
    child: (years) => ReviewQueueScreen(
      title: 'Project contributions',
      filters: years,
      listUrl: (y) => '$base?yearId=$y',
      itemTitle: (r) => '${r['projectTitle'] ?? ''}: ${r['currency'] ?? ''} ${r['amount'] ?? 0}',
      itemLines: (r) => [
        '${r['kind'] == 'in_kind' ? 'In kind' : 'Cash'}, ${_day(r['contributionDate'])}',
        [r['contributor'], r['description']].whereType<String>().where((s) => s.isNotEmpty).join(', '),
      ],
      actions: (r, _) => [QueueAction('Delete', '$base/${r['id']}', delete: true, danger: true)],
      // new entries go to the current year (first chip)
      create: QueueAction('Add contribution', base,
          keep: {'yearId': int.parse(years.first.$2)},
          initial: const {'kind': 'cash'},
          form: [
            FormFieldSpec('projectId', 'Project',
                kind: FieldKind.choice, required: true, optionsUrl: '/api/clubs/$clubId/service-hours/projects?yearId=${years.first.$2}'),
            const FormFieldSpec('kind', 'Kind', kind: FieldKind.choice, required: true, options: [('Cash', 'cash'), ('In kind', 'in_kind')]),
            const FormFieldSpec('amount', 'Amount', kind: FieldKind.number, required: true),
            const FormFieldSpec('contributor', 'From'),
            const FormFieldSpec('description', 'Description'),
            const FormFieldSpec('contributionDate', 'Date', kind: FieldKind.date, required: true),
          ]),
      emptyText: 'No contributions this year.',
    ),
  );
}

// ── Foundation designations report (api/{clubs|districts}/{id}/foundation-designations?type=) ──

Widget foundationDesignationsReportScreen({required bool isDistrict, required int id}) => ReviewQueueScreen(
      title: 'Foundation recognition',
      filters: const [('Paul Harris Fellows', 'PHF'), ('Major Donors', 'MAJOR_DONOR'), ('Bequest Society', 'BEQUEST_SOCIETY')],
      listUrl: (t) => '/api/${_scope(isDistrict)}/$id/foundation-designations?type=$t',
      itemTitle: (r) => (r['memberName'] ?? '') as String,
      itemLines: (r) => [
        (r['label'] ?? '') as String,
        [if (isDistrict) r['clubName'], _day(r['awardedDate'])].whereType<String>().where((s) => s.isNotEmpty).join(', '),
      ],
      actions: (_, __) => const [],
      emptyText: 'No members with this recognition.',
    );
