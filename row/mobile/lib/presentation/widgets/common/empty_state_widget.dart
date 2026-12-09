import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_exceptions.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/row_tokens.dart';
import 'custom_button.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';

class EmptyStateWidget extends StatelessWidget {
  final String title;
  final String? subtitle;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;
  final IconData actionIcon;

  const EmptyStateWidget({
    super.key,
    required this.title,
    this.subtitle,
    this.icon = Icons.inbox_rounded,
    this.actionLabel,
    this.onAction,
    this.actionIcon = Icons.add_rounded,
  });

  @override
  Widget build(BuildContext context) {
    // One primary action per screen (design.md 8.6): when the screen already shows a floating "+",
    // the empty state explains it instead of repeating it as a second button.
    final screenHasFab = Scaffold.maybeOf(context)?.widget.floatingActionButton != null;
    final showAction = actionLabel != null && onAction != null && !screenHasFab;
    final content = ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 320),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.xl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            RowPop(
              child: Container(
                width: 88,
                height: 88,
                decoration: BoxDecoration(color: RowTone.sky.fill, shape: BoxShape.circle),
                child: Icon(icon, size: 40, color: AppColors.primaryPrime),
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(
              title,
              style: AppFonts.display(fontSize: 20, fontWeight: FontWeight.w600, color: AppColors.textPrimary),
              textAlign: TextAlign.center,
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 8),
              Text(
                subtitle!,
                style: AppFonts.body(color: AppColors.textSecondary, fontSize: 15, height: 1.5),
                textAlign: TextAlign.center,
              ),
            ],
            if (showAction) ...[
              const SizedBox(height: AppSpacing.lg),
              CustomButton(
                label: actionLabel!,
                onPressed: onAction,
                icon: actionIcon,
                padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14),
              ),
            ],
          ],
        ),
      ),
    );
    return _upperThird(RowReveal(child: content));
  }
}

/// Places a state message in the upper third of the free space (design.md 8.6), not floating mid-screen.
Widget _upperThird(Widget content) {
  return LayoutBuilder(
    builder: (context, constraints) {
      if (!constraints.hasBoundedHeight) {
        return Center(child: content);
      }
      return SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(), // so a pull-to-refresh around a state message can be pulled
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: constraints.maxHeight),
          child: Align(alignment: const Alignment(0, -0.45), child: content),
        ),
      );
    },
  );
}

class ErrorStateWidget extends StatelessWidget {
  final String message;
  final VoidCallback? onRetry;

  const ErrorStateWidget({super.key, required this.message, this.onRetry});

  @override

  Widget build(BuildContext context) {
    // The zone/district/club kill-switch returns a 403 with a specific message.
    // It's not a transient error and retrying is futile until an admin
    // reactivates the chain, so show a neutral "inactive" state without a
    // "Try Again" button.
    final inactiveChain = isInactiveChainMessage(message);
    // A dropped connection isn't an app failure — give it its own icon and
    // headline instead of the red "Something went wrong" treatment.
    final offline = !inactiveChain && isOfflineMessage(message);
    final accent = inactiveChain
        ? AppColors.warning
        : offline
            ? AppColors.textSecondary
            : AppColors.error;
    final content = Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(
              color: accent.withOpacity(0.08),
              shape: BoxShape.circle,
            ),
            child: Icon(
              inactiveChain
                  ? Icons.lock_outline_rounded
                  : offline
                      ? Icons.wifi_off_rounded
                      : Icons.error_outline_rounded,
              size: 64,
              color: accent,
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          Text(
            inactiveChain
                ? 'Currently unavailable'
                : offline
                    ? "You're offline"
                    : 'Something went wrong',
            style: AppFonts.display(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 12),
          Text(
            offline
                ? 'Check your internet connection and try again.'
                : message,
            style: AppFonts.body(color: AppColors.textSecondary,
              fontSize: 14,
              height: 1.5,
              fontWeight: FontWeight.w500,
            ),
            textAlign: TextAlign.center,
          ),
          // No retry for the inactive-chain case — it can't be resolved here.
          if (onRetry != null && !inactiveChain) ...[
            const SizedBox(height: AppSpacing.xl),
            CustomButton(
              label: 'Try Again',
              onPressed: onRetry,
              icon: Icons.refresh_rounded,
              variant: ButtonVariant.outline,
              padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 14),
            ),
          ],
        ],
      ),
    );
    return _upperThird(RowReveal(child: content));
  }
}
