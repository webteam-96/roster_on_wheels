import 'package:flutter/material.dart' hide Text;
import 'package:intl/intl.dart';
import '../../../core/network/api_client.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/confirmation_dialog.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import '../../widgets/common/custom_drawer.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------
bool _asBool(dynamic v) {
  if (v is bool) return v;
  if (v is num) return v != 0;
  if (v is String) {
    final s = v.toLowerCase().trim();
    return s == 'true' || s == '1' || s == 'yes';
  }
  return false;
}

class _RotaryYear {
  final int id;
  final String yearName;
  final DateTime? startDate;
  final DateTime? endDate;
  final bool isCurrent;

  const _RotaryYear({
    required this.id,
    required this.yearName,
    this.startDate,
    this.endDate,
    this.isCurrent = false,
  });

  factory _RotaryYear.fromJson(Map<String, dynamic> j) => _RotaryYear(
        id: j['id'] as int? ?? 0,
        yearName: j['yearName'] as String? ?? j['name'] as String? ?? '',
        startDate: j['startDate'] != null ? DateTime.tryParse(j['startDate'] as String) : null,
        endDate: j['endDate'] != null ? DateTime.tryParse(j['endDate'] as String) : null,
        isCurrent: _asBool(j['isCurrent']),
      );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------
class RotaryYearsScreen extends StatefulWidget {
  const RotaryYearsScreen({super.key});

  @override
  State<RotaryYearsScreen> createState() => _RotaryYearsScreenState();
}

class _RotaryYearsScreenState extends State<RotaryYearsScreen> {
  final _api = ApiClient();
  final _df = DateFormat('dd MMM yyyy');

  List<_RotaryYear> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _fetch();
  }

  Future<void> _fetch() async {
    setState(() { _loading = true; _error = null; });
    try {
      final resp = await _api.get<Map<String, dynamic>>(
        '/api/rotary-years',
        fromJson: (j) => j as Map<String, dynamic>,
      );
      final data = resp.data ?? {};
      final rawItems = data['items'] as List<dynamic>? ?? (data['data'] as List<dynamic>?) ?? [];
      setState(() {
        _items = rawItems.map((e) => _RotaryYear.fromJson(e as Map<String, dynamic>)).toList();
        _loading = false;
      });
    } catch (e) {
      setState(() { _error = e.toString(); _loading = false; });
    }
  }

  // Same as the web (Settings > Rotary Years): years are added one at a time after the last one; the API has no
  // edit or delete for a Rotary year.
  Future<void> _addNext() async {
    final ok = await ConfirmationDialog.show(
      context,
      title: 'Add next Rotary year',
      message: 'Add the Rotary year after the latest one?',
    );
    if (!ok) return;
    try {
      await _api.post('/api/rotary-years/add-next');
      await _fetch();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Rotary year added'), backgroundColor: AppColors.success),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not add the year: $e'), backgroundColor: AppColors.error),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Rotary Years'),
      drawer: const CustomDrawer(),
      floatingActionButton: FloatingActionButton(
        onPressed: _addNext,
        tooltip: 'Add next Rotary year',
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.add, color: Colors.white),
      ),
      body: _loading
          ? const ShimmerList(itemCount: 6, itemHeight: 80)
          : _error != null
              ? ErrorStateWidget(message: _error!, onRetry: _fetch)
              : _items.isEmpty
                  ? EmptyStateWidget(
                      title: 'No Rotary Years',
                      subtitle: 'Tap + to add the next Rotary year.',
                      icon: Icons.calendar_today_outlined,
                      actionLabel: 'Add Year',
                      onAction: _addNext,
                    )
                  : RowRefresh(
                      color: AppColors.primary,
                      onRefresh: _fetch,
                      child: RowListView.separated(
                        padding: (const EdgeInsets.all(16)).add(const EdgeInsets.only(bottom: 88)),
                        itemCount: _items.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (ctx, i) {
                          final item = _items[i];
                          return _RotaryYearCard(
                            item: item,
                            df: _df,
                          );
                        },
                      ),
                    ),
    );
  }
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
class _RotaryYearCard extends StatelessWidget {
  final _RotaryYear item;
  final DateFormat df;
  const _RotaryYearCard({required this.item, required this.df});

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: BorderSide(color: item.isCurrent ? AppColors.primary : AppColors.border),
      ),
      color: AppColors.surface,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: item.isCurrent ? AppColors.primaryLight : AppColors.muted,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(
                Icons.calendar_today_outlined,
                size: 20,
                color: item.isCurrent ? AppColors.primary : AppColors.textSecondary,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(item.yearName, style: AppTextStyles.bodyMedium),
                      if (item.isCurrent) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.success.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            'Current',
                            style: AppTextStyles.caption.copyWith(color: AppColors.success, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (item.startDate != null || item.endDate != null)
                    Text(
                      [
                        if (item.startDate != null) df.format(item.startDate!),
                        if (item.endDate != null) df.format(item.endDate!),
                      ].join(' - '),
                      style: AppTextStyles.caption,
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
