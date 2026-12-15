import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/routing/route_names.dart';
import 'package:rotary_flutter_app/core/services/privacy_api.dart';
import 'package:rotary_flutter_app/core/utils/date_formatter.dart';
import 'package:rotary_flutter_app/core/utils/phone_display.dart';
import 'package:rotary_flutter_app/presentation/providers/auth_provider.dart';
import 'package:rotary_flutter_app/presentation/screens/clubs/modules/attendance/my_attendance_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/privacy/my_data_screen.dart';

// App QA of 30 Nov 2026, second member pass: N09 makeup form, N18 upcoming list, N07 phone, N14 delete account.
class _FakePrivacy implements PrivacyApi {
  _FakePrivacy({this.pending, this.error});
  DateTime? pending;
  final ApiException? error;
  int requests = 0;

  @override
  Future<DateTime?> requestAccountDeletion() async {
    requests++;
    if (error != null) throw error!;
    return pending ??= DateTime.utc(2026, 11, 30, 9);
  }

  @override
  Future<DateTime?> pendingAccountDeletion() async => pending;
  @override
  Future<String?> requiredPolicyVersion() async => null;
  @override
  Future<bool> acceptConsent(String policyVersion, String language) async => true;
  @override
  Future<bool> withdrawConsent() async => true;
  @override
  Future<String?> exportMyData(int memberId) async => null;
}

class _FakeAuth extends ChangeNotifier implements AuthProvider {
  int logouts = 0;
  @override
  Future<void> logout() async => logouts++;
  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

void main() {
  group('N09 makeup form starts empty and validates', () {
    test('an untouched form cannot be sent', () {
      expect(makeupFormError(null, null), 'Pick the date you attended.');
    });
    test('a date without a type cannot be sent', () {
      expect(makeupFormError(DateTime(2026, 11, 20), null), 'Choose what you attended.');
      expect(makeupFormError(DateTime(2026, 11, 20), ''), 'Choose what you attended.');
    });
    test('date and type filled: ready to send', () {
      expect(makeupFormError(DateTime(2026, 11, 20), 'other_club'), isNull);
    });
  });

  group('N18 upcoming lists drop events that started', () {
    final now = DateTime(2026, 11, 30, 12);
    test('past event removed, future and undated kept', () {
      final events = ['2026-11-28T11:18:00', '2026-12-05T10:00:00', null];
      expect(DateFormatter.upcomingOnly(events, (e) => e, null, now: now), ['2026-12-05T10:00:00', null]);
    });
    test('an event earlier today has started', () {
      expect(DateFormatter.upcomingOnly(['2026-11-30T09:00:00'], (e) => e, null, now: now), isEmpty);
    });
  });

  group('N07 phone without a country code', () {
    test('no code: the bare number, never a default prefix', () {
      expect(phoneWithCode(null, '8828291924'), '8828291924');
      expect(phoneWithCode('', '8828291924'), '8828291924');
      expect(phoneWithCode('  ', '8828291924'), '8828291924');
    });
    test('a known code is kept', () {
      expect(phoneWithCode('+91', '8828291924'), '+91 8828291924');
    });
  });

  group('N14 delete account confirmation', () {
    Future<List<bool?>> open(WidgetTester tester) async {
      final results = <bool?>[];
      await tester.pumpWidget(MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () async => results.add(
                await showDialog<bool>(context: context, builder: (_) => const DeleteAccountDialog())),
            child: const Text('open'),
          ),
        ),
      ));
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      return results;
    }

    FilledButton continueButton(WidgetTester tester) =>
        tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Continue'));

    testWidgets('Continue stays off until DELETE is typed', (tester) async {
      final results = await open(tester);
      expect(continueButton(tester).onPressed, isNull);
      await tester.enterText(find.byKey(const Key('delete-confirm')), 'delet');
      await tester.pump();
      expect(continueButton(tester).onPressed, isNull);
      await tester.enterText(find.byKey(const Key('delete-confirm')), 'delete');
      await tester.pump();
      expect(continueButton(tester).onPressed, isNotNull);
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(results, [true]);
    });

    Widget screen(PrivacyApi api, [AuthProvider? auth]) => ChangeNotifierProvider<AuthProvider>(
        create: (_) => auth ?? _FakeAuth(),
        child: MaterialApp.router(
            routerConfig: GoRouter(routes: [
          GoRoute(path: '/', builder: (_, __) => MyDataScreen(api: api)),
          GoRoute(path: RouteNames.login, builder: (_, __) => const Text('sign-in screen')),
        ])));

    Future<void> deleteFlow(WidgetTester tester) async {
      await tester.tap(find.text('Delete my account'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('delete-confirm')), 'DELETE');
      await tester.pump();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
    }

    testWidgets('Continue sends the request, says what happens next, then signs out', (tester) async {
      final api = _FakePrivacy();
      final auth = _FakeAuth();
      await tester.pumpWidget(screen(api, auth));
      await tester.pumpAndSettle();
      await deleteFlow(tester);
      expect(api.requests, 1);
      expect(find.textContaining('Request sent. Your club or district admin will process it'), findsOneWidget);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(auth.logouts, 1);
      expect(find.text('sign-in screen'), findsOneWidget);
    });

    testWidgets('an open request shows on My data', (tester) async {
      await tester.pumpWidget(screen(_FakePrivacy(pending: DateTime.utc(2026, 11, 29))));
      await tester.pumpAndSettle();
      expect(find.textContaining('Deletion requested on'), findsOneWidget);
    });

    testWidgets('a refused request shows the server message', (tester) async {
      final api = _FakePrivacy(error: const ApiException('This account has already been erased.', statusCode: 400));
      await tester.pumpWidget(screen(api));
      await tester.pumpAndSettle();
      await deleteFlow(tester);
      expect(api.requests, 1);
      expect(find.text('This account has already been erased.'), findsOneWidget);
      expect(find.textContaining('Deletion requested on'), findsNothing);
    });
  });
}
