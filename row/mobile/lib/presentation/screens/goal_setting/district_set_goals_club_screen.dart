import 'package:flutter/material.dart' hide Text;
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exceptions.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/empty_state_widget.dart';
import '../../widgets/common/loading_widget.dart';
import 'package:rotary_flutter_app/core/i18n/text.dart';

/// The goals the district set for a club (api/goal-flow/district-set-goals/club/{id}), as the web's club page:
/// per question the club's goal (number questions, sections the district has not locked) and the club's answer
/// (manual questions while District Awards is on; RISAO-linked ones are filled in from Rotary data).
class DistrictSetGoalsClubScreen extends StatefulWidget {
  const DistrictSetGoalsClubScreen({super.key, required this.clubId, this.api});
  final int clubId;
  final ApiClient? api;

  @override
  State<DistrictSetGoalsClubScreen> createState() => _DistrictSetGoalsClubScreenState();
}

/// The answer and goal bodies for what changed. Pure, so it is tested.
({List<Map<String, dynamic>> answers, List<Map<String, dynamic>> goals}) setGoalsChanges(
  List<Map<String, dynamic>> lines,
  Map<String, String> answers,
  Map<String, String> goals,
  int clubId,
) {
  String key(Map<String, dynamic> l) => '${l['lineType']}:${l['lineId']}';
  final a = <Map<String, dynamic>>[];
  final g = <Map<String, dynamic>>[];
  for (final l in lines) {
    final k = key(l);
    final ans = answers[k];
    if (ans != null && ans != (l['answerValue']?.toString() ?? '')) a.add({'lineId': l['lineId'], 'answerValue': ans});
    final goal = goals[k];
    if (goal != null && num.tryParse(goal) != (l['goalValue'] as num?)) {
      g.add({'lineType': l['lineType'], 'lineId': l['lineId'], 'clubId': clubId, 'goalValue': num.tryParse(goal)});
    }
  }
  return (answers: a, goals: g);
}

class _DistrictSetGoalsClubScreenState extends State<DistrictSetGoalsClubScreen> {
  late final ApiClient _api = widget.api ?? ApiClient();
  String get _base => '/api/goal-flow/district-set-goals/club/${widget.clubId}';
  Map<String, dynamic>? _d;
  String? _error;
  bool _busy = false;
  final Map<String, String> _answers = {};
  final Map<String, String> _goals = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _d = null; _error = null; _answers.clear(); _goals.clear(); });
    try {
      final r = await _api.get<Map<String, dynamic>>(_base, fromJson: (j) => j as Map<String, dynamic>);
      if (mounted) setState(() => _d = r.data ?? const {});
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  List<Map<String, dynamic>> get _lines => ((_d?['lines'] as List?) ?? const []).cast<Map<String, dynamic>>();

  Future<void> _save() async {
    final c = setGoalsChanges(_lines, _answers, _goals, widget.clubId);
    if (c.answers.isEmpty && c.goals.isEmpty) return;
    setState(() => _busy = true);
    final messages = <String>[];
    try {
      if (c.goals.isNotEmpty) {
        final r = await _api.put<dynamic>('$_base/goals', body: {'yearId': _d?['yearId'], 'goals': c.goals});
        if (r.data is Map && r.data['message'] != null) messages.add(r.data['message'].toString());
      }
      if (c.answers.isNotEmpty) {
        final r = await _api.post<dynamic>('$_base/answers', body: c.answers);
        if (r.data is Map && r.data['message'] != null) messages.add(r.data['message'].toString());
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(messages.isEmpty ? 'Saved.' : messages.join(' '))));
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    return Scaffold(
      appBar: const CustomAppBar(title: 'District set goals'),
      body: _error != null
          ? EmptyStateWidget(icon: Icons.flag_outlined, title: 'Not available', subtitle: _error!)
          : d == null
              ? const LoadingWidget()
              : _lines.isEmpty
                  ? const EmptyStateWidget(icon: Icons.flag_outlined, title: 'The district has not set goals yet.')
                  : _body(d),
    );
  }

  Widget _body(Map<String, dynamic> d) {
    final canAnswer = d['canAnswer'] == true, canGoal = d['canSetGoals'] == true;
    final cats = <String, List<Map<String, dynamic>>>{};
    for (final l in _lines) {
      cats.putIfAbsent((l['categoryName'] ?? '') as String, () => []).add(l);
    }
    return Column(children: [
      if (_busy) const LinearProgressIndicator(),
      if (!canAnswer)
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Text('Answers are read-only now: District Awards is off, or this is not the current year.'),
        ),
      Expanded(
        child: ListView(padding: const EdgeInsets.all(12), children: [
          for (final e in cats.entries) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 12, 4, 6),
              child: Text.rich(TextSpan(text: e.key), style: Theme.of(context).textTheme.titleMedium),
            ),
            for (final l in e.value) _line(l, canAnswer, canGoal),
          ],
        ]),
      ),
      if (canAnswer || canGoal)
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton(onPressed: _busy ? null : _save, child: const Text('Save')),
            ),
          ),
        ),
    ]);
  }

  Widget _line(Map<String, dynamic> l, bool canAnswer, bool canGoal) {
    final k = '${l['lineType']}:${l['lineId']}';
    final type = (l['answerType'] ?? 'number') as String;
    final answerable = canAnswer && l['lineType'] == 'manual' && l['risaoKey'] == null;
    final goalable = canGoal && type == 'number';
    final options = ((l['options'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final answer = _answers[k] ?? l['answerValue']?.toString() ?? '';
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text.rich(TextSpan(text: (l['title'] ?? '') as String), style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (type == 'number')
              Expanded(
                child: goalable
                    ? TextFormField(
                        initialValue: l['goalValue']?.toString() ?? '',
                        keyboardType: const TextInputType.numberWithOptions(decimal: true),
                        decoration: const InputDecoration(labelText: 'Goal', border: OutlineInputBorder(), isDense: true),
                        onChanged: (t) => _goals[k] = t.trim(),
                      )
                    : Text.rich(TextSpan(text: 'Goal: ${l['goalValue'] ?? '-'}')),
              ),
            if (type == 'number') const SizedBox(width: 10),
            Expanded(
              child: !answerable
                  ? Text.rich(TextSpan(text: 'Answer: ${_shown(type, answer, options)}'))
                  : switch (type) {
                      'yesno' || 'choose_one' => DropdownButtonFormField<String>(
                          initialValue: answer.isEmpty ? null : answer,
                          isExpanded: true,
                          decoration: const InputDecoration(labelText: 'Answer', border: OutlineInputBorder(), isDense: true),
                          items: [
                            if (type == 'yesno') ...[
                              const DropdownMenuItem(value: 'yes', child: Text('Yes')),
                              const DropdownMenuItem(value: 'no', child: Text('No')),
                            ] else
                              for (final o in options)
                                DropdownMenuItem(value: '${o['id']}', child: Text.rich(TextSpan(text: '${o['optionText']}'))),
                          ],
                          onChanged: (v) => setState(() => _answers[k] = v ?? ''),
                        ),
                      _ => TextFormField(
                          initialValue: answer,
                          keyboardType: type == 'number' ? const TextInputType.numberWithOptions(decimal: true) : null,
                          decoration: const InputDecoration(labelText: 'Answer', border: OutlineInputBorder(), isDense: true),
                          onChanged: (t) => _answers[k] = t.trim(),
                        ),
                    },
            ),
          ]),
          if (l['pointsEarned'] != null || l['achievementPct'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text.rich(TextSpan(text: [
                if (l['achievementPct'] != null) '${l['achievementPct']}%',
                if (l['pointsEarned'] != null) 'Points: ${l['pointsEarned']}',
              ].join(', '))),
            ),
        ]),
      ),
    );
  }

  String _shown(String type, String answer, List<Map<String, dynamic>> options) {
    if (answer.isEmpty) return '-';
    if (type == 'choose_one') {
      return options.firstWhere((o) => '${o['id']}' == answer, orElse: () => {'optionText': answer})['optionText'].toString();
    }
    return answer;
  }
}
