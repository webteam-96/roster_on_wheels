import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/review_queue_screen.dart';

void main() {
  test('queueRows reads a list or a paged items object', () {
    expect(queueRows([{'id': 1}]).length, 1);
    expect(queueRows({'items': [{'id': 1}, {'id': 2}]}).length, 2);
    expect(queueRows(null), isEmpty);
  });
}
