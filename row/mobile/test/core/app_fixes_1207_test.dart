import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:rotary_flutter_app/core/i18n/live_translator.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';

void main() {
  setUpAll(() => initializeDateFormatting());

  test('dates follow the app language, not the device (QA 7 Dec #5)', () {
    expect(DateFormatter.localeFor('fr', 'en-US'), 'fr');
    expect(DateFormatter.localeFor('ja', 'en-IN'), 'ja');
    expect(DateFormatter.localeFor('en', 'fr-FR'), 'en_US');
    expect(DateFormatter.localeFor('en', 'en-GB'), 'en_GB');
  });

  test('Japanese translations lose spaces between Japanese characters only', () {
    expect(LiveTranslator.joinJapanese('地区会費を 支払う'), '地区会費を支払う');
    expect(LiveTranslator.joinJapanese('ROW の 設定'), 'ROW の設定');
    expect(LiveTranslator.joinJapanese('クラブ ROW'), 'クラブ ROW');
  });
}
