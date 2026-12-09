import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/services/events_form_logic.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registrations_screens.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/empty_state_widget.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/skeleton_list.dart';

/// A file field's file on screen; [progress] is 0..1 while it uploads, null once stored.
class FileUploadState {
  const FileUploadState(this.fileName, this.progress);
  final String fileName;
  final double? progress;
}

/// M09: native registration form driven by the Events form schema. The server evaluates the rules (hidden fields,
/// page path) and the price; the app renders its answer. A paid registration stops at "Online payment coming soon"
/// (payments wait for ROW's Stripe integration); a free one completes.
class RegistrationFormScreen extends StatefulWidget {
  const RegistrationFormScreen({super.key, required this.slug, required this.eventName});
  final String slug;
  final String eventName;

  @override
  State<RegistrationFormScreen> createState() => _RegistrationFormScreenState();
}

class _RegistrationFormScreenState extends State<RegistrationFormScreen> {
  final _service = EventsService();
  final _idempotencyKey = newClientId();
  final _coupon = TextEditingController();

  PublicEventInfo? _event;
  String? _loadError;
  bool _loading = true;

  Answers _answers = {};
  FormEvaluation? _evaluation;
  int _page = 1;
  Map<String, String> _errors = {};
  bool _evaluating = false;
  bool _submitting = false;
  SubmitReceipt? _receipt;
  Timer? _debounce;
  int _evalSeq = 0;

  /// File fields: the shown file name, and the upload progress while one is being sent (null when done).
  final Map<String, FileUploadState> _uploads = {};
  bool get _uploading => _uploads.values.any((u) => u.progress != null);

  EventForm? get _form => _event?.form;
  Set<String> get _hidden => _form == null ? const {} : effectiveHidden(_form!, _evaluation);
  List<int> get _path => _evaluation?.pagePath ?? [if (_form != null && _form!.pages.isNotEmpty) _form!.pages.first.number else 1];
  bool get _isLast => nextPage(_path, _page) == null;
  bool get _needsPayment => (_evaluation?.price.total ?? 0) > 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _coupon.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });
    try {
      final e = await _service.publicEvent(widget.slug);
      if (!mounted) return;
      setState(() {
        _event = e;
        _loading = false;
        final first = e.form?.pages.isNotEmpty == true ? e.form!.pages.first.number : 1;
        _page = first;
      });
      if (e.form != null && e.registrationOpen) unawaited(_evaluate());
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loadError = eventsErrorMessage(err);
        _loading = false;
      });
    }
  }

  Answers _visibleAnswers() => knownAnswers(visibleOn(_form!, _path, _hidden), _answers);

  Future<FormEvaluation?> _evaluate({bool validate = false}) async {
    final form = _form;
    if (form == null) return null;
    final seq = ++_evalSeq;
    setState(() => _evaluating = true);
    try {
      final ev = await _service.evaluate(widget.slug, _visibleAnswers(), coupon: _coupon.text, validate: validate);
      if (!mounted || seq != _evalSeq) return ev;
      setState(() {
        _evaluation = ev;
        _evaluating = false;
        if (!ev.pagePath.contains(_page)) _page = ev.pagePath.first;
        if (validate) _errors = ev.fieldErrors;
      });
      return ev;
    } catch (err) {
      if (mounted && seq == _evalSeq) {
        setState(() => _evaluating = false);
        showEventsSnack(context, eventsErrorMessage(err));
      }
      return null;
    }
  }

  void _setAnswer(String id, Object? v) {
    setState(() {
      _answers = withAnswer(_answers, id, v);
      _errors = {..._errors}..remove(id);
    });
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), _evaluate);
  }

  /// Picks a file (or takes a photo), checks it as the server would, uploads it through the bridge under this
  /// attempt's idempotency key, and makes the upload's id the field's answer. A failed replacement keeps the old file.
  Future<void> _pickFile(FormFieldDef f, {required bool photo}) async {
    if (_uploads[f.id]?.progress != null) return;
    String? path;
    String? name;
    int size = 0;
    try {
      if (photo) {
        final x = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 85, maxWidth: 2400);
        if (x == null) return;
        path = x.path;
        name = x.name.contains('.') ? x.name : '${x.name}.jpg';
        size = await x.length();
      } else {
        final allowed = UploadRules.allowedFor(f);
        final r = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: allowed);
        final file = r?.files.single;
        if (file == null || file.path == null) return;
        path = file.path;
        name = file.name;
        size = file.size;
      }
    } catch (_) {
      if (mounted) setState(() => _errors = {..._errors, f.id: 'Could not open the file. Please try again.'});
      return;
    }
    if (!mounted || path == null) return;
    final problem = UploadRules.check(f, name, size);
    if (problem != null) {
      setState(() => _errors = {..._errors, f.id: problem});
      return;
    }
    final before = _uploads[f.id];
    final beforeAnswer = _answers[f.id];
    setState(() {
      _uploads[f.id] = FileUploadState(name!, 0);
      _errors = {..._errors}..remove(f.id);
    });
    try {
      final saved = await _service.uploadFile(widget.slug,
          fieldId: f.id,
          idempotencyKey: _idempotencyKey,
          filePath: path,
          onProgress: (p) {
            if (mounted && _uploads[f.id]?.progress != null) setState(() => _uploads[f.id] = FileUploadState(name!, p));
          });
      if (!mounted) return;
      setState(() => _uploads[f.id] = FileUploadState(saved.fileName.isEmpty ? name! : saved.fileName, null));
      _setAnswer(f.id, saved.id);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        if (before != null && beforeAnswer != null) {
          _uploads[f.id] = before;
        } else {
          _uploads.remove(f.id);
        }
        _errors = {..._errors, f.id: eventsErrorMessage(e)};
      });
    }
  }

  void _removeFile(FormFieldDef f) {
    setState(() => _uploads.remove(f.id));
    _setAnswer(f.id, null); // the server cleans unclaimed uploads itself
  }

  bool _waitForUploads() {
    if (!_uploading) return false;
    showEventsSnack(context, tr(context, 'Wait for your file to finish uploading.'));
    return true;
  }

  Future<void> _next() async {
    if (_waitForUploads()) return;
    final shown = shownFields(_form!, _page, _hidden);
    final local = localFieldErrors(shown, _answers);
    if (local.isNotEmpty) {
      setState(() => _errors = local);
      return;
    }
    final ev = await _evaluate();
    if (ev == null || !mounted) return;
    final n = nextPage(ev.pagePath, _page);
    if (n != null) setState(() => _page = n);
  }

  void _back() {
    final p = previousPage(_path, _page);
    if (p != null) setState(() => _page = p);
  }

  Future<void> _submit() async {
    if (_waitForUploads()) return;
    final form = _form!;
    final local = localFieldErrors(visibleOn(form, _path, _hidden), _answers);
    if (local.isNotEmpty) {
      setState(() {
        _errors = local;
        _page = _pageOf(local.keys.first) ?? _page;
      });
      return;
    }
    setState(() => _submitting = true);
    try {
      final ev = await _evaluate(validate: true);
      if (ev == null || !mounted) return;
      if (ev.fieldErrors.isNotEmpty) {
        setState(() => _page = _pageOf(ev.fieldErrors.keys.first) ?? _page);
        return;
      }
      if (ev.price.total > 0) return; // paid: the screen shows "Online payment coming soon"
      final r = await _service.submit(widget.slug,
          formVersion: ev.formVersion, answers: _visibleAnswers(), idempotencyKey: _idempotencyKey, coupon: _coupon.text);
      if (mounted) setState(() => _receipt = r);
    } on ValidationException catch (e) {
      if (!mounted) return;
      final f = e.fieldErrors;
      setState(() => _errors = {if (f != null) for (final x in f.entries) x.key: x.value.join(' ')});
      showEventsSnack(context, e.message);
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  int? _pageOf(String fieldId) {
    for (final p in _form!.pages) {
      if (p.fieldIds.contains(fieldId)) return p.number;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(title: widget.eventName),
        body: _body(),
      );

  Widget _body() {
    if (_loading) return const RowSkeletonList(rows: 6);
    if (_loadError != null) return ErrorStateWidget(message: _loadError!, onRetry: _load);
    final e = _event;
    if (e == null || !e.registrationOpen) {
      return EmptyStateWidget(
        title: 'Registration is closed',
        subtitle: e?.closedMessage,
        icon: Icons.event_busy_outlined,
      );
    }
    final form = e.form;
    if (form == null) {
      return const EmptyStateWidget(title: 'This event has no registration form', icon: Icons.assignment_late_outlined);
    }
    final r = _receipt;
    if (r != null) return _done(r);
    final page = form.page(_page);
    final fields = shownFields(form, _page, _hidden);
    final position = _path.indexOf(_page) + 1;
    return Column(children: [
      if (_evaluating) const LinearProgressIndicator(minHeight: 2) else const SizedBox(height: 2),
      Expanded(
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 24), children: [
          if (_path.length > 1)
            Text('Page $position of ${_path.length}', style: const TextStyle(color: AppColors.textSecondary)),
          if (page?.title != null) ...[
            const SizedBox(height: 4),
            Text(page!.title!, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
          ],
          const SizedBox(height: 8),
          for (final f in fields)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: EventFormFieldView(
                field: f,
                value: _answers[f.id],
                error: _errors[f.id],
                onChanged: (v) => _setAnswer(f.id, v),
                upload: _uploads[f.id],
                onPickFile: (photo) => _pickFile(f, photo: photo),
                onRemoveFile: () => _removeFile(f),
              ),
            ),
          if (_isLast) ...[
            TextField(
              controller: _coupon,
              decoration: InputDecoration(labelText: tr(context, 'Coupon code (optional)'), border: const OutlineInputBorder()),
              onSubmitted: (_) => _evaluate(),
            ),
            const SizedBox(height: 12),
            _priceCard(),
          ],
        ]),
      ),
      _actions(),
    ]);
  }

  Widget _priceCard() {
    final p = _evaluation?.price;
    if (p == null) return const SizedBox.shrink();
    final money = NumberFormat.simpleCurrency(name: p.currency.isEmpty ? null : p.currency);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.muted,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Price (worked out by the event)', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        if (p.discount > 0) Text('${money.format(p.subtotal)}  -${money.format(p.discount)}'),
        Text(p.total > 0 ? money.format(p.total) : tr(context, 'Free'),
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        if (p.couponError != null) Text(p.couponError!, style: const TextStyle(color: AppColors.error)),
        if (p.total > 0) ...[
          const SizedBox(height: 8),
          const Text('Online payment coming soon. Paid registrations will open in the app once it is ready.',
              style: TextStyle(color: AppColors.textSecondary)),
        ],
      ]),
    );
  }

  Widget _actions() => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: Row(children: [
            if (previousPage(_path, _page) != null)
              Expanded(child: OutlinedButton(onPressed: _submitting ? null : _back, child: const Text('Back'))),
            if (previousPage(_path, _page) != null) const SizedBox(width: 12),
            Expanded(
              child: _isLast
                  ? FilledButton(
                      onPressed: _submitting || _needsPayment ? null : _submit,
                      child: _submitting
                          ? const SizedBox(
                              height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : Text(_needsPayment ? 'Online payment coming soon' : 'Submit registration'),
                    )
                  : FilledButton(onPressed: _evaluating ? null : _next, child: const Text('Next')),
            ),
          ]),
        ),
      );

  Widget _done(SubmitReceipt r) => ListView(padding: const EdgeInsets.all(24), children: [
        Icon(r.isPendingPayment ? Icons.hourglass_top_rounded : Icons.check_circle_rounded,
            size: 64, color: r.isPendingPayment ? AppColors.goldDark : AppColors.success),
        const SizedBox(height: 12),
        Text(r.isPendingPayment ? 'Online payment coming soon' : 'You are registered',
            textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        // No reference until the registration is confirmed (Events D-61).
        if (r.reference.isNotEmpty) Text(r.reference, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Text(
          r.isPendingPayment
              ? 'Your place is held. Payment in the app opens soon.'
              : 'Your badge will appear under My badges.',
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.textSecondary),
        ),
        const SizedBox(height: 20),
        FilledButton(
          onPressed: () => Navigator.of(context)
              .pushReplacement(MaterialPageRoute(builder: (_) => const MyRegistrationsScreen())),
          child: const Text('My registrations'),
        ),
      ]);
}

/// One field of the Events form. Answer shapes are the server's: name `{first, last}`, checkbox a list of option
/// values, number a num, date `yyyy-MM-dd`, time `HH:mm`, terms a bool, rating an int.
class EventFormFieldView extends StatelessWidget {
  const EventFormFieldView(
      {super.key,
      required this.field,
      required this.value,
      required this.onChanged,
      this.error,
      this.upload,
      this.onPickFile,
      this.onRemoveFile});
  final FormFieldDef field;
  final Object? value;
  final String? error;
  final ValueChanged<Object?> onChanged;

  /// file_upload only: the file on screen, and the pick (true = take a photo) and remove actions.
  final FileUploadState? upload;
  final ValueChanged<bool>? onPickFile;
  final VoidCallback? onRemoveFile;

  String get _label => field.required ? '${field.displayLabel} *' : field.displayLabel;

  @override
  Widget build(BuildContext context) {
    final f = field;
    final enabled = !f.disabled;
    Widget body;
    switch (f.type) {
      case 'section_header':
        return Text(f.displayLabel, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700));
      case 'rich_text':
        return Text(_plain(f.content ?? ''), style: const TextStyle(height: 1.4));
      case 'price':
        return const SizedBox.shrink(); // shown in the price card
      case 'name':
        final m = value is Map ? (value as Map).cast<String, Object?>() : const <String, Object?>{};
        body = Row(children: [
          for (final part in const ['first', 'last']) ...[
            Expanded(
              child: TextFormField(
                initialValue: '${m[part] ?? ''}',
                enabled: enabled,
                decoration: InputDecoration(
                    labelText: tr(context, part == 'first' ? 'First name' : 'Last name'),
                    border: const OutlineInputBorder()),
                onChanged: (v) => onChanged({...m, part: v}),
              ),
            ),
            if (part == 'first') const SizedBox(width: 10),
          ],
        ]);
        return _wrap(context, body, withLabel: true);
      case 'dropdown':
        final current = value is String && f.options.any((o) => o.value == value) ? value as String : null;
        body = DropdownButtonFormField<String>(
          initialValue: current,
          isExpanded: true,
          decoration: const InputDecoration(border: OutlineInputBorder()),
          items: [for (final o in f.options) DropdownMenuItem(value: o.value, child: Text(o.label))],
          onChanged: enabled ? onChanged : null,
        );
        return _wrap(context, body, withLabel: true);
      case 'radio':
        body = RadioGroup<String>(
          groupValue: value is String ? value as String : null,
          onChanged: (v) {
            if (enabled) onChanged(v);
          },
          child: Column(children: [
            for (final o in f.options)
              RadioListTile<String>(
                value: o.value,
                enabled: enabled,
                title: Text(o.label),
                dense: true,
                contentPadding: EdgeInsets.zero,
              ),
          ]),
        );
        return _wrap(context, body, withLabel: true);
      case 'checkbox':
        final picked = value is List ? [for (final x in value as List) '$x'] : <String>[];
        body = Column(children: [
          for (final o in f.options)
            CheckboxListTile(
              value: picked.contains(o.value),
              onChanged: enabled
                  ? (on) => onChanged(on == true ? [...picked, o.value] : (picked..remove(o.value)).toList())
                  : null,
              title: Text(o.label),
              dense: true,
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
            ),
        ]);
        return _wrap(context, body, withLabel: true);
      case 'terms_checkbox':
        body = CheckboxListTile(
          value: value == true,
          onChanged: enabled ? (on) => onChanged(on == true) : null,
          title: Text(f.helpText ?? _label),
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: EdgeInsets.zero,
        );
        return _wrap(context, body, withLabel: f.helpText != null);
      case 'rating':
        final max = f.maxRating ?? 5;
        final n = value is int ? value as int : 0;
        body = Row(children: [
          for (var i = 1; i <= max; i++)
            IconButton(
              tooltip: '$i',
              onPressed: enabled ? () => onChanged(i) : null,
              icon: Icon(i <= n ? Icons.star_rounded : Icons.star_border_rounded, color: AppColors.goldDark),
            ),
        ]);
        return _wrap(context, body, withLabel: true);
      case 'date':
      case 'time':
        final isDate = f.type == 'date';
        body = OutlinedButton.icon(
          onPressed: !enabled
              ? null
              : () async {
                  if (isDate) {
                    final now = DateTime.now();
                    final d = await showDatePicker(
                        context: context, firstDate: DateTime(1900), lastDate: DateTime(now.year + 10), initialDate: now);
                    if (d != null) onChanged(DateFormat('yyyy-MM-dd').format(d));
                  } else {
                    final t = await showTimePicker(context: context, initialTime: TimeOfDay.now());
                    if (t != null) {
                      onChanged('${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}');
                    }
                  }
                },
          icon: Icon(isDate ? Icons.calendar_today_outlined : Icons.schedule),
          label: Text(value is String ? value as String : (isDate ? 'Pick a date' : 'Pick a time')),
        );
        return _wrap(context, body, withLabel: true);
      case 'file_upload':
        body = _fileBody(context, enabled && onPickFile != null);
        return _wrap(context, body, withLabel: true);
      default:
        final numeric = const {'number', 'currency', 'custom_amount'}.contains(f.type);
        body = TextFormField(
          initialValue: value == null ? '' : '$value',
          enabled: enabled,
          maxLines: f.type == 'textarea' ? 4 : 1,
          keyboardType: switch (f.type) {
            'email' => TextInputType.emailAddress,
            'phone' => TextInputType.phone,
            _ when numeric => const TextInputType.numberWithOptions(decimal: true),
            _ => TextInputType.text,
          },
          decoration: InputDecoration(
            labelText: _label,
            hintText: f.placeholder,
            helperText: f.helpText,
            helperMaxLines: 3,
            errorText: error,
            border: const OutlineInputBorder(),
          ),
          // A number is sent as a number; text that is not one stays text so the local check can say so.
          onChanged: (v) => onChanged(numeric ? (num.tryParse(v.trim()) ?? v) : v),
        );
        return body;
    }
  }

  Widget _fileBody(BuildContext context, bool enabled) {
    final u = upload;
    final note = Text('${UploadRules.allowedLabel(field)}  ·  up to ${UploadRules.maxBytesFor(field) ~/ UploadRules.mb} MB',
        style: const TextStyle(color: AppColors.textSecondary, fontSize: 12));
    if (u != null && u.progress != null) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Uploading ${u.fileName}...'),
        const SizedBox(height: 6),
        LinearProgressIndicator(value: u.progress! > 0 ? u.progress : null),
      ]);
    }
    final pick = [
      OutlinedButton.icon(
        onPressed: enabled ? () => onPickFile!(false) : null,
        icon: const Icon(Icons.upload_file),
        label: Text(u == null ? 'Choose file' : 'Replace file'),
      ),
      if (UploadRules.allowsPhoto(field))
        OutlinedButton.icon(
          onPressed: enabled ? () => onPickFile!(true) : null,
          icon: const Icon(Icons.photo_camera_outlined),
          label: const Text('Take photo'),
        ),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (u != null && value is String)
        Row(children: [
          const Icon(Icons.insert_drive_file_outlined, color: AppColors.primary),
          const SizedBox(width: 8),
          Expanded(child: Text(u.fileName, overflow: TextOverflow.ellipsis)),
          TextButton(onPressed: enabled ? onRemoveFile : null, child: const Text('Remove')),
        ]),
      Wrap(spacing: 8, runSpacing: 4, children: pick),
      note,
    ]);
  }

  Widget _wrap(BuildContext context, Widget body, {required bool withLabel}) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (withLabel) Text(_label, style: const TextStyle(fontWeight: FontWeight.w600)),
          if (withLabel && field.helpText != null && field.type != 'terms_checkbox')
            Text(field.helpText!, style: const TextStyle(color: AppColors.textSecondary, fontSize: 12)),
          const SizedBox(height: 6),
          body,
          if (error != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(error!, style: const TextStyle(color: AppColors.error, fontSize: 12)),
            ),
        ],
      );

  /// Rich text arrives as HTML; the app shows its words.
  static String _plain(String html) =>
      html.replaceAll(RegExp(r'<br\s*/?>|</p>', caseSensitive: false), '\n').replaceAll(RegExp(r'<[^>]+>'), '').trim();
}
