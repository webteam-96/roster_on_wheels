// Per-category "Messages" sheet on the District Goals screen: the mobile twin of
// the web's DistrictGoalMessages opened with lockCategory (one category, no
// switcher). Ported from the RIZones app's goal_district_messages_sheet.
//
// The district's District Admin / District Governor writes to the Super Admin
// about one goal category; the Super Admin reads it on the web and nobody
// replies here. The composer shows only when the server says `canPost`, so any
// other role that reaches the sheet sees the thread read-only, as on the web.
// (The RIZones readers' side, the zone inbox and roster, belongs to the zone
// roles ROW removed; ROW's only reader is the Super Admin on the web.)

import 'package:flutter/material.dart' hide Text;
import 'package:flutter/services.dart';

import '../../../../core/network/api_exceptions.dart';
import '../../../../core/services/goal_setting_api.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../data/models/goal_setting_models.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/theme/app_fonts.dart';

Future<void> showGoalDistrictMessagesSheet(
  BuildContext context, {
  required int districtId,
  required int yearId,
  required int categoryId,
  required String categoryName,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
    ),
    builder: (_) => _DistrictMessagesSheet(
      districtId: districtId,
      yearId: yearId,
      categoryId: categoryId,
      categoryName: categoryName,
    ),
  );
}

class _DistrictMessagesSheet extends StatefulWidget {
  final int districtId;
  final int yearId;
  final int categoryId;
  final String categoryName;

  const _DistrictMessagesSheet({
    required this.districtId,
    required this.yearId,
    required this.categoryId,
    required this.categoryName,
  });

  @override
  State<_DistrictMessagesSheet> createState() => _DistrictMessagesSheetState();
}

class _DistrictMessagesSheetState extends State<_DistrictMessagesSheet> {
  final GoalSettingApi _api = GoalSettingApi();
  final TextEditingController _text = TextEditingController();
  final ScrollController _scroll = ScrollController();

  GoalDistrictMessages? _data;
  bool _loading = true;
  bool _sending = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final d = await _api.getDistrictMessages(
          widget.categoryId, widget.districtId, widget.yearId);
      if (!mounted) return;
      setState(() {
        _data = d;
        _loading = false;
      });
      _jumpToEnd();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = friendlyErrorMessage(e, fallback: 'Failed to load messages.');
        _loading = false;
      });
    }
  }

  Future<void> _send() async {
    final text = _text.text.trim();
    final data = _data;
    if (text.isEmpty || _sending || data == null || !data.canPost) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final msg = await _api.postDistrictMessage(
          widget.categoryId, widget.districtId, widget.yearId, text);
      if (!mounted) return;
      setState(() {
        _data = data.withAppended(msg);
        _text.clear();
        _sending = false;
      });
      _jumpToEnd();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = friendlyErrorMessage(e, fallback: 'Failed to send the message.');
        _sending = false;
      });
    }
  }

  void _jumpToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return Padding(
      // Lift the composer above the keyboard.
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.7,
        minChildSize: 0.4,
        maxChildSize: 0.95,
        builder: (_, __) => Column(
          children: [
            _grabber(),
            _header(data),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _bodyList(data),
            ),
            if (data != null && data.canPost)
              _composer()
            else if (data != null)
              _footerNote("Only this district's District Admin or District Governor can send messages here."),
            if (_error != null && data != null) _errorLine(_error!),
          ],
        ),
      ),
    );
  }

  Widget _grabber() => Container(
        width: 40,
        height: 4,
        margin: const EdgeInsets.only(top: 10, bottom: 8),
        decoration: BoxDecoration(
          color: AppColors.slate200,
          borderRadius: BorderRadius.circular(2),
        ),
      );

  Widget _header(GoalDistrictMessages? data) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.slate200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.forum_outlined, size: 16, color: AppColors.rotaryBlue),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  '${widget.categoryName} Messages',
                  style: AppFonts.body(
                      fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                ),
              ),
              if (data != null && data.districtNumber.isNotEmpty)
                Text(
                  'District ${data.districtNumber}',
                  style: AppFonts.body(
                      fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.slate500),
                ),
            ],
          ),
          const SizedBox(height: 3),
          Text(
            'Goes to the Super Admin for this category. They read it; there are no replies here.',
            style: AppFonts.body(fontSize: 13, color: AppColors.slate500),
          ),
        ],
      ),
    );
  }

  Widget _bodyList(GoalDistrictMessages? data) {
    if (data == null) {
      return _centerNote(Icons.error_outline_rounded,
          _error ?? 'Failed to load messages.', isError: true);
    }
    if (data.messages.isEmpty) {
      return _centerNote(Icons.inbox_outlined, 'No ${widget.categoryName} messages sent yet.');
    }
    return ListView.builder(
      controller: _scroll,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      itemCount: data.messages.length,
      itemBuilder: (_, i) => _messageCard(data.messages[i]),
    );
  }

  Widget _messageCard(GoalComment m) {
    final role = m.postedByRoleLabel;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 11),
      decoration: BoxDecoration(
        color: m.isMine ? AppColors.infoLight : AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.slate200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  m.postedByName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppFonts.body(
                      fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                ),
              ),
              if (m.createdDate != null)
                Text(
                  m.createdDate!,
                  style: AppFonts.body(fontSize: 12, color: AppColors.slate500),
                ),
            ],
          ),
          if (role != null && role.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(role, style: AppFonts.body(fontSize: 12, color: AppColors.slate500)),
          ],
          const SizedBox(height: 6),
          Text(
            m.commentText,
            style: AppFonts.body(fontSize: 13, height: 1.4, color: AppColors.textPrimary),
          ),
        ],
      ),
    );
  }

  Widget _composer() {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.slate200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _text,
            minLines: 2,
            maxLines: 4,
            enabled: !_sending,
            onChanged: (_) => setState(() {}),
            inputFormatters: [LengthLimitingTextInputFormatter(4000)],
            decoration: InputDecoration(
              isDense: true,
              hintText: 'Write your ${widget.categoryName} message',
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              border: const OutlineInputBorder(),
            ),
            style: AppFonts.body(fontSize: 13, color: AppColors.textPrimary),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Text(
                '${_text.text.length}/4000',
                style: AppFonts.body(fontSize: 12, color: AppColors.slate400),
              ),
              const Spacer(),
              FilledButton.icon(
                onPressed: (_sending || _text.text.trim().isEmpty) ? null : _send,
                icon: _sending
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.send_rounded, size: 16),
                label: const Text('Send'),
                style: FilledButton.styleFrom(backgroundColor: AppColors.rotaryBlue),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _footerNote(String text) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.slate200)),
      ),
      child: Text(text, style: AppFonts.body(fontSize: 13, color: AppColors.slate500)),
    );
  }

  Widget _errorLine(String text) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
      child: Text(
        text,
        style: AppFonts.body(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.error),
      ),
    );
  }

  Widget _centerNote(IconData icon, String text, {bool isError = false}) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 34, color: isError ? AppColors.error : AppColors.slate400),
            const SizedBox(height: 10),
            Text(
              text,
              textAlign: TextAlign.center,
              style: AppFonts.body(fontSize: 13, color: AppColors.slate500),
            ),
          ],
        ),
      ),
    );
  }
}
