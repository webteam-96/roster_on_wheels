import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/confirmation_dialog.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/custom_button.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';
import 'rollover_selection.dart';

/// Year-end rollover for a club or district (`api/rollover/{club|district}/{id}`): what carries into the next
/// Rotary year, ticks for what to carry, apply, and undo of earlier runs (same as the web RolloverPanel).
/// The API refuses anyone without admin rights on both years.
class RolloverScreen extends StatefulWidget {
  const RolloverScreen({super.key, required this.isDistrict, required this.id});
  final bool isDistrict;
  final int id;

  @override
  State<RolloverScreen> createState() => _RolloverScreenState();
}

const _actionLabels = {'add': 'Will be added', 'exists': 'Already there', 'left': 'No longer in the club'};

class _RolloverScreenState extends State<RolloverScreen> {
  final _api = ApiClient();
  Map<String, dynamic>? _data;
  RolloverSelection? _sel;
  String? _error;
  bool _busy = false;

  String get _scope => widget.isDistrict ? 'district' : 'club';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await _api.get<Map<String, dynamic>>('/api/rollover/$_scope/${widget.id}',
          fromJson: (j) => j as Map<String, dynamic>);
      final d = res.data ?? const <String, dynamic>{};
      if (mounted) setState(() { _data = d; _sel = d['fromYear'] == null ? null : RolloverSelection.initial(d); _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not load the rollover preview.');
    }
  }

  void _toast(String msg) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));

  Future<void> _apply() async {
    final d = _data, sel = _sel;
    if (d == null || sel == null) return;
    final n = sel.changes(d);
    final ok = await ConfirmationDialog.show(context,
        title: 'Apply rollover',
        message: (d['toYear']?['label'] == null
                ? TranslationScope.of(context, 'Add {count} rows to the new year? You can undo this run later.')
                : TranslationScope.of(context, 'Add {count} rows to {year}? You can undo this run later.'))
            .replaceAll('{count}', '$n')
            .replaceAll('{year}', '${d['toYear']?['label']}'),
        confirmLabel: 'Confirm',
        confirmVariant: ButtonVariant.primary);
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      final r = await _api.post<Map<String, dynamic>>('/api/rollover/$_scope/${widget.id}/apply',
          body: sel.body(d), fromJson: (j) => j as Map<String, dynamic>);
      final changed = r.data?['changed'] ?? 0;
      _toast(changed == 0 ? 'Nothing new to carry over: everything ticked is already in the new year.' : '$changed changes made.');
      await _load();
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _undo(int runId) async {
    final ok = await ConfirmationDialog.show(context,
        title: 'Undo rollover',
        message: 'Remove only what this run added? It is refused while anything added or edited since then hangs off it.',
        confirmLabel: 'Undo');
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      final r = await _api.post<Map<String, dynamic>>('/api/rollover/runs/$runId/undo', fromJson: (j) => j as Map<String, dynamic>);
      _toast('Rollover undone: ${r.data?['removed'] ?? 0} rows removed from the new year.');
      await _load();
    } on ApiException catch (e) {
      _toast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  List<Map<String, dynamic>> _list(Object? v) => ((v as List?) ?? const []).cast<Map<String, dynamic>>();

  @override
  Widget build(BuildContext context) {
    final d = _data;
    final sel = _sel;
    final theme = Theme.of(context).textTheme;
    final changes = d != null && sel != null ? sel.changes(d) : 0;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Year-end Rollover'),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.event_repeat_outlined, title: 'Not available', subtitle: _error!)
          : d == null || sel == null
              ? const LoadingWidget()
              : RowRefresh(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(12),
                    children: [
                      Text('From ${d['fromYear']?['label'] ?? ''} into ${d['toYear']?['label'] ?? ''}', style: theme.titleMedium),
                      Text('Tick what to carry over. Nothing changes until you apply, and each run can be undone.', style: theme.bodySmall),
                      const SizedBox(height: 12),
                      Text('Committees', style: theme.titleSmall),
                      if (_list(d['committees']).isEmpty) const ListTile(dense: true, title: Text('No committees to carry over.')),
                      for (final c in _list(d['committees']))
                        ExpansionTile(
                          leading: Checkbox(
                            value: sel.committees[c['sourceId']] == true,
                            onChanged: _busy ? null : (v) => setState(() => sel.committees[c['sourceId'] as int] = v == true),
                          ),
                          title: Text.rich(TextSpan(text: c['name'] as String? ?? '')),
                          subtitle: Text(_actionLabels[c['action']] ?? ''),
                          children: [
                            for (final m in _list(c['members']))
                              CheckboxListTile(
                                dense: true,
                                value: m['action'] == 'add' && sel.members[m['key']] == true,
                                onChanged: _busy || m['action'] != 'add' || sel.committees[c['sourceId']] != true
                                    ? null
                                    : (v) => setState(() => sel.members[m['key'] as String] = v == true),
                                title: Text.rich(TextSpan(text: m['name'] as String? ?? '')),
                                subtitle: Text(_actionLabels[m['action']] ?? ''),
                              ),
                          ],
                        ),
                      if (d['ipp'] case final Map ipp) ...[
                        const SizedBox(height: 12),
                        Text('Immediate Past President', style: theme.titleSmall),
                        CheckboxListTile(
                          dense: true,
                          value: ipp['action'] == 'add' && sel.includeIpp,
                          onChanged: _busy || ipp['action'] != 'add' ? null : (v) => setState(() => sel.includeIpp = v == true),
                          title: Text.rich(TextSpan(text: ipp['name'] as String? ?? '')),
                          subtitle: Text(_actionLabels[ipp['action']] ?? ''),
                        ),
                      ],
                      if (_list(d['officers']).isNotEmpty) ...[
                        const SizedBox(height: 12),
                        Text('Keep these officers in the same office for ${d['toYear']?['label'] ?? ''}', style: theme.titleSmall),
                        for (final o in _list(d['officers']))
                          CheckboxListTile(
                            dense: true,
                            value: o['action'] == 'add' && sel.officers[o['sourceId']] == true,
                            onChanged: _busy || o['action'] != 'add'
                                ? null
                                : (v) => setState(() => sel.officers[o['sourceId'] as int] = v == true),
                            title: Text.rich(TextSpan(text: o['name'] as String? ?? '')),
                            subtitle: Text('${o['designation'] ?? ''}${o['action'] == 'add' ? '' : '. ${_actionLabels[o['action']] ?? ''}'}'),
                          ),
                      ],
                      const SizedBox(height: 12),
                      Text('Already in place for ${d['toYear']?['label'] ?? ''}', style: theme.titleSmall),
                      if (_list(d['incoming']).isEmpty) const ListTile(dense: true, title: Text('No officers entered yet.')),
                      for (final o in _list(d['incoming']))
                        ListTile(dense: true, title: Text.rich(TextSpan(text: o['name'] as String? ?? '')), subtitle: Text(o['designation'] as String? ?? '')),
                      const SizedBox(height: 12),
                      CustomButton(
                        label: changes == 0 ? 'Nothing to apply' : 'Apply $changes changes',
                        isLoading: _busy,
                        onPressed: _busy || changes == 0 ? null : _apply,
                      ),
                      const SizedBox(height: 16),
                      Text('Earlier rollovers', style: theme.titleSmall),
                      if (_list(d['runs']).isEmpty) const ListTile(dense: true, title: Text('No rollover has been run yet.')),
                      for (final r in _list(d['runs']))
                        ListTile(
                          dense: true,
                          title: Text('${(r['createdUtc'] as String? ?? '').split('T').first}${r['createdByName'] != null ? ', ${r['createdByName']}' : ''}'),
                          subtitle: Text(r['status'] == 'undone'
                              ? TranslationScope.of(context, '{summary}. Undone')
                                  .replaceAll('{summary}', rolloverSummaryText(r['summary'], (s) => TranslationScope.of(context, s)))
                              : rolloverSummaryText(r['summary'], (s) => TranslationScope.of(context, s))),
                          trailing: r['status'] == 'applied'
                              ? TextButton(onPressed: _busy ? null : () => _undo(r['runId'] as int), child: const Text('Undo'))
                              : null,
                        ),
                    ],
                  ),
                ),
    );
  }
}
