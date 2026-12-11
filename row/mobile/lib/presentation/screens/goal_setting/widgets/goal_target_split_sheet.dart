// Quarterly / Month-wise TARGETS: the mobile twin of the web's
// GoalTargetSplitPanel (components/dashboard/GoalTargetSplitPanel.tsx).
//
// Two buttons sit under the category tabs: Quarterly and Month-wise: and each
// opens a sheet laid out like the year-wise Goal Setting screen: one section per
// metric group, each row showing
//
//     as on July 1st        read-only, the same figure as the yearly screen
//     Target                EDITABLE: one box per quarter, or per month
//     Achieved              read-only, what happened in that period
//     % Achieved            read-only
//
// The YEARLY target is never touched here. What the split must add up to is
// the GROWTH (`splitBase`): the yearly target less the baseline already held -
// and the save is refused unless it matches exactly. Any shape is allowed:
// 3/3/3/3, 0/1/10/1, even 12/0/0/0. The boxes open on whatever the SERVER sent,
// which is the saved split, or an even spread of `splitBase` when nothing has
// been saved yet. The client never computes a split of its own.
//
// Only Membership and TRF reach this at all. Youth Service and Public Image are
// annual-only, so their form comes back with nothing monthly-tracked and the
// buttons never render: see [GoalTargetSplitButtons].
//
// Only a Club/District Admin of an editable year may edit; anyone else opens the
// same sheet with [readOnly] and gets no inputs and no Save. (RIZones also has an
// oversight read route for its goal roles; ROW has no goal roles, so it is left out.)

import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart';

import '../../../../core/network/api_exceptions.dart';
import '../../../../core/services/goal_setting_api.dart';
import '../../../../core/utils/snackbar_utils.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../data/models/goal_setting_models.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// Rotary year order: July → June.
const List<int> kSplitMonthOrder = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];

const Map<int, String> kSplitMonthLabel = {
  7: 'Jul', 8: 'Aug', 9: 'Sep', 10: 'Oct', 11: 'Nov', 12: 'Dec',
  1: 'Jan', 2: 'Feb', 3: 'Mar', 4: 'Apr', 5: 'May', 6: 'Jun',
};

const Map<int, String> kSplitQuarterLabel = {
  1: 'Q1 · Jul-Sep', 2: 'Q2 · Oct-Dec', 3: 'Q3 · Jan-Mar', 4: 'Q4 · Apr-Jun',
};

enum SplitPeriod { quarter, month }

extension SplitPeriodX on SplitPeriod {
  /// What the API expects in `period`.
  String get wire => this == SplitPeriod.quarter ? 'quarter' : 'month';

  /// The column keys, in display order.
  List<int> get keys =>
      this == SplitPeriod.quarter ? const [1, 2, 3, 4] : kSplitMonthOrder;

  String label(int key) => this == SplitPeriod.quarter
      ? (kSplitQuarterLabel[key] ?? 'Q$key')
      : (kSplitMonthLabel[key] ?? '$key');
}

/// One metric's entered split, ready for the API.
class GoalSplitFieldValues {
  final int fieldId;
  final Map<int, double?> values;
  const GoalSplitFieldValues({required this.fieldId, required this.values});

  Map<String, dynamic> toJson() => {
        'fieldId': fieldId,
        // The API keys this by int; JSON object keys are strings either way.
        'values': values.map((k, v) => MapEntry('$k', v)),
      };
}

/// What a refused split tells the user, straight from the server.
class GoalSplitError {
  final String fieldLabel;
  final double annualTarget;
  final double entered;
  final double difference;
  const GoalSplitError({
    required this.fieldLabel,
    required this.annualTarget,
    required this.entered,
    required this.difference,
  });

  factory GoalSplitError.fromJson(Map<String, dynamic> j) => GoalSplitError(
        fieldLabel: j['fieldLabel']?.toString() ?? '',
        annualTarget: (j['annualTarget'] as num?)?.toDouble() ?? 0,
        entered: (j['entered'] as num?)?.toDouble() ?? 0,
        difference: (j['difference'] as num?)?.toDouble() ?? 0,
      );
}

/// Opens the split sheet. [isDistrict] picks which endpoints are used.
Future<void> showGoalTargetSplitSheet(
  BuildContext context, {
  required SplitPeriod period,
  required bool isDistrict,
  required int categoryId,
  required int yearId,
  int? clubId,
  int? districtId,
  bool readOnly = false,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
    ),
    builder: (_) => _SplitSheet(
      period: period,
      isDistrict: isDistrict,
      categoryId: categoryId,
      yearId: yearId,
      clubId: clubId,
      districtId: districtId,
      readOnly: readOnly,
    ),
  );
}

class _SplitSheet extends StatefulWidget {
  final SplitPeriod period;
  final bool isDistrict;
  final int categoryId;
  final int yearId;
  final int? clubId;
  final int? districtId;
  final bool readOnly;
  const _SplitSheet({
    required this.period,
    required this.isDistrict,
    required this.categoryId,
    required this.yearId,
    this.clubId,
    this.districtId,
    required this.readOnly,
  });

  @override
  State<_SplitSheet> createState() => _SplitSheetState();
}

class _SplitSheetState extends State<_SplitSheet> {
  final _api = GoalSettingApi();

  GoalMonthlyForm? _form;
  bool _loading = true;
  bool _saving = false;
  String? _error;

  /// fieldId → period key → the text box.
  final Map<int, Map<int, TextEditingController>> _ctrls = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final row in _ctrls.values) {
      for (final c in row.values) {
        c.dispose();
      }
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final GoalMonthlyForm? f;
      if (widget.isDistrict) {
        f = await _api.getDistrictMonthlyForm(widget.categoryId,
            yearId: widget.yearId, districtId: widget.districtId);
      } else {
        f = await _api.getClubMonthlyForm(widget.categoryId,
            yearId: widget.yearId, clubId: widget.clubId);
      }
      if (!mounted) return;
      setState(() { _form = f; _loading = false; });
      if (f != null) _seedFromServer(f);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = friendlyErrorMessage(e, fallback: 'Could not load the targets.');
      });
    }
  }

  /// Fill the boxes with the split the SERVER sent.
  ///
  /// Never invent a distribution here. The server already returns an even
  /// spread of [GoalMonthlyField.splitBase] when nothing has been saved yet, so
  /// whatever arrives is either the entity's own plan or that spread. Computing
  /// a split client-side instead showed every reader a tidy 3/3/3/3 over the top
  /// of a district that had actually saved 12/0/0/0.
  void _seedFromServer(GoalMonthlyForm f) {
    final keys = widget.period.keys;
    for (final field in f.fields.where((x) => x.monthlyTracked)) {
      final saved = widget.period == SplitPeriod.quarter
          ? field.quarterlyTargets
          : field.monthlyTargets;
      _ctrls[field.fieldId] = {
        for (final k in keys)
          k: TextEditingController(
              text: saved[k] == null ? '' : _fmt(saved[k]!)),
      };
    }
    if (mounted) setState(() {});
  }

  static String _fmt(double v) =>
      v == v.roundToDouble() ? v.toInt().toString() : v.toString();

  double _enteredTotal(int fieldId) {
    final row = _ctrls[fieldId];
    if (row == null) return 0;
    var sum = 0.0;
    for (final c in row.values) {
      sum += double.tryParse(c.text.trim()) ?? 0;
    }
    return sum;
  }

  Future<void> _save() async {
    final f = _form;
    if (f == null) return;
    setState(() { _saving = true; _error = null; });
    try {
      final fields = <Map<String, dynamic>>[];
      for (final field in f.fields.where((x) => x.monthlyTracked)) {
        final row = _ctrls[field.fieldId];
        if (row == null) continue;
        fields.add(GoalSplitFieldValues(
          fieldId: field.fieldId,
          values: row.map((k, c) =>
              MapEntry(k, double.tryParse(c.text.trim()))),
        ).toJson());
      }
      final saved = await _api.saveTargetSplit(
        isDistrict: widget.isDistrict,
        categoryId: widget.categoryId,
        yearId: widget.yearId,
        period: widget.period.wire,
        fields: fields,
        clubId: widget.clubId,
        districtId: widget.districtId,
      );
      if (!mounted) return;
      setState(() { _form = saved; _saving = false; });
      SnackbarUtils.showSuccess(context, 'Targets saved.');
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      // The server's refusal names the metric and the gap: show it verbatim.
      setState(() {
        _saving = false;
        _error = friendlyErrorMessage(e, fallback: 'Could not save the split.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.period == SplitPeriod.quarter
        ? 'Quarterly targets'
        : 'Month-wise targets';
    return DraggableScrollableSheet(
      initialChildSize: 0.9,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, scrollCtrl) => Column(
        children: [
          // grabber + title
          const SizedBox(height: 8),
          Container(
            width: 36, height: 4,
            decoration: BoxDecoration(
              color: AppColors.border,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          style: const TextStyle(
                              fontSize: 16, fontWeight: FontWeight.w700)),
                      if (_form != null)
                        Text(
                          '${_form!.categoryName} · ${_form!.entityName} · ${_form!.yearLabel}',
                          style: const TextStyle(
                              fontSize: 12, color: AppColors.textSecondary),
                        ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ],
            ),
          ),
          if (!widget.readOnly)
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Text(
                'The yearly target is not changed here. The split must add up to the figure shown as To split.',
                style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
            ),
          if (_error != null)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.error.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(_error!,
                  style: const TextStyle(fontSize: 12.5, color: AppColors.error)),
            ),
          Expanded(child: _body(scrollCtrl)),
          if (!widget.readOnly && _form != null) _saveBar(),
        ],
      ),
    );
  }

  Widget _body(ScrollController scrollCtrl) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator(strokeWidth: 2));
    }
    final f = _form;
    final tracked = f?.fields.where((x) => x.monthlyTracked).toList() ?? const [];
    if (f == null || tracked.isEmpty) {
      // Youth Service and Public Image are annual-only: the form comes back
      // with nothing monthly-tracked. Not an error.
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'This category is set once a year, so it has no quarterly or monthly split.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary),
          ),
        ),
      );
    }

    // One section per metric group, mirroring the yearly screen.
    final groups = <String, List<GoalMonthlyField>>{};
    for (final x in tracked) {
      groups.putIfAbsent(x.groupName, () => []).add(x);
    }
    return ListView(
      controller: scrollCtrl,
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      children: [
        for (final entry in groups.entries) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(0, 14, 0, 6),
            child: Text(entry.key,
                style: const TextStyle(
                    fontSize: 13, fontWeight: FontWeight.w700)),
          ),
          for (final field in entry.value) _fieldCard(field),
        ],
      ],
    );
  }

  Widget _fieldCard(GoalMonthlyField field) {
    final keys = widget.period.keys;
    // The split must total the GROWTH, not the year-end figure. Membership's
    // yearly target is where the club wants to END UP and it already holds the
    // baseline, so 104 clubs today against a target of 108 means 4 to split, not
    // 108. The server computes the same thing as `splitBase` and refuses a save
    // that misses it, so this line decides whether the running total agrees with
    // the server or contradicts it.
    final target = field.splitBase ??
        ((field.annualTarget ?? 0) - (field.baseline ?? 0));
    final entered = _enteredTotal(field.fieldId);
    final diff = entered - target;
    final ok = diff.abs() < 0.0001;

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(field.fieldLabel,
              style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600)),
          const SizedBox(height: 2),
          Wrap(
            children: [
              Text('as on July 1st: ${fmtGoalNumber(field.baseline)}',
                  style: const TextStyle(
                      fontSize: 11.5, color: AppColors.textSecondary)),
              const SizedBox(width: 12),
              Text('Yearly target: ${fmtGoalNumber(field.annualTarget)}',
                  style: const TextStyle(
                      fontSize: 11.5, fontWeight: FontWeight.w600)),
              const SizedBox(width: 12),
              Text('To split: ${fmtGoalNumber(target)}',
                  style: const TextStyle(
                      fontSize: 11.5, fontWeight: FontWeight.w600)),
            ],
          ),
          const SizedBox(height: 10),
          // One box per period, side by side and scrollable: 12 months will not
          // fit a phone otherwise.
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final k in keys)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: _periodBox(field, k),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          // Live running total against the yearly target. The server refuses a
          // mismatch, so say so before the round trip rather than after it.
          Row(
            children: [
              Icon(ok ? Icons.check_circle : Icons.error_outline,
                  size: 15,
                  color: ok ? AppColors.success : AppColors.warning),
              const SizedBox(width: 6),
              Text(
                ok
                    ? 'Adds up to ${fmtGoalNumber(target)}'
                    : 'Adds up to ${fmtGoalNumber(entered)}, '
                        '${diff > 0 ? 'over' : 'short'} by ${fmtGoalNumber(diff.abs())}',
                style: TextStyle(
                  fontSize: 12,
                  color: ok ? AppColors.success : AppColors.warning,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _periodBox(GoalMonthlyField field, int key) {
    final ctrl = _ctrls[field.fieldId]?[key];
    // `monthly` is keyed by MONTH. Reading it with a quarter key 1..4 pulls
    // January to April and labels them Q1 to Q4; the quarter totals live in
    // their own map.
    final achieved = widget.period == SplitPeriod.quarter
        ? field.quarterlyAchieved[key]
        : field.monthly[key];
    return SizedBox(
      width: widget.period == SplitPeriod.quarter ? 108 : 86,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.period.label(key),
              style: const TextStyle(
                  fontSize: 11, color: AppColors.textSecondary)),
          const SizedBox(height: 4),
          if (widget.readOnly || ctrl == null)
            Container(
              height: 38,
              alignment: Alignment.centerLeft,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              decoration: BoxDecoration(
                color: AppColors.muted,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(ctrl?.text ?? '-',
                  style: const TextStyle(fontSize: 13)),
            )
          else
            SizedBox(
              height: 38,
              child: TextField(
                controller: ctrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                // Same two-decimal rule as the amount fields of the goal form.
                inputFormatters: [
                  FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d{0,2}')),
                ],
                style: const TextStyle(fontSize: 13),
                decoration: const InputDecoration(
                  isDense: true,
                  contentPadding: EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                  border: OutlineInputBorder(),
                ),
                // Re-run the running total on every keystroke.
                onChanged: (_) => setState(() {}),
              ),
            ),
          const SizedBox(height: 3),
          Text('Achieved ${fmtGoalNumber(achieved)}',
              style: const TextStyle(
                  fontSize: 10.5, color: AppColors.textSecondary)),
        ],
      ),
    );
  }

  Widget _saveBar() => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: _saving ? null : _save,
              icon: _saving
                  ? const SizedBox(
                      width: 16, height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.save_outlined, size: 18),
              label: Text(_saving ? 'Saving…' : 'Save targets'),
            ),
          ),
        ),
      );
}
