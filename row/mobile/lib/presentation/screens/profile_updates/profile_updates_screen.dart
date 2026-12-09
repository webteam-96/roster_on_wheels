import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/custom_button.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

const kProfileFieldLabels = {
  'photo': 'Photo',
  'email': 'Email',
  'mobile': 'Mobile',
  'birthDate': 'Birth date',
  'classification': 'Classification',
};
const _statusLabels = {'pending': 'Waiting', 'updated': 'Updated', 'expired': 'Link expired'};

/// The web's line after a send (admin club-admin-dashboard/dashboard/profile-updates).
String profileUpdateSendNotice(Map<String, dynamic> r) {
  final n = r['requested'] ?? 0;
  return 'Asked $n member${n == 1 ? '' : 's'}: ${r['emailed'] ?? 0} by email and in the app'
      '${(r['noEmail'] ?? 0) > 0 ? ', ${r['noEmail']} in the app only (no email address)' : ''}'
      '${(r['skipped'] ?? 0) > 0 ? '. ${r['skipped']} skipped (no longer active in this club)' : ''}.';
}

/// Club managers ask members to complete their profiles (api/clubs/{id}/profile-updates/*): members with missing
/// fields, pick some or all incomplete, send with an optional note, and the history of requests sent.
class ProfileUpdatesScreen extends StatefulWidget {
  const ProfileUpdatesScreen({super.key, required this.clubId});
  final int clubId;

  @override
  State<ProfileUpdatesScreen> createState() => _ProfileUpdatesScreenState();
}

class _ProfileUpdatesScreenState extends State<ProfileUpdatesScreen> {
  final _api = ApiClient();
  final _note = TextEditingController();
  final _chosen = <int>{};
  List<Map<String, dynamic>>? _members;
  List<Map<String, dynamic>>? _requests;
  String? _error;
  bool _incompleteOnly = true;
  bool _busy = false;

  String get _base => '/api/clubs/${widget.clubId}/profile-updates';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await Future.wait([
        _api.get<List<dynamic>>('$_base/members', fromJson: (j) => j as List<dynamic>),
        _api.get<List<dynamic>>('$_base/requests', fromJson: (j) => j as List<dynamic>),
      ]);
      if (!mounted) return;
      setState(() {
        _members = (res[0].data ?? const []).cast<Map<String, dynamic>>();
        _requests = (res[1].data ?? const []).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _send(bool incompleteOnly) async {
    setState(() => _busy = true);
    try {
      final r = await _api.post<Map<String, dynamic>>('$_base/requests',
          body: {
            'incompleteOnly': incompleteOnly,
            if (!incompleteOnly) 'memberIds': _chosen.toList(),
            if (_note.text.trim().isNotEmpty) 'message': _note.text.trim(),
          },
          fromJson: (j) => j as Map<String, dynamic>);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(profileUpdateSendNotice(r.data ?? const {}))));
      _chosen.clear();
      _note.clear();
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final members = _members;
    final theme = Theme.of(context).textTheme;
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: const CustomAppBar(
            title: 'Profile updates', bottom: TabBar(tabs: [Tab(text: 'Members'), Tab(text: 'Requests sent')])),
        body: _error != null
            ? EmptyStateWidget(icon: Icons.manage_accounts_outlined, title: 'Not available', subtitle: _error!)
            : members == null
                ? const LoadingWidget()
                : TabBarView(children: [_membersTab(members, theme), _requestsTab(theme)]),
      ),
    );
  }

  Widget _membersTab(List<Map<String, dynamic>> members, TextTheme theme) {
    final incomplete = members.where((m) => ((m['missing'] as List?) ?? const []).isNotEmpty).toList();
    final shown = _incompleteOnly ? incomplete : members;
    return RowRefresh(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Text('${incomplete.length} of ${members.length} active members have an incomplete profile.', style: theme.bodyMedium),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Only incomplete profiles'),
            value: _incompleteOnly,
            onChanged: (v) => setState(() => _incompleteOnly = v),
          ),
          if (shown.isEmpty) const ListTile(title: Text('Every member\'s profile is complete.')),
          for (final m in shown)
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _chosen.contains(m['memberId']),
              onChanged: (v) => setState(() => v == true ? _chosen.add(m['memberId'] as int) : _chosen.remove(m['memberId'])),
              title: Text.rich(TextSpan(text: m['memberName'] as String? ?? '')),
              subtitle: Text([
                if (((m['missing'] as List?) ?? const []).isNotEmpty)
                  'Missing: ${(m['missing'] as List).map((f) => kProfileFieldLabels[f] ?? f).join(', ')}'
                else
                  'Complete',
                if (m['hasEmail'] != true) 'no email, app only',
                if (m['lastStatus'] != null) 'last request: ${_statusLabels[m['lastStatus']] ?? m['lastStatus']}',
              ].join('. ')),
            ),
          const Divider(),
          Text('Login details (main mobile and email) can only be changed in the app or by the club.', style: theme.bodySmall),
          const SizedBox(height: 8),
          TextField(
            controller: _note,
            maxLength: 1000,
            maxLines: 3,
            decoration: const InputDecoration(labelText: 'Note to include (optional)', border: OutlineInputBorder()),
          ),
          CustomButton(
            label: 'Ask ${_chosen.length} selected',
            isLoading: _busy,
            onPressed: _busy || _chosen.isEmpty ? null : () => _send(false),
          ),
          const SizedBox(height: 8),
          CustomButton(
            label: 'Ask all ${incomplete.length} with incomplete profiles',
            variant: ButtonVariant.outline,
            onPressed: _busy || incomplete.isEmpty ? null : () => _send(true),
          ),
        ],
      ),
    );
  }

  Widget _requestsTab(TextTheme theme) {
    final reqs = _requests ?? const [];
    if (reqs.isEmpty) {
      return const EmptyStateWidget(
          icon: Icons.outgoing_mail, title: 'No requests yet', subtitle: 'Requests you send show here with who has updated.');
    }
    return RowRefresh(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(12),
        itemCount: reqs.length,
        separatorBuilder: (_, __) => const Divider(height: 1),
        itemBuilder: (_, i) {
          final r = reqs[i];
          return ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text.rich(TextSpan(text: r['memberName'] as String? ?? '')),
            subtitle: Text('Sent ${(r['requestedAt'] as String? ?? '').split('T').first}'
                '${r['requestedByName'] != null ? ' by ${r['requestedByName']}' : ''}. '
                '${r['emailStatus'] == 'emailed' ? 'Email and app' : 'App only'}'),
            trailing: Text(_statusLabels[r['status']] ?? '${r['status'] ?? ''}', style: theme.labelMedium),
          );
        },
      ),
    );
  }
}
