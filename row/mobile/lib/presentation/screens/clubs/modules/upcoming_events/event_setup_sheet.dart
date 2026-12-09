import 'package:flutter/material.dart' hide Text;
import 'package:rotary_flutter_app/core/i18n/text.dart';
import 'package:rotary_flutter_app/core/network/api_client.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/theme/app_colors.dart';
import 'package:rotary_flutter_app/core/theme/app_text_styles.dart';
import 'package:rotary_flutter_app/core/utils/snackbar_utils.dart';
import 'package:rotary_flutter_app/presentation/widgets/common/confirmation_dialog.dart';

/// A club's event types and event templates (api/Controllers/ClubEventSetupController.cs).
/// Reads: anyone who may see the club's events. Writes: the club's admins.
class ClubEventSetupApi {
  ClubEventSetupApi(this.clubId, [ApiClient? api]) : _api = api ?? ApiClient();
  final int clubId;
  final ApiClient _api;

  String get _types => '/api/clubs/$clubId/event-types';
  String get _templates => '/api/clubs/$clubId/event-templates';

  Future<List<Map<String, dynamic>>> _list(String path) async {
    final r = await _api.get<List<dynamic>>(path,
        fromJson: (j) => j as List<dynamic>);
    return (r.data ?? const []).whereType<Map<String, dynamic>>().toList();
  }

  Future<List<Map<String, dynamic>>> types() => _list(_types);
  Future<List<Map<String, dynamic>>> templates() => _list(_templates);

  Future<void> addType(String name) =>
      _api.post(_types, body: {'name': name});
  Future<void> deleteType(int id) => _api.delete('$_types/$id');

  Future<Map<String, dynamic>?> addTemplate(Map<String, dynamic> body) async =>
      (await _api.post<Map<String, dynamic>>(_templates,
              body: body, fromJson: (j) => j as Map<String, dynamic>))
          .data;
  Future<void> deleteTemplate(int id) => _api.delete('$_templates/$id');
}

/// Repeat choices for a new event (UpcomingEventService.RepeatOffsets).
const eventRepeatOptions = [
  ('', 'Does not repeat'),
  ('weekly', 'Weekly'),
  ('fortnightly', 'Fortnightly'),
  ('monthly', 'Monthly'),
];
const eventRepeatMin = 2, eventRepeatMax = 26;

/// Admin sheet: add and remove event types, remove templates (web: EventSetupPanel).
class EventSetupSheet extends StatefulWidget {
  final int clubId;
  const EventSetupSheet({super.key, required this.clubId});

  static Future<void> show(BuildContext context, int clubId) =>
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        builder: (_) => EventSetupSheet(clubId: clubId),
      );

  @override
  State<EventSetupSheet> createState() => _EventSetupSheetState();
}

class _EventSetupSheetState extends State<EventSetupSheet> {
  late final _api = ClubEventSetupApi(widget.clubId);
  final _nameCtrl = TextEditingController();
  List<Map<String, dynamic>>? _types;
  List<Map<String, dynamic>>? _templates;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await Future.wait([_api.types(), _api.templates()]);
      if (mounted) {
        setState(() {
          _types = res[0];
          _templates = res[1];
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _types = [];
          _templates = [];
        });
        SnackbarUtils.showError(context, 'Could not load the types and templates.');
      }
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      await _load();
    } catch (e) {
      if (mounted) {
        SnackbarUtils.showError(
            context, e is ApiException ? e.message : 'That did not work.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addType() async {
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) return;
    await _run(() async {
      await _api.addType(name);
      _nameCtrl.clear();
    });
  }

  Future<void> _confirmDelete(String what, Future<void> Function() del) async {
    final ok = await ConfirmationDialog.show(context,
        title: 'Remove', message: 'Remove $what?');
    if (ok == true) await _run(del);
  }

  @override
  Widget build(BuildContext context) {
    final types = _types, templates = _templates;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
              maxHeight: MediaQuery.of(context).size.height * 0.8),
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
            children: [
              Text('Event types',
                  style:
                      AppTextStyles.body.copyWith(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text('Types label events on the calendar, for example Meeting or Social.',
                  style: AppTextStyles.caption
                      .copyWith(color: AppColors.textSecondary)),
              if (types == null)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: LinearProgressIndicator(minHeight: 2),
                )
              else ...[
                for (final t in types)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text(t['name']?.toString() ?? ''),
                    trailing: IconButton(
                      tooltip: 'Remove',
                      icon: const Icon(Icons.delete_outline, size: 20),
                      onPressed: _busy
                          ? null
                          : () => _confirmDelete('the type "${t['name']}"',
                              () => _api.deleteType(t['id'] as int)),
                    ),
                  ),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _nameCtrl,
                        maxLength: 60,
                        decoration: const InputDecoration(
                            labelText: 'New type', isDense: true, counterText: ''),
                        onSubmitted: (_) => _addType(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    OutlinedButton(
                        onPressed: _busy ? null : _addType,
                        child: const Text('Add')),
                  ],
                ),
              ],
              const SizedBox(height: 20),
              Text('Event templates',
                  style:
                      AppTextStyles.body.copyWith(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text('Save a template from the New Event form.',
                  style: AppTextStyles.caption
                      .copyWith(color: AppColors.textSecondary)),
              if (templates != null && templates.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text('No templates yet.',
                      style: AppTextStyles.caption
                          .copyWith(color: AppColors.textSecondary)),
                ),
              for (final t in templates ?? const <Map<String, dynamic>>[])
                ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: Text(t['name']?.toString() ?? ''),
                  subtitle: Text(t['title']?.toString() ?? ''),
                  trailing: IconButton(
                    tooltip: 'Remove',
                    icon: const Icon(Icons.delete_outline, size: 20),
                    onPressed: _busy
                        ? null
                        : () => _confirmDelete('the template "${t['name']}"',
                            () => _api.deleteTemplate(t['id'] as int)),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
