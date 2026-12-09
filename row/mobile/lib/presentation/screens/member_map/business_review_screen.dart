import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/motion.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

const _statuses = [('pending', 'Waiting'), ('approved', 'Approved'), ('rejected', 'Not approved'), ('', 'All')];

/// Business directory review queue for a club or district admin (web BusinessDirectoryAdmin ReviewSection):
/// GET api/{clubs|districts}/{id}/business-directory/review, POST api/business-directory/{id}/review.
class BusinessReviewScreen extends StatefulWidget {
  const BusinessReviewScreen({super.key, required this.isDistrict, required this.id});
  final bool isDistrict;
  final int id;

  @override
  State<BusinessReviewScreen> createState() => _BusinessReviewScreenState();
}

class _BusinessReviewScreenState extends State<BusinessReviewScreen> {
  final _api = ApiClient();
  String _status = 'pending';
  List<Map<String, dynamic>>? _list;
  String? _error;
  int? _busy;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _list = null; _error = null; });
    try {
      final res = await _api.get<List<dynamic>>(
          '/api/${widget.isDistrict ? 'districts' : 'clubs'}/${widget.id}/business-directory/review',
          queryParams: {'status': _status}, fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() => _list = (res.data ?? const []).cast<Map<String, dynamic>>());
    } on ApiException catch (e) {
      if (mounted) setState(() { _list = const []; _error = e.message; });
    }
  }

  Future<void> _review(Map<String, dynamic> l, bool approve) async {
    String? note;
    if (!approve) {
      final ctrl = TextEditingController();
      note = await showRowDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Do not approve'),
          content: TextField(
            controller: ctrl,
            maxLength: 500,
            maxLines: 3,
            decoration: const InputDecoration(labelText: 'Reason, so the member knows what to change'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.pop(ctx, ctrl.text.trim()), child: const Text('Save')),
          ],
        ),
      );
      ctrl.dispose();
      if (note == null || !mounted) return;
      if (note.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Write a short reason first, so the member knows what to change.')));
        return;
      }
    }
    setState(() => _busy = l['id'] as int);
    try {
      await _api.post('/api/business-directory/${l['id']}/review', body: {'approve': approve, 'note': note});
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = _list;
    final theme = Theme.of(context).textTheme;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Review listings'),
      body: Column(children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.all(8),
          child: Row(children: [
            for (final s in _statuses)
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: ChoiceChip(
                  label: Text(s.$2),
                  selected: _status == s.$1,
                  onSelected: (_) { _status = s.$1; _load(); },
                ),
              ),
          ]),
        ),
        Expanded(
          child: list == null
              ? const LoadingWidget()
              : list.isEmpty
                  ? EmptyStateWidget(
                      icon: Icons.storefront_outlined,
                      title: _error != null ? 'Not available' : (_status == 'pending' ? 'Nothing waiting for approval' : 'No listings here'),
                      subtitle: _error ?? 'When a member adds or edits their business in the app, it lands here for approval.')
                  : RowRefresh(
                      onRefresh: _load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: list.length,
                        separatorBuilder: (_, __) => const Divider(),
                        itemBuilder: (_, i) {
                          final l = list[i];
                          final status = l['status'] as String? ?? '';
                          return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text.rich(TextSpan(text: l['businessName'] as String? ?? ''), style: theme.titleSmall),
                            Text.rich(TextSpan(
                                text: [l['memberName'], l['clubName'], l['classification']].whereType<String>().join('  ·  '))),
                            if ((l['description'] as String?)?.isNotEmpty == true) Text.rich(TextSpan(text: l['description'] as String)),
                            if (l['website'] != null || l['phone'] != null)
                              Text.rich(TextSpan(text: [l['website'], l['phone']].whereType<String>().join('  ·  ')), style: theme.bodySmall),
                            Text(
                              '${status == 'pending' ? 'Waiting for approval' : status == 'approved' ? 'Approved' : 'Not approved'}'
                              '${l['reviewNote'] != null ? '. Note: ${l['reviewNote']}' : ''}',
                              style: theme.bodySmall,
                            ),
                            Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                              if (status != 'rejected')
                                TextButton(onPressed: _busy == l['id'] ? null : () => _review(l, false), child: const Text('Do not approve')),
                              if (status != 'approved')
                                FilledButton(onPressed: _busy == l['id'] ? null : () => _review(l, true), child: const Text('Approve')),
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
