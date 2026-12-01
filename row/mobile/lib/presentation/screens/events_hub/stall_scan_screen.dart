import 'dart:async';

import 'package:flutter/material.dart' hide Text;
import 'package:mobile_scanner/mobile_scanner.dart';

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_links.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_link_opener.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// M22 visitor: scan an exhibitor's stall QR and open the stall page (Events `qr/{token}`).
class StallScanScreen extends StatefulWidget {
  const StallScanScreen({super.key});

  @override
  State<StallScanScreen> createState() => _StallScanScreenState();
}

class _StallScanScreenState extends State<StallScanScreen> {
  final _service = EventsService();
  final _scanner = MobileScannerController(detectionSpeed: DetectionSpeed.normal, detectionTimeoutMs: 300);
  final _cooldown = <String, DateTime>{};
  bool _busy = false;

  @override
  void dispose() {
    _scanner.dispose();
    super.dispose();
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
      final token = StallQr.tokenOf(raw);
      if (token == null) {
        showEventsSnack(context, tr(context, 'This is not a stall QR code.'));
        return;
      }
      unawaited(_open(token));
      return;
    }
  }

  Future<void> _open(String token) async {
    setState(() => _busy = true);
    try {
      await openStallQr(context, token, service: _service);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.background,
        appBar: const CustomAppBar(title: 'Scan a stall'),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(
              height: 320,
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
                          ? 'Camera access is off. Allow the camera in Settings to scan stall codes.'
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
          const Text('Point the camera at the QR code on an exhibitor\'s stall.',
              textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary)),
        ]),
      );
}
