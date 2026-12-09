import 'package:flutter/material.dart' hide Text;
import 'package:flutter/widgets.dart' as w;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/file_download_utils.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

// Report definition helpers: the same rules as the web builder (admin/src/lib/customReports.ts);
// the server (api/Services/CustomReportQuery.cs) enforces them and the field whitelist.

const reportOpLabels = {
  'eq': 'is', 'neq': 'is not', 'contains': 'contains', 'gt': 'is more than', 'gte': 'is at least',
  'lt': 'is less than', 'lte': 'is at most', 'empty': 'is empty', 'notempty': 'is not empty',
};

/// The operators that make sense for a field type (same rule as the server).
List<String> reportOpsFor(String type) => switch (type) {
      'text' => const ['eq', 'neq', 'contains', 'empty', 'notempty'],
      'bool' => const ['eq'],
      _ => const ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'notempty'],
    };

bool reportNeedsValue(String op) => op != 'empty' && op != 'notempty';

Map<String, dynamic> emptyReportDefinition(String source) => {
      'source': source, 'columns': <String>[], 'filters': <Map<String, dynamic>>[], 'sortBy': null,
      'sortDesc': false, 'groupBy': null, 'sumFields': <String>[], 'yearId': null,
    };

/// A saved definition as an editable copy with every key present.
Map<String, dynamic> copyReportDefinition(Map<String, dynamic> d) => {
      ...emptyReportDefinition(d['source'] as String? ?? 'members'),
      ...d,
      'columns': [...((d['columns'] as List?) ?? const []).cast<String>()],
      'filters': [for (final f in ((d['filters'] as List?) ?? const [])) Map<String, dynamic>.from(f as Map)],
      'sumFields': [...((d['sumFields'] as List?) ?? const []).cast<String>()],
    };

/// A new filter on [field] with its first operator.
Map<String, dynamic> newReportFilter(Map<String, dynamic> field) {
  final type = field['type'] as String? ?? 'text';
  return {'field': field['key'], 'op': reportOpsFor(type).first, 'value': type == 'bool' ? 'true' : ''};
}

/// Switches [d] to [source], dropping what does not belong to its [fields]. The year only applies to projects.
Map<String, dynamic> switchReportSource(Map<String, dynamic> d, String source, List<Map<String, dynamic>> fields) {
  final keys = {for (final f in fields) f['key'] as String};
  final numbers = {for (final f in fields) if (f['type'] == 'number') f['key'] as String};
  final sortBy = d['sortBy'] as String?;
  final groupBy = d['groupBy'] as String?;
  return {
    ...d,
    'source': source,
    'yearId': source == 'projects' ? d['yearId'] : null,
    'columns': [for (final c in (d['columns'] as List).cast<String>()) if (keys.contains(c)) c],
    'filters': [for (final f in (d['filters'] as List).cast<Map<String, dynamic>>()) if (keys.contains(f['field'])) f],
    'sortBy': sortBy != null && (keys.contains(sortBy) || sortBy == 'count') ? sortBy : null,
    'groupBy': groupBy != null && keys.contains(groupBy) ? groupBy : null,
    'sumFields': [for (final s in (d['sumFields'] as List).cast<String>()) if (numbers.contains(s)) s],
  };
}

/// A problem the server would reject, said before the round trip; null when the definition can run.
String? reportDefinitionProblem(Map<String, dynamic> d) {
  final source = d['source'] as String?;
  if (source == null || source.isEmpty) return 'Choose a source.';
  if (d['groupBy'] == null && (d['columns'] as List).isEmpty) {
    return 'Choose at least one column, or a field to group by.';
  }
  final missing = (d['filters'] as List).cast<Map<String, dynamic>>().any(
      (f) => reportNeedsValue(f['op'] as String) && ((f['value'] as String?) ?? '').trim().isEmpty);
  return missing ? 'Every filter needs a value.' : null;
}

/// Body of POST / PUT `custom-reports` (SaveCustomReportDto).
Map<String, dynamic> reportSaveBody({
  required String name,
  required Map<String, dynamic> definition,
  required bool monthly,
  required int day,
  required String format,
}) =>
    {'name': name.trim(), 'definition': definition, 'scheduleMonthly': monthly, 'scheduleDay': day, 'scheduleFormat': format};

const _formats = [('xlsx', 'Excel'), ('csv', 'CSV'), ('pdf', 'PDF')];

String _errorText(Object e, String fallback) => e is ApiException ? e.message : fallback;

/// The club's or district's report builder (`api/{clubs|districts}/{id}/custom-reports`), for its officers: build a
/// report in four steps (columns, filters, group and sort), run it, export it, save it and email it monthly.
/// The API decides who may use it (club officers for a club, district officers for a district).
class CustomReportsScreen extends StatefulWidget {
  const CustomReportsScreen({super.key, required this.isDistrict, required this.id});
  final bool isDistrict;
  final int id;

  @override
  State<CustomReportsScreen> createState() => _CustomReportsScreenState();
}

class _CustomReportsScreenState extends State<CustomReportsScreen> {
  final _api = ApiClient();
  List<Map<String, dynamic>>? _reports;
  String? _error;

  String get _base => '/api/${widget.isDistrict ? 'districts' : 'clubs'}/${widget.id}/custom-reports';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await _api.get<List<dynamic>>(_base, fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() => _reports = (res.data ?? const []).cast<Map<String, dynamic>>());
    } catch (e) {
      if (mounted) setState(() => _error = _errorText(e, 'Could not load the reports.'));
    }
  }

  Future<void> _openBuilder([Map<String, dynamic>? report]) async {
    await Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => ReportBuilderScreen(base: _base, isDistrict: widget.isDistrict, report: report)));
    _load();
  }

  Future<void> _send(Map<String, dynamic> r) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final res = await _api.post<Map<String, dynamic>>('$_base/${r['id']}/send', fromJson: (j) => j as Map<String, dynamic>);
      messenger.showSnackBar(SnackBar(content: Text('Sent to ${res.data?['sent'] ?? 0} officer(s).')));
      _load();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: w.Text(_errorText(e, 'Could not send the report.'))));
    }
  }

  Future<void> _delete(Map<String, dynamic> r) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete this report?'),
        content: w.Text(r['name'] as String? ?? ''),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Delete')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await _api.delete<dynamic>('$_base/${r['id']}');
      _load();
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: w.Text(_errorText(e, 'Could not delete the report.'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = _reports;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Report Builder'),
      floatingActionButton: _error != null || list == null
          ? null
          : FloatingActionButton.extended(
              onPressed: () => _openBuilder(),
              icon: const Icon(Icons.add),
              label: const Text('New report'),
            ),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.table_chart_outlined, title: 'Not available', subtitle: _error!)
          : list == null
              ? const LoadingWidget()
              : list.isEmpty
                  ? const EmptyStateWidget(
                      icon: Icons.table_chart_outlined,
                      title: 'No saved reports',
                      subtitle: 'Build one, give it a name and save it to run it again or email it every month.')
                  : RowRefresh(
                      onRefresh: _load,
                      child: RowListView.separated(
                        padding: const EdgeInsets.fromLTRB(12, 12, 12, 88),
                        itemCount: list.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (ctx, i) {
                          final r = list[i];
                          final monthly = r['scheduleMonthly'] == true;
                          return ListTile(
                            leading: const Icon(Icons.table_chart_outlined),
                            title: w.Text(r['name'] as String? ?? ''),
                            subtitle: Text(monthly
                                ? 'Emailed to officers on day ${r['scheduleDay'] ?? 1} of each month'
                                : 'Not scheduled'),
                            onTap: () => _openBuilder(r),
                            trailing: PopupMenuButton<String>(
                              tooltip: 'Report actions',
                              onSelected: (v) {
                                if (v == 'run') {
                                  Navigator.of(ctx).push(MaterialPageRoute(
                                      builder: (_) => ReportResultScreen(
                                          base: _base,
                                          title: r['name'] as String? ?? 'Report',
                                          definition: r['definition'] as Map<String, dynamic>? ?? const {},
                                          reportId: r['id'] as int?)));
                                } else if (v == 'send') {
                                  _send(r);
                                } else if (v == 'delete') {
                                  _delete(r);
                                }
                              },
                              itemBuilder: (_) => const [
                                PopupMenuItem(value: 'run', child: Text('Run')),
                                PopupMenuItem(value: 'send', child: Text('Email officers now')),
                                PopupMenuItem(value: 'delete', child: Text('Delete')),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}

/// Builds (or edits) one report: name and source, columns, filters, group and sort, monthly email.
class ReportBuilderScreen extends StatefulWidget {
  const ReportBuilderScreen({super.key, required this.base, required this.isDistrict, this.report});
  final String base;
  final bool isDistrict;
  final Map<String, dynamic>? report;

  @override
  State<ReportBuilderScreen> createState() => _ReportBuilderScreenState();
}

class _ReportBuilderScreenState extends State<ReportBuilderScreen> {
  final _api = ApiClient();
  final _name = TextEditingController();
  List<Map<String, dynamic>>? _catalog;
  List<Map<String, dynamic>> _years = const [];
  String? _loadError;
  int? _editingId;
  late Map<String, dynamic> _def;
  bool _monthly = false;
  int _day = 1;
  String _format = 'xlsx';
  int _step = 0;
  String? _busy;

  @override
  void initState() {
    super.initState();
    final r = widget.report;
    _def = r == null ? emptyReportDefinition('members') : copyReportDefinition(r['definition'] as Map<String, dynamic>);
    if (r != null) {
      _editingId = r['id'] as int?;
      _name.text = r['name'] as String? ?? '';
      _monthly = r['scheduleMonthly'] == true;
      _day = (r['scheduleDay'] as num?)?.toInt() ?? 1;
      _format = r['scheduleFormat'] as String? ?? 'xlsx';
    }
    _api.get<List<dynamic>>('${widget.base}/catalog', fromJson: (j) => j as List<dynamic>).then((res) {
      final cat = (res.data ?? const []).cast<Map<String, dynamic>>();
      if (!mounted) return;
      setState(() {
        _catalog = cat;
        if (r == null && cat.isNotEmpty && !cat.any((s) => s['key'] == _def['source'])) {
          _def = emptyReportDefinition(cat.first['key'] as String);
        }
      });
    }).catchError((Object e) {
      if (mounted) setState(() => _loadError = _errorText(e, 'Could not load the report builder.'));
    });
    _api.get<List<dynamic>>('/api/rotary-years', fromJson: (j) => j as List<dynamic>).then((res) {
      if (mounted) setState(() => _years = (res.data ?? const []).cast<Map<String, dynamic>>());
    }).catchError((Object _) {});
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _fields {
    final s = _catalog?.where((s) => s['key'] == _def['source']).firstOrNull;
    return ((s?['fields'] as List?) ?? const []).cast<Map<String, dynamic>>();
  }

  Map<String, dynamic>? _field(String? key) => _fields.where((f) => f['key'] == key).firstOrNull;
  List<String> get _columns => (_def['columns'] as List).cast<String>();
  List<Map<String, dynamic>> get _filters => (_def['filters'] as List).cast<Map<String, dynamic>>();
  List<String> get _sums => (_def['sumFields'] as List).cast<String>();

  void _toggle(List<String> list, String key) => setState(() => list.contains(key) ? list.remove(key) : list.add(key));

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: w.Text(text)));

  void _run() {
    final problem = reportDefinitionProblem(_def);
    if (problem != null) return _say(problem);
    Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => ReportResultScreen(
            base: widget.base, title: _name.text.trim().isEmpty ? 'Report' : _name.text.trim(), definition: _def)));
  }

  Future<void> _save() async {
    final problem = reportDefinitionProblem(_def) ?? (_name.text.trim().isEmpty ? 'Give the report a name.' : null);
    if (problem != null) return _say(problem);
    setState(() => _busy = 'save');
    final body = reportSaveBody(name: _name.text, definition: _def, monthly: _monthly, day: _day, format: _format);
    try {
      final res = _editingId == null
          ? await _api.post<Map<String, dynamic>>(widget.base, body: body, fromJson: (j) => j as Map<String, dynamic>)
          : await _api.put<Map<String, dynamic>>('${widget.base}/$_editingId',
              body: body, fromJson: (j) => j as Map<String, dynamic>);
      _editingId = (res.data?['id'] as num?)?.toInt() ?? _editingId;
      if (mounted) _say('Report saved.');
    } catch (e) {
      if (mounted) _say(_errorText(e, 'Could not save the report.'));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _download(String format) async {
    final problem = reportDefinitionProblem(_def);
    if (problem != null) return _say(problem);
    final source = _catalog?.where((s) => s['key'] == _def['source']).firstOrNull;
    final title = _name.text.trim().isNotEmpty ? _name.text.trim() : (source?['label'] as String? ?? 'Report');
    setState(() => _busy = 'export');
    try {
      final bytes = await _api.postBytes('${widget.base}/export',
          body: _def, queryParams: {'format': format, 'title': title});
      final file = '${title.replaceAll(RegExp(r'[^\w-]+'), '-').toLowerCase()}.$format';
      await saveAndOpenBytes(bytes, file);
    } on FileOpenException catch (e) {
      if (mounted) _say(e.message);
    } catch (_) {
      if (mounted) _say('Could not export the report.');
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Widget _dropdown<T>({
    required String label,
    required T value,
    required List<(T, String)> options,
    required ValueChanged<T?> onChanged,
  }) =>
      DropdownButtonFormField<T>(
        // Keyed by value: initialValue is read once, and steps (source switch, group change) reset it from outside.
        key: ValueKey('$label:$value'),
        initialValue: options.any((o) => o.$1 == value) ? value : null,
        isExpanded: true,
        decoration: InputDecoration(labelText: label, border: const OutlineInputBorder(), isDense: true),
        items: [
          for (final o in options)
            DropdownMenuItem(value: o.$1, child: w.Text(o.$2, overflow: TextOverflow.ellipsis)),
        ],
        onChanged: onChanged,
      );

  Widget _filterRow(Map<String, dynamic> flt) {
    final type = _field(flt['field'] as String?)?['type'] as String? ?? 'text';
    final op = flt['op'] as String;
    Widget? value;
    if (reportNeedsValue(op)) {
      if (type == 'bool') {
        value = _dropdown<String>(
            label: 'Value',
            value: flt['value'] as String? ?? 'true',
            options: const [('true', 'Yes'), ('false', 'No')],
            onChanged: (v) => setState(() => flt['value'] = v));
      } else if (type == 'date') {
        final v = flt['value'] as String? ?? '';
        value = OutlinedButton.icon(
          icon: const Icon(Icons.event_outlined),
          label: v.isEmpty ? const Text('Pick a date') : w.Text(v),
          onPressed: () async {
            final picked = await showDatePicker(
                context: context,
                initialDate: DateTime.tryParse(v) ?? DateTime.now(),
                firstDate: DateTime(1900),
                lastDate: DateTime(2100));
            if (picked != null) {
              setState(() => flt['value'] = picked.toIso8601String().substring(0, 10));
            }
          },
        );
      } else {
        value = TextFormField(
          initialValue: flt['value'] as String? ?? '',
          maxLength: 200,
          keyboardType: type == 'number' ? const TextInputType.numberWithOptions(decimal: true) : TextInputType.text,
          decoration: const InputDecoration(labelText: 'Value', border: OutlineInputBorder(), isDense: true, counterText: ''),
          onChanged: (v) => flt['value'] = v,
        );
      }
    }
    return Padding(
      key: ObjectKey(flt),
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(children: [
        Row(children: [
          Expanded(
            child: _dropdown<String>(
              label: 'Field',
              value: flt['field'] as String,
              options: [for (final f in _fields) (f['key'] as String, f['label'] as String? ?? '')],
              onChanged: (v) {
                final f = _field(v);
                if (f != null) setState(() => flt.addAll(newReportFilter(f)));
              },
            ),
          ),
          IconButton(
              tooltip: 'Remove filter',
              icon: const Icon(Icons.close),
              onPressed: () => setState(() => _filters.remove(flt))),
        ]),
        const SizedBox(height: 8),
        _dropdown<String>(
            label: 'Condition',
            value: op,
            options: [for (final o in reportOpsFor(type)) (o, reportOpLabels[o] ?? o)],
            onChanged: (v) => setState(() => flt['op'] = v ?? op)),
        if (value != null) ...[const SizedBox(height: 8), SizedBox(width: double.infinity, child: value)],
      ]),
    );
  }

  List<Step> _steps() {
    final fields = _fields;
    final fieldOptions = [for (final f in fields) (f['key'] as String, f['label'] as String? ?? '')];
    final groupBy = _def['groupBy'] as String?;
    final numberFields = fields.where((f) => f['type'] == 'number').toList();
    final source = _def['source'] as String;
    return [
      Step(
        title: const Text('Name and source'),
        isActive: _step >= 0,
        content: Column(children: [
          TextField(
            controller: _name,
            maxLength: 150,
            decoration: const InputDecoration(labelText: 'Report name', border: OutlineInputBorder(), isDense: true),
          ),
          const SizedBox(height: 8),
          _dropdown<String>(
            label: 'Source',
            value: source,
            options: [for (final s in _catalog ?? const <Map<String, dynamic>>[]) (s['key'] as String, s['label'] as String? ?? '')],
            onChanged: (v) {
              if (v == null) return;
              final next = _catalog?.where((s) => s['key'] == v).firstOrNull;
              setState(() => _def = switchReportSource(
                  _def, v, ((next?['fields'] as List?) ?? const []).cast<Map<String, dynamic>>()));
            },
          ),
          if (source == 'projects') ...[
            const SizedBox(height: 12),
            _dropdown<int?>(
              label: 'Rotary year',
              value: (_def['yearId'] as num?)?.toInt(),
              options: [(null, 'Current year'), for (final y in _years) ((y['id'] as num).toInt(), y['yearLabel'] as String? ?? '')],
              onChanged: (v) => setState(() => _def['yearId'] = v),
            ),
          ],
        ]),
      ),
      Step(
        title: const Text('Columns'),
        subtitle: Text('${_columns.length} of ${fields.length} chosen'),
        isActive: _step >= 1,
        content: Column(children: [
          for (final f in fields)
            CheckboxListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _columns.contains(f['key']),
              title: w.Text(f['label'] as String? ?? ''),
              onChanged: (_) => _toggle(_columns, f['key'] as String),
            ),
        ]),
      ),
      Step(
        title: const Text('Filters'),
        subtitle: _filters.isEmpty ? const Text('No filters: every row in scope is included.') : null,
        isActive: _step >= 2,
        content: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          for (final flt in _filters) _filterRow(flt),
          if (fields.isNotEmpty && _filters.length < 20)
            OutlinedButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Add filter'),
              onPressed: () => setState(() => _filters.add(newReportFilter(fields.first))),
            ),
        ]),
      ),
      Step(
        title: const Text('Group and sort'),
        isActive: _step >= 3,
        content: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _dropdown<String?>(
            label: 'Group by',
            value: groupBy,
            options: [(null, 'No grouping (one row each)'), ...fieldOptions],
            onChanged: (v) => setState(() {
              _def['groupBy'] = v;
              if (v == null) _sums.clear();
              _def['sortBy'] = null;
            }),
          ),
          const SizedBox(height: 12),
          _dropdown<String?>(
            label: 'Sort by',
            value: _def['sortBy'] as String?,
            options: [
              (null, groupBy != null ? 'Group value' : 'No sorting'),
              if (groupBy != null) ...[
                ('count', 'Count'),
                for (final k in _sums) (k, 'Total ${(_field(k)?['label'] as String? ?? k).toLowerCase()}'),
              ] else
                ...fieldOptions,
            ],
            onChanged: (v) => setState(() => _def['sortBy'] = v),
          ),
          CheckboxListTile(
            dense: true,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _def['sortDesc'] == true,
            title: const Text('Largest or latest first'),
            onChanged: (v) => setState(() => _def['sortDesc'] = v == true),
          ),
          if (groupBy != null && numberFields.isNotEmpty) ...[
            const Text('Totals per group'),
            for (final f in numberFields)
              CheckboxListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                value: _sums.contains(f['key']),
                title: w.Text(f['label'] as String? ?? ''),
                onChanged: (_) => setState(() {
                  _toggle(_sums, f['key'] as String);
                  if (!_sums.contains(_def['sortBy']) && _def['sortBy'] != 'count') _def['sortBy'] = null;
                }),
              ),
          ],
        ]),
      ),
      Step(
        title: const Text('Monthly email'),
        subtitle: const Text('Saved reports only.'),
        isActive: _step >= 4,
        content: Column(children: [
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _monthly,
            title: Text(widget.isDistrict
                ? 'Email this report to the district\'s officers every month'
                : 'Email this report to the club\'s officers every month'),
            onChanged: (v) => setState(() => _monthly = v),
          ),
          if (_monthly) ...[
            _dropdown<int>(
                label: 'Day of the month',
                value: _day,
                options: [for (var d = 1; d <= 28; d++) (d, '$d')],
                onChanged: (v) => setState(() => _day = v ?? 1)),
            const SizedBox(height: 12),
            _dropdown<String>(
                label: 'Attach as',
                value: _format,
                options: _formats,
                onChanged: (v) => setState(() => _format = v ?? 'xlsx')),
          ],
        ]),
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    // Room above the first field's floating label, and left-aligned full-width content.
    final steps = [
      for (final s in _catalog == null ? const <Step>[] : _steps())
        Step(
          title: s.title,
          subtitle: s.subtitle,
          isActive: s.isActive,
          content: Padding(
            padding: const EdgeInsets.only(top: 8),
            child: SizedBox(width: double.infinity, child: s.content),
          ),
        ),
    ];
    return Scaffold(
      appBar: CustomAppBar(
        title: _editingId != null ? 'Edit report' : 'New report',
        actions: [
          if (_catalog != null)
            PopupMenuButton<String>(
              tooltip: 'Download',
              enabled: _busy == null,
              icon: _busy == 'export'
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.download_outlined),
              onSelected: _download,
              itemBuilder: (_) => [for (final f in _formats) PopupMenuItem(value: f.$1, child: Text(f.$2))],
            ),
        ],
      ),
      body: _loadError != null
          ? EmptyStateWidget(icon: Icons.table_chart_outlined, title: 'Not available', subtitle: _loadError!)
          : _catalog == null
              ? const LoadingWidget()
              : Stepper(
                  currentStep: _step,
                  onStepTapped: (i) => setState(() => _step = i),
                  onStepContinue: _step < steps.length - 1 ? () => setState(() => _step++) : null,
                  onStepCancel: _step > 0 ? () => setState(() => _step--) : null,
                  controlsBuilder: (ctx, details) => Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Row(children: [
                      if (details.onStepContinue != null)
                        FilledButton(onPressed: details.onStepContinue, child: const Text('Next')),
                      if (details.onStepCancel != null) ...[
                        const SizedBox(width: 8),
                        TextButton(onPressed: details.onStepCancel, child: const Text('Back')),
                      ],
                    ]),
                  ),
                  steps: steps,
                ),
      bottomNavigationBar: _catalog == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                child: Row(children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _busy == null ? _save : null,
                      icon: const Icon(Icons.save_outlined),
                      label: Text(_busy == 'save' ? 'Saving' : (_editingId != null ? 'Save changes' : 'Save')),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _run,
                      icon: const Icon(Icons.play_arrow),
                      label: const Text('Run'),
                    ),
                  ),
                ]),
              ),
            ),
    );
  }
}

/// Runs a definition and shows the rows in a table that scrolls sideways. A saved report ([reportId]) can also be
/// emailed to the officers from here.
class ReportResultScreen extends StatefulWidget {
  const ReportResultScreen({super.key, required this.base, required this.title, required this.definition, this.reportId});
  final String base;
  final String title;
  final Map<String, dynamic> definition;
  final int? reportId;

  @override
  State<ReportResultScreen> createState() => _ReportResultScreenState();
}

class _ReportResultScreenState extends State<ReportResultScreen> {
  final _api = ApiClient();
  Map<String, dynamic>? _result;
  String? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _run();
  }

  Future<void> _run() async {
    try {
      final res = await _api.post<Map<String, dynamic>>('${widget.base}/run',
          body: widget.definition, fromJson: (j) => j as Map<String, dynamic>);
      if (mounted) setState(() => _result = res.data ?? const {});
    } catch (e) {
      if (mounted) setState(() => _error = _errorText(e, 'Could not run the report.'));
    }
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final res = await _api.post<Map<String, dynamic>>('${widget.base}/${widget.reportId}/send',
          fromJson: (j) => j as Map<String, dynamic>);
      messenger.showSnackBar(SnackBar(content: Text('Sent to ${res.data?['sent'] ?? 0} officer(s).')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: w.Text(_errorText(e, 'Could not send the report.'))));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  static String _cell(Object? v, String? type) {
    if (v == null) return '';
    if (type == 'bool') return (v is num ? v.toInt() : int.tryParse('$v')) == 1 ? 'Yes' : 'No';
    if (v is num) return v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(2);
    return '$v';
  }

  @override
  Widget build(BuildContext context) {
    final r = _result;
    final columns = ((r?['columns'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final rows = ((r?['rows'] as List?) ?? const []).cast<List<dynamic>>();
    return Scaffold(
      appBar: CustomAppBar(title: widget.title),
      floatingActionButton: r == null || widget.reportId == null
          ? null
          : FloatingActionButton.extended(
              onPressed: _sending ? null : _send,
              icon: _sending
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.mail_outline),
              label: const Text('Email officers'),
            ),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.table_chart_outlined, title: 'Not available', subtitle: _error!)
          : r == null
              ? const LoadingWidget()
              : rows.isEmpty
                  ? const EmptyStateWidget(icon: Icons.table_chart_outlined, title: 'No rows', subtitle: 'No rows match this report.')
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(12, 12, 12, 88),
                      children: [
                        Text(r['truncated'] == true ? '${rows.length} rows (cut at the row limit)' : '${rows.length} rows',
                            style: Theme.of(context).textTheme.bodySmall),
                        const SizedBox(height: 8),
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: DataTable(
                            columns: [
                              for (final c in columns)
                                DataColumn(label: w.Text(c['label'] as String? ?? ''), numeric: c['type'] == 'number'),
                            ],
                            rows: [
                              for (final row in rows)
                                DataRow(cells: [
                                  for (var i = 0; i < columns.length; i++)
                                    DataCell(w.Text(_cell(i < row.length ? row[i] : null, columns[i]['type'] as String?))),
                                ]),
                            ],
                          ),
                        ),
                      ],
                    ),
    );
  }
}
