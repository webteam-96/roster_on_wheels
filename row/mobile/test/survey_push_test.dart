import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/notifications/deep_link_service.dart';

void main() {
  test('a tapped survey push opens that survey, or the list without an id', () {
    final links = DeepLinkService.instance;
    expect(links.routeForData({'type': 'survey', 'surveyId': '12'}), '/surveys/12');
    expect(links.routeForData({'type': 'survey'}), '/surveys');
  });
}
