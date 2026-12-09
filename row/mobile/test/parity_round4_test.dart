import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/admin_lists.dart';
import 'package:rotary_flutter_app/presentation/screens/moderation/review_queue_screen.dart';

void main() {
  test('moneyLine joins amounts per currency', () {
    expect(moneyLine([{'currency': 'USD', 'amount': 120}, {'currency': 'INR', 'amount': 5000}]), 'USD 120, INR 5000');
    expect(moneyLine(null), '');
  });

  test('queueRows reads a list or a paged items object', () {
    expect(queueRows([{'id': 1}]).length, 1);
    expect(queueRows({'items': [{'id': 1}, {'id': 2}]}).length, 2);
    expect(queueRows(null), isEmpty);
  });
}
