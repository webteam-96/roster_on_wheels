import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_client.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/theme/app_text_styles.dart';
import 'package:rotary_flutter_app/core/utils/file_download_utils.dart';
import 'package:rotary_flutter_app/core/utils/snackbar_utils.dart';

/// Mass email compose extras shared by the club and district screens, the same
/// as the web's ComposeTools (attachments) and ComposeComms (language versions).
/// [scope] is "clubs" or "districts".

const attachmentExtensions = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
  '.ics', '.jpg', '.jpeg', '.png', '.gif',
];
const maxAttachmentFiles = 5;
const maxAttachmentBytes = 5 * 1024 * 1024;
const maxAttachmentTotalBytes = 10 * 1024 * 1024;

/// Null when the file can join [alreadySizes]; otherwise why not. Same rules
/// as admin/src/components/massEmail/ComposeTools.tsx (the server checks again).
String? attachmentProblem(String name, int size, List<int> alreadySizes) {
  final dot = name.lastIndexOf('.');
  final ext = dot < 0 ? '' : name.substring(dot).toLowerCase();
  if (dot < 0 || !attachmentExtensions.contains(ext)) {
    return '$name: this file type cannot be attached.';
  }
  if (size == 0) return '$name: the file is empty.';
  if (size > maxAttachmentBytes) return '$name: each file can be 5 MB at most.';
  if (alreadySizes.length >= maxAttachmentFiles) {
    return 'An email can carry $maxAttachmentFiles files at most.';
  }
  if (alreadySizes.fold<int>(0, (s, b) => s + b) + size >
      maxAttachmentTotalBytes) {
    return 'All attachments together can be 10 MB at most.';
  }
  return null;
}

String attachmentSizeLabel(int n) => n >= 1024 * 1024
    ? '${(n / 1024 / 1024).toStringAsFixed(1)} MB'
    : '${(n / 1024).round().clamp(1, 1024)} KB';

String _err(Object e, String fallback) =>
    e is ApiException && e.message.isNotEmpty ? e.message : fallback;

/// Attachments of one mass email. Before the email exists ([emailId] null) the
/// picked files wait locally; the compose screen calls [uploadPending] through a
/// GlobalKey once it has the id. [editable] is false once the email is sent.
class MassEmailAttachments extends StatefulWidget {
  final String scope;
  final int ownerId;
  final int? emailId;
  final bool editable;

  const MassEmailAttachments({
    super.key,
    required this.scope,
    required this.ownerId,
    this.emailId,
    this.editable = true,
  });

  @override
  State<MassEmailAttachments> createState() => MassEmailAttachmentsState();
}

class MassEmailAttachmentsState extends State<MassEmailAttachments> {
  final _api = ApiClient();
  List<Map<String, dynamic>>? _saved; // null while loading
  final List<PlatformFile> _pending = [];
  bool _busy = false;

  String get _base =>
      '/api/${widget.scope}/${widget.ownerId}/mass-emails/${widget.emailId}/attachments';

  @override
  void initState() {
    super.initState();
    if (widget.emailId == null) {
      _saved = [];
    } else {
      _load();
    }
  }

  Future<void> _load() async {
    try {
      final resp = await _api.get<List<dynamic>>(_base,
          fromJson: (j) => j as List<dynamic>);
      if (!mounted) return;
      setState(() => _saved =
          (resp.data ?? const []).whereType<Map<String, dynamic>>().toList());
    } catch (e) {
      if (!mounted) return;
      setState(() => _saved = []);
      SnackbarUtils.showError(context, 'Could not load the attachments.');
    }
  }

  List<int> get _sizes => [
        for (final a in _saved ?? const <Map<String, dynamic>>[])
          (a['sizeBytes'] as num?)?.toInt() ?? 0,
        for (final f in _pending) f.size,
      ];

  Future<void> _pick() async {
    final result = await FilePicker.platform.pickFiles(
      allowMultiple: true,
      type: FileType.custom,
      allowedExtensions: [for (final e in attachmentExtensions) e.substring(1)],
    );
    if (result == null || !mounted) return;
    for (final f in result.files) {
      if (!mounted) return;
      final problem = f.path == null
          ? '${f.name}: the file could not be read.'
          : attachmentProblem(f.name, f.size, _sizes);
      if (problem != null) {
        SnackbarUtils.showError(context, problem);
        continue;
      }
      if (widget.emailId == null) {
        setState(() => _pending.add(f));
      } else {
        await _upload(widget.emailId!, f);
      }
    }
    if (widget.emailId != null) await _load();
  }

  Future<void> _upload(int emailId, PlatformFile f) async {
    setState(() => _busy = true);
    try {
      await _api.sendMultipart(
        '/api/${widget.scope}/${widget.ownerId}/mass-emails/$emailId/attachments',
        files: {'file': f.path!},
      );
    } catch (e) {
      if (mounted) {
        SnackbarUtils.showError(
            context, _err(e, '${f.name} could not be attached.'));
      }
      rethrow;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Uploads the files picked before the email existed. Throws on the first
  /// failure so the caller can say the email was saved without them.
  Future<void> uploadPending(int emailId) async {
    while (_pending.isNotEmpty) {
      await _upload(emailId, _pending.first);
      if (mounted) setState(() => _pending.removeAt(0));
    }
  }

  Future<void> _remove(Map<String, dynamic> a) async {
    setState(() => _busy = true);
    try {
      await _api.delete('$_base/${a['id']}');
      await _load();
    } catch (e) {
      if (mounted) {
        SnackbarUtils.showError(context, _err(e, 'Could not remove it.'));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final saved = _saved;
    final rows = <Widget>[
      if (saved != null)
        for (final a in saved)
          _row(
            name: a['fileName']?.toString() ?? 'file',
            size: (a['sizeBytes'] as num?)?.toInt() ?? 0,
            onOpen: () => downloadAndOpenServerFile(
              context,
              filePath: '$_base/${a['id']}/download',
              fileName: a['fileName']?.toString(),
            ),
            onRemove: widget.editable ? () => _remove(a) : null,
          ),
      for (final f in _pending)
        _row(
          name: f.name,
          size: f.size,
          note: 'Uploads when the email is saved',
          onRemove: () => setState(() => _pending.remove(f)),
        ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Attachments',
            style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w600)),
        const SizedBox(height: 4),
        if (saved == null)
          const LinearProgressIndicator(minHeight: 2)
        else if (rows.isEmpty)
          Text(
            widget.editable
                ? 'Up to 5 files, 5 MB each and 10 MB together.'
                : 'No attachments.',
            style:
                AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
          ),
        ...rows,
        if (widget.editable)
          TextButton.icon(
            onPressed: _busy || saved == null ? null : _pick,
            icon: _busy
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.attach_file, size: 18),
            label: const Text('Attach files'),
          ),
      ],
    );
  }

  Widget _row({
    required String name,
    required int size,
    String? note,
    VoidCallback? onOpen,
    VoidCallback? onRemove,
  }) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: const Icon(Icons.insert_drive_file_outlined, size: 20),
      title: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(note == null
          ? attachmentSizeLabel(size)
          : '${attachmentSizeLabel(size)} · $note'),
      onTap: onOpen,
      trailing: onRemove == null
          ? null
          : IconButton(
              tooltip: 'Remove',
              icon: const Icon(Icons.close, size: 18),
              onPressed: _busy ? null : onRemove,
            ),
    );
  }
}

/// System template keys (birthday, anniversary, meeting reminder) are not
/// campaign templates; the web leaves them out of the picker too.
const _systemTemplateKeys = {'birthday', 'anniversary', 'meeting_reminder'};

/// Campaign template keys with their languages, e.g. {"agm": "en, fr"}.
Map<String, String> commsTemplateChoices(List<dynamic> templates) {
  final out = <String, List<String>>{};
  for (final t in templates.whereType<Map<String, dynamic>>()) {
    final key = t['templateKey']?.toString() ?? '';
    if (key.isEmpty || _systemTemplateKeys.contains(key)) continue;
    out.putIfAbsent(key, () => []).add(t['language']?.toString() ?? '');
  }
  return {for (final e in out.entries) e.key: e.value.join(', ')};
}

/// "Language versions" picker shown while the communication feature is on:
/// with a template each member gets the version in their language.
class MassEmailLanguagePicker extends StatefulWidget {
  final String scope;
  final int ownerId;
  final String templateKey;
  final ValueChanged<String> onChanged;
  final int? needed;

  const MassEmailLanguagePicker({
    super.key,
    required this.scope,
    required this.ownerId,
    required this.templateKey,
    required this.onChanged,
    this.needed,
  });

  @override
  State<MassEmailLanguagePicker> createState() =>
      _MassEmailLanguagePickerState();
}

class _MassEmailLanguagePickerState extends State<MassEmailLanguagePicker> {
  final _api = ApiClient();
  Map<String, String>? _choices;
  Map<String, dynamic>? _usage;

  @override
  void initState() {
    super.initState();
    final base = '/api/${widget.scope}/${widget.ownerId}/comms';
    _api
        .get<List<dynamic>>('$base/templates',
            fromJson: (j) => j as List<dynamic>)
        .then((r) => commsTemplateChoices(r.data ?? const []))
        .catchError((_) => <String, String>{})
        .then((c) {
      if (mounted) setState(() => _choices = c);
    });
    _api
        .get<Map<String, dynamic>>('$base/usage',
            fromJson: (j) => j as Map<String, dynamic>)
        .then((r) {
      if (mounted) setState(() => _usage = r.data);
    }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    final choices = _choices;
    final remaining = (_usage?['remaining'] as num?)?.toInt();
    final allowance = (_usage?['allowance'] as num?)?.toInt();
    final needed = widget.needed;
    final short = remaining != null && needed != null && needed > remaining;
    // Keep a saved key selectable even if its template was deleted since.
    final keys = {...?choices?.keys, if (widget.templateKey.isNotEmpty) widget.templateKey};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<String>(
          initialValue: widget.templateKey,
          isExpanded: true,
          decoration: const InputDecoration(
            labelText: 'Language versions',
            isDense: true,
          ),
          items: [
            const DropdownMenuItem(
                value: '', child: Text('None: everyone gets the text below')),
            for (final k in keys)
              DropdownMenuItem(
                value: k,
                child: Text(choices?[k] == null ? k : '$k (${choices![k]})'),
              ),
          ],
          onChanged: choices == null ? null : (v) => widget.onChanged(v ?? ''),
        ),
        const SizedBox(height: 4),
        Text(
          'With a template, each member gets the version in their language; '
          'members without a matching version get the subject and body below.',
          style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
        ),
        if (_usage != null) ...[
          const SizedBox(height: 4),
          Text(
            remaining == null
                ? "This month's emails are not limited."
                : "$remaining of this month's ${allowance ?? '-'} emails are left"
                    '${short ? '; this email needs $needed.' : '.'}',
            style: AppTextStyles.caption.copyWith(
                color: short ? AppColors.error : AppColors.textSecondary),
          ),
        ],
      ],
    );
  }
}
