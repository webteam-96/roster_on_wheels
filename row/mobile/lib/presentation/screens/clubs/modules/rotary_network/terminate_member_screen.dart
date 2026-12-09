import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:flutter/material.dart' hide Text;
import '../../../../../core/network/api_client.dart';
import '../../../../../core/network/api_exceptions.dart';
import '../../../../../core/theme/app_colors.dart';
import '../../../../../core/theme/app_text_styles.dart';
import '../../../../../presentation/widgets/common/custom_app_bar.dart';
import '../../../../../presentation/widgets/common/custom_button.dart';
import '../../../../../presentation/widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';

/// The web's reason list (admin clubs/[id]/rotary-network/terminated-members/v2/add).
const kTerminationReasons = [
  'Lack of Participation',
  'Business Relocation',
  'Personal / Health',
  'Transfer to Other Club',
  'Resigned',
  'Other',
];

/// One line per thing the removal touches, from GET api/clubs/{id}/members/{mid}/removal-preview.
List<String> removalImpactLines(Map<String, dynamic> p) {
  List<Map<String, dynamic>> l(String k) => ((p[k] as List?) ?? const []).cast<Map<String, dynamic>>();
  final roles = ((p['rolesInThisClub'] as List?) ?? const []);
  return [
    if (p['isLastClub'] == true)
      'This is the member\'s last active club: their login will be disabled and all roles revoked.',
    if (p['isLastClub'] != true && l('otherClubs').isNotEmpty)
      'Other club memberships (${l('otherClubs').map((c) => c['clubName']).join(', ')}) will be preserved.',
    if (roles.isNotEmpty) 'Roles in this club removed: ${roles.join(', ')}.',
    for (final b in l('bodEntries')) 'Board of directors: ${b['designationName']} (${b['yearLabel']}).',
    for (final c in l('dcCommitteeMemberships')) 'District committee: ${c['designation']} (${c['yearLabel']}).',
    for (final g in l('dcGroupMemberships')) 'District group: ${g['groupName']}.',
    for (final s in l('subGroupMemberships')) 'Sub-group: ${s['subGroupName']}.',
  ];
}

/// Terminate an active member of this club (club admins): pick the member and a reason, see what the removal
/// touches, then DELETE api/clubs/{id}/members/{mid}. The server records today as the termination date.
class TerminateMemberScreen extends StatefulWidget {
  const TerminateMemberScreen({super.key, required this.clubId});
  final int clubId;

  @override
  State<TerminateMemberScreen> createState() => _TerminateMemberScreenState();
}

class _TerminateMemberScreenState extends State<TerminateMemberScreen> {
  final _api = ApiClient();
  final _searchCtrl = TextEditingController();
  List<Map<String, dynamic>> _results = const [];
  Map<String, dynamic>? _member;
  String? _reason;
  bool _searching = false;
  bool _busy = false;

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _search() async {
    final q = _searchCtrl.text.trim();
    if (q.isEmpty) return;
    setState(() => _searching = true);
    try {
      final resp = await _api.get<Map<String, dynamic>>('/api/clubs/${widget.clubId}/members',
          queryParams: {'page': 1, 'pageSize': 25, 'search': q}, fromJson: (j) => j as Map<String, dynamic>);
      final items = ((resp.data?['items'] as List?) ?? const []).cast<Map<String, dynamic>>();
      if (mounted) setState(() => _results = items.where((m) => m['membershipActive'] != false).toList());
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  int get _memberId => ((_member?['memberId'] ?? _member?['id']) as num).toInt();

  Future<void> _proceed() async {
    if (_member == null) return _toast('Please select a member to terminate.');
    final reason = _reason;
    if (reason == null) return _toast('Please select a termination reason.');
    setState(() => _busy = true);
    List<String> lines;
    String? warning;
    try {
      final p = await _api.get<Map<String, dynamic>>(
          '/api/clubs/${widget.clubId}/members/$_memberId/removal-preview',
          fromJson: (j) => j as Map<String, dynamic>);
      lines = removalImpactLines(p.data ?? const {});
    } on ApiException catch (e) {
      // Same as the web: the preview is informational; the delete has its own server-side checks.
      lines = const [];
      warning = 'Impact preview unavailable (${e.message}). You can still proceed.';
    }
    if (!mounted) return;
    setState(() => _busy = false);
    final ok = await showRowDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Terminate member'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (warning != null) Text(warning, style: AppTextStyles.caption.copyWith(color: AppColors.error)),
            Text.rich(TextSpan(text: 'Terminating ${_member?['memberName'] ?? ''} today ($reason).')),
            for (final l in lines)
              Padding(padding: const EdgeInsets.only(top: 6), child: Text(l, style: AppTextStyles.caption)),
          ]),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Terminate')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await _api.delete('/api/clubs/${widget.clubId}/members/$_memberId?reason=${Uri.encodeQueryComponent(reason)}');
      if (!mounted) return;
      _toast('The member has been terminated from this club.');
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = _member;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Terminate Member'),
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          const Text('Terminating ends the membership in this club only. The profile, login and other club '
              'memberships stay. Today\'s date and the reason are recorded, and board, district committee and '
              'sub-group entries for this club are removed.'),
          const SizedBox(height: 12),
          if (m == null) ...[
            TextField(
              controller: _searchCtrl,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: TranslationScope.of(context, 'Search active members by name, Rotary ID or email'),
                prefixIcon: const Icon(Icons.search),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
              ),
              onSubmitted: (_) => _search(),
            ),
            if (_searching) const Padding(padding: EdgeInsets.all(12), child: LoadingWidget()),
            for (final r in _results)
              ListTile(
                title: Text.rich(TextSpan(text: r['memberName'] as String? ?? '')),
                subtitle: Text.rich(TextSpan(text: [r['rotaryId'], r['emailId']].whereType<String>().join('  ·  '))),
                onTap: () => setState(() => _member = r),
              ),
          ] else
            ListTile(
              tileColor: Colors.white,
              title: Text.rich(TextSpan(text: m['memberName'] as String? ?? '')),
              subtitle: Text.rich(TextSpan(text: m['emailId'] as String? ?? '')),
              trailing: IconButton(
                  tooltip: 'Change member', icon: const Icon(Icons.close), onPressed: () => setState(() => _member = null)),
            ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _reason,
            decoration: const InputDecoration(labelText: 'Termination reason', border: OutlineInputBorder()),
            items: [for (final r in kTerminationReasons) DropdownMenuItem(value: r, child: Text(r))],
            onChanged: (v) => setState(() => _reason = v),
          ),
          const SizedBox(height: 16),
          CustomButton(
              label: 'Terminate', variant: ButtonVariant.danger, isLoading: _busy, onPressed: _busy ? null : _proceed),
        ],
      ),
    );
  }
}
