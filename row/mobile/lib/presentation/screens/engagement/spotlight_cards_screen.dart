import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/file_download_utils.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

const _statuses = [('pending', 'Waiting'), ('approved', 'Approved'), ('rejected', 'Rejected'), ('', 'All cards')];

/// Spotlight cards (feature engagement; web ClubEngagement): membership milestones, new Paul Harris Fellows and
/// targets reached. Approve or reject a card; an approved card is shared as a PNG (never auto-posted).
class SpotlightCardsScreen extends StatefulWidget {
  const SpotlightCardsScreen({super.key, required this.isDistrict, required this.id});
  final bool isDistrict;
  final int id;

  @override
  State<SpotlightCardsScreen> createState() => _SpotlightCardsScreenState();
}

class _SpotlightCardsScreenState extends State<SpotlightCardsScreen> {
  final _api = ApiClient();
  String _status = 'pending';
  List<Map<String, dynamic>>? _cards;
  String? _error;
  int? _busy;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _cards = null; _error = null; });
    try {
      final r = await _api.get<List<dynamic>>('/api/${widget.isDistrict ? 'districts' : 'clubs'}/${widget.id}/engagement/cards',
          queryParams: {'status': _status}, fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() => _cards = (r.data ?? const []).cast<Map<String, dynamic>>());
    } on ApiException catch (e) {
      if (mounted) setState(() { _cards = const []; _error = e.message; });
    }
  }

  Future<void> _decide(Map<String, dynamic> c, String decision) async {
    setState(() => _busy = c['id'] as int);
    try {
      await _api.post('/api/engagement/spotlight-cards/${c['id']}/$decision');
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cards = _cards;
    final theme = Theme.of(context).textTheme;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Spotlight cards'),
      body: Column(children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(8),
          child: Row(children: [
            for (final s in _statuses)
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(label: Text(s.$2), selected: _status == s.$1, onSelected: (_) { _status = s.$1; _load(); }),
              ),
          ]),
        ),
        Expanded(
          child: cards == null
              ? const LoadingWidget()
              : cards.isEmpty
                  ? EmptyStateWidget(
                      icon: Icons.auto_awesome_motion_outlined,
                      title: _error != null ? 'Not available' : 'No cards here',
                      subtitle: _error ?? 'Cards appear here on their own when a member reaches a milestone or becomes a Paul Harris Fellow.')
                  : RowRefresh(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: cards.length,
                        separatorBuilder: (_, __) => const Divider(),
                        itemBuilder: (_, i) {
                          final c = cards[i];
                          final st = c['cardStatus'] as String? ?? '';
                          final busy = _busy == c['id'];
                          return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text.rich(TextSpan(text: '${c['label'] ?? ''}: ${c['memberName'] ?? ''}'), style: theme.titleSmall),
                            Text.rich(TextSpan(text: c['text'] as String? ?? '')),
                            Text(
                                '${c['clubName'] ?? ''}  ·  ${DateFormatter.toDisplay(DateTime.tryParse('${c['occurredOn']}'))}'
                                '  ·  ${_statuses.firstWhere((s) => s.$1 == st, orElse: () => (st, st)).$2}',
                                style: theme.bodySmall),
                            Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                              if (st != 'rejected')
                                TextButton(onPressed: busy ? null : () => _decide(c, 'reject'), child: const Text('Reject')),
                              if (st != 'approved')
                                FilledButton(onPressed: busy ? null : () => _decide(c, 'approve'), child: const Text('Approve')),
                              if (st == 'approved')
                                TextButton.icon(
                                  onPressed: () => shareServerFile(context,
                                      filePath: '/api/engagement/spotlight-cards/${c['id']}/image?download=true',
                                      fileName: 'spotlight-${c['id']}.png'),
                                  icon: const Icon(Icons.ios_share),
                                  label: const Text('Share image'),
                                ),
                            ]),
                          ]);
                        },
                      ),
                    ),
        ),
      ]),
    );
  }
}
