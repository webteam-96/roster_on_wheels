import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/custom_reports/custom_reports_screen.dart';

void main() {
  const fields = [
    {'key': 'name', 'label': 'Name', 'type': 'text'},
    {'key': 'age', 'label': 'Age', 'type': 'number'},
    {'key': 'active', 'label': 'Active', 'type': 'bool'},
  ];

  test('operators per field type match the server', () {
    expect(reportOpsFor('text'), ['eq', 'neq', 'contains', 'empty', 'notempty']);
    expect(reportOpsFor('bool'), ['eq']);
    expect(reportOpsFor('date'), contains('gte'));
    expect(reportNeedsValue('empty'), isFalse);
    expect(reportNeedsValue('eq'), isTrue);
  });

  test('a new filter starts on the first operator; bool starts at Yes', () {
    expect(newReportFilter(fields[0]), {'field': 'name', 'op': 'eq', 'value': ''});
    expect(newReportFilter(fields[2]), {'field': 'active', 'op': 'eq', 'value': 'true'});
  });

  test('columns, filters, group and sort go into the run and save body', () {
    final d = emptyReportDefinition('members');
    (d['columns'] as List<String>).addAll(['name', 'age']);
    (d['filters'] as List).add({'field': 'age', 'op': 'gte', 'value': '30'});
    d['groupBy'] = 'active';
    (d['sumFields'] as List<String>).add('age');
    d['sortBy'] = 'count';
    d['sortDesc'] = true;
    expect(reportDefinitionProblem(d), isNull);
    final body = reportSaveBody(name: '  QA-0712 test ', definition: d, monthly: true, day: 5, format: 'csv');
    expect(body, {
      'name': 'QA-0712 test',
      'definition': {
        'source': 'members',
        'columns': ['name', 'age'],
        'filters': [
          {'field': 'age', 'op': 'gte', 'value': '30'}
        ],
        'sortBy': 'count',
        'sortDesc': true,
        'groupBy': 'active',
        'sumFields': ['age'],
        'yearId': null,
      },
      'scheduleMonthly': true,
      'scheduleDay': 5,
      'scheduleFormat': 'csv',
    });
  });

  test('problems are caught before the round trip', () {
    final d = emptyReportDefinition('members');
    expect(reportDefinitionProblem(d), 'Choose at least one column, or a field to group by.');
    d['groupBy'] = 'name';
    expect(reportDefinitionProblem(d), isNull);
    (d['filters'] as List).add({'field': 'name', 'op': 'contains', 'value': ' '});
    expect(reportDefinitionProblem(d), 'Every filter needs a value.');
    (d['filters'] as List).first['op'] = 'empty';
    expect(reportDefinitionProblem(d), isNull);
  });

  test('switching the source drops what the new source does not have', () {
    final d = copyReportDefinition({
      'source': 'projects',
      'columns': ['name', 'gone'],
      'filters': [
        {'field': 'gone', 'op': 'eq', 'value': 'x'},
        {'field': 'age', 'op': 'gt', 'value': '1'},
      ],
      'groupBy': 'gone',
      'sortBy': 'count',
      'sumFields': ['age', 'name'],
      'yearId': 47,
    });
    final next = switchReportSource(d, 'members', fields.cast<Map<String, dynamic>>());
    expect(next['source'], 'members');
    expect(next['columns'], ['name']);
    expect((next['filters'] as List).single['field'], 'age');
    expect(next['groupBy'], isNull);
    expect(next['sortBy'], 'count');
    expect(next['sumFields'], ['age']);
    expect(next['yearId'], isNull);
  });
}
