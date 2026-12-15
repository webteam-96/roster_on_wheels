import 'package:flutter/material.dart' hide Text;
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/brand/brand.dart';
import '../../../core/i18n/live_translator.dart';
import '../../../core/routing/route_names.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/services/privacy_api.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/snackbar_utils.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/common/custom_app_bar.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';

/// "My data": download everything held about the member, or withdraw consent
/// (which signs them out, as declining the consent dialog does). WS7 / GDPR set.
const _kDeletionSent =
    'Request sent. Your club or district admin will process it; you will get an email when it is done.';

class MyDataScreen extends StatefulWidget {
  const MyDataScreen({super.key, this.api, this.startDelete = false});
  final PrivacyApi? api;
  /// Opened from Settings → "Delete account": ask the delete question straight away.
  final bool startDelete;

  @override
  State<MyDataScreen> createState() => _MyDataScreenState();
}

class _MyDataScreenState extends State<MyDataScreen> {
  late final PrivacyApi _api = widget.api ?? PrivacyApi();
  bool _busy = false;
  DateTime? _deletionRequestedAt;

  @override
  void initState() {
    super.initState();
    _api.pendingAccountDeletion().then((at) {
      if (mounted && at != null) setState(() => _deletionRequestedAt = at);
    }).catchError((_) {});
    if (widget.startDelete) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _deleteAccount(); });
  }

  Future<void> _export() async {
    final memberId = context.read<AuthProvider>().memberId;
    setState(() => _busy = true);
    final url = await _api.exportMyData(memberId).catchError((_) => null);
    if (!mounted) return;
    setState(() => _busy = false);
    if (url == null) {
      SnackbarUtils.showError(context, 'Could not prepare your data. Please try again.');
      return;
    }
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  Future<void> _withdraw() async {
    final ok = await showRowDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Withdraw consent?'),
        content: const Text('You will be signed out and asked to accept the privacy policy again next time.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Withdraw')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final auth = context.read<AuthProvider>();
    final router = GoRouter.of(context);
    setState(() => _busy = true);
    final done = await _api.withdrawConsent().catchError((_) => false);
    if (!mounted) return;
    setState(() => _busy = false);
    if (!done) {
      SnackbarUtils.showError(context, 'Could not withdraw consent. Please try again.');
      return;
    }
    await auth.logout();
    router.go(RouteNames.login);
  }

  /// Google Play needs an in-app way to ask for account deletion: the request goes to the member's
  /// district admins (api/privacy/me/erase-request), who approve it in their privacy request list.
  Future<void> _deleteAccount() async {
    final ok = await showRowDialog<bool>(context: context, builder: (_) => const DeleteAccountDialog());
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    DateTime? at;
    ApiException? failed;
    try {
      at = await _api.requestAccountDeletion() ?? DateTime.now();
    } on ApiException catch (e) {
      failed = e;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _deletionRequestedAt = at ?? _deletionRequestedAt;
    });
    if (failed is NotFoundException) {
      // An older API without the route (or privacy switched off): ask by email instead.
      await _emailDeletionRequest();
    } else if (failed != null) {
      SnackbarUtils.showError(context, failed.message);
    } else {
      await showRowDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Request sent'),
          content: const Text(_kDeletionSent),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
        ),
      );
      if (!mounted) return;
      // The request is with the admins; the member leaves the app until it is processed.
      final router = GoRouter.of(context);
      await context.read<AuthProvider>().logout();
      router.go(RouteNames.login);
    }
  }

  /// Fallback for an API without the self-service route: an email to the support address the policy names.
  Future<void> _emailDeletionRequest() async {
    final auth = context.read<AuthProvider>();
    final brand = Brand.current;
    final router = GoRouter.of(context);
    final sent = brand.supportEmail.isNotEmpty &&
        await launchUrl(Uri(
          scheme: 'mailto',
          path: brand.supportEmail,
          query: _query({
            'subject': 'Delete my account',
            'body': 'Please delete my ${brand.productName} account and the personal data held about me.\n\n'
                'Name: ${auth.memberName}\nMember ID: ${auth.memberId}',
          }),
        )).catchError((_) => false);
    if (!mounted) return;
    if (sent) {
      await showRowDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Request ready to send'),
          content: const Text('Send the email that just opened to finish your request. '
              'We confirm by email once your account is deleted.'),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
        ),
      );
      return;
    }
    // No mail app: the privacy policy explains how to ask for erasure and gives the address.
    final url = brand.webUrl('/privacy-policy');
    if (url.isEmpty) {
      SnackbarUtils.showError(context, 'Could not open this page.');
      return;
    }
    // No support address to mail: say why the policy opens instead (QA N14).
    if (brand.supportEmail.isEmpty) {
      await showRowDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Delete my account'),
          content: const Text('Account deletion requests are handled by your club admin. '
              'See section 7 of the Privacy Policy.'),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
        ),
      );
      if (!mounted) return;
    }
    router.push(RouteNames.webView(TranslationScope.of(context, 'Privacy Policy'), url));
  }

  // Uri(queryParameters:) encodes spaces as "+", which mail apps show literally.
  static String _query(Map<String, String> p) =>
      p.entries.map((e) => '${e.key}=${Uri.encodeComponent(e.value)}').join('&');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const CustomAppBar(title: 'My data'),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.download_outlined),
            title: const Text('Download my data'),
            subtitle: const Text('A ZIP of everything held about you; the link works for 7 days.'),
            enabled: !_busy,
            onTap: _export,
          ),
          ListTile(
            leading: const Icon(Icons.policy_outlined),
            title: const Text('Withdraw consent'),
            subtitle: const Text('Signs you out until you accept the privacy policy again.'),
            enabled: !_busy,
            onTap: _withdraw,
          ),
          ListTile(
            leading: Icon(Icons.delete_outline, color: Theme.of(context).colorScheme.error),
            title: Text('Delete my account', style: TextStyle(color: Theme.of(context).colorScheme.error)),
            subtitle: _deletionRequestedAt == null
                ? const Text('Ask us to delete your account and the personal data held about you.')
                : Text(TranslationScope.of(context, 'Deletion requested on {date}')
                    .replaceAll('{date}', DateFormatter.toDisplay(_deletionRequestedAt))),
            enabled: !_busy,
            onTap: _deleteAccount,
          ),
          if (_busy) const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
        ],
      ),
    );
  }
}

/// Explains what deleting the account means and asks the member to type DELETE before going on.
class DeleteAccountDialog extends StatefulWidget {
  const DeleteAccountDialog({super.key});

  @override
  State<DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<DeleteAccountDialog> {
  final _confirm = TextEditingController();

  @override
  void dispose() {
    _confirm.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final typed = _confirm.text.trim().toUpperCase() == 'DELETE';
    return AlertDialog(
      title: const Text('Delete my account?'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Your sign-in, profile, photos and contact details are deleted. '
                'Club records that must be kept, such as attendance and dues, stay without your name. '
                'This cannot be undone.'),
            const SizedBox(height: 8),
            const Text('Download your data first if you want a copy.'),
            const SizedBox(height: 16),
            TextField(
              key: const Key('delete-confirm'),
              controller: _confirm,
              autocorrect: false,
              textCapitalization: TextCapitalization.characters,
              decoration: InputDecoration(
                labelText: TranslationScope.of(context, 'Type DELETE to confirm'),
                border: const OutlineInputBorder(),
              ),
              onChanged: (_) => setState(() {}),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error),
          onPressed: typed ? () => Navigator.pop(context, true) : null,
          child: const Text('Continue'),
        ),
      ],
    );
  }
}
