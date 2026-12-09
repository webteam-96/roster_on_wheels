import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_client.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/theme/app_text_styles.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/confirmation_dialog.dart';

/// The club's calendar feed (N8 Meetings), as the web's CalendarFeedCard: a
/// private iCal link to the club's meetings for Google, Outlook or Apple
/// Calendar. Admins can create or replace it; a new link stops the old one.
/// Callers show it only while the "meetings" feature is on.
class ClubCalendarFeedSheet extends StatefulWidget {
  final int clubId;
  final bool canManage;

  const ClubCalendarFeedSheet({
    super.key,
    required this.clubId,
    required this.canManage,
  });

  static Future<void> show(BuildContext context,
          {required int clubId, required bool canManage}) =>
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        builder: (_) =>
            ClubCalendarFeedSheet(clubId: clubId, canManage: canManage),
      );

  @override
  State<ClubCalendarFeedSheet> createState() => _ClubCalendarFeedSheetState();
}

class _ClubCalendarFeedSheetState extends State<ClubCalendarFeedSheet> {
  final _api = ApiClient();
  bool _loading = true;
  bool _busy = false;
  String? _url;
  String? _msg;

  String get _path => '/api/clubs/${widget.clubId}/calendar-feed';

  @override
  void initState() {
    super.initState();
    _api
        .get<Map<String, dynamic>>(_path,
            fromJson: (j) => j as Map<String, dynamic>)
        .then((r) => r.data?['url'] as String?)
        .catchError((_) => null)
        .then((u) {
      if (!mounted) return;
      setState(() {
        _url = u;
        _loading = false;
      });
    });
  }

  Future<void> _issue() async {
    if (_url != null) {
      final ok = await ConfirmationDialog.show(
        context,
        title: 'New link',
        message:
            'Calendars that use the current link will stop updating. Create a new link?',
      );
      if (ok != true) return;
    }
    setState(() {
      _busy = true;
      _msg = null;
    });
    try {
      final r = await _api.post<Map<String, dynamic>>(_path,
          fromJson: (j) => j as Map<String, dynamic>);
      if (mounted) {
        setState(() {
          _url = r.data?['url'] as String?;
          _msg = 'New link created.';
        });
      }
    } catch (_) {
      if (mounted) setState(() => _msg = 'The link could not be created.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _copy() async {
    final url = _url;
    if (url == null) return;
    await Clipboard.setData(ClipboardData(text: url));
    if (mounted) setState(() => _msg = 'Link copied.');
  }

  @override
  Widget build(BuildContext context) {
    final url = _url;
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Calendar feed',
                style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(
              "A private link to the club's meetings and their join links, for "
              'Google, Outlook or Apple Calendar. Share it with members only.',
              style: AppTextStyles.caption
                  .copyWith(color: AppColors.textSecondary),
            ),
            const SizedBox(height: 12),
            if (_loading)
              const LinearProgressIndicator(minHeight: 2)
            else if (url == null)
              Text('No link yet.',
                  style: AppTextStyles.caption
                      .copyWith(color: AppColors.textSecondary))
            else
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppColors.border),
                ),
                child: SelectableText(url, style: AppTextStyles.caption),
              ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                if (url != null)
                  OutlinedButton.icon(
                    onPressed: _copy,
                    icon: const Icon(Icons.copy, size: 16),
                    label: const Text('Copy'),
                  ),
                if (widget.canManage && !_loading)
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _issue,
                    icon: const Icon(Icons.refresh, size: 16),
                    label: Text(url == null ? 'Create link' : 'New link'),
                  ),
              ],
            ),
            if (_msg != null) ...[
              const SizedBox(height: 6),
              Text(_msg!, style: AppTextStyles.caption),
            ],
          ],
        ),
      ),
    );
  }
}
