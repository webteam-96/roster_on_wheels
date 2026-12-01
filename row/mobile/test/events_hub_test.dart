import 'package:flutter_test/flutter_test.dart';
import 'package:rotary_flutter_app/core/network/api_exceptions.dart';
import 'package:rotary_flutter_app/core/services/events_api.dart';
import 'package:rotary_flutter_app/core/services/events_form_logic.dart';
import 'package:rotary_flutter_app/core/services/events_links.dart';
import 'package:rotary_flutter_app/data/models/events_models.dart';

EventForm _form() => EventForm.fromJson({
      'version': 3,
      'basePrice': 0,
      'chargesMoney': false,
      'fields': [
        {'id': 'name', 'type': 'name', 'required': true},
        {'id': 'email', 'type': 'email', 'required': true},
        {'id': 'diet', 'type': 'radio', 'options': [{'label': 'Veg', 'value': 'veg'}, {'label': 'Non-veg', 'value': 'nonveg'}]},
        {'id': 'allergy', 'type': 'text', 'visibility': 'hide'},
        {'id': 'hdr', 'type': 'section_header', 'label': 'More'},
        {'id': 'tshirt', 'type': 'checkbox', 'maxSelections': 1, 'options': [{'label': 'S', 'value': 's'}, {'label': 'M', 'value': 'm'}]},
        {'id': 'guests', 'type': 'number', 'minValue': 0, 'maxValue': 3},
      ],
      'pages': [
        {'number': 1, 'fieldIds': ['name', 'email', 'diet', 'allergy']},
        {'number': 2, 'fieldIds': ['hdr', 'tshirt']},
        {'number': 3, 'fieldIds': ['guests']},
      ],
    });

void main() {
  group('Events envelope', () {
    test('ok:true gives data', () {
      expect(unwrapEventsEnvelope({'ok': true, 'data': {'a': 1}}), {'a': 1});
    });

    test('ok:false throws with code, message and fields', () {
      expect(
        () => unwrapEventsEnvelope({
          'ok': false,
          'error': {'code': 'FORM_CHANGED', 'message': 'The form changed.', 'fields': {'email': ['Bad email']}},
        }),
        throwsA(isA<EventsApiException>()
            .having((e) => e.code, 'code', 'FORM_CHANGED')
            .having((e) => e.message, 'message', 'The form changed.')
            .having((e) => e.fields?['email'], 'fields', ['Bad email'])),
      );
    });

    test('a body without the envelope passes through', () {
      expect(unwrapEventsEnvelope([1, 2]), [1, 2]);
      expect(unwrapEventsEnvelope({'items': []}), {'items': []});
    });

    test('503 from the bridge becomes the Events-unavailable error', () {
      final e = mapEventsError(const ServiceUnavailableException());
      expect(e, isA<EventsApiException>().having((x) => x.isUnavailable, 'unavailable', true));
      expect((e as EventsApiException).message, kEventsUnavailableMessage);
      expect(mapEventsError(const NetworkException(kOfflineMessage)), isA<NetworkException>());
    });

    test('client ids are unique UUID v4 strings', () {
      final a = newClientId();
      expect(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$').hasMatch(a), isTrue);
      expect(a == newClientId(), isFalse);
    });
  });

  group('Form rules applied from the server evaluation', () {
    test('hide-visibility fields start hidden until the server answers', () {
      final f = _form();
      expect(effectiveHidden(f, null), {'allergy'});
      expect(shownFields(f, 1, effectiveHidden(f, null)).map((x) => x.id), ['name', 'email', 'diet']);
      final ev = FormEvaluation.fromJson({'formVersion': 3, 'hiddenFieldIds': [], 'pagePath': [1, 3], 'price': {}});
      expect(shownFields(f, 1, effectiveHidden(f, ev)).map((x) => x.id), contains('allergy'));
    });

    test('page path from the server drives next / back (page jump skips page 2)', () {
      final ev = FormEvaluation.fromJson({'pagePath': [1, 3], 'price': {'total': 0}});
      expect(nextPage(ev.pagePath, 1), 3);
      expect(nextPage(ev.pagePath, 3), isNull);
      expect(previousPage(ev.pagePath, 3), 1);
      expect(previousPage(ev.pagePath, 1), isNull);
      expect(FormEvaluation.fromJson({}).pagePath, [1]);
    });

    test('only visible answers on the path are sent, display-only and stale options dropped', () {
      final f = _form();
      final answers = <String, Object?>{
        'name': {'first': 'Asha', 'last': 'Rao'},
        'email': 'a@b.co',
        'diet': 'gone-option',
        'allergy': 'nuts',
        'tshirt': ['m', 'xl'],
        'guests': 2,
      };
      final sent = knownAnswers(visibleOn(f, const [1, 2], const {'allergy'}), answers);
      expect(sent.keys, ['name', 'email', 'tshirt']);
      expect(sent['tshirt'], ['m']);
    });

    test('empty answers are removed', () {
      var a = withAnswer({}, 'x', 'hi');
      a = withAnswer(a, 'x', '  ');
      expect(a.containsKey('x'), isFalse);
      expect(isEmptyAnswer({'first': ' ', 'last': ''}), isTrue);
      expect(isEmptyAnswer(false), isTrue);
      expect(isEmptyAnswer(0), isFalse);
    });

    test('local checks: required, email, range, selections', () {
      final f = _form();
      final errors = localFieldErrors(f.fields, {'email': 'nope', 'guests': 'many', 'tshirt': ['s', 'm']});
      expect(errors.keys, containsAll(['name', 'email', 'guests', 'tshirt']));
      expect(errors.containsKey('hdr'), isFalse);
      expect(localFieldErrors(f.fields, {'name': {'first': 'A', 'last': 'B'}, 'email': 'a@b.co', 'guests': '5'})['guests'],
          'This number is out of range.');
    });
  });

  test('gate scan result maps to allowed / limit / blocked', () {
    GateScanResult r(bool ok, String status) => GateScanResult.fromJson({'success': ok, 'status': status, 'message': ''});
    expect(r(true, 'success').outcome, 'allowed');
    expect(r(false, 'limit_exceeded').outcome, 'limit');
    expect(r(false, 'voided').outcome, 'blocked');
  });

  group('UploadRules (file_upload fields)', () {
    FormFieldDef f({List<String> accept = const [], int? maxMb}) =>
        FormFieldDef.fromJson({'id': 'doc', 'type': 'file_upload', 'accept': accept, 'maxSizeMb': maxMb});

    test('no accept list allows the server default types, 5 MB', () {
      expect(UploadRules.allowedFor(f()), UploadRules.types);
      expect(UploadRules.maxBytesFor(f()), 5 * UploadRules.mb);
      expect(UploadRules.check(f(), 'id.pdf', 1000), isNull);
    });

    test('accept narrows the types, any case and with dots; jpg brings jpeg', () {
      final field = f(accept: ['.PDF', 'jpg', 'exe']);
      expect(UploadRules.allowedFor(field), ['pdf', 'jpg', 'jpeg']);
      expect(UploadRules.allowedLabel(field), 'PDF, JPG');
      expect(UploadRules.allowsPhoto(field), isTrue);
      expect(UploadRules.allowsPhoto(f(accept: ['pdf'])), isFalse);
    });

    test('refuses a wrong type, an empty file, a missing extension and a file over the limit', () {
      final field = f(accept: ['pdf'], maxMb: 2);
      expect(UploadRules.check(field, 'photo.png', 10), contains('not allowed'));
      expect(UploadRules.check(field, 'noext', 10), contains('not allowed'));
      expect(UploadRules.check(field, 'a.pdf', 0), 'The file is empty.');
      expect(UploadRules.check(field, 'a.pdf', 2 * UploadRules.mb + 1), contains('limit is 2 MB'));
      expect(UploadRules.check(field, 'A.PDF', 2 * UploadRules.mb), isNull);
    });

    test('the size limit is capped at 10 MB', () {
      expect(UploadRules.maxBytesFor(f(maxMb: 50)), 10 * UploadRules.mb);
    });

    test('an uploaded file answer (its id) counts for a required field', () {
      final field = FormFieldDef.fromJson({'id': 'doc', 'type': 'file_upload', 'required': true});
      expect(localFieldErrors([field], {}), {'doc': 'This field is required.'});
      expect(localFieldErrors([field], {'doc': 'b7d1c1f2-0000-4000-8000-000000000001'}), isEmpty);
    });
  });

  group('Stall QR', () {
    const t = 'ABCDEFGHJK23';
    test('reads the bare token and the Events and ROW link forms', () {
      expect(StallQr.tokenOf(t), t);
      expect(StallQr.tokenOf(' $t '), t);
      expect(StallQr.tokenOf('https://qrdemo.example/api/v1/qr/$t'), t);
      expect(StallQr.tokenOf('https://x.example/api/api/v1/qr/$t'), t);
      expect(StallQr.tokenOf('https://row.example/api/events/qr/$t'), t);
    });

    test('refuses other codes', () {
      expect(StallQr.tokenOf('ABCDEFGHJKI1'), isNull); // I and 1 are not in the alphabet
      expect(StallQr.tokenOf('abcdefghjk23'), isNull);
      expect(StallQr.tokenOf('https://x.example/api/v1/qr/$t/extra'), isNull);
      expect(StallQr.tokenOf('ftp://x.example/api/v1/qr/$t'), isNull);
      expect(StallQr.tokenOf('some badge text'), isNull);
    });
  });

  group('Events deep links', () {
    const g = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
    test('maps the routes Events sends', () {
      expect(parseEventsLink('/notifications'), EventsLink.inbox);
      expect(parseEventsLink('/enquiries/$g'), const EventsLink(EventsLinkKind.enquiry, id: g));
      expect(parseEventsLink('/enquiries').kind, EventsLinkKind.enquiries);
      expect(parseEventsLink('/exhibitor/enquiries/$g'), const EventsLink(EventsLinkKind.exhibitorLead, id: g));
      expect(parseEventsLink('/exhibitor/meetings').kind, EventsLinkKind.exhibitorMeetings);
      expect(parseEventsLink('/exhibitor/reviews').kind, EventsLinkKind.exhibitorReviews);
      expect(parseEventsLink('/exhibitor/participations').kind, EventsLinkKind.exhibitorLeads);
      expect(parseEventsLink('/registrations').kind, EventsLinkKind.registrations);
      expect(parseEventsLink('/badges/$g').kind, EventsLinkKind.badges);
      expect(parseEventsLink('/event/district-conf'), const EventsLink(EventsLinkKind.event, eventSlug: 'district-conf'));
      expect(parseEventsLink('/api/v1/qr/ABCDEFGHJK23'), const EventsLink(EventsLinkKind.stallQr, id: 'ABCDEFGHJK23'));
    });

    test('a referral needs the push event slug; unknown or unsafe links open the inbox', () {
      expect(parseEventsLink('/cct/referrals/$g', eventSlug: 'expo-2026'),
          const EventsLink(EventsLinkKind.cctReferral, id: g, eventSlug: 'expo-2026'));
      expect(parseEventsLink('/cct/referrals/$g'), EventsLink.inbox);
      expect(parseEventsLink('//evil.example/x'), EventsLink.inbox);
      expect(parseEventsLink('https://evil.example/enquiries/$g'), EventsLink.inbox);
      expect(parseEventsLink('/enquiries/not-a-guid'), EventsLink.inbox);
      expect(parseEventsLink('/enquiries/$g?x=1'), EventsLink.inbox);
      expect(parseEventsLink(null), EventsLink.inbox);
    });

    test('only Events pushes are taken; the hub route carries link, event and inbox row', () {
      expect(isEventsPush({'type': 'club_announcement', 'clubId': '4'}), isFalse);
      expect(isEventsPush({'type': 'reply'}), isFalse);
      final data = {'type': 'reply', 'deepLink': '/enquiries/$g', 'eventSlug': 'expo-2026', 'notificationId': g};
      expect(isEventsPush(data), isTrue);
      final uri = Uri.parse(eventsHubRouteFor(data));
      expect(uri.path, '/events-hub');
      expect(uri.queryParameters, {'link': '/enquiries/$g', 'event': 'expo-2026', 'nid': g});
    });

    test('inbox rows carry their deep link', () {
      expect(InboxItem.fromJson({'id': '1', 'title': 't', 'deepLink': '/enquiries/$g'}).deepLink, '/enquiries/$g');
    });
  });
}