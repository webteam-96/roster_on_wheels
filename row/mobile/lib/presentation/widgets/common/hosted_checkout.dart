import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';

/// Outcome of an online payment. [error] is set only when the payment failed.
class CheckoutResult {
  final bool success;
  final String? paymentId;
  final String? orderId;
  final String? signature;
  final String? error;

  const CheckoutResult._({
    required this.success,
    this.paymentId,
    this.orderId,
    this.signature,
    this.error,
  });

  const CheckoutResult.success({
    required String paymentId,
    required String orderId,
    required String signature,
  }) : this._(
          success: true,
          paymentId: paymentId,
          orderId: orderId,
          signature: signature,
        );

  const CheckoutResult.failed(String message)
      : this._(success: false, error: message);
}

/// Opens the gateway's payment page in the browser and waits for the server's answer, which is the only thing trusted.
/// The server has already settled a paid order, so the id and signature are empty and `verify` only reports it.
/// Null when the payer cancelled.
Future<CheckoutResult?> openHostedCheckout({
  required String? redirectUrl,
  required String token,
  required String orderId,
}) async {
  if (redirectUrl == null) {
    return const CheckoutResult.failed('Online payments are not available yet.');
  }
  final opened = await launchUrl(
    Uri.parse(redirectUrl),
    mode: LaunchMode.externalApplication,
  );
  if (!opened) {
    return const CheckoutResult.failed('Could not open the payment page.');
  }
  final api = ApiClient();
  final deadline = DateTime.now().add(const Duration(minutes: 10));
  while (DateTime.now().isBefore(deadline)) {
    await Future<void>.delayed(const Duration(seconds: 3));
    try {
      final res = await api.get<Map<String, dynamic>>(
        '/api/public/payments/checkout/$token',
        fromJson: (j) => (j as Map).cast<String, dynamic>(),
        requiresAuth: false,
      );
      switch (res.data?['status']) {
        case 'paid':
          return CheckoutResult.success(
            paymentId: '',
            orderId: orderId,
            signature: '',
          );
        case 'failed':
          return const CheckoutResult.failed('Payment failed.');
        case 'cancelled':
          return null;
      }
    } catch (_) {
      // A dropped connection while the payer is in the browser: keep waiting.
    }
  }
  return const CheckoutResult.failed('Payment not confirmed. Please check again shortly.');
}
