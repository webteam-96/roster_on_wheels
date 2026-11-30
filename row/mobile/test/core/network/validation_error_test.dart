import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/network/api_client.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';

// QA F07: an ASP.NET 400 with an `errors` map showed its title "One or more validation errors occurred.".
class _ToLocalServer extends HttpOverrides {
  _ToLocalServer(this.port);
  final int port;

  @override
  HttpClient createHttpClient(SecurityContext? context) => super.createHttpClient(context)
    ..connectionFactory =
        (_, __, ___) => Socket.startConnect(InternetAddress.loopbackIPv4, port);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late HttpServer server;

  setUpAll(() async {
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((r) async {
      await r.drain<void>();
      r.response.statusCode = 400;
      r.response.write(r.uri.path.endsWith('problem')
          ? '{"title":"One or more validation errors occurred.","status":400,'
              '"errors":{"Addresses[1].Country":["The Country field is required."]}}'
          : '{"message":"Training is locked."}');
      await r.response.close();
    });
    HttpOverrides.global = _ToLocalServer(server.port);
  });

  tearDownAll(() async {
    HttpOverrides.global = null;
    await server.close(force: true);
  });

  test('a 400 validation problem shows the field error, not the title', () async {
    await expectLater(
      ApiClient().put<dynamic>('/x/problem', requiresAuth: false),
      throwsA(isA<ValidationException>()
          .having((e) => e.statusCode, 'statusCode', 400)
          .having((e) => e.message, 'message', 'The Country field is required.')),
    );
  });

  test('a plain 400 keeps the server message and status', () async {
    await expectLater(
      ApiClient().put<dynamic>('/x/plain', requiresAuth: false),
      throwsA(isA<ApiException>()
          .having((e) => e is ValidationException, 'is validation', false)
          .having((e) => e.statusCode, 'statusCode', 400)
          .having((e) => e.message, 'message', 'Training is locked.')),
    );
  });
}
