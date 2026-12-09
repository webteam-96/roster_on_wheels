import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

/// Share of the largest band, 0..1, for the bar width. A club with no aged members draws no bars.
double ageBandShare(int count, Iterable<int> all) {
  final max = all.fold<int>(0, (m, c) => c > m ? c : m);
  return max == 0 ? 0 : count / max;
}

/// Member Insights (web club-admin-dashboard/member-insights): ages of the active members in bands and when each
/// member last signed in on the web or opened the app. Data: api/clubs/{id}/member-insights/{ages,logins}.
class MemberInsightsScreen extends StatefulWidget {
  const MemberInsightsScreen({super.key, required this.clubId});
  final int clubId;

  @override
  State<MemberInsightsScreen> createState() => _MemberInsightsScreenState();
}

class _MemberInsightsScreenState extends State<MemberInsightsScreen> {
  final _api = ApiClient();
  Map<String, dynamic>? _ages;
  List<Map<String, dynamic>>? _logins;
  String? _error;

  String get _base => '/api/clubs/${widget.clubId}/member-insights';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Future.wait([
        _api.get<Map<String, dynamic>>('$_base/ages', fromJson: (j) => j as Map<String, dynamic>),
        _api.get<List<dynamic>>('$_base/logins', fromJson: (j) => j as List<dynamic>),
      ]);
      if (!mounted) return;
      setState(() {
        _ages = r[0].data as Map<String, dynamic>? ?? const {};
        _logins = ((r[1].data as List<dynamic>?) ?? const []).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ages = _ages, logins = _logins;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Member insights'),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.insights_outlined, title: 'Not available', subtitle: _error!)
          : ages == null || logins == null
              ? const LoadingWidget()
              : RowRefresh(onRefresh: _load, child: _body(ages, logins)),
    );
  }

  Widget _body(Map<String, dynamic> ages, List<Map<String, dynamic>> logins) {
    final theme = Theme.of(context);
    final bands = ((ages['bands'] as List<dynamic>?) ?? const []).cast<Map<String, dynamic>>();
    final counts = bands.map((b) => (b['count'] as num?)?.toInt() ?? 0).toList();
    final avg = ages['averageAge'] as num?;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Ages', style: theme.textTheme.titleMedium),
        const SizedBox(height: 4),
        Text('${ages['members'] ?? 0} active members${avg == null ? '' : ', average age ${avg.toStringAsFixed(1)}'}',
            style: theme.textTheme.bodySmall),
        const SizedBox(height: 12),
        for (var i = 0; i < bands.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(children: [
              SizedBox(width: 96, child: Text(bands[i]['label'] as String? ?? '')),
              Expanded(
                child: LinearProgressIndicator(value: ageBandShare(counts[i], counts), minHeight: 10),
              ),
              SizedBox(width: 40, child: Text('${counts[i]}', textAlign: TextAlign.end)),
            ]),
          ),
        const SizedBox(height: 20),
        Text('Last sign-in', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        if (logins.isEmpty) const Text('No members.'),
        for (final m in logins)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text.rich(TextSpan(text: m['memberName'] as String? ?? '')),
            subtitle: Text(
                'Web: ${_when(m['lastWebLogin'])}\nApp: ${_when(m['lastAppVisit'])}'),
            isThreeLine: true,
          ),
      ],
    );
  }

  String _when(Object? v) {
    final d = DateTime.tryParse(v as String? ?? '')?.toLocal();
    return d == null ? 'never' : DateFormatter.toDisplayWithTime(d);
  }
}
