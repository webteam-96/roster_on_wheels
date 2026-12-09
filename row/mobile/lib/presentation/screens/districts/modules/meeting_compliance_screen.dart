import 'package:flutter/material.dart' hide Text;
import 'package:intl/intl.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_client.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/theme/app_text_styles.dart';
import 'package:rotary_flutter_app/core/utils/snackbar_utils.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/empty_state_widget.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/loading_widget.dart';

/// Meeting compliance (N8 Meetings), as the web's district-admin-dashboard/meeting-compliance page: meetings held by
/// each club in a month against the meetings-per-month rule. District managers set the district rule and per-club
/// numbers; a club's admins see their own club read-only. A meeting counts once its attendance is marked.
/// Callers open it only while the "meetings" feature is on.

/// "YYYY-MM" of the month before [now]: the last complete month, which the API also defaults to.
String lastCompleteMonth([DateTime? now]) {
  final n = now ?? DateTime.now();
  final d = DateTime(n.year, n.month - 1, 1);
  return '${d.year}-${d.month.toString().padLeft(2, '0')}';
}

/// "" is null (no club override), a whole number 0 to 31 is itself, anything else is invalid (-1).
int? parseMeetingCount(String value) {
  final v = value.trim();
  if (v.isEmpty) return null;
  final n = int.tryParse(v);
  return n != null && n >= 0 && n <= 31 ? n : -1;
}

String meetingMonthLabel(String month) {
  final d = DateTime.tryParse('$month-01');
  return d == null ? month : DateFormat('MMM yyyy').format(d);
}

const _statusLabel = {'met': 'Met', 'due': 'Due', 'missed': 'Missed'};

class MeetingComplianceScreen extends StatefulWidget {
  final int? districtId;
  final int? clubId;

  const MeetingComplianceScreen.district({super.key, required int this.districtId})
      : clubId = null;
  const MeetingComplianceScreen.club({super.key, required int this.clubId})
      : districtId = null;

  @override
  State<MeetingComplianceScreen> createState() =>
      _MeetingComplianceScreenState();
}

class _MeetingComplianceScreenState extends State<MeetingComplianceScreen> {
  final _api = ApiClient();
  final _defaultCtrl = TextEditingController();
  final Map<int, TextEditingController> _overrides = {};
  String _month = lastCompleteMonth();
  Map<String, dynamic>? _data;
  String? _error;
  bool _busy = false;

  bool get _isDistrict => widget.districtId != null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _defaultCtrl.dispose();
    for (final c in _overrides.values) {
      c.dispose();
    }
    super.dispose();
  }

  List<Map<String, dynamic>> get _clubs =>
      ((_data?['clubs'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();

  Future<void> _load() async {
    setState(() {
      _data = null;
      _error = null;
    });
    final path = _isDistrict
        ? '/api/districts/${widget.districtId}/meeting-compliance'
        : '/api/clubs/${widget.clubId}/meeting-compliance';
    try {
      final r = await _api.get<Map<String, dynamic>>(path,
          queryParams: {'month': _month},
          fromJson: (j) => j as Map<String, dynamic>);
      if (!mounted) return;
      final d = r.data ?? const <String, dynamic>{};
      setState(() => _data = d);
      _defaultCtrl.text = '${d['districtDefault'] ?? ''}';
      for (final c in _clubs) {
        final id = c['clubId'] as int;
        (_overrides[id] ??= TextEditingController()).text =
            c['isOverride'] == true ? '${c['required']}' : '';
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'Meeting compliance could not be loaded.');
    }
  }

  Future<void> _pickMonth() async {
    final cur = DateTime.parse('$_month-01');
    final picked = await showDatePicker(
      context: context,
      initialDate: cur,
      firstDate: DateTime(2020),
      lastDate: DateTime.now(),
      helpText: 'Pick any day in the month',
    );
    if (picked == null) return;
    setState(() => _month = '${picked.year}-${picked.month.toString().padLeft(2, '0')}');
    _load();
  }

  /// [clubId] null: the district rule (a number is required). A club's empty box clears its own number.
  Future<void> _save(String input, {int? clubId}) async {
    final count = parseMeetingCount(input);
    if (count == -1 || (clubId == null && count == null)) {
      SnackbarUtils.showError(context, 'Enter a whole number from 0 to 31.');
      return;
    }
    setState(() => _busy = true);
    try {
      await _api.put('/api/districts/${widget.districtId}/meeting-compliance/rule',
          body: {'clubId': clubId, 'meetingsPerMonth': count});
      if (!mounted) return;
      SnackbarUtils.showSuccess(
          context, clubId == null ? 'District rule saved.' : 'Club rule saved.');
      await _load();
    } catch (_) {
      if (mounted) SnackbarUtils.showError(context, 'The rule could not be saved.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Meeting compliance'),
      body: _error != null
          ? ErrorStateWidget(message: _error!, onRetry: _load)
          : data == null
              ? const ShimmerList(itemCount: 6, itemHeight: 72)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      Text(
                        'Meetings held by each club against the number required per month. '
                        'A meeting counts once its attendance is marked.',
                        style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: _pickMonth,
                        icon: const Icon(Icons.calendar_month_outlined, size: 18),
                        label: Text('Month: ${meetingMonthLabel(_month)}'),
                      ),
                      const SizedBox(height: 8),
                      _summary(data),
                      if (_isDistrict) ...[
                        const SizedBox(height: 16),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _defaultCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(
                                  labelText: 'District rule: meetings per month',
                                  isDense: true,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: _busy ? null : () => _save(_defaultCtrl.text),
                              child: const Text('Save rule'),
                            ),
                          ],
                        ),
                        if (data['districtDefaultIsSet'] != true)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text('Not set yet, so 2 a month applies.',
                                style: AppTextStyles.caption
                                    .copyWith(color: AppColors.textSecondary)),
                          ),
                      ],
                      const SizedBox(height: 16),
                      if (_clubs.isEmpty)
                        const EmptyStateWidget(
                          title: 'No active clubs in this district',
                          subtitle: 'Clubs show here with their meetings as soon as they are active.',
                          icon: Icons.groups_outlined,
                        )
                      else
                        for (final c in _clubs) _clubRow(c, data),
                    ],
                  ),
                ),
    );
  }

  Widget _summary(Map<String, dynamic> data) {
    final counts = {'met': 0, 'due': 0, 'missed': 0};
    for (final c in _clubs) {
      final s = c['status']?.toString() ?? '';
      if (counts.containsKey(s)) counts[s] = counts[s]! + 1;
    }
    return Text(
      _isDistrict
          ? '${counts['met']} of ${_clubs.length} clubs met the rule · '
              '${counts['due']} due · ${counts['missed']} missed · '
              '${data['districtDefault']} required per month'
          : '${data['districtDefault']} meetings required per month by the district',
      style: AppTextStyles.bodyMedium.copyWith(fontWeight: FontWeight.w600),
    );
  }

  Color _statusColor(String s) => switch (s) {
        'met' => AppColors.success,
        'missed' => AppColors.error,
        _ => Colors.amber.shade800,
      };

  Widget _clubRow(Map<String, dynamic> c, Map<String, dynamic> data) {
    final id = c['clubId'] as int;
    final held = (c['held'] as num?)?.toInt() ?? 0;
    final required = (c['required'] as num?)?.toInt() ?? 0;
    final status = c['status']?.toString() ?? '';
    final color = _statusColor(status);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(c['clubName']?.toString() ?? '',
                    style: AppTextStyles.bodyMedium.copyWith(fontWeight: FontWeight.w600)),
              ),
              Text(_statusLabel[status] ?? status,
                  style: AppTextStyles.caption.copyWith(color: color, fontWeight: FontWeight.w700)),
            ],
          ),
          const SizedBox(height: 6),
          Text('$held of $required${c['isOverride'] == true ? ' (club rule)' : ''}',
              style: AppTextStyles.caption),
          const SizedBox(height: 4),
          LinearProgressIndicator(
            value: required > 0 ? (held / required).clamp(0, 1).toDouble() : 1,
            color: color,
            backgroundColor: AppColors.border,
            minHeight: 4,
          ),
          if (_isDistrict) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                SizedBox(
                  width: 120,
                  child: TextField(
                    controller: _overrides[id],
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: 'Club rule',
                      hintText: '${data['districtDefault']}',
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                TextButton(
                  onPressed: _busy ? null : () => _save(_overrides[id]?.text ?? '', clubId: id),
                  child: const Text('Save'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
