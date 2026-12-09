import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/presentation/screens/clubs/modules/mass_emails/mass_email_extras.dart';
import 'package:rotary_flutter_app/presentation/screens/clubs/modules/upcoming_events/event_setup_sheet.dart';

const mb = 1024 * 1024;

void main() {
  group('attachmentProblem (same rules as the web ComposeTools)', () {
    test('accepts an allowed file within the limits', () {
      expect(attachmentProblem('agenda.PDF', mb, const []), isNull);
    });

    test('refuses unknown or missing extensions and empty files', () {
      expect(attachmentProblem('run.exe', 10, const []), contains('cannot be attached'));
      expect(attachmentProblem('README', 10, const []), contains('cannot be attached'));
      expect(attachmentProblem('a.pdf', 0, const []), contains('empty'));
    });

    test('caps each file at 5 MB, five files and 10 MB together', () {
      expect(attachmentProblem('a.pdf', 5 * mb + 1, const []), contains('5 MB'));
      expect(attachmentProblem('a.pdf', 1, const [1, 1, 1, 1, 1]), contains('5 files'));
      expect(attachmentProblem('a.pdf', 3 * mb, const [4 * mb, 4 * mb]), contains('10 MB'));
      expect(attachmentProblem('a.pdf', 2 * mb, const [4 * mb, 4 * mb]), isNull);
    });
  });

  test('size label', () {
    expect(attachmentSizeLabel(100), '1 KB');
    expect(attachmentSizeLabel(2048), '2 KB');
    expect(attachmentSizeLabel(3 * mb + mb ~/ 2), '3.5 MB');
  });

  test('comms template choices group languages and drop system templates', () {
    final choices = commsTemplateChoices([
      {'templateKey': 'agm', 'language': 'en'},
      {'templateKey': 'agm', 'language': 'fr'},
      {'templateKey': 'birthday', 'language': 'en'},
      {'templateKey': 'meeting_reminder', 'language': 'en'},
      {'templateKey': 'gala', 'language': 'es'},
      'not a map',
    ]);
    expect(choices, {'agm': 'en, fr', 'gala': 'es'});
  });

  test('repeat options match the API (2 to 26, weekly/fortnightly/monthly)', () {
    expect(eventRepeatOptions.map((o) => o.$1), ['', 'weekly', 'fortnightly', 'monthly']);
    expect(eventRepeatMin, 2);
    expect(eventRepeatMax, 26);
  });

  testWidgets('read-only attachments of an email without an id show no picker', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(
        body: MassEmailAttachments(scope: 'clubs', ownerId: 1, editable: false),
      ),
    ));
    expect(find.text('No attachments.'), findsOneWidget);
    expect(find.text('Attach files'), findsNothing);
  });

  testWidgets('a new email offers the picker and the limits', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(body: MassEmailAttachments(scope: 'districts', ownerId: 1)),
    ));
    expect(find.text('Attach files'), findsOneWidget);
    expect(find.textContaining('5 MB each'), findsOneWidget);
  });
}
