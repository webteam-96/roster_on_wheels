import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../../core/utils/date_formatter.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

/// Password reset emails sent by club leaders (GET api/clubs/{id}/password-resets, the last 100): to whom, by whom,
/// when. Resets are sent from a member's directory page.
class PasswordResetsScreen extends StatefulWidget {
  const PasswordResetsScreen({super.key, required this.clubId});
  final int clubId;

  @override
  State<PasswordResetsScreen> createState() => _PasswordResetsScreenState();
}

class _PasswordResetsScreenState extends State<PasswordResetsScreen> {
  final _api = ApiClient();
  List<Map<String, dynamic>>? _rows;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await _api.get<List<dynamic>>('/api/clubs/${widget.clubId}/password-resets', fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() { _rows = (res.data ?? const []).cast<Map<String, dynamic>>(); _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Password resets'),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.lock_reset, title: 'Not available', subtitle: _error!)
          : rows == null
              ? const LoadingWidget()
              : rows.isEmpty
                  ? const EmptyStateWidget(
                      icon: Icons.lock_reset,
                      title: 'No resets sent',
                      subtitle: 'Reset emails sent from a member\'s directory page show here.')
                  : RowRefresh(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: rows.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (_, i) {
                          final r = rows[i];
                          final at = DateTime.tryParse(r['sentAtUtc'] as String? ?? '')?.toLocal();
                          return ListTile(
                            title: Text.rich(TextSpan(text: r['memberName'] as String? ?? '')),
                            subtitle: Text.rich(TextSpan(text: 'Sent by ${r['sentByName'] ?? 'unknown'}')),
                            trailing: Text(DateFormatter.toDisplayWithTime(at)),
                          );
                        },
                      ),
                    ),
    );
  }
}
