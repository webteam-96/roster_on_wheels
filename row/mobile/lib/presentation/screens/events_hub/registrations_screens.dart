import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/constants/feature_flags.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/utils/file_download_utils.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// M09: my registrations, and the receipts (confirmed ones) as a second tab.
class MyRegistrationsScreen extends StatelessWidget {
  const MyRegistrationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    Widget list(bool receiptsOnly) => EventsLoader<List<MyRegistration>>(
          load: () async {
            final all = await service.myRegistrations();
            return receiptsOnly ? all.where((r) => r.status == 'confirmed').toList() : all;
          },
          isEmpty: (l) => l.isEmpty,
          emptyTitle: receiptsOnly ? 'No receipts yet' : 'No registrations yet',
          emptyIcon: Icons.receipt_long_outlined,
          builder: (context, items, _) => ListView.builder(
            padding: const EdgeInsets.symmetric(vertical: 8),
            itemCount: items.length,
            itemBuilder: (context, i) {
              final r = items[i];
              return EventsTile(
                title: r.eventName,
                subtitle: '${r.reference.isEmpty ? tr(context, 'Pending') : r.reference}${r.total > 0 ? '  ·  ${eventsMoney(r.total, r.currency)}' : ''}',
                trailing: EventsStatusChip(r.status),
                onTap: () => Navigator.of(context)
                    .push(MaterialPageRoute(builder: (_) => RegistrationDetailScreen(registration: r))),
              );
            },
          ),
        );
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: AppColors.background,
        appBar: CustomAppBar(
          title: 'My registrations',
          bottom: TabBar(
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            indicatorColor: AppColors.secondary,
            tabs: [Tab(text: tr(context, 'All')), Tab(text: tr(context, 'Receipts'))],
          ),
        ),
        body: TabBarView(children: [list(false), list(true)]),
      ),
    );
  }
}

/// The owner's receipt for one registration.
class RegistrationDetailScreen extends StatelessWidget {
  const RegistrationDetailScreen({super.key, required this.registration});
  final MyRegistration registration;

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Receipt'),
      body: EventsLoader<RegistrationReceipt>(
        load: () => service.receipt(registration.id),
        isEmpty: (_) => false,
        emptyTitle: 'Receipt not found',
        builder: (context, rc, _) {
          final r = rc.registration;
          final rows = <(String, String)>[
            ('Event', r.eventName),
            ('Reference', r.reference.isEmpty ? tr(context, 'Given when confirmed') : r.reference),
            if (rc.name != null) ('Name', rc.name!),
            ('Total', r.total > 0 ? eventsMoney(r.total, r.currency) : tr(context, 'Free')),
            if (r.createdAt != null) ('Registered on', eventDateTime(r.createdAt)),
            if (rc.confirmedAt != null) ('Confirmed on', eventDateTime(rc.confirmedAt)),
          ];
          return ListView(padding: const EdgeInsets.all(16), children: [
            Row(children: [
              const Expanded(child: Text('Registration', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
              EventsStatusChip(r.status),
            ]),
            const SizedBox(height: 12),
            for (final row in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 130, child: Text(row.$1, style: const TextStyle(color: AppColors.textSecondary))),
                  Expanded(child: Text(row.$2, style: const TextStyle(fontWeight: FontWeight.w600))),
                ]),
              ),
            if (r.status == 'pending_payment') ...[
              const SizedBox(height: 12),
              const Text('Online payment coming soon. Your place is held until then.',
                  style: TextStyle(color: AppColors.textSecondary)),
            ],
            if (rc.payments.isNotEmpty) ...[
              const SizedBox(height: 18),
              const Text('Payments', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              for (final p in rc.payments)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(eventsMoney(p.amount, r.currency)),
                  subtitle: Text([p.method, eventDateTime(p.paidAt)].whereType<String>().where((s) => s.isNotEmpty).join('  ·  ')),
                  trailing: EventsStatusChip(p.status),
                ),
            ],
            ReceiptInvoiceActions(receipt: rc, service: service),
          ]);
        },
      ),
    );
  }
}

/// "Download invoice" for each paid payment, through ROW's bridge (M19 money: only with [enabled], which defaults to
/// `kEventsWalletEnabled`). Off, it shows nothing.
class ReceiptInvoiceActions extends StatefulWidget {
  const ReceiptInvoiceActions({super.key, required this.receipt, this.service, this.enabled = kEventsWalletEnabled});
  final RegistrationReceipt receipt;
  final EventsService? service;
  final bool enabled;

  @override
  State<ReceiptInvoiceActions> createState() => _ReceiptInvoiceActionsState();
}

class _ReceiptInvoiceActionsState extends State<ReceiptInvoiceActions> {
  String? _busy;

  Future<void> _download(ReceiptPayment p) async {
    setState(() => _busy = p.id);
    final r = widget.receipt.registration;
    try {
      final bytes = await (widget.service ?? EventsService()).invoicePdf(r.id, p.id);
      final name = 'invoice-${(r.reference.isEmpty ? r.id : r.reference).replaceAll(RegExp(r'[^A-Za-z0-9-]'), '-')}.pdf';
      await saveAndOpenBytes(bytes, name);
    } on FileOpenException catch (e) {
      if (mounted) showEventsSnack(context, e.message);
    } catch (e) {
      if (mounted) showEventsSnack(context, eventsErrorMessage(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.enabled) return const SizedBox.shrink();
    final paid = widget.receipt.payments.where((p) => p.hasInvoice).toList();
    if (paid.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final p in paid)
          OutlinedButton.icon(
            onPressed: _busy == null ? () => _download(p) : null,
            icon: _busy == p.id
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.download_rounded),
            label: Text(paid.length == 1
                ? tr(context, 'Download invoice')
                : '${tr(context, 'Download invoice')} (${eventsMoney(p.amount, widget.receipt.registration.currency)})'),
          ),
      ]),
    );
  }
}
