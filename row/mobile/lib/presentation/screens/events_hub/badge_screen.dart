import 'package:flutter/material.dart' hide Text;
import 'package:qr_flutter/qr_flutter.dart';

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/empty_state_widget.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/skeleton_list.dart';

/// M17: my event badges. The last list is kept on the phone, so the QR shows at the gate without signal.
class MyBadgesScreen extends StatefulWidget {
  const MyBadgesScreen({super.key});

  @override
  State<MyBadgesScreen> createState() => _MyBadgesScreenState();
}

class _MyBadgesScreenState extends State<MyBadgesScreen> {
  final _service = EventsService();
  List<MyBadge>? _badges;
  bool _offline = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final cached = await _service.cachedBadges();
    if (mounted && _badges == null && cached.isNotEmpty) setState(() => _badges = cached);
    try {
      final fresh = await _service.badges();
      if (!mounted) return;
      setState(() {
        _badges = fresh;
        _offline = false;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _offline = cached.isNotEmpty;
        _badges ??= cached.isEmpty ? null : cached;
        _error = cached.isEmpty ? eventsErrorMessage(e) : null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = _badges;
    Widget body;
    if (b == null && _error == null) {
      body = const RowSkeletonList(rows: 3);
    } else if (b == null) {
      body = ErrorStateWidget(message: _error!, onRetry: _load);
    } else if (b.isEmpty) {
      body = const EmptyStateWidget(
          title: 'No badges yet', subtitle: 'Your badge appears here once your registration is confirmed.', icon: Icons.badge_outlined);
    } else {
      body = RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.symmetric(vertical: 8), children: [
          if (_offline)
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Text('Offline: showing your saved badges.', style: TextStyle(color: AppColors.textSecondary)),
            ),
          for (final x in b)
            EventsTile(
              title: x.eventName,
              subtitle: [x.holderName, x.code].whereType<String>().join('  ·  '),
              leading: const Icon(Icons.qr_code_2_rounded),
              trailing: EventsStatusChip(x.status),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => BadgeQrScreen(badge: x))),
            ),
        ]),
      );
    }
    return Scaffold(backgroundColor: AppColors.background, appBar: const CustomAppBar(title: 'My badges'), body: body);
  }
}

/// The QR, large on plain white so a gate scanner reads it in sunlight or from a dimmed phone.
class BadgeQrScreen extends StatelessWidget {
  const BadgeQrScreen({super.key, required this.badge});
  final MyBadge badge;

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context).width.clamp(200.0, 420.0) - 48;
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: CustomAppBar(title: badge.eventName),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(24), children: [
          Text(badge.holderName ?? '',
              textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Colors.black)),
          if (badge.categoryNames.isNotEmpty)
            Text(badge.categoryNames.join(', '),
                textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, color: Colors.black87)),
          const SizedBox(height: 18),
          Center(
            child: badge.isActive && badge.qrText.isNotEmpty
                ? QrImageView(
                    data: badge.qrText,
                    size: size,
                    backgroundColor: Colors.white,
                    errorCorrectionLevel: QrErrorCorrectLevel.M,
                    semanticsLabel: tr(context, 'Badge QR code'),
                  )
                : Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(
                      badge.status == 'voided' ? 'This badge was cancelled.' : 'This badge is not active yet.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 16, color: Colors.black87),
                    ),
                  ),
          ),
          const SizedBox(height: 12),
          Text(badge.code,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 20, letterSpacing: 2, fontWeight: FontWeight.w700, color: Colors.black)),
          const SizedBox(height: 16),
          const Text('Turn your screen brightness up and hold the phone flat to the scanner.',
              textAlign: TextAlign.center, style: TextStyle(color: Colors.black54)),
        ]),
      ),
    );
  }
}
