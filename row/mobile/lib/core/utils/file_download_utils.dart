import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart' show PlatformException;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import '../constants/api_constants.dart';
import '../network/api_client.dart';
import '../network/api_exceptions.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// The file was saved but the phone could not open it; [message] is for the user.
class FileOpenException implements Exception {
  const FileOpenException(this.message, {this.noApp = false});
  final String message;

  /// No app on the phone handles this file type: offer to share it instead.
  final bool noApp;
  @override
  String toString() => message;
}

/// The user message for an [OpenFilex.open] result, or null when it opened.
String? openFailureMessage(ResultType type) => switch (type) {
      ResultType.done => null,
      ResultType.noAppToOpen => 'No app on this phone can open this file.',
      ResultType.fileNotFound ||
      ResultType.permissionDenied ||
      ResultType.error =>
        'The file could not be opened on this phone.',
    };

/// The exception for an [OpenFilex.open] result, or null when it opened.
FileOpenException? openFailure(ResultType type) {
  final message = openFailureMessage(type);
  return message == null
      ? null
      : FileOpenException(message, noApp: type == ResultType.noAppToOpen);
}

/// Opens a saved file with the phone's default app. Throws [FileOpenException] when no app opens it.
Future<void> openSavedFile(String path) async {
  final failure = openFailure((await OpenFilex.open(path)).type);
  if (failure != null) throw failure;
}

/// [openSavedFile] for a snackbar's OPEN button: a failure is shown on [messenger].
Future<void> openSavedFileOrNotify(ScaffoldMessengerState messenger, String path) async {
  try {
    await openSavedFile(path);
  } on FileOpenException catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(e.message)));
  }
}

/// Writes [bytes] to the temp directory under [filename] and opens it via
/// the platform's default handler. Used for Excel/PDF report downloads.
/// Throws [FileOpenException] when no app opens it.
Future<void> saveAndOpenBytes(Uint8List bytes, String filename) async {
  await openSavedFile(await _saveTemp(bytes, filename));
}

Future<String> _saveTemp(Uint8List bytes, String filename) async {
  final dir = await getTemporaryDirectory();
  final file = File('${dir.path}/$filename');
  await file.writeAsBytes(bytes, flush: true);
  return file.path;
}

/// Opens a file on another host in the browser; says so when nothing opens it.
Future<void> _launchOrNotify(ScaffoldMessengerState messenger, String url) async {
  final uri = Uri.tryParse(url);
  var opened = false;
  try {
    opened = uri != null && await launchUrl(uri, mode: LaunchMode.externalApplication);
  } on PlatformException {
    opened = false;
  }
  if (!opened) messenger.showSnackBar(const SnackBar(content: Text('This file could not be opened.')));
}

/// The share sheet's anchor: iPad presents it as a popover and needs a source rect.
Rect _shareOrigin(BuildContext context) {
  final box = context.findRenderObject() as RenderBox?;
  return (box != null && box.hasSize)
      ? box.localToGlobal(Offset.zero) & box.size
      : const Rect.fromLTWH(0, 0, 1, 1);
}

/// Tells the member no app opens [name] and offers the share sheet instead (QA N17: an .xlsx agenda
/// used to fail with no message).
Future<void> _offerShare(
    BuildContext context, String path, String name, Rect origin) async {
  final share = await showRowDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Cannot open this file'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          const Text('No app on this phone can open this type of file. '
              'Share it to another app, such as email or a file manager.'),
        ],
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Close')),
        TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Share file')),
      ],
    ),
  );
  if (share == true) {
    await Share.shareXFiles([XFile(path)],
        subject: name, sharePositionOrigin: origin);
  }
}

/// Downloads a server-hosted file (a relative media path like
/// `/uploads/documents/abc.pdf`, or an already-absolute URL on our own API
/// host) through the authenticated API client and opens it with the device's
/// default handler. Shows progress + error feedback via [context]'s
/// ScaffoldMessenger.
///
/// This is the reliable path for newsletter / document attachments. Handing
/// the URL to an external browser (`launchUrl`) either silently fails on
/// Android 11+ (no matching `<queries>` intent → `canLaunchUrl` is false) or
/// just renders the file in-browser instead of saving it — so use this
/// bytes-download + open-with-default-app flow instead.
Future<void> downloadAndOpenServerFile(
  BuildContext context, {
  required String? filePath,
  String? fileName,
}) async {
  final raw = (filePath ?? '').trim();
  final messenger = ScaffoldMessenger.of(context);
  // Never silent (QA 7 Dec #1): an item without a file says so.
  if (raw.isEmpty) {
    messenger.showSnackBar(const SnackBar(content: Text('No file is attached to this item.')));
    return;
  }

  // Resolve to a path our ApiClient can fetch (it prepends baseUrl). If the
  // value is an absolute URL on our own API host, strip the base back off; if
  // it points somewhere else entirely, fall back to opening it in a browser.
  String relative = raw;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    if (raw.startsWith(ApiConstants.baseUrl)) {
      relative = raw.substring(ApiConstants.baseUrl.length);
    } else {
      await _launchOrNotify(messenger, raw);
      return;
    }
  }
  if (!relative.startsWith('/')) relative = '/$relative';

  final name = (fileName != null && fileName.trim().isNotEmpty)
      ? fileName.trim()
      : relative.split('/').last.split('?').first;
  final safeName = name.isEmpty ? 'document' : name;

  final origin = _shareOrigin(context);
  messenger.showSnackBar(
    const SnackBar(
      content: Text('Downloading…'),
      duration: Duration(seconds: 30),
    ),
  );
  String? saved;
  try {
    final bytes = await ApiClient().downloadBytes(relative);
    saved = await _saveTemp(bytes, safeName);
    await openSavedFile(saved);
    messenger.hideCurrentSnackBar();
  } on FileOpenException catch (e) {
    messenger.hideCurrentSnackBar();
    if (e.noApp && saved != null && context.mounted) {
      await _offerShare(context, saved, safeName, origin);
    } else {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  } catch (e) {
    messenger.hideCurrentSnackBar();
    // A 404 here is a server-side issue, not an app bug: the file isn't being
    // served at its stored path (e.g. the migrated Documents tree isn't present
    // / readable under the API's media web root). Say so plainly instead of
    // dumping the raw exception.
    final msg = (e is ApiException && e.statusCode == 404)
        ? 'File not found on the server. It may have been moved or did not '
            'upload correctly.'
        : 'Download failed: $e';
    messenger.showSnackBar(SnackBar(content: Text(msg)));
  }
}

/// Downloads a server-hosted file (same path rules as [downloadAndOpenServerFile])
/// through the authenticated API client, then hands it to the OS share sheet so
/// the user can save it ("Save to Files" on iOS, "Save to Device"/Drive on
/// Android) or send it onward. This is the "Download" action — distinct from the
/// "View" action above, which opens the file straight into the default viewer.
///
/// Media is auth-protected (fetched with the JWT via [ApiClient]), so we cannot
/// just hand a bare URL to the browser/WebView — we fetch the bytes first.
Future<void> shareServerFile(
  BuildContext context, {
  required String? filePath,
  String? fileName,
}) async {
  final raw = (filePath ?? '').trim();
  final messenger = ScaffoldMessenger.of(context);
  // Never silent (QA 7 Dec #1): an item without a file says so.
  if (raw.isEmpty) {
    messenger.showSnackBar(const SnackBar(content: Text('No file is attached to this item.')));
    return;
  }

  final origin = _shareOrigin(context);

  String relative = raw;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    if (raw.startsWith(ApiConstants.baseUrl)) {
      relative = raw.substring(ApiConstants.baseUrl.length);
    } else {
      await _launchOrNotify(messenger, raw);
      return;
    }
  }
  if (!relative.startsWith('/')) relative = '/$relative';

  final name = (fileName != null && fileName.trim().isNotEmpty)
      ? fileName.trim()
      : relative.split('/').last.split('?').first;
  final safeName = name.isEmpty ? 'document' : name;

  messenger.showSnackBar(
    const SnackBar(
      content: Text('Preparing download…'),
      duration: Duration(seconds: 30),
    ),
  );
  try {
    final bytes = await ApiClient().downloadBytes(relative);
    final path = await _saveTemp(bytes, safeName);
    messenger.hideCurrentSnackBar();
    await Share.shareXFiles(
      [XFile(path)],
      subject: safeName,
      sharePositionOrigin: origin,
    );
  } catch (e) {
    messenger.hideCurrentSnackBar();
    final msg = (e is ApiException && e.statusCode == 404)
        ? 'File not found on the server. It may have been moved or did not '
            'upload correctly.'
        : 'Download failed: $e';
    messenger.showSnackBar(SnackBar(content: Text(msg)));
  }
}
