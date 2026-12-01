import '../../data/models/events_models.dart';

/// Answers on screen: strings, numbers, booleans, lists of option values.
typedef Answers = Map<String, Object?>;

/// The form rules (show/hide, page jumps) and prices are evaluated by the Events server
/// (`form/evaluate`); this file applies its answer to the form on screen. Port of the Events app's logic.

/// An empty answer is not kept: null, "", an unticked box, an empty list, a name whose parts are all blank.
bool isEmptyAnswer(Object? v) =>
    v == null ||
    v == false ||
    (v is String && v.trim().isEmpty) ||
    (v is List && v.isEmpty) ||
    (v is Map && v.values.every((x) => x is String && x.trim().isEmpty));

/// [prev] with one answer changed; an empty value removes it.
Answers withAnswer(Answers prev, String id, Object? v) {
  final next = {...prev};
  if (isEmptyAnswer(v)) {
    next.remove(id);
  } else {
    next[id] = v;
  }
  return next;
}

/// Hidden fields as the screen uses them. Before the server's first evaluation, a `visibility: hide` field (one a
/// show rule can reveal) starts hidden; after it, the server's list decides.
Set<String> effectiveHidden(EventForm form, FormEvaluation? evaluation) => evaluation != null
    ? evaluation.hiddenFieldIds
    : {for (final f in form.fields) if (f.visibility == 'hide') f.id};

/// The fields of page [pageNumber] that are not hidden, in order.
List<FormFieldDef> shownFields(EventForm form, int pageNumber, Set<String> hidden) => [
      for (final id in form.page(pageNumber)?.fieldIds ?? const <String>[])
        if (!hidden.contains(id) && form.field(id) != null) form.field(id)!,
    ];

/// Every visible field on the server's page [path] (what is sent).
List<FormFieldDef> visibleOn(EventForm form, List<int> path, Set<String> hidden) => [
      for (final p in form.pages)
        if (path.contains(p.number))
          for (final id in p.fieldIds)
            if (!hidden.contains(id) && form.field(id) != null) form.field(id)!,
    ];

/// The answers to send: only for [fields], never display-only ones, and for choice fields only values that are
/// still options.
Answers knownAnswers(List<FormFieldDef> fields, Answers answers) {
  final out = <String, Object?>{};
  for (final f in fields) {
    final v = answers[f.id];
    if (f.isDisplayOnly || isEmptyAnswer(v)) continue;
    final values = {for (final o in f.options) o.value};
    if (f.type == 'radio' || f.type == 'dropdown') {
      if (v is String && values.contains(v)) out[f.id] = v;
    } else if (f.type == 'checkbox') {
      final kept = v is List ? [for (final x in v) if (x is String && values.contains(x)) x] : const <String>[];
      if (kept.isNotEmpty) out[f.id] = kept;
    } else {
      out[f.id] = v;
    }
  }
  return out;
}

/// The app's copy of Events' upload rules (Kaizen.Domain/Registrations/Uploads.cs). The server re-checks type, size
/// and the file's own bytes; this copy only answers before an upload starts.
abstract final class UploadRules {
  static const mb = 1024 * 1024;
  static const defaultMaxMb = 5;
  static const maxMb = 10;

  /// No SVG, GIF, legacy .doc/.xls, macro-enabled Office types, audio or video.
  static const types = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'xlsx', 'csv', 'txt'];

  /// The field's accept list narrows the types (".pdf" or "pdf", any case); unknown entries are ignored.
  static List<String> allowedFor(FormFieldDef f) {
    if (f.accept.isEmpty) return types;
    final wanted = {for (final a in f.accept) a.trim().replaceFirst(RegExp(r'^\.+'), '').toLowerCase()};
    if (wanted.contains('jpg') || wanted.contains('jpeg')) wanted.addAll(['jpg', 'jpeg']);
    return [for (final t in types) if (wanted.contains(t)) t];
  }

  static int maxBytesFor(FormFieldDef f) => (f.maxSizeMb ?? defaultMaxMb).clamp(0, maxMb) * mb;

  /// "PDF, JPG" with jpeg folded into jpg.
  static String allowedLabel(FormFieldDef f) {
    final allowed = allowedFor(f);
    return [for (final e in allowed) if (e != 'jpeg' || !allowed.contains('jpg')) e.toUpperCase()].join(', ');
  }

  /// A photo can be taken when the field takes JPG (the camera's format).
  static bool allowsPhoto(FormFieldDef f) => allowedFor(f).contains('jpg');

  /// A message when the server would refuse the file, otherwise null.
  static String? check(FormFieldDef f, String fileName, int size) {
    final dot = fileName.lastIndexOf('.');
    final ext = dot >= 0 && dot < fileName.length - 1 ? fileName.substring(dot + 1).toLowerCase() : '';
    if (!allowedFor(f).contains(ext)) return 'This file type is not allowed. Allowed: ${allowedLabel(f)}.';
    if (size <= 0) return 'The file is empty.';
    final max = maxBytesFor(f);
    if (size > max) return 'This file is too large. The limit is ${max ~/ mb} MB.';
    return null;
  }
}

/// The page after / before [current] on the server's [path]; null at either end.
int? nextPage(List<int> path, int current) {
  final i = path.indexOf(current);
  return i < 0 || i + 1 >= path.length ? null : path[i + 1];
}

int? previousPage(List<int> path, int current) {
  final i = path.indexOf(current);
  return i <= 0 ? null : path[i - 1];
}

/// Checks the person can be told about before asking the server: required fields, lengths, selections and
/// number ranges. The server checks again on submit; its field errors win.
Map<String, String> localFieldErrors(List<FormFieldDef> fields, Answers answers) {
  final errors = <String, String>{};
  for (final f in fields) {
    if (f.isDisplayOnly || f.disabled) continue;
    final v = answers[f.id];
    if (isEmptyAnswer(v)) {
      if (f.required) errors[f.id] = 'This field is required.';
      continue;
    }
    if (v is String) {
      final n = v.trim().length;
      if (f.minLength != null && n < f.minLength!) errors[f.id] = 'Too short.';
      if (f.maxLength != null && n > f.maxLength!) errors[f.id] = 'Too long.';
      if (f.type == 'email' && !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v.trim())) {
        errors[f.id] = 'Enter a valid email address.';
      }
      if (f.type == 'number' || f.type == 'currency' || f.type == 'custom_amount') {
        final x = num.tryParse(v.trim());
        if (x == null) {
          errors[f.id] = 'Enter a number.';
        } else if ((f.minValue != null && x < f.minValue!) || (f.maxValue != null && x > f.maxValue!)) {
          errors[f.id] = 'This number is out of range.';
        }
      }
    }
    if (v is List) {
      if (f.minSelections != null && v.length < f.minSelections!) errors[f.id] = 'Choose more options.';
      if (f.maxSelections != null && v.length > f.maxSelections!) errors[f.id] = 'Choose fewer options.';
    }
  }
  return errors;
}
