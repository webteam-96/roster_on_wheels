import 'package:flutter/material.dart';
import '../../../core/network/api_client.dart';
import '../../widgets/common/custom_app_bar.dart';
import '../../widgets/common/loading_widget.dart';
import 'admin_form.dart';
import 'review_queue_screen.dart';

// District Set Goals for the District Admin (parity D9: setup, locks, monthly) and the district's RCC points (D7),
// on the same ReviewQueueScreen / admin form blocks (web-to-app parity, round 6). The API checks every write
// (DistrictYearAsync): a past year or another district answers 403, a locked section is skipped.

String _dsg(int districtId) => '/api/goal-flow/district-set-goals/district/$districtId';

List<Map<String, dynamic>> _list(Object? v) => [for (final m in (v as List? ?? const []).whereType<Map>()) Map<String, dynamic>.from(m)];

String _num(Object? v) => v is num ? (v == v.roundToDouble() ? '${v.toInt()}' : '$v') : '';

/// One row per club for the Goals chip: the club with the year, whether the caller may edit, and its goal per
/// Number line (`lineType:lineId`).
List<Map<String, dynamic>> dsgClubRows(Object? data) {
  final d = data is Map ? data : const {};
  final lines = _list(d['lines']).where((l) => l['answerType'] == 'number').toList();
  return [
    for (final c in _list(d['clubs']))
      {
        'id': c['id'],
        'name': c['name'],
        '_yearId': d['yearId'],
        '_canEdit': d['canEdit'] == true,
        '_lines': lines,
        for (final l in lines)
          '${l['lineType']}:${l['lineId']}': ((l['clubGoals'] as Map?) ?? const {})['${c['id']}'],
      },
  ];
}

/// The save body for one club's goals from the form ([out] keyed `lineType:lineId`; empty = no goal).
Map<String, dynamic> dsgGoalsBody(Map<String, dynamic> club, Map<String, dynamic> out) => {
      'yearId': club['_yearId'],
      'goals': [
        for (final l in club['_lines'] as List<Map<String, dynamic>>)
          {
            'lineType': l['lineType'],
            'lineId': l['lineId'],
            'clubId': club['id'],
            'goalValue': out['${l['lineType']}:${l['lineId']}'],
          },
      ],
      'links': const [],
    };

/// The Monthly chip's text for one line: each month's figure, in the year's month order.
String dsgMonthlyLine(Map<String, dynamic> line, List<dynamic> months) {
  final m = line['monthly'];
  if (m is! Map || m.isEmpty) return 'No monthly figures yet';
  return [for (final k in months) if (m['$k'] != null) '$k: ${m['$k'] is num ? _num(m['$k']) : m['$k']}'].join(', ');
}

Widget districtSetGoalsScreen(int districtId) => _ClubNames(
      url: _dsg(districtId),
      title: 'District set goals',
      child: (names) => ReviewQueueScreen(
        title: 'District set goals',
        filters: const [('Goals', 'goals'), ('Locks', 'locks'), ('Monthly', 'monthly')],
        listUrl: (f) => switch (f) {
          'locks' => '${_dsg(districtId)}/locks',
          'monthly' => '${_dsg(districtId)}/monthly',
          _ => _dsg(districtId),
        },
        rows: (d, f) => switch (f) {
          'locks' => [
              for (final e in (((d as Map?)?['clubs'] as Map?) ?? const {}).entries)
                {
                  'id': int.tryParse('${e.key}'),
                  'name': names[int.tryParse('${e.key}')] ?? 'Club ${e.key}',
                  'sections': e.value,
                  '_yearId': d?['yearId'],
                  '_canEdit': d?['canLock'] == true,
                },
            ],
          'monthly' => [for (final l in _list((d as Map?)?['lines'])) {...l, '_months': d?['months'] ?? const []}],
          _ => dsgClubRows(d),
        },
        itemTitle: (r) => '${r['name'] ?? r['title'] ?? ''}',
        itemLines: (r) => r.containsKey('sections')
            ? [((r['sections'] as List?) ?? const []).isEmpty ? 'Open' : 'Locked: ${(r['sections'] as List).join(', ')}']
            : r.containsKey('_lines')
                ? [
                    '${(r['_lines'] as List<Map<String, dynamic>>).where((l) => r['${l['lineType']}:${l['lineId']}'] != null).length}'
                        ' of ${(r['_lines'] as List).length} goals set',
                  ]
                : [
                    '${r['categoryName'] ?? ''}',
                    if (r['goalValue'] != null) 'Goal ${_num(r['goalValue'])}',
                    dsgMonthlyLine(r, r['_months'] as List? ?? const []),
                  ],
        actions: (r, f) => r['_canEdit'] != true
            ? const []
            : f == 'locks'
                ? [
                    QueueAction('Lock all sections', '${_dsg(districtId)}/locks',
                        confirm: true, body: {'yearId': r['_yearId'], 'clubIds': [r['id']], 'locked': true}),
                    QueueAction('Unlock all sections', '${_dsg(districtId)}/locks',
                        confirm: true, body: {'yearId': r['_yearId'], 'clubIds': [r['id']], 'locked': false}),
                  ]
                : [
                    QueueAction('Set goals', _dsg(districtId),
                        put: true,
                        initial: r,
                        form: [
                          for (final l in r['_lines'] as List<Map<String, dynamic>>)
                            FormFieldSpec('${l['lineType']}:${l['lineId']}', '${l['categoryName']}: ${l['title']}',
                                kind: FieldKind.number),
                        ],
                        shape: (o) => dsgGoalsBody(r, o)),
                  ],
        emptyText: 'No clubs or goals for this year.',
      ),
    );

/// The district's points per RCC question (`.../rcc-points`); Edit only when the API says `canEdit`.
Widget rccPointsScreen(int districtId) {
  final url = '${_dsg(districtId)}/rcc-points';
  const form = [
    FormFieldSpec('points', 'Points', kind: FieldKind.number, required: true),
    FormFieldSpec('perUnit', 'For every (count)', kind: FieldKind.number, required: true),
    FormFieldSpec('isBonus', 'Bonus', kind: FieldKind.toggle),
    FormFieldSpec('bonusPoints', 'Bonus points', kind: FieldKind.number),
    FormFieldSpec('minBonus', 'Bonus from (count)', kind: FieldKind.number),
    FormFieldSpec('maxBonus', 'Bonus up to (count)', kind: FieldKind.number),
  ];
  return ReviewQueueScreen(
    title: 'RCC points',
    filters: const [('All', '')],
    listUrl: (_) => url,
    rows: (d, _) => [
      for (final i in _list((d as Map?)?['items'])) {...i, '_yearId': d?['yearId'], '_canEdit': d?['canEdit'] == true},
    ],
    itemTitle: (r) => '${r['title'] ?? ''}',
    itemLines: (r) => [
      '${r['category'] ?? ''}',
      '${_num(r['points'])} points for every ${_num(r['perUnit'])}',
      if (r['isBonus'] == true) 'Bonus ${_num(r['bonusPoints'])} (${_num(r['minBonus'])} to ${_num(r['maxBonus'])})',
    ],
    actions: (r, _) => [
      if (r['_canEdit'] == true)
        QueueAction('Edit', url,
            put: true,
            form: form,
            initial: r,
            shape: (o) => {
                  'yearId': r['_yearId'],
                  'items': [
                    {
                      'itemNo': r['itemNo'],
                      'points': o['points'] ?? 0,
                      'perUnit': o['perUnit'] ?? 1,
                      'isBonus': o['isBonus'] == true,
                      'bonusPoints': o['bonusPoints'] ?? 0,
                      'minBonus': o['minBonus'] ?? 0,
                      'maxBonus': o['maxBonus'] ?? 0,
                    },
                  ],
                }),
    ],
    emptyText: 'No RCC questions for this year.',
  );
}

/// Loads `{clubs: [{id, name}]}` from [url] once, for the lock list's club names.
class _ClubNames extends StatefulWidget {
  const _ClubNames({required this.url, required this.title, required this.child});
  final String url;
  final String title;
  final Widget Function(Map<int?, String> names) child;

  @override
  State<_ClubNames> createState() => _ClubNamesState();
}

class _ClubNamesState extends State<_ClubNames> {
  Map<int?, String>? _names;

  @override
  void initState() {
    super.initState();
    ApiClient().get<dynamic>(widget.url, fromJson: (j) => j).then((r) {
      if (mounted) {
        setState(() => _names = {for (final c in _list((r.data as Map?)?['clubs'])) c['id'] as int?: '${c['name']}'});
      }
    }, onError: (Object _) {
      if (mounted) setState(() => _names = const {}); // the queue screen shows the API's error itself
    });
  }

  @override
  Widget build(BuildContext context) => _names == null
      ? Scaffold(appBar: CustomAppBar(title: widget.title), body: const LoadingWidget())
      : widget.child(_names!);
}
