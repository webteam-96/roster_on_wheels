import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';

/// Records every call; [offline] makes posts fail like a phone with no signal.
class _FakeApi implements EventsApi {
  final posts = <(String, Object?)>[];
  final gets = <String>[];
  bool offline = false;
  Map<String, dynamic> getAnswers = {};

  @override
  Future<dynamic> post(String path, {Object? body}) async {
    if (offline) throw const NetworkException(kOfflineMessage);
    posts.add((path, body));
    return {'success': true, 'status': 'success', 'message': 'Welcome', 'replayed': false};
  }

  @override
  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async {
    gets.add(path);
    final a = getAnswers[path];
    if (a is Exception) throw a;
    return a;
  }

  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

const _event = '11111111-1111-4111-8111-111111111111';
const _booth = '22222222-2222-4222-8222-222222222222';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test('user booths and user scan call the person-scoped routes with boothId, qrData, clientScanId', () async {
    final api = _FakeApi()
      ..getAnswers = {
        'events/$_event/gate/user-booths': [
          {'id': _booth, 'name': 'Main gate', 'type': 'entry'}
        ]
      };
    final s = EventsService(api);
    final booths = await s.userBooths(_event);
    expect(booths.single.id, _booth);
    expect(booths.single.name, 'Main gate');

    final r = await s.scan(_event, _booth, 'QR-TEXT', 'cid-1');
    expect(api.posts.single.$1, 'events/$_event/gate/user-scan');
    expect(api.posts.single.$2, {'boothId': _booth, 'qrData': 'QR-TEXT', 'clientScanId': 'cid-1'});
    expect(r.outcome, 'allowed');
  });

  test('scanner events: event-scoped scanner/event_admin, org_admin events from the list, names from the list', () async {
    final api = _FakeApi()
      ..getAnswers = {
        'me': {
          'memberships': [
            {'scopeType': 'event', 'scopeId': _event, 'role': 'scanner'},
            {'scopeType': 'event', 'scopeId': 'e-visitor', 'role': 'visitor'},
            {'scopeType': 'organization', 'scopeId': 'org-1', 'role': 'org_admin'},
          ]
        },
        'events': {
          'items': [
            {'id': _event, 'name': 'Conference', 'organizationId': 'org-9'},
            {'id': 'e-org', 'name': 'Org fair', 'organizationId': 'org-1'},
            {'id': 'e-other', 'name': 'Other', 'organizationId': 'org-2'},
          ]
        },
      };
    final list = await EventsService(api).scannerEvents();
    expect(list, [(id: _event, name: 'Conference'), (id: 'e-org', name: 'Org fair')]);
  });

  test('scanner events still list event memberships when the events list is refused', () async {
    final api = _FakeApi()
      ..getAnswers = {
        'me': {
          'memberships': [
            {'scopeType': 'event', 'scopeId': _event, 'role': 'event_admin'}
          ]
        },
        'events': const ForbiddenException('This needs a panel sign-in.'),
      };
    expect(await EventsService(api).scannerEvents(), [(id: _event, name: 'Event')]);
  });

  test('offline queue keeps event + booth and replays with the same clientScanId', () async {
    final api = _FakeApi()..offline = true;
    final queue = GateScanQueue(EventsService(api));
    await queue.add(QueuedScan(_event, _booth, 'QR-1', 'cid-a', DateTime.utc(2026, 12, 1)));
    await queue.add(QueuedScan(_event, _booth, 'QR-2', 'cid-b', DateTime.utc(2026, 12, 1)));

    expect(await queue.flush(), isEmpty); // still offline: nothing sent, nothing lost
    expect((await queue.load()).length, 2);

    api.offline = false;
    final results = await queue.flush();
    expect(results.length, 2);
    expect(api.posts.map((p) => p.$1), everyElement('events/$_event/gate/user-scan'));
    expect(api.posts.map((p) => p.$2), [
      {'boothId': _booth, 'qrData': 'QR-1', 'clientScanId': 'cid-a'},
      {'boothId': _booth, 'qrData': 'QR-2', 'clientScanId': 'cid-b'},
    ]);
    expect(await queue.load(), isEmpty);
  });
}
