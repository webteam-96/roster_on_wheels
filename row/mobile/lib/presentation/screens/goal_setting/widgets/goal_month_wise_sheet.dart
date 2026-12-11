import 'package:flutter/material.dart' hide Text;

import '../../../../core/network/api_exceptions.dart';
import '../../../../core/services/goal_setting_api.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../data/models/goal_setting_models.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// "Month-wise Collection, District N": mobile twin of web's
/// `DistrictMonthWiseReport`, opened from the district's own goal screen
/// (RIZones opens it from its oversight matrix, which ROW does not have).
/// Read-only.
///
/// One table per category: metric rows × month columns. Each month shows the
/// running Target and the running Achieved, then the final Achieved and
/// % Achievement.
Future<void> showGoalMonthWiseSheet(
  BuildContext context, {
  required int districtId,
  required String districtNumber,
  required int yearId,
  required List<GoalCategory> categories,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => DraggableScrollableSheet(
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, controller) => _MonthWiseSheet(
        districtId: districtId,
        districtNumber: districtNumber,
        yearId: yearId,
        categories: categories,
        scrollController: controller,
      ),
    ),
  );
}

class _MonthWiseSheet extends StatefulWidget {
  final int districtId;
  final String districtNumber;
  final int yearId;
  final List<GoalCategory> categories;
  final ScrollController scrollController;

  const _MonthWiseSheet({
    required this.districtId,
    required this.districtNumber,
    required this.yearId,
    required this.categories,
    required this.scrollController,
  });

  @override
  State<_MonthWiseSheet> createState() => _MonthWiseSheetState();
}

class _MonthWiseSheetState extends State<_MonthWiseSheet> {
  final GoalSettingApi _api = GoalSettingApi();

  /// categoryId → its form, or null when that category has nothing month-wise.
  final Map<int, GoalMonthlyForm?> _forms = {};
  bool _loading = true;
  String? _error;

  static const double _metricW = 168;
  static const double _numW = 84;
  // Each month is a Target | Achieved pair (2026-10-09); one sub-column each.
  static const double _mCol = 52;
  static const double _headerH = 46;
  static const double _rowH = 40;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      // All categories at once, as web does. A single category failing is
      // normal (it may collect nothing month-wise) and must not sink the rest,
      // so each is caught on its own.
      await Future.wait(widget.categories.map((c) async {
        try {
          _forms[c.id] = await _api.getDistrictMonthlyForm(c.id,
              yearId: widget.yearId, districtId: widget.districtId);
        } catch (e) {
          _forms[c.id] = null;
          // A 403 is the server's role gate and applies to every category -
          // surface it once rather than as four empty tables.
          if (e is ApiException && e.statusCode == 403) rethrow;
        }
      }));
      if (!mounted) return;
      setState(() => _loading = false);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = friendlyErrorMessage(e,
            fallback: 'Could not load month-wise collection.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      child: Column(
        children: [
          _header(),
          const Divider(height: 1, color: AppColors.slate100),
          Expanded(child: _body()),
        ],
      ),
    );
  }

  Widget _header() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
      child: Row(
        children: [
          const Icon(Icons.calendar_month_rounded,
              size: 19, color: AppColors.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Month-wise Collection',
                  style: AppFonts.body(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  widget.districtNumber.isEmpty
                      ? 'Read-only'
                      : 'District ${widget.districtNumber} · read-only',
                  style: AppFonts.body(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            icon: const Icon(Icons.close_rounded),
            color: AppColors.textSecondary,
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ),
    );
  }

  Widget _body() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator(color: AppColors.primary));
    }
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.lock_outline_rounded,
                  size: 34, color: AppColors.error),
              const SizedBox(height: 10),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: AppFonts.body(
                  fontSize: 12.5,
                  height: 1.4,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return ListView(
      controller: widget.scrollController,
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 24),
      children: [
        for (final c in widget.categories) _categoryBlock(c),
      ],
    );
  }

  Widget _categoryBlock(GoalCategory c) {
    final form = _forms[c.id];
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: const BoxDecoration(
              color: AppColors.rotaryBlue,
              borderRadius: BorderRadius.vertical(top: Radius.circular(10)),
            ),
            child: Text(
              c.name,
              style: AppFonts.body(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: Colors.white,
              ),
            ),
          ),
          if (form == null || form.fields.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              decoration: BoxDecoration(
                border: Border.all(color: AppColors.border),
                borderRadius:
                    const BorderRadius.vertical(bottom: Radius.circular(10)),
              ),
              child: Text(
                'No month-wise data for this category.',
                style: AppFonts.body(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textMuted,
                ),
              ),
            )
          else
            _table(form, c.name),
        ],
      ),
    );
  }

  /// Frozen Metric column + horizontally scrolling figures. Row heights are
  /// fixed constants: the two sides are separate widget trees and must line up
  /// to the pixel.
  Widget _table(GoalMonthlyForm form, String categoryName) {
    final months = form.months;
    // Web hides a Membership metric that is annual-only (RAG, Summary) from the
    // month-wise view; every other category keeps its annual-only rows, shown
    // with a value and empty months. The SAME filtered list feeds both the
    // frozen Metric column and the scrolling figures, or the two shear.
    final isMembership = categoryName.trim().toLowerCase() == 'membership';
    final fields = [
      for (final f in form.fields)
        if (!(!f.monthlyTracked && isMembership)) f,
    ];
    return Container(
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.border),
        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(10)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: _metricW,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _head('Metric', _metricW, align: TextAlign.left),
                for (var i = 0; i < fields.length; i++)
                  Container(
                    height: _rowH,
                    width: _metricW,
                    alignment: Alignment.centerLeft,
                    padding: const EdgeInsets.symmetric(horizontal: 9),
                    decoration: BoxDecoration(
                      color: i.isEven ? AppColors.surface : AppColors.slate50,
                      border: const Border(
                          bottom: BorderSide(
                              color: AppColors.slate100, width: 1)),
                    ),
                    child: Text(
                      fields[i].fieldLabel,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppFonts.body(
                        fontSize: 11,
                        height: 1.15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Container(width: 1, color: AppColors.slate100),
          Expanded(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      _head('As on July 1st', _numW),
                      _head('Target', _numW),
                      for (final m in months)
                        _monthHead(m.label, dim: !m.isAvailable),
                      _head('Achieved', _numW),
                      _head('% Achievement', _numW),
                    ],
                  ),
                  for (var i = 0; i < fields.length; i++)
                    _row(fields[i], months, i),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _row(GoalMonthlyField f, List<GoalMonthPeriod> months, int index) {
    final bg = index.isEven ? AppColors.surface : AppColors.slate50;

    // An annual-only field is listed with its value but EMPTY month cells -
    // it is never collected month by month, so a running figure would be a lie.
    if (!f.monthlyTracked) {
      return Container(
        height: _rowH,
        decoration: BoxDecoration(
          color: bg,
          border: const Border(
              bottom: BorderSide(color: AppColors.slate100, width: 1)),
        ),
        child: Row(
          children: [
            _cell('-', _numW, muted: true),
            _cell(f.displayText ?? fmtGoalNumber(f.annualTarget), _numW),
            for (final _ in months) const SizedBox(width: _mCol * 2),
            _cell('-', _numW, muted: true),
            _cell('-', _numW, muted: true),
          ],
        ),
      );
    }

    final cells = f.runningAchieved(months);
    final tgts = f.runningTargets(months);
    final achieved = f.achieved(months);
    return Container(
      height: _rowH,
      decoration: BoxDecoration(
        color: bg,
        border: const Border(
            bottom: BorderSide(color: AppColors.slate100, width: 1)),
      ),
      child: Row(
        children: [
          _cell(fmtGoalNumber(f.baseline), _numW, muted: true),
          _cell(fmtGoalNumber(f.annualTarget), _numW),
          // Each month: running Target (a plan, shown even for a month not yet
          // collectable) then the running Achieved (a dash until the month is
          // available).
          for (var j = 0; j < months.length; j++) ...[
            _cell(fmtGoalNumber(tgts[j]), _mCol, muted: true),
            _cell(fmtGoalNumber(cells[j]), _mCol),
          ],
          _cell(fmtGoalNumber(achieved), _numW, bold: true),
          _cell(f.pctAchievedText(achieved), _numW,
              bold: true, color: AppColors.success),
        ],
      ),
    );
  }

  Widget _head(
    String text,
    double width, {
    TextAlign align = TextAlign.right,
    bool dim = false,
  }) {
    return Container(
      width: width,
      height: _headerH,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
      alignment:
          align == TextAlign.left ? Alignment.centerLeft : Alignment.bottomRight,
      decoration: const BoxDecoration(
        color: AppColors.primaryDeep,
        border: Border(left: BorderSide(color: Colors.white24, width: 1)),
      ),
      child: Text(
        text,
        textAlign: align,
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
        style: AppFonts.body(
          fontSize: 9.5,
          height: 1.15,
          fontWeight: FontWeight.w700,
          color: dim ? Colors.white38 : Colors.white,
        ),
      ),
    );
  }

  /// A month's header: the month label on top, spanning its Target | Achieved
  /// sub-columns, with the two sub-labels beneath. Dimmed when the month cannot
  /// be collected yet, matching the single-figure headers.
  Widget _monthHead(String label, {bool dim = false}) {
    final fg = dim ? Colors.white38 : Colors.white;
    // Each sub-label takes HALF of whatever space the header has, not a
    // fixed `_mCol`. Two `_mCol` boxes come to 104px while the header's inner
    // width is 91: `_mCol * 2` minus its 12px padding and 1px left border -
    // so the pair overflowed by 13px on every build of this sheet.
    // scaleDown keeps them inside their half at any device text scale too.
    Widget sub(String t) => Expanded(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerRight,
            child: Text(
              t,
              maxLines: 1,
              style: AppFonts.body(
                fontSize: 8.5,
                fontWeight: FontWeight.w600,
                color: fg,
              ),
            ),
          ),
        );
    return Container(
      width: _mCol * 2,
      height: _headerH,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
      decoration: const BoxDecoration(
        color: AppColors.primaryDeep,
        border: Border(left: BorderSide(color: Colors.white24, width: 1)),
      ),
      // Both rows are Flexible + scaleDown, and the header keeps its fixed
      // 46px height. The month label and the Target|Ach. pair together exceed
      // that height from a device text scale of 1.2x: so a straight Column
      // here traded the horizontal overflow for a vertical one on the very
      // devices that reported it. Shrinking beats growing: raising _headerH
      // would push the whole table down and still break at a larger scale.
      // Verified clean from 1.0x to 2.4x.
      //
      // LayoutBuilder supplies the real inner width (the container's 104px less
      // its 12px padding and 1px left border) for the sub-label Row, which
      // FittedBox would otherwise hand an unbounded one.
      child: LayoutBuilder(
        builder: (context, constraints) => Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerRight,
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppFonts.body(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                    color: fg,
                  ),
                ),
              ),
            ),
            // mainAxisSize.min would starve the Expanded children: the Row has
            // to take the full header width for them to split it.
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: SizedBox(
                  width: constraints.maxWidth,
                  child: Row(children: [sub('Target'), sub('Ach.')]),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _cell(
    String text,
    double width, {
    bool bold = false,
    bool muted = false,
    Color? color,
  }) {
    return Container(
      width: width,
      alignment: Alignment.centerRight,
      padding: const EdgeInsets.symmetric(horizontal: 6),
      decoration: const BoxDecoration(
        border: Border(left: BorderSide(color: AppColors.slate100, width: 1)),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: AppFonts.body(
          fontSize: 11,
          fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
          color: color ??
              (muted || text == '-'
                  ? AppColors.textMuted
                  : AppColors.textPrimary),
        ),
      ),
    );
  }
}
