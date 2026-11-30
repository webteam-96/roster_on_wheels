import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// Android back on the app's first screen: the first press shows "Press back again to exit", a second press within
/// [window] leaves the app. On a screen that can pop, back works as usual.
class DoubleBackToExit extends StatefulWidget {
  const DoubleBackToExit({
    super.key,
    required this.child,
    this.window = const Duration(seconds: 2),
    this.ignore,
    this.onExit,
  });

  final Widget child;
  final Duration window;

  /// True when back belongs to something else on the screen (an open drawer closes itself).
  final bool Function()? ignore;

  /// Leaves the app; tests pass their own.
  final VoidCallback? onExit;

  @override
  State<DoubleBackToExit> createState() => _DoubleBackToExitState();
}

class _DoubleBackToExitState extends State<DoubleBackToExit> {
  DateTime? _lastBack;

  void _onBack() {
    if (widget.ignore?.call() ?? false) return;
    final now = DateTime.now();
    final last = _lastBack;
    if (last != null && now.difference(last) <= widget.window) {
      (widget.onExit ?? SystemNavigator.pop)();
      return;
    }
    _lastBack = now;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: const Text('Press back again to exit'), duration: widget.window));
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: Navigator.of(context).canPop(),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _onBack();
        },
        child: widget.child,
      );
}
