import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

/// The member's participation points this Rotary year, per club (feature `participation_points`):
/// `api/mobile/participation-points`. Points come from attendance, meeting duties, volunteering, service hours and
/// awards the club adds; the club sets how many points each is worth.
class ParticipationPointsScreen extends StatefulWidget {
  const ParticipationPointsScreen({super.key, this.api});
  final ApiClient? api;

  @override
  State<ParticipationPointsScreen> createState() => _ParticipationPointsScreenState();
}

class _ParticipationPointsScreenState extends State<ParticipationPointsScreen> {
  late final ApiClient _api = widget.api ?? ApiClient();
  List<Map<String, dynamic>>? _clubs;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await _api.get<List<dynamic>>('/api/mobile/participation-points', fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() {
        _clubs = (res.data ?? const []).cast<Map<String, dynamic>>();
        _failed = false;
      });
    } catch (_) {
      if (mounted) setState(() {
        _clubs = const [];
        _failed = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final clubs = _clubs;
    return Scaffold(
      appBar: const CustomAppBar(title: 'My participation points'),
      body: clubs == null
          ? const LoadingWidget()
          : clubs.isEmpty
              ? EmptyStateWidget(
                  icon: Icons.emoji_events_outlined,
                  title: _failed ? 'Could not load your points' : 'No points yet',
                  subtitle: _failed
                      ? 'Pull down to try again.'
                      : 'Points count once you attend meetings, take meeting duties, volunteer or log service hours.')
              : RowRefresh(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(12),
                    children: [for (final c in clubs) _clubCard(c)],
                  ),
                ),
    );
  }

  Widget _clubCard(Map<String, dynamic> club) {
    final counts = (club['counts'] as Map?)?.cast<String, dynamic>() ?? const {};
    final rules = (club['rules'] as Map?)?.cast<String, dynamic>() ?? const {};
    num n(Map<String, dynamic> m, String k) => (m[k] as num?) ?? 0;
    final rows = [
      ('Meetings attended', n(counts, 'meetings'), n(rules, 'meetingPoints')),
      ('Meeting duties', n(counts, 'duties'), n(rules, 'dutyPoints')),
      ('Volunteer sign-ups', n(counts, 'volunteering'), n(rules, 'volunteerPoints')),
      ('Service hours', n(counts, 'serviceHours'), n(rules, 'serviceHourPoints')),
    ];
    final manual = n(counts, 'manual');
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(club['clubName']?.toString() ?? '', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text('${club['total'] ?? 0}', style: theme.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700)),
                const SizedBox(width: 6),
                const Padding(padding: EdgeInsets.only(bottom: 6), child: Text('points this Rotary year')),
              ],
            ),
            Text('Rank ${club['rank'] ?? '-'} of ${club['outOf'] ?? '-'} in the club', style: theme.textTheme.bodySmall),
            const Divider(height: 24),
            for (final (label, count, each) in rows)
              _line(label, '${_fmt(count)} x $each', _fmt(_round(count * each))),
            if (manual != 0) _line('Awarded by the club', '', _fmt(manual)),
          ],
        ),
      ),
    );
  }

  static num _round(num v) => v is int ? v : (v + 0.5).floor();
  static String _fmt(num v) => v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);

  Widget _line(String label, String detail, String points) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            Expanded(child: Text(label)),
            if (detail.isNotEmpty) Text(detail, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(width: 12),
            SizedBox(width: 44, child: Text(points, textAlign: TextAlign.right)),
          ],
        ),
      );
}
