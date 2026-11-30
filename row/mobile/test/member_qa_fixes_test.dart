import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/utils/member_count_label.dart';
import 'package:rotary_flutter_app/core/utils/phone_display.dart';

// QA 30 Nov (app member): F05 count, F07 save error, F20 phone.
void main() {
  group('F05 directory count follows the search', () {
    test('no search: the roster count', () {
      expect(memberCountLabel(total: 7, alreadyNet: true), '7 members');
    });
    test('a search shows matches out of the roster', () {
      expect(memberCountLabel(total: 7, alreadyNet: true, shown: 1), '1 of 7 members');
      expect(memberCountLabel(total: 6, alreadyNet: true, honorary: 1, shown: 0), '0 of 7 members');
      expect(memberCountLabel(total: 1, shown: 1), '1 of 1 member');
    });
  });

  group('F07 validation errors in plain words', () {
    test('one readable server message is shown as is', () {
      expect(
        validationMessage({
          'Addresses[1].Country': ['The Country field is required.'],
        }),
        'The Country field is required.',
      );
    });
    test('technical binding errors name the field instead', () {
      expect(
        validationMessage({
          r'$.addresses[1].fkCountryId': [
            r'The JSON value could not be converted to System.Int32. Path: $.addresses[1].fkCountryId',
          ],
          'dto': ['The dto field is required.'],
        }),
        'Please check these fields: Country.',
      );
    });
    test('several fields are listed', () {
      expect(
        validationMessage({
          'MemberName': ['The MemberName field is required.'],
          'Addresses[0].BusinessEmailId': ['Bad email.'],
        }),
        'Please check these fields: Member name, Business email.',
      );
    });
  });

  test('F20 list and detail show the same number', () {
    expect(phoneWithCode('+1', '2025550102'), '+1 2025550102');
    expect(phoneWithCode('1', ' 2025550102 '), '+1 2025550102');
    expect(phoneWithCode(null, '2025550102'), '2025550102');
    expect(phoneWithCode('+91', ''), '');
  });
}
