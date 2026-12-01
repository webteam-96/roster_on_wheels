import 'dart:math';
import 'dart:typed_data';

import '../network/api_client.dart';
import '../network/api_exceptions.dart';

/// The user-facing words for "the Events service cannot be reached" (ROW API answers 503 EVENTS_UNAVAILABLE).
const String kEventsUnavailableMessage = 'Events is unavailable right now. Please try again later.';

/// Events answered `{ ok:false, error:{ code, message, fields? } }` with a 2xx, or ROW's bridge said Events is down.
class EventsApiException extends ApiException {
  const EventsApiException(super.message, {this.code, this.fields, super.statusCode});

  final String? code;
  final Map<String, List<String>>? fields;

  bool get isUnavailable => code == 'EVENTS_UNAVAILABLE';
}

/// Takes the Events envelope off a decoded body. `{ ok:true, data }` gives `data`; `{ ok:false, error }` throws
/// [EventsApiException]; anything else (no envelope) is returned as is.
dynamic unwrapEventsEnvelope(dynamic body) {
  if (body is! Map || body['ok'] is! bool) return body;
  if (body['ok'] == true) return body['data'];
  final err = body['error'];
  final e = err is Map ? err : const {};
  final rawFields = e['fields'];
  final fields = rawFields is Map
      ? {
          for (final f in rawFields.entries)
            '${f.key}': f.value is List ? [for (final m in f.value as List) '$m'] : ['${f.value}'],
        }
      : null;
  throw EventsApiException(
    e['message'] is String ? e['message'] as String : 'Something went wrong. Please try again.',
    code: e['code'] is String ? e['code'] as String : null,
    fields: fields,
  );
}

/// The words for "the events_qr module is not assigned to any of my clubs or districts" (bridge 403 EVENTS_MODULE_OFF).
const String kEventsModuleOffMessage = 'Events and QR is not switched on for your club or district.';

/// The words for "the platform feature events_qr is off" (feature gate 404 with `feature: "events_qr"`).
const String kEventsFeatureOffMessage = 'Events and QR is switched off.';

/// Turns transport errors of a bridge call into the Events wording: a 502/503/504 from ROW's
/// `/api/events` bridge means Events (not ROW) is down (503 EVENTS_BUSY included: same words, retry).
// shortcut: ApiClient keeps only the body message, not its code, so 403/404 are told apart by the
// server's fixed wording (EventsBridge / FeatureGate); carry the code on ApiException if more codes need it.
Object mapEventsError(Object error) {
  if (error is EventsApiException) return error;
  if (error is ServiceUnavailableException || error is BadGatewayException || error is GatewayTimeoutException) {
    return const EventsApiException(kEventsUnavailableMessage, code: 'EVENTS_UNAVAILABLE', statusCode: 503);
  }
  final msg = error is ApiException ? error.message.toLowerCase() : '';
  if (error is ForbiddenException && msg.contains('not switched on')) {
    return const EventsApiException(kEventsModuleOffMessage, code: 'EVENTS_MODULE_OFF', statusCode: 403);
  }
  if (error is NotFoundException && msg.contains('feature is not available')) {
    return const EventsApiException(kEventsFeatureOffMessage, code: 'EVENTS_FEATURE_OFF', statusCode: 404);
  }
  return error;
}

/// A random id for idempotency keys / clientScanId / clientRef (UUID v4 shape).
String newClientId() {
  final r = Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

/// Every Kaizen Events call of the app goes through ROW's API (`/api/events/{path}` -> Events `/api/v1/{path}`).
/// The app never calls an Events host itself.
class EventsApi {
  EventsApi([ApiClient? client]) : _api = client ?? ApiClient();

  final ApiClient _api;

  static String _p(String path) => '/api/events/$path';

  /// One path segment, escaped (slugs and ids come from the server, but never trust them into a URL).
  static String seg(String s) => Uri.encodeComponent(s);

  Future<dynamic> _run(Future<dynamic> Function() call) async {
    try {
      return unwrapEventsEnvelope(await call());
    } catch (e) {
      throw mapEventsError(e);
    }
  }

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) => _run(() async {
        final q = query == null ? null : {for (final e in query.entries) if (e.value != null) e.key: e.value};
        return (await _api.get<dynamic>(_p(path), queryParams: q, fromJson: (j) => j)).data;
      });

  Future<dynamic> post(String path, {Object? body}) =>
      _run(() async => (await _api.post<dynamic>(_p(path), body: body ?? const {}, fromJson: (j) => j)).data);

  Future<dynamic> put(String path, {Object? body}) =>
      _run(() async => (await _api.put<dynamic>(_p(path), body: body ?? const {}, fromJson: (j) => j)).data);

  Future<dynamic> delete(String path) => _run(() async => (await _api.delete<dynamic>(_p(path), fromJson: (j) => j)).data);

  /// A file (PDF) through the bridge, as bytes.
  Future<Uint8List> download(String path) async {
    try {
      return await _api.downloadBytes(_p(path));
    } catch (e) {
      throw mapEventsError(e);
    }
  }

  /// Uploads can take a while on a phone network.
  static const uploadTimeout = Duration(minutes: 3);

  /// One multipart POST with the file under [fileField]; [onProgress] gets 0..1.
  Future<dynamic> upload(String path,
          {required String filePath,
          String fileField = 'file',
          Map<String, String>? fields,
          void Function(double progress)? onProgress}) =>
      _run(() async => (await _api.sendMultipart<dynamic>(_p(path),
              fields: fields,
              files: {fileField: filePath},
              fromJson: (j) => j,
              timeout: uploadTimeout,
              onProgress: onProgress == null
                  ? null
                  : (sent, total) => onProgress(total <= 0 ? 0 : (sent / total).clamp(0, 1).toDouble())))
          .data);
}
