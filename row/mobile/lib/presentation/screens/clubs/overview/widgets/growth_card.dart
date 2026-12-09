import 'package:flutter/material.dart' hide Text;
import 'package:provider/provider.dart';
import '../../../../../core/features/feature_controller.dart';
import '../../../../../core/network/api_client.dart';
import '../../../../../core/network/api_exceptions.dart';
import '../../../../../core/theme/app_colors.dart';
import '../../../../providers/auth_provider.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';

/// "Enter a whole number from 0 to 1000." or null when [raw] is a valid growth target (web GrowthCard rule).
String? growthTargetError(String raw) {
  final n = int.tryParse(raw.trim());
  return n == null || n < 0 || n > 1000 ? 'Enter a whole number from 0 to 1000.' : null;
}

String _signed(int n) => n > 0 ? '+$n' : '$n';
String _label(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);

/// Membership growth for the Rotary year (web components/growth/GrowthCard, GET api/clubs/{id}/growth): target,
/// joined, left, net growth and the prospect pipeline; club managers set the target. Hidden when contacts_growth is
/// off or the call fails, like the web.
class GrowthCard extends StatefulWidget {
  const GrowthCard({super.key, required this.clubId, this.yearId});
  final int clubId;
  final int? yearId;

  @override
  State<GrowthCard> createState() => _GrowthCardState();
}

class _GrowthCardState extends State<GrowthCard> {
  final _api = ApiClient();
  Map<String, dynamic>? _g;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await _api.get<Map<String, dynamic>>('/api/clubs/${widget.clubId}/growth',
          queryParams: {if (widget.yearId != null) 'yearId': widget.yearId}, fromJson: (j) => j as Map<String, dynamic>);
      if (mounted) setState(() => _g = r.data);
    } on ApiException {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _editTarget(Map<String, dynamic> g) async {
    final ctrl = TextEditingController(text: g['target']?.toString() ?? '');
    String? error;
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setD) => AlertDialog(
          title: const Text('Growth target'),
          content: TextField(
            controller: ctrl,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(labelText: 'Net new members this year', errorText: error),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            TextButton(
              onPressed: () async {
                final e = growthTargetError(ctrl.text);
                if (e != null) {
                  setD(() => error = e);
                  return;
                }
                try {
                  await _api.put('/api/clubs/${widget.clubId}/growth/target',
                      body: {'yearId': g['yearId'], 'target': int.parse(ctrl.text.trim())});
                  if (ctx.mounted) Navigator.pop(ctx, true);
                } on ApiException catch (ex) {
                  setD(() => error = ex.message);
                }
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
    if (saved == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final g = _g;
    if (!context.watch<FeatureController>().isOn('contacts_growth') || _failed || g == null) {
      return const SizedBox.shrink();
    }
    final canManage = context.watch<AuthProvider>().isClubAdminOf(widget.clubId);
    final stages = ((g['prospectsByStage'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final target = g['target'];
    final style = AppFonts.body(fontSize: 13, color: AppColors.slate500);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.slate200),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('Membership growth', style: AppFonts.body(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
        Text('RY ${g['yearLabel'] ?? ''}: members who joined minus members who left', style: style),
        const SizedBox(height: 10),
        Text(
            (target != null
                    ? TranslationScope.of(context, '{net} net growth of a {target} member target')
                    : TranslationScope.of(context, '{net} net growth, no target set'))
                .replaceAll('{net}', _signed((g['netGrowth'] as num? ?? 0).toInt()))
                .replaceAll('{target}', '$target'),
            style: AppFonts.body(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.textPrimary)),
        if (g['progressPercent'] is num) ...[
          const SizedBox(height: 6),
          LinearProgressIndicator(value: ((g['progressPercent'] as num) / 100).clamp(0, 1).toDouble()),
          Text('${g['progressPercent']}% of the target', style: style),
        ],
        const SizedBox(height: 8),
        Row(children: [
          for (final (t, v) in [('Target', target ?? 'Not set'), ('Joined', g['joined']), ('Left', g['terminated'])])
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(t, style: style),
                Text('${v ?? 0}', style: AppFonts.body(fontSize: 15, fontWeight: FontWeight.w700, color: AppColors.textPrimary)),
              ]),
            ),
        ]),
        if (stages.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text('Prospect pipeline', style: style),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final s in stages) Chip(label: Text('${_label('${s['stage']}')} ${s['count']}'), visualDensity: VisualDensity.compact),
          ]),
        ],
        if (canManage)
          TextButton(
            onPressed: () => _editTarget(g),
            child: Text(target == null ? 'Set the growth target' : 'Change the target'),
          ),
      ]),
    );
  }
}
