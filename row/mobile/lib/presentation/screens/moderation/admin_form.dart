import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// How a form field edits its value and how the value goes to the API.
/// date: `yyyy-MM-dd`; wallClock: the club's clock time without a zone (`yyyy-MM-ddTHH:mm:00`, as volunteer slots
/// take it); instant: a UTC time (`...Z`); lines: one entry per line, sent as a list; group: a repeating set of [sub]
/// fields, sent as a list of objects (an `id` already on a row is kept so the API updates it).
enum FieldKind { text, multiline, number, date, wallClock, instant, toggle, choice, multiChoice, lines, group }

class FormFieldSpec {
  const FormFieldSpec(this.key, this.label,
      {this.kind = FieldKind.text,
      this.required = false,
      this.options = const [],
      this.optionsUrl,
      this.sub = const [],
      this.from,
      this.obscure = false});
  final String key;
  final String label;
  final FieldKind kind;
  final bool required;
  /// Fixed choices (label, API value); loaded ones from [optionsUrl] follow them.
  final List<(String, Object?)> options;
  /// A list (or a paged `{items}`) of `{id, name | memberName | title | label | yearLabel}`.
  final String? optionsUrl;
  final List<FormFieldSpec> sub;
  /// The row key to read the starting value from, when it differs from [key] (a slot's `startsLocal`).
  final String? from;
  /// Hide the typed text (a password).
  final bool obscure;
}

/// The form's value for [s] from an API row value.
Object? formIn(FormFieldSpec s, Object? raw) => switch (s.kind) {
      FieldKind.text || FieldKind.multiline => raw?.toString() ?? '',
      FieldKind.number => raw?.toString() ?? '',
      FieldKind.date || FieldKind.wallClock => DateTime.tryParse(raw?.toString() ?? ''),
      FieldKind.instant => DateTime.tryParse(raw?.toString() ?? '')?.toLocal(),
      FieldKind.toggle => raw == true,
      FieldKind.choice => raw,
      FieldKind.multiChoice => {...((raw as List?) ?? const [])},
      FieldKind.lines => ((raw as List?) ?? const []).join('\n'),
      FieldKind.group => [
          for (final r in ((raw as List?) ?? const []).cast<Map<String, dynamic>>())
            {if (r['id'] != null) 'id': r['id'], for (final f in s.sub) f.key: formIn(f, r[f.from ?? f.key])},
        ],
    };

String _two(int n) => n.toString().padLeft(2, '0');

/// The API value for [s] from the form's value.
Object? formOut(FormFieldSpec s, Object? v) => switch (s.kind) {
      FieldKind.text || FieldKind.multiline => (v as String? ?? '').trim().isEmpty ? null : (v as String).trim(),
      FieldKind.number => num.tryParse((v as String? ?? '').trim()),
      FieldKind.date => v is DateTime ? '${v.year}-${_two(v.month)}-${_two(v.day)}' : null,
      FieldKind.wallClock =>
        v is DateTime ? '${v.year}-${_two(v.month)}-${_two(v.day)}T${_two(v.hour)}:${_two(v.minute)}:00' : null,
      FieldKind.instant => v is DateTime ? v.toUtc().toIso8601String() : null,
      FieldKind.toggle => v == true,
      FieldKind.choice => v,
      FieldKind.multiChoice => [...((v as Set?) ?? const {})],
      FieldKind.lines => (v as String? ?? '').split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList(),
      FieldKind.group => [
          for (final r in ((v as List?) ?? const []).cast<Map<String, dynamic>>())
            {if (r['id'] != null) 'id': r['id'], for (final f in s.sub) f.key: formOut(f, r[f.key])},
        ],
    };

/// Labels of the required fields left empty, for the message under the Save button.
List<String> formMissing(List<FormFieldSpec> fields, Map<String, dynamic> values) => [
      for (final f in fields)
        if (f.required && _empty(formOut(f, values[f.key]))) f.label,
      for (final f in fields.where((f) => f.kind == FieldKind.group))
        for (final r in ((values[f.key] as List?) ?? const []).cast<Map<String, dynamic>>())
          ...formMissing(f.sub, r),
    ];

bool _empty(Object? v) => v == null || (v is String && v.isEmpty) || (v is List && v.isEmpty);

/// Opens the form; returns the API body (form values over [keep]) or null when cancelled.
Future<Map<String, dynamic>?> showAdminForm(
  BuildContext context, {
  required String title,
  required List<FormFieldSpec> fields,
  Map<String, dynamic> initial = const {},
  Map<String, dynamic> keep = const {},
  ApiClient? api,
}) =>
    Navigator.of(context).push<Map<String, dynamic>>(MaterialPageRoute(
      builder: (_) => AdminFormScreen(title: title, fields: fields, initial: initial, keep: keep, api: api),
    ));

class AdminFormScreen extends StatefulWidget {
  const AdminFormScreen(
      {super.key, required this.title, required this.fields, this.initial = const {}, this.keep = const {}, this.api});
  final String title;
  final List<FormFieldSpec> fields;
  final Map<String, dynamic> initial;
  final Map<String, dynamic> keep;
  final ApiClient? api;

  @override
  State<AdminFormScreen> createState() => _AdminFormScreenState();
}

class _AdminFormScreenState extends State<AdminFormScreen> {
  late final ApiClient _api = widget.api ?? ApiClient();
  late final Map<String, dynamic> _v = {for (final f in widget.fields) f.key: formIn(f, widget.initial[f.from ?? f.key])};
  final Map<String, List<(String, Object?)>> _loaded = {};
  String? _error;

  @override
  void initState() {
    super.initState();
    for (final f in [...widget.fields, ...widget.fields.expand((f) => f.sub)]) {
      final url = f.optionsUrl;
      if (url != null && !_loaded.containsKey(url)) {
        _loaded[url] = const [];
        _loadOptions(url);
      }
    }
  }

  Future<void> _loadOptions(String url) async {
    try {
      final r = await _api.get<dynamic>(url, fromJson: (j) => j);
      final d = r.data;
      final rows = (d is Map ? (d['items'] as List? ?? const []) : (d as List? ?? const [])).cast<Map<String, dynamic>>();
      if (!mounted) return;
      setState(() => _loaded[url] = [
            for (final o in rows) ((o['name'] ?? o['memberName'] ?? o['title'] ?? o['label'] ?? o['yearLabel'] ?? '').toString(), o['id']),
          ]);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  List<(String, Object?)> _options(FormFieldSpec f) => [...f.options, ...?_loaded[f.optionsUrl]];

  void _save() {
    final missing = formMissing(widget.fields, _v);
    if (missing.isNotEmpty) {
      setState(() => _error = 'Fill in: ${missing.toSet().join(', ')}');
      return;
    }
    Navigator.pop(context, {...widget.keep, for (final f in widget.fields) f.key: formOut(f, _v[f.key])});
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: CustomAppBar(title: widget.title),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          for (final f in widget.fields) _field(f, _v),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            ),
          const SizedBox(height: 16),
          FilledButton(onPressed: _save, child: const Text('Save')),
        ]),
      );

  Widget _field(FormFieldSpec f, Map<String, dynamic> v) {
    final label = f.required ? '${f.label} *' : f.label;
    Widget w = switch (f.kind) {
      FieldKind.text || FieldKind.multiline || FieldKind.number || FieldKind.lines => TextFormField(
          initialValue: v[f.key] as String? ?? '',
          maxLines: f.kind == FieldKind.multiline || f.kind == FieldKind.lines ? null : 1,
          minLines: f.kind == FieldKind.multiline || f.kind == FieldKind.lines ? 2 : 1,
          keyboardType: f.kind == FieldKind.number ? const TextInputType.numberWithOptions(decimal: true) : null,
          obscureText: f.obscure,
          decoration: InputDecoration(
            labelText: label,
            helperText: f.kind == FieldKind.lines ? 'One per line' : null,
            border: const OutlineInputBorder(),
          ),
          onChanged: (t) => v[f.key] = t,
        ),
      FieldKind.date || FieldKind.wallClock || FieldKind.instant => _dateField(f, v, label),
      FieldKind.toggle => SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(f.label),
          value: v[f.key] == true,
          onChanged: (b) => setState(() => v[f.key] = b),
        ),
      FieldKind.choice => DropdownButtonFormField<Object?>(
          initialValue: _options(f).any((o) => o.$2 == v[f.key]) ? v[f.key] : null,
          isExpanded: true,
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          items: [for (final o in _options(f)) DropdownMenuItem(value: o.$2, child: Text(o.$1))],
          onChanged: (x) => setState(() => v[f.key] = x),
        ),
      FieldKind.multiChoice => InputDecorator(
          decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
          child: _options(f).isEmpty
              ? const Text('None yet.')
              : Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final o in _options(f))
                    FilterChip(
                      label: Text(o.$1),
                      selected: (v[f.key] as Set).contains(o.$2),
                      onSelected: (on) => setState(() {
                        final s = v[f.key] as Set;
                        on ? s.add(o.$2) : s.remove(o.$2);
                      }),
                    ),
                ]),
        ),
      FieldKind.group => _group(f, v),
    };
    return Padding(padding: const EdgeInsets.only(bottom: 12), child: w);
  }

  Widget _dateField(FormFieldSpec f, Map<String, dynamic> v, String label) {
    final d = v[f.key] as DateTime?;
    final withTime = f.kind != FieldKind.date;
    return InkWell(
      onTap: () async {
        final now = DateTime.now();
        final day = await showDatePicker(
            context: context, initialDate: d ?? now, firstDate: DateTime(now.year - 5), lastDate: DateTime(now.year + 5));
        if (day == null || !mounted) return;
        var t = TimeOfDay.fromDateTime(d ?? DateTime(now.year, now.month, now.day, 9));
        if (withTime) {
          final picked = await showTimePicker(context: context, initialTime: t);
          if (picked == null) return;
          t = picked;
        }
        setState(() => v[f.key] = DateTime(day.year, day.month, day.day, withTime ? t.hour : 0, withTime ? t.minute : 0));
      },
      child: InputDecorator(
        decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
        child: Text(d == null ? 'Choose' : withTime ? DateFormatter.toDisplayWithTime(d) : DateFormatter.toDisplay(d)),
      ),
    );
  }

  Widget _group(FormFieldSpec f, Map<String, dynamic> v) {
    final rows = (v[f.key] as List).cast<Map<String, dynamic>>();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(f.label, style: Theme.of(context).textTheme.titleSmall),
      for (var i = 0; i < rows.length; i++)
        Card(
          key: ObjectKey(rows[i]),
          margin: const EdgeInsets.only(top: 8),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 4, 0),
            child: Column(children: [
              Row(children: [
                Expanded(child: Text('${i + 1}')),
                IconButton(
                  tooltip: 'Remove',
                  icon: const Icon(Icons.delete_outline),
                  onPressed: () => setState(() => rows.removeAt(i)),
                ),
              ]),
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: Column(children: [for (final s in f.sub) _field(s, rows[i])]),
              ),
            ]),
          ),
        ),
      Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: () => setState(() => rows.add({for (final s in f.sub) s.key: formIn(s, null)})),
          icon: const Icon(Icons.add),
          label: const Text('Add'),
        ),
      ),
    ]);
  }
}
