import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/utils/caption_repeat.dart';

void main() {
  const desc = 'Key Parts of Good Writing\n\n• Unity: Every sentence must connect.';

  test('a caption equal to the description, apart from spacing and case, is a repeat', () {
    expect(isRepeatCaption('  key parts of good   writing • UNITY: every sentence must connect. ', description: desc),
        isTrue);
  });

  test('a caption equal to the title is a repeat', () {
    expect(isRepeatCaption('Onetimeproject_YesJoint', title: 'Onetimeproject_yesjoint'), isTrue);
  });

  test('a long caption inside the description, or holding it, is a repeat', () {
    expect(isRepeatCaption('• Unity: Every sentence must connect.', description: desc), isTrue);
    const name = 'Ongng repeat_Create new projects_1';
    expect(isRepeatCaption(name * 4, description: name), isTrue);
  });

  test('HTML in the description is ignored', () {
    expect(isRepeatCaption('Tree planting at the school grounds',
            description: '<p>Tree planting at the <b>school</b>&nbsp;grounds</p>'),
        isTrue);
  });

  test('a short caption found inside the description is kept', () {
    expect(isRepeatCaption('Unity', description: desc), isFalse);
  });

  test('a distinct caption or an empty one is kept', () {
    expect(isRepeatCaption('Volunteers with the mayor', title: 'Clean-up', description: desc), isFalse);
    expect(isRepeatCaption('   ', description: desc), isFalse);
  });
}
