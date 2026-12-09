import 'package:flutter/material.dart' hide Text;
import 'package:intl/intl.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/confirmation_dialog.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/custom_button.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:rotary_flutter_app/presentation/widgets/row/roster_wheel.dart';

const _sendOptions = [0, 1, 2, 3, 5, 7];
const _statusLabels = {'scheduled': 'Scheduled', 'sending': 'Sending', 'sent': 'Sent', 'cancelled': 'Cancelled'};

/// Guest invite prompts (web ClubInvitePrompts, api/clubs/{id}/invite-prompts): before a meeting every member is
/// asked to bring a guest. Schedule one, send it now, or cancel it.
class InvitePromptsScreen extends StatefulWidget {
  const InvitePromptsScreen({super.key, required this.clubId});
  final int clubId;

  @override
  State<InvitePromptsScreen> createState() => _InvitePromptsScreenState();
}

class _InvitePromptsScreenState extends State<InvitePromptsScreen> {
  final _api = ApiClient();
  final _note = TextEditingController();
  List<Map<String, dynamic>>? _prompts;
  String? _error;
  DateTime? _meeting;
  int _daysBefore = 3;
  bool _busy = false;

  String get _base => '/api/clubs/${widget.clubId}/invite-prompts';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await _api.get<List<dynamic>>(_base, fromJson: (j) => j as List<dynamic>);
      if (mounted) setState(() { _prompts = (res.data ?? const []).cast<Map<String, dynamic>>(); _error = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _act(Future<void> Function() work, String ok) async {
    setState(() => _busy = true);
    try {
      await work();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok)));
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
        context: context, firstDate: DateTime(now.year, now.month, now.day), lastDate: now.add(const Duration(days: 366)));
    if (d != null) setState(() => _meeting = d);
  }

  // Dates arrive as "YYYY-MM-DDT00:00:00": show the calendar day as is.
  String _day(Object? s) {
    final d = DateTime.tryParse('${s ?? ''}'.split('T').first);
    return d == null ? '' : DateFormat.yMMMEd().format(d);
  }

  @override
  Widget build(BuildContext context) {
    final prompts = _prompts;
    final meeting = _meeting;
    final theme = Theme.of(context).textTheme;
    return Scaffold(
      appBar: const CustomAppBar(title: 'Guest invite prompts'),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.mark_email_unread_outlined, title: 'Not available', subtitle: _error!)
          : prompts == null
              ? const LoadingWidget()
              : RowRefresh(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(12),
                    children: [
                      Text('Before a meeting, every member gets an email and an app notice asking them to bring a guest, '
                          'with their personal invite link.', style: theme.bodySmall),
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: _pickDate,
                        icon: const Icon(Icons.event_outlined),
                        label: Text(meeting == null ? 'Meeting date' : DateFormat.yMMMEd().format(meeting)),
                      ),
                      const SizedBox(height: 8),
                      DropdownButtonFormField<int>(
                        initialValue: _daysBefore,
                        decoration: const InputDecoration(labelText: 'Send', border: OutlineInputBorder()),
                        items: [
                          for (final d in _sendOptions)
                            DropdownMenuItem(
                                value: d,
                                child: Text(d == 0
                                    ? 'On the day'
                                    : d == 1
                                        ? '1 day before'
                                        : TranslationScope.of(context, '{count} days before').replaceAll('{count}', '$d'))),
                        ],
                        onChanged: (v) => setState(() => _daysBefore = v ?? 3),
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _note,
                        maxLength: 500,
                        decoration: const InputDecoration(labelText: 'Note for members (optional)', border: OutlineInputBorder()),
                      ),
                      CustomButton(
                        label: 'Schedule prompt',
                        isLoading: _busy,
                        onPressed: _busy || meeting == null
                            ? null
                            : () => _act(() async {
                                  await _api.post(_base, body: {
                                    'meetingDate': DateFormat('yyyy-MM-dd').format(meeting),
                                    'daysBefore': _daysBefore,
                                    'note': _note.text.trim().isEmpty ? null : _note.text.trim(),
                                  });
                                  _note.clear();
                                  _meeting = null;
                                }, 'Prompt scheduled.'),
                      ),
                      const Divider(height: 32),
                      if (prompts.isEmpty)
                        const ListTile(title: Text('No prompts yet. Pick your next meeting date above.')),
                      for (final p in prompts)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text('Meeting ${_day(p['meetingDate'])}'),
                          subtitle: Text.rich(TextSpan(
                              text: 'Send ${_day(p['sendOn'])}. ${_statusLabels[p['status']] ?? p['status']}'
                                  '${p['status'] == 'sent' ? ' to ${p['sentCount']} members' : ''}'
                                  '${(p['note'] as String?)?.isNotEmpty == true ? '. ${p['note']}' : ''}')),
                          trailing: p['status'] == 'scheduled'
                              ? PopupMenuButton<String>(
                                  enabled: !_busy,
                                  onSelected: (a) async {
                                    if (a == 'send') {
                                      final ok = await ConfirmationDialog.show(context,
                                          title: 'Send now',
                                          message: 'Send this prompt to every member now?',
                                          confirmLabel: 'Send now',
                                          confirmVariant: ButtonVariant.primary);
                                      if (ok) {
                                        _act(() => _api.post('$_base/${p['id']}/send'), 'The prompt is on its way to the members.');
                                      }
                                    } else {
                                      _act(() => _api.delete('$_base/${p['id']}'), 'Prompt cancelled.');
                                    }
                                  },
                                  itemBuilder: (_) => const [
                                    PopupMenuItem(value: 'send', child: Text('Send now')),
                                    PopupMenuItem(value: 'cancel', child: Text('Cancel prompt')),
                                  ],
                                )
                              : null,
                        ),
                    ],
                  ),
                ),
    );
  }
}
