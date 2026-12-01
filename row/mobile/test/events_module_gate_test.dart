import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/services/events_module_status.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';

Map<String, dynamic> ctx({List<String> club = const [], List<String> district = const []}) => {
      'memberMobileDashboard': {
        'clubs': [
          {'clubId': 1, 'modules': [for (final k in club) {'moduleKey': k}]},
        ],
        'districts': [
          {'districtId': 2, 'modules': [for (final k in district) {'moduleKey': k}]},
        ],
      },
    };

void main() {
  group('Events tile visibility (events_qr in my-context module list)', () {
    test('shown when a club group lists events_qr', () {
      expect(EventsModuleStatus.moduleOnIn(ctx(club: ['attendance', 'events_qr'])), isTrue);
    });
    test('shown when only a district group lists it (key normalised)', () {
      expect(EventsModuleStatus.moduleOnIn(ctx(district: ['Events-QR'])), isTrue);
    });
    test('hidden when no group lists it', () {
      expect(EventsModuleStatus.moduleOnIn(ctx(club: ['attendance'], district: ['goals'])), isFalse);
    });
    test('hidden when the module list is missing or malformed', () {
      expect(EventsModuleStatus.moduleOnIn({}), isFalse);
      expect(EventsModuleStatus.moduleOnIn({'memberMobileDashboard': 'x'}), isFalse);
      expect(EventsModuleStatus.moduleOnIn({'memberMobileDashboard': {'clubs': [1, null]}}), isFalse);
    });
    test('updateFromMyContext flips the notifier both ways', () {
      final s = EventsModuleStatus.instance;
      s.updateFromMyContext(ctx(club: ['events_qr']));
      expect(s.on.value, isTrue);
      s.updateFromMyContext(ctx());
      expect(s.on.value, isFalse);
    });
  });

  group('Events error mapping', () {
    test('403 EVENTS_MODULE_OFF gives the module-off words', () {
      final e = mapEventsError(
          const ForbiddenException('Events and QR is not switched on for your district or club.'));
      expect(e, isA<EventsApiException>());
      expect((e as EventsApiException).code, 'EVENTS_MODULE_OFF');
      expect(eventsErrorMessage(e), kEventsModuleOffMessage);
      expect(kEventsModuleOffMessage, 'Events and QR is not switched on for your club or district.');
    });
    test('404 feature off gives the switched-off words', () {
      final e = mapEventsError(const NotFoundException('This feature is not available.'));
      expect((e as EventsApiException).code, 'EVENTS_FEATURE_OFF');
      expect(eventsErrorMessage(e), 'Events and QR is switched off.');
    });
    test('503 EVENTS_BUSY reads as unavailable', () {
      final e = mapEventsError(
          const ServiceUnavailableException(message: 'The Events link is being created. Try again.'));
      expect((e as EventsApiException).isUnavailable, isTrue);
      expect(eventsErrorMessage(e), kEventsUnavailableMessage);
    });
    test('other 403 / 404 keep their own message', () {
      final f = mapEventsError(const ForbiddenException('You cannot manage this event.'));
      expect(f, isA<ForbiddenException>());
      expect(eventsErrorMessage(f), 'You cannot manage this event.');
      final n = mapEventsError(const NotFoundException('Event not found.'));
      expect(n, isA<NotFoundException>());
    });
  });
}
