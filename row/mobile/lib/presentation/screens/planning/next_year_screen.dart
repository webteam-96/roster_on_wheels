import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

/// The next-year workspace for elect roles (N7, feature `planning_mode`, `api/planning`): the member's elect roles,
/// and per district the launchpad, the incoming team and each club's president- and secretary-elect.
/// When the API says `canManage` (the governor-elect), the district part also appoints, invites, revokes, sends the
/// onboarding kit and runs the cut-over (parity D20); everyone else reads.
class NextYearScreen extends StatefulWidget {
  const NextYearScreen({super.key});

  @override
  State<NextYearScreen> createState() => _NextYearScreenState();
}

class _NextYearScreenState extends State<NextYearScreen> {
  final _api = ApiClient();
  List<Map<String, dynamic>>? _roles;
  final _overviews = <int, Map<String, dynamic>>{};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final roles = ((await _api.get<List<dynamic>>('/api/planning/me', fromJson: (j) => j as List<dynamic>)).data ??
              const [])
          .cast<Map<String, dynamic>>();
      for (final d in roles.map((r) => r['districtId'] as int).toSet()) {
        try {
          final o = await _api.get<Map<String, dynamic>>('/api/planning/districts/$d',
              fromJson: (j) => j as Map<String, dynamic>);
          if (o.data != null) _overviews[d] = o.data!;
        } catch (_) {
          // a club-level elect may not see the district overview
        }
      }
      if (mounted) setState(() => _roles = roles);
    } catch (_) {
      if (mounted) setState(() => _roles = const []);
    }
  }

  static String _role(Map<String, dynamic>? r) => r == null ? 'Not appointed' : '${r['memberName'] ?? ''} (${r['status']})';

  @override
  Widget build(BuildContext context) {
    final roles = _roles;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Next year'),
      body: roles == null
          ? const LoadingWidget()
          : roles.isEmpty
              ? const EmptyStateWidget(
                  icon: Icons.event_repeat_outlined,
                  title: 'No elect role',
                  subtitle: 'When you are appointed for next year, your planning shows here.')
              : RowRefresh(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(12),
                    children: [
                      Text('Your roles', style: Theme.of(context).textTheme.titleMedium),
                      for (final r in roles)
                        ListTile(
                          title: Text(r['role'] as String? ?? ''),
                          subtitle: Text([r['clubName'] ?? 'District ${r['districtNumber'] ?? ''}', r['yearLabel'], r['status']]
                              .whereType<String>()
                              .join('  ·  ')),
                        ),
                      for (final o in _overviews.values) ..._district(o),
                    ],
                  ),
                ),
    );
  }

  List<Widget> _district(Map<String, dynamic> o) {
    final state = (o['state'] as Map?)?.cast<String, dynamic>() ?? const {};
    final launchpad = ((o['launchpad'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final team = ((o['team'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final clubs = ((o['clubs'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final manage = o['canManage'] == true && state['state'] == 'planning';
    final d = state['districtId'] as int? ?? 0;
    return [
      const Divider(height: 32),
      Text('District ${state['districtNumber'] ?? ''}  ·  ${state['planningYearLabel'] ?? ''}',
          style: Theme.of(context).textTheme.titleMedium),
      Text('State: ${state['state'] ?? ''}', style: Theme.of(context).textTheme.bodySmall),
      for (final i in launchpad)
        CheckboxListTile(
          value: i['done'] == true,
          onChanged: null,
          dense: true,
          title: Text(i['label'] as String? ?? ''),
          subtitle: Text(i['stub'] == true ? 'Coming later' : (i['detail'] as String? ?? '')),
        ),
      if (team.isNotEmpty) ExpansionTile(
        title: Text('Team (${team.length})'),
        children: [
          for (final t in team)
            ListTile(
              dense: true,
              title: Text(t['role'] as String? ?? ''),
              subtitle: Text(_role(t)),
              trailing: manage && t['role'] != 'DGE' && t['roleId'] != null
                  ? TextButton(onPressed: () => _revoke(d, t['roleId']), child: const Text('Revoke'))
                  : null,
            ),
        ],
      ),
      if (manage)
        Wrap(spacing: 8, children: [
          OutlinedButton(onPressed: () => _appoint(d), child: const Text('Appoint secretary or treasurer')),
          OutlinedButton(onPressed: () => _cutover(d), child: const Text('Run the cut-over')),
        ]),
      if (clubs.isNotEmpty) ExpansionTile(
        title: Text('Clubs (${clubs.length})'),
        children: [
          for (final c in clubs)
            ListTile(
              dense: true,
              title: Text(c['clubName'] as String? ?? ''),
              subtitle: Text('President-elect: ${_role((c['pe'] as Map?)?.cast<String, dynamic>())}\n'
                  'Secretary-elect: ${_role((c['se'] as Map?)?.cast<String, dynamic>())}'),
              trailing: manage ? _clubMenu(d, c) : null,
            ),
        ],
      ),
    ];
  }
  Widget _clubMenu(int d, Map<String, dynamic> c) {
    final pe = (c['pe'] as Map?)?['roleId'];
    final se = (c['se'] as Map?)?['roleId'];
    return PopupMenuButton<String>(
      tooltip: 'More',
      onSelected: (v) => switch (v) {
        'PE' || 'SE' => _invite(d, c['clubId'] as int, v),
        'rpe' => _revoke(d, pe),
        'rse' => _revoke(d, se),
        _ => _run('/api/districts/$d/onboarding-kit/clubs/${c['clubId']}/nudge', 'Email the onboarding kit'),
      },
      itemBuilder: (_) => [
        const PopupMenuItem(value: 'PE', child: Text('Invite president-elect')),
        const PopupMenuItem(value: 'SE', child: Text('Invite secretary-elect')),
        if (pe != null) const PopupMenuItem(value: 'rpe', child: Text('Revoke president-elect')),
        if (se != null) const PopupMenuItem(value: 'rse', child: Text('Revoke secretary-elect')),
        const PopupMenuItem(value: 'kit', child: Text('Email the onboarding kit')),
      ],
    );
  }

  Future<void> _appoint(int d) async {
    final role = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(title: const Text('Appoint'), children: [
        SimpleDialogOption(onPressed: () => Navigator.pop(ctx, 'DS'), child: const Text('District secretary')),
        SimpleDialogOption(onPressed: () => Navigator.pop(ctx, 'DT'), child: const Text('District treasurer')),
      ]),
    );
    if (role == null || !mounted) return;
    final m = await pickDistrictMember(context, d);
    if (m != null) await _run('/api/planning/districts/$d/appointments', null, body: {'role': role, 'memberId': m});
  }

  Future<void> _invite(int d, int clubId, String role) async {
    final m = await pickDistrictMember(context, d, clubId: clubId);
    if (m != null) await _run('/api/planning/districts/$d/invites', null, body: {'clubId': clubId, 'role': role, 'memberId': m});
  }

  Future<void> _revoke(int d, Object? roleId) => _run('/api/planning/districts/$d/roles/$roleId', 'Revoke', delete: true);

  Future<void> _cutover(int d) => _run('/api/planning/districts/$d/cutover', 'Run the cut-over');

  /// One write; [confirm] asks first. Reloads after a success.
  Future<void> _run(String path, String? confirm, {Map<String, dynamic> body = const {}, bool delete = false}) async {
    if (confirm != null) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(confirm),
          content: const Text('Are you sure?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(confirm)),
          ],
        ),
      );
      if (ok != true) return;
    }
    try {
      delete ? await _api.delete<dynamic>(path) : await _api.post<dynamic>(path, body: body);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved.')));
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }
}

/// Search the district's members (2 letters or more; [clubId] keeps one club's) and return the chosen member id.
Future<int?> pickDistrictMember(BuildContext context, int districtId, {int? clubId}) => showDialog<int>(
      context: context,
      builder: (_) => _MemberPicker(districtId: districtId, clubId: clubId),
    );

/// The rows of a member search that belong to [clubId] (all rows when it is null).
List<Map<String, dynamic>> membersOfClub(Object? data, int? clubId) => [
      for (final m in ((data is Map ? data['items'] : data) as List? ?? const []).whereType<Map>())
        if (clubId == null || m['clubId'] == clubId) Map<String, dynamic>.from(m),
    ];

class _MemberPicker extends StatefulWidget {
  const _MemberPicker({required this.districtId, this.clubId});
  final int districtId;
  final int? clubId;

  @override
  State<_MemberPicker> createState() => _MemberPickerState();
}

class _MemberPickerState extends State<_MemberPicker> {
  List<Map<String, dynamic>> _found = const [];
  String? _error;

  Future<void> _search(String q) async {
    if (q.trim().length < 2) return setState(() => _found = const []);
    try {
      final r = await ApiClient().get<dynamic>('/api/districts/${widget.districtId}/committee/search-members',
          queryParams: {'search': q.trim()}, fromJson: (j) => j);
      if (mounted) setState(() { _found = membersOfClub(r.data, widget.clubId); _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Choose a member'),
        content: SizedBox(
          width: double.maxFinite,
          height: 360,
          child: Column(children: [
            TextField(
              autofocus: true,
              onChanged: _search,
              decoration: const InputDecoration(labelText: 'Name, 2 letters or more'),
            ),
            if (_error != null) Text(_error!),
            Expanded(
              child: ListView(children: [
                for (final m in _found)
                  ListTile(
                    dense: true,
                    title: Text('${m['name'] ?? ''}'),
                    subtitle: Text('${m['clubName'] ?? ''}'),
                    onTap: () => Navigator.pop(context, m['memberId'] as int?),
                  ),
              ]),
            ),
          ]),
        ),
        actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel'))],
      );
}
