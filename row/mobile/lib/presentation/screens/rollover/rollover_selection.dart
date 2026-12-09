import 'dart:convert';

/// What the admin has ticked on the rollover screen. Same rules as the web (admin/src/lib/rollover.ts).
class RolloverSelection {
  RolloverSelection({required this.committees, required this.members, required this.officers, required this.includeIpp});
  final Map<int, bool> committees;
  final Map<String, bool> members;
  final Map<int, bool> officers;
  bool includeIpp;

  /// Every committee with something to add and every member still in the club; officers unticked (carrying one over
  /// is a deliberate choice); the IPP when it is missing.
  factory RolloverSelection.initial(Map<String, dynamic> p) {
    final committees = <int, bool>{};
    final members = <String, bool>{};
    for (final c in _list(p['committees'])) {
      final adds = _list(c['members']).where((m) => m['action'] == 'add').toList();
      committees[c['sourceId'] as int] = c['action'] == 'add' || adds.isNotEmpty;
      for (final m in adds) {
        members[m['key'] as String] = true;
      }
    }
    return RolloverSelection(
        committees: committees, members: members, officers: {}, includeIpp: (p['ipp'] as Map?)?['action'] == 'add');
  }

  /// The apply request; rows already in the new year are never sent.
  Map<String, dynamic> body(Map<String, dynamic> p) => {
        'fromYearId': (p['fromYear'] as Map)['id'],
        'includeIpp': includeIpp && (p['ipp'] as Map?)?['action'] == 'add',
        'officerIds': [
          for (final o in _list(p['officers']))
            if (o['action'] == 'add' && officers[o['sourceId']] == true) o['sourceId'],
        ],
        'committees': [
          for (final c in _list(p['committees']))
            if (committees[c['sourceId']] == true)
              {
                'sourceId': c['sourceId'],
                'memberKeys': [
                  for (final m in _list(c['members']))
                    if (m['action'] == 'add' && members[m['key']] == true) m['key'],
                ],
              },
        ],
      };

  /// How many rows the apply inserts (committees new to the year, members, officers, IPP).
  int changes(Map<String, dynamic> p) {
    final b = body(p);
    final picked = (b['committees'] as List).cast<Map<String, dynamic>>();
    final newCommittees = picked
        .where((x) => _list(p['committees']).any((c) => c['sourceId'] == x['sourceId'] && c['action'] == 'add'))
        .length;
    final members = picked.fold<int>(0, (n, x) => n + (x['memberKeys'] as List).length);
    return newCommittees + members + (b['officerIds'] as List).length + (b['includeIpp'] == true ? 1 : 0);
  }
}

/// "committees: 1, members: 2" from a run's summary JSON (a JSON string, as the API sends it).
String rolloverSummaryText(Object? summary, [String Function(String) tr = _same]) {
  Object? counts = summary;
  if (summary is String) {
    try {
      counts = jsonDecode(summary);
    } on FormatException {
      return '';
    }
  }
  if (counts is! Map) return '';
  const label = {'committee': 'committees', 'subcommittee': 'sub-groups', 'member': 'members', 'officer': 'officers', 'ipp': 'IPP'};
  return counts.entries.map((e) => '${tr(label[e.key] ?? '${e.key}')}: ${e.value}').join(', ');
}

String _same(String s) => s;

List<Map<String, dynamic>> _list(Object? v) => ((v as List?) ?? const []).cast<Map<String, dynamic>>();
