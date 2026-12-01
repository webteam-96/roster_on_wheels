import 'package:flutter/material.dart' hide Text;

import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/custom_app_bar.dart';

/// Where a pay or top-up action would be until ROW's Stripe integration (plan E8).
const String kOnlinePaymentsSoon = 'Online payments are coming soon';

/// M19: my event wallets, one card per event (or event group). Shown only with `kEventsWalletEnabled`.
class MyWalletsScreen extends StatelessWidget {
  const MyWalletsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final service = EventsService();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'My wallet'),
      body: EventsLoader<List<EventsWallet>>(
        load: service.wallets,
        isEmpty: (l) => l.isEmpty,
        emptyTitle: 'No wallets yet',
        emptySubtitle: 'An event wallet shows here once an event gives you one.',
        emptyIcon: Icons.account_balance_wallet_outlined,
        builder: (context, items, _) => ListView.builder(
          padding: const EdgeInsets.symmetric(vertical: 8),
          itemCount: items.length,
          itemBuilder: (context, i) {
            final w = items[i];
            return EventsTile(
              title: w.groupName ?? w.eventName,
              subtitle: w.appAccess
                  ? '${tr(context, 'Balance')}: ${eventsMoney(w.balance ?? 0, w.currency)}'
                  : tr(context, 'Not available in the app for this event'),
              leading: const Icon(Icons.account_balance_wallet_outlined),
              onTap: w.appAccess
                  ? () => Navigator.of(context)
                      .push(MaterialPageRoute(builder: (_) => WalletDetailScreen(wallet: w, service: service)))
                  : null,
            );
          },
        ),
      ),
    );
  }
}

/// One wallet: balance, the coming-soon note in place of top-up, and the history (tap a row for its receipt).
class WalletDetailScreen extends StatelessWidget {
  const WalletDetailScreen({super.key, required this.wallet, required this.service});
  final EventsWallet wallet;
  final EventsService service;

  @override
  Widget build(BuildContext context) {
    final w = wallet;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: CustomAppBar(title: w.groupName ?? w.eventName),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Balance', style: TextStyle(color: AppColors.textSecondary)),
            Text(eventsMoney(w.balance ?? 0, w.currency),
                style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(
              '${tr(context, 'Added')}: ${eventsMoney(w.toppedUp ?? 0, w.currency)}   '
              '${tr(context, 'Spent')}: ${eventsMoney(w.spent ?? 0, w.currency)}',
              style: const TextStyle(color: AppColors.textSecondary),
            ),
            const SizedBox(height: 10),
            const Row(children: [
              Icon(Icons.schedule_rounded, size: 16, color: AppColors.textSecondary),
              SizedBox(width: 6),
              Expanded(child: Text(kOnlinePaymentsSoon, style: TextStyle(color: AppColors.textSecondary))),
            ]),
          ]),
        ),
        const Divider(height: 1),
        Expanded(
          child: EventsLoader<List<WalletTxn>>(
            load: () => service.walletHistory(w.id),
            isEmpty: (l) => l.isEmpty,
            emptyTitle: 'No transactions yet',
            emptyIcon: Icons.receipt_long_outlined,
            builder: (context, items, _) => ListView.builder(
              padding: const EdgeInsets.symmetric(vertical: 8),
              itemCount: items.length,
              itemBuilder: (context, i) {
                final t = items[i];
                return EventsTile(
                  title: '${t.credit ? '+' : '-'}${eventsMoney(t.amount, w.currency)}',
                  subtitle: [tr(context, t.typeLabel), t.boothName, eventDateTime(t.at)]
                      .whereType<String>()
                      .where((s) => s.isNotEmpty)
                      .join('  ·  '),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => WalletReceiptScreen(wallet: w, transactionId: t.id, service: service))),
                );
              },
            ),
          ),
        ),
      ]),
    );
  }
}

/// One wallet transaction's receipt, on screen (Events keeps wallet receipts screen-only).
class WalletReceiptScreen extends StatelessWidget {
  const WalletReceiptScreen({super.key, required this.wallet, required this.transactionId, required this.service});
  final EventsWallet wallet;
  final String transactionId;
  final EventsService service;

  @override
  Widget build(BuildContext context) {
    String m(num v) => eventsMoney(v, wallet.currency);
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: const CustomAppBar(title: 'Receipt'),
      body: EventsLoader<WalletTxn>(
        load: () => service.walletReceipt(wallet.id, transactionId),
        isEmpty: (_) => false,
        emptyTitle: 'Receipt not found',
        builder: (context, t, _) {
          final rows = <(String, String)>[
            ('Receipt no.', '${t.number}'),
            ('Type', tr(context, t.typeLabel)),
            ('Amount', '${t.credit ? '+' : '-'}${m(t.amount)}'),
            if (t.balanceBefore != null) ('Balance before', m(t.balanceBefore!)),
            ('Balance after', m(t.balanceAfter)),
            if (t.eventName != null) ('Event', t.eventName!),
            if (t.boothName != null) ('Booth', t.boothName!),
            if (t.items != null) ('Items', t.items!),
            if (t.holder != null) ('Name', t.holder!),
            if (t.fee != null && t.fee! > 0) ('Fee', m(t.fee!)),
            if (t.feeTax != null && t.feeTax! > 0) ('Tax on fee', m(t.feeTax!)),
            if (t.charged != null && t.charged! > 0) ('Charged', m(t.charged!)),
            if (t.at != null) ('Date', eventDateTime(t.at)),
          ];
          return ListView(padding: const EdgeInsets.all(16), children: [
            for (final row in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 130, child: Text(row.$1, style: const TextStyle(color: AppColors.textSecondary))),
                  Expanded(child: Text(row.$2, style: const TextStyle(fontWeight: FontWeight.w600))),
                ]),
              ),
          ]);
        },
      ),
    );
  }
}
