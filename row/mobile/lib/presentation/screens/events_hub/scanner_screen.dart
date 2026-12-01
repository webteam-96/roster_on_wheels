import 'dart:async';

import 'package:flutter/material.dart' hide Text;
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// One line of this session's scan log.
class _LogEntry {
  const _LogEntry(this.at, this.outcome, this.title, this.detail);
  final DateTime at;
  final String outcome; // allowed, limit, blocked, queued
  final String title;
  final String detail;
}

/// M18 scanner mode (scanner / event_admin volunteers; org admins inherit): pick the event and a booth (the last
/// booth is remembered per event), then camera scan with the person's own sign-in (Events A12 user-scan routes),
/// allowed / blocked / limit result, offline queue with retry, and this session's scan log. Same camera package as
/// attendance QR (mobile_scanner).
class GateScannerScreen extends StatefulWidget {
  const GateScannerScreen({super.key});

  @override
  State<GateScannerScreen> createState() => _GateScannerScreenState();
}

class _GateScannerScreenState extends State<GateScannerScreen> {
  final _service = EventsService();
  late final _queue = GateScanQueue(_service);
  final _scanner = MobileScannerController(detectionSpeed: DetectionSpeed.normal, detectionTimeoutMs: 300);
  final _log = <_LogEntry>[];
  final _cooldown = <String, DateTime>{};
  bool _busy = false;
  bool _flushing = false;
  int _pending = 0;
  _LogEntry? _last;
  Timer? _retry;
  ({String id, String name})? _event;
  GateBooth? _booth;
  bool _autoPick = true; // off once the person asks to change, so the remembered choice does not jump back in

  static String _boothKey(String eventId) => 'events_scanner_booth_$eventId';

  Future<List<({String id, String name})>> _loadEvents() async {
    final events = await _service.scannerEvents();
    if (events.length == 1 && _autoPick) WidgetsBinding.instance.addPostFrameCallback((_) => _pickEvent(events.first));
    return events;
  }

  Future<List<GateBooth>> _loadBooths(String eventId) async {
    final booths = await _service.userBooths(eventId);
    if (_autoPick) {
      final last = (await SharedPreferences.getInstance()).getString(_boothKey(eventId));
      final hit = booths.where((b) => b.id == last).firstOrNull ?? (booths.length == 1 ? booths.first : null);
      if (hit != null) WidgetsBinding.instance.addPostFrameCallback((_) => _pickBooth(hit));
    }
    return booths;
  }

  void _pickEvent(({String id, String name}) e) {
    if (mounted) setState(() => _event = e);
  }

  Future<void> _pickBooth(GateBooth b) async {
    final e = _event;
    if (!mounted || e == null) return;
    setState(() => _booth = b);
    await (await SharedPreferences.getInstance()).setString(_boothKey(e.id), b.id);
  }

  @override
  void initState() {
    super.initState();
    _refreshPending();
    // Queued scans go out by themselves once the signal is back.
    _retry = Timer.periodic(const Duration(seconds: 30), (_) {
      if (_pending > 0) _flush(silent: true);
    });
  }

  @override
  void dispose() {
    _retry?.cancel();
    _scanner.dispose();
    super.dispose();
  }

  Future<void> _refreshPending() async {
    final q = await _queue.load();
    if (mounted) setState(() => _pending = q.length);
  }

  void _onDetect(BarcodeCapture capture) {
    if (_busy) return;
    for (final b in capture.barcodes) {
      final raw = b.rawValue;
      if (raw == null || raw.isEmpty) continue;
      final now = DateTime.now();
      final until = _cooldown[raw];
      if (until != null && now.isBefore(until)) continue;
      _cooldown[raw] = now.add(const Duration(seconds: 4));
      unawaited(_scan(raw));
      return;
    }
  }

  Future<void> _scan(String raw) async {
    final event = _event, booth = _booth;
    if (event == null || booth == null) return;
    final id = newClientId();
    setState(() => _busy = true);
    try {
      final r = await _service.scan(event.id, booth.id, raw, id);
      _add(_LogEntry(DateTime.now(), r.outcome, r.name ?? r.code ?? _title(r.outcome), _detail(r)));
    } catch (e) {
      final mapped = mapEventsError(e);
      final offline = mapped is NetworkException ||
          mapped is TimeoutException ||
          (mapped is EventsApiException && mapped.isUnavailable);
      if (offline) {
        await _queue.add(QueuedScan(event.id, booth.id, raw, id, DateTime.now()));
        await _refreshPending();
        _add(_LogEntry(DateTime.now(), 'queued', 'Saved offline', 'It will be sent when the signal is back.'));
      } else {
        _add(_LogEntry(DateTime.now(), 'blocked', 'Not checked in', eventsErrorMessage(e)));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _flush({bool silent = false}) async {
    if (_flushing) return;
    setState(() => _flushing = true);
    try {
      final results = await _queue.flush();
      for (final r in results) {
        _add(_LogEntry(DateTime.now(), r.outcome, r.name ?? r.code ?? _title(r.outcome), '${_detail(r)} (sent later)'));
      }
      await _refreshPending();
      if (!silent && mounted && _pending > 0) showEventsSnack(context, tr(context, 'Still offline. The scans stay saved.'));
    } finally {
      if (mounted) setState(() => _flushing = false);
    }
  }

  void _add(_LogEntry e) {
    if (!mounted) return;
    setState(() {
      _last = e;
      _log.insert(0, e);
      if (_log.length > 200) _log.removeLast();
    });
  }

  static String _title(String outcome) => switch (outcome) {
        'allowed' => 'Allowed',
        'limit' => 'Limit reached',
        _ => 'Not allowed',
      };

  static String _detail(GateScanResult r) {
    final parts = <String>[
      if (r.message.isNotEmpty) r.message,
      if (r.categoryName != null) r.categoryName!,
      if (r.scanNumber != null && r.limit != null) 'Scan ${r.scanNumber} of ${r.limit}',
      if (r.lastBoothName != null) 'Last at ${r.lastBoothName} ${eventDateTime(r.lastScannedAt)}',
    ];
    return parts.join('  ·  ');
  }

  static Color _color(String outcome) => switch (outcome) {
        'allowed' => AppColors.success,
        'limit' => AppColors.goldDark,
        'queued' => AppColors.primary,
        _ => AppColors.error,
      };

  static IconData _icon(String outcome) => switch (outcome) {
        'allowed' => Icons.check_circle_rounded,
        'limit' => Icons.do_not_disturb_on_rounded,
        'queued' => Icons.cloud_upload_outlined,
        _ => Icons.cancel_rounded,
      };

  /// Before scanning: the event (when more than one) and then the booth.
  Widget _picker() {
    final event = _event;
    if (event == null) {
      return EventsLoader<List<({String id, String name})>>(
        load: _loadEvents,
        isEmpty: (l) => l.isEmpty,
        emptyTitle: 'No events to scan',
        emptySubtitle: 'You need the scanner or event admin role on an event.',
        emptyIcon: Icons.qr_code_scanner_rounded,
        builder: (context, events, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
          const Padding(
              padding: EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Text('Choose the event', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
          for (final e in events)
            EventsTile(title: e.name, leading: const Icon(Icons.event_outlined), onTap: () => _pickEvent(e)),
        ]),
      );
    }
    return EventsLoader<List<GateBooth>>(
      key: ValueKey(event.id),
      load: () => _loadBooths(event.id),
      isEmpty: (l) => l.isEmpty,
      emptyTitle: 'No booths to scan at',
      emptySubtitle: 'The event has no active entry booth yet.',
      emptyIcon: Icons.storefront_outlined,
      builder: (context, booths, _) => ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
        EventsTile(
          title: event.name,
          subtitle: 'Choose the booth you are scanning at',
          leading: const Icon(Icons.event_outlined),
          trailing: TextButton(
              onPressed: () => setState(() {
                    _autoPick = false;
                    _event = null;
                  }),
              child: const Text('Change')),
        ),
        for (final b in booths)
          EventsTile(title: b.name, subtitle: b.type, leading: const Icon(Icons.door_front_door_outlined), onTap: () => _pickBooth(b)),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final last = _last;
    final booth = _booth;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Scanner mode'),
      body: booth == null ? _picker() : ListView(padding: const EdgeInsets.all(16), children: [
        EventsTile(
          title: booth.name,
          subtitle: _event?.name,
          leading: const Icon(Icons.door_front_door_outlined),
          trailing: TextButton(
              onPressed: () => setState(() {
                    _autoPick = false;
                    _booth = null;
                  }),
              child: const Text('Change')),
        ),
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: SizedBox(
            height: 300,
            child: Stack(fit: StackFit.expand, children: [
              MobileScanner(
                controller: _scanner,
                onDetect: _onDetect,
                errorBuilder: (context, error) => Container(
                  color: AppColors.lightBg,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.all(20),
                  child: Text(
                    error.errorCode == MobileScannerErrorCode.permissionDenied
                        ? 'Camera access is off. Allow the camera in Settings to scan badges.'
                        : 'Camera not available.',
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
              if (_busy)
                Container(
                  color: Colors.black38,
                  alignment: Alignment.center,
                  child: const CircularProgressIndicator(color: Colors.white),
                ),
            ]),
          ),
        ),
        const SizedBox(height: 14),
        if (last == null)
          const Text('Point the camera at an attendee badge QR.',
              textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary))
        else
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: _color(last.outcome).withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: _color(last.outcome), width: 2),
            ),
            child: Row(children: [
              Icon(_icon(last.outcome), color: _color(last.outcome), size: 44),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(_title(last.outcome),
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: _color(last.outcome))),
                  Text(last.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                  if (last.detail.isNotEmpty) Text(last.detail, style: const TextStyle(color: AppColors.textSecondary)),
                ]),
              ),
            ]),
          ),
        if (_pending > 0) ...[
          const SizedBox(height: 12),
          EventsTile(
            title: '$_pending ${_pending == 1 ? 'scan' : 'scans'} waiting to send',
            leading: const Icon(Icons.cloud_off_outlined),
            trailing: _flushing
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : TextButton(onPressed: _flush, child: const Text('Send now')),
          ),
        ],
        const SizedBox(height: 16),
        const Text('Scan log', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        if (_log.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 12),
            child: Text('No scans yet in this session.', style: TextStyle(color: AppColors.textSecondary)),
          ),
        for (final e in _log)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: Icon(_icon(e.outcome), color: _color(e.outcome)),
            title: Text(e.title),
            subtitle: Text(e.detail.isEmpty ? eventDateTime(e.at) : '${eventDateTime(e.at)}  ·  ${e.detail}'),
          ),
      ]),
    );
  }
}
