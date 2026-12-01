import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../data/models/events_models.dart';
import '../network/api_exceptions.dart';
import 'events_api.dart';

/// The app's Kaizen Events calls (M06, M09, M16-M18, M20-M23), all through ROW's `/api/events` bridge.
/// Paying (M11, wallet top-ups) is not here: it waits for ROW's Stripe integration. The wallet reads and the invoice
/// download below show only behind `kEventsWalletEnabled`.
class EventsService {
  EventsService([EventsApi? api]) : _api = api ?? EventsApi();

  final EventsApi _api;
  static String _s(String v) => EventsApi.seg(v);

  // ── M06 events ──
  Future<List<EventCard>> joinedEvents() async => [for (final j in asJsonList(await _api.get('me/events/joined'))) EventCard.fromJson(j)];
  Future<List<EventCard>> discoverEvents() async =>
      [for (final j in asJsonList(await _api.get('me/events/discover'))) EventCard.fromJson(j)];
  Future<EventDetail> event(String slug) async => EventDetail.fromJson(asJson(await _api.get('events/${_s(slug)}')));
  Future<void> joinEvent(String slug) => _api.post('me/events/${_s(slug)}/join');
  Future<void> leaveEvent(String slug) => _api.delete('me/events/${_s(slug)}/join');

  /// My Events roles (memberships): scanner mode shows for `scanner` / `event_admin`.
  Future<List<EventsMembership>> memberships() async =>
      [for (final j in asJsonList(asJson(await _api.get('me'))['memberships'])) EventsMembership.fromJson(j)];

  // ── M09 registration ──
  Future<PublicEventInfo> publicEvent(String slug) async =>
      PublicEventInfo.fromJson(asJson(await _api.get('public/events/${_s(slug)}')));

  /// The server evaluates the rules and the price; the app sends only the visible answers.
  Future<FormEvaluation> evaluate(String slug, Map<String, Object?> answers, {String? coupon, bool validate = false}) async =>
      FormEvaluation.fromJson(asJson(await _api.post('public/events/${_s(slug)}/form/evaluate', body: {
        'answers': answers,
        if (coupon != null && coupon.trim().isNotEmpty) 'couponCode': coupon.trim(),
        if (validate) 'validate': true,
      })));

  /// [idempotencyKey] stays the same for retries of one attempt, so a double tap cannot register twice.
  Future<SubmitReceipt> submit(String slug,
          {required int formVersion, required Map<String, Object?> answers, required String idempotencyKey, String? coupon}) async =>
      SubmitReceipt.fromJson(asJson(await _api.post('public/events/${_s(slug)}/registrations', body: {
        'formVersion': formVersion,
        'answers': answers,
        if (coupon != null && coupon.trim().isNotEmpty) 'couponCode': coupon.trim(),
        'idempotencyKey': idempotencyKey,
      })));

  /// One file for one file field, before the submit, under the attempt's [idempotencyKey] (Events `PublicEvents/Upload`).
  /// Answers the upload's id, which becomes the field's answer.
  Future<({String id, String fileName})> uploadFile(String slug,
      {required String fieldId,
      required String idempotencyKey,
      required String filePath,
      void Function(double progress)? onProgress}) async {
    final j = asJson(await _api.upload('public/events/${_s(slug)}/uploads',
        filePath: filePath, fields: {'fieldId': fieldId, 'idempotencyKey': idempotencyKey}, onProgress: onProgress));
    final id = strOr(j['id']);
    if (id.isEmpty) throw const EventsApiException('The upload failed. Please try again.');
    return (id: id, fileName: strOr(j['fileName']));
  }

  Future<List<MyRegistration>> myRegistrations() async =>
      [for (final j in asJsonList(asJson(await _api.get('me/registrations'))['items'])) MyRegistration.fromJson(j)];
  Future<RegistrationReceipt> receipt(String id) async =>
      RegistrationReceipt.fromJson(asJson(await _api.get('me/registrations/${_s(id)}')));

  /// The invoice PDF of one paid payment of my registration (Events `PublicInvoices/Download`; the signed-in owner
  /// needs no payment token).
  Future<Uint8List> invoicePdf(String registrationId, String paymentId) =>
      _api.download('public/registrations/${_s(registrationId)}/payments/${_s(paymentId)}/invoice.pdf');

  // ── M19 wallet (read only; kEventsWalletEnabled) ──
  Future<List<EventsWallet>> wallets() async => EventsWallet.listOf(await _api.get('me/wallets'));

  /// shortcut: first 100 rows only (newest first); add paging when a wallet outgrows that.
  Future<List<WalletTxn>> walletHistory(String walletId) async =>
      WalletTxn.pageOf(await _api.get('me/wallets/${_s(walletId)}/transactions', query: {'page': 1, 'pageSize': 100}));
  Future<WalletTxn> walletReceipt(String walletId, String transactionId) async =>
      WalletTxn.fromJson(asJson(await _api.get('me/wallets/${_s(walletId)}/transactions/${_s(transactionId)}')));

  // ── M17 badges (cached for offline display) ──
  static const _storage = FlutterSecureStorage();
  static const _badgeKey = 'events_badges_v1';

  Future<List<MyBadge>> badges() async {
    final data = asJson(await _api.get('me/badges'));
    final list = [for (final j in asJsonList(data['items'])) MyBadge.fromJson(j)]..removeWhere((b) => b.badgeId.isEmpty);
    try {
      await _storage.write(key: _badgeKey, value: jsonEncode([for (final b in list) b.raw]));
    } catch (_) {
      // A storage failure only costs the offline copy.
    }
    return list;
  }

  Future<List<MyBadge>> cachedBadges() async {
    try {
      final raw = await _storage.read(key: _badgeKey);
      if (raw == null) return const [];
      return [for (final j in asJsonList(jsonDecode(raw))) MyBadge.fromJson(j)];
    } catch (_) {
      return const [];
    }
  }

  // ── M18 gate (A12: the person scans with their own sign-in at a booth they pick; no booth login) ──
  String _gate(String eventId) => 'events/${_s(eventId)}/gate';

  /// Events (GUID + name) where I may scan: event-scoped `scanner` / `event_admin`, plus the events of orgs where I am
  /// `org_admin` (they inherit). Names and org events come from the `events` list; when that list is refused the
  /// event-scoped ones still show, named "Event".
  Future<List<({String id, String name})>> scannerEvents() async {
    final m = await memberships();
    final ids = <String>{
      for (final x in m)
        if (x.scopeType == 'event' && (x.role == 'scanner' || x.role == 'event_admin')) x.scopeId
    };
    final orgs = {for (final x in m) if (x.scopeType == 'organization' && x.role == 'org_admin') x.scopeId};
    final names = <String, String>{};
    try {
      for (final j in asJsonList(asJson(await _api.get('events'))['items'])) {
        final id = strOr(j['id']);
        if (orgs.contains(strOr(j['organizationId']))) ids.add(id);
        names[id] = strOr(j['name']);
      }
    } on ApiException {
      // shortcut: the list is only for names / org events; a refusal leaves the event-scoped memberships.
    }
    return [
      for (final id in ids)
        if (id.isNotEmpty) (id: id, name: (names[id] ?? '').isEmpty ? 'Event' : names[id]!)
    ];
  }

  Future<List<GateBooth>> userBooths(String eventId) async =>
      [for (final j in asJsonList(await _api.get('${_gate(eventId)}/user-booths'))) GateBooth.fromJson(j)];

  /// A repeated [clientScanId] replays the earlier answer (the offline queue relies on it).
  Future<GateScanResult> scan(String eventId, String boothId, String qrData, String clientScanId) async =>
      GateScanResult.fromJson(asJson(await _api.post('${_gate(eventId)}/user-scan',
          body: {'boothId': boothId, 'qrData': qrData, 'clientScanId': clientScanId})));

  // ── M16 inbox ──
  Future<EventsPage<InboxItem>> inbox({String? cursor}) async =>
      EventsPage.fromJson(await _api.get('me/notifications', query: {'box': 'app', 'cursor': cursor}), InboxItem.fromJson);
  Future<void> markRead(List<String> ids) => _api.post('me/notifications/read?box=app', body: {'ids': ids});
  Future<void> markAllRead() => _api.post('me/notifications/read-all?box=app');

  // ── M20 content ──
  Future<List<EventSession>> sessions(String slug) async =>
      [for (final j in asJsonList(await _api.get('events/${_s(slug)}/sessions'))) EventSession.fromJson(j)];
  Future<List<EventSession>> schedule(String slug) async =>
      [for (final j in asJsonList(await _api.get('events/${_s(slug)}/schedule'))) EventSession.fromJson(j)];
  Future<List<Sponsor>> sponsors(String slug) async =>
      [for (final j in asJsonList(await _api.get('events/${_s(slug)}/sponsors'))) Sponsor.fromJson(j)];
  Future<List<VenueZone>> zones(String slug) async =>
      [for (final j in asJsonList(await _api.get('events/${_s(slug)}/zones'))) VenueZone.fromJson(j)];

  // ── M22 visitor engagement ──
  Future<EventsPage<ExhibitorCard>> exhibitors(String slug, {String? q, String? cursor}) async => EventsPage.fromJson(
      await _api.get('events/${_s(slug)}/exhibitors', query: {'q': q, 'cursor': cursor, 'limit': 50}), ExhibitorCard.fromJson);
  Future<StallDetail> stall(String slug, String exhibitor) async =>
      StallDetail.fromJson(asJson(await _api.get('events/${_s(slug)}/exhibitors/${_s(exhibitor)}')));
  /// A stall QR's token -> the stall (`qr/{token}`): event slug, exhibitor slug and name. 404 = invalid or expired.
  Future<({String eventSlug, String exhibitorSlug, String name})> resolveStallQr(String token) async {
    final j = asJson(await _api.get('qr/${_s(token)}'));
    final profile = asJson(j['profile']);
    return (eventSlug: strOr(j['eventId']), exhibitorSlug: strOr(j['eventExhibitorId']), name: strOr(profile['name']));
  }

  Future<EventsPage<ExhibitorCard>> bookmarks({String? cursor}) async =>
      EventsPage.fromJson(await _api.get('visitor/bookmarks', query: {'cursor': cursor}), ExhibitorCard.fromJson);
  Future<void> bookmark(String slug, String exhibitor, bool on) => on
      ? _api.put('visitor/bookmarks/${_s(slug)}/${_s(exhibitor)}')
      : _api.delete('visitor/bookmarks/${_s(slug)}/${_s(exhibitor)}');

  Future<void> createEnquiry(String slug, String exhibitor, {String? purpose, bool callback = false}) =>
      _api.post('events/${_s(slug)}/leads', body: {
        'clientRef': newClientId(),
        'eventExhibitorId': exhibitor,
        'source': 'enquiry_form',
        if (purpose != null && purpose.trim().isNotEmpty) 'purpose': purpose.trim(),
        'requestCallback': callback,
        'consentGiven': true,
      });
  Future<EventsPage<Enquiry>> myEnquiries({String? cursor}) async =>
      EventsPage.fromJson(await _api.get('visitor/enquiries', query: {'cursor': cursor}), Enquiry.visitor);
  Future<List<LeadMessage>> enquiryThread(String leadId) async =>
      [for (final m in asJsonList(asJson(await _api.get('visitor/enquiries/${_s(leadId)}'))['messages'])) LeadMessage.fromJson(m)];
  Future<void> sendEnquiryMessage(String leadId, String message) =>
      _api.post('visitor/enquiries/${_s(leadId)}/messages', body: {'clientRef': newClientId(), 'message': message.trim()});
  Future<void> requestMeeting(String slug, String exhibitor, {String? message, String? slot}) =>
      _api.post('events/${_s(slug)}/meeting-requests', body: {
        'clientRef': newClientId(),
        'exhibitorSlug': exhibitor,
        if (message != null && message.trim().isNotEmpty) 'message': message.trim(),
        if (slot != null && slot.trim().isNotEmpty) 'preferredSlot': slot.trim(),
      });
  Future<void> saveReview(String slug, String exhibitor, int rating, String? comment) =>
      _api.post('events/${_s(slug)}/reviews', body: {
        'clientRef': newClientId(),
        'exhibitorSlug': exhibitor,
        'rating': rating,
        if (comment != null && comment.trim().isNotEmpty) 'comment': comment.trim(),
      });
  Future<EventsPage<EventMember>> members(String slug, {String? q, String? cursor}) async => EventsPage.fromJson(
      await _api.get('events/${_s(slug)}/members', query: {'q': q, 'cursor': cursor, 'limit': 50}), EventMember.fromJson);

  // ── M21 exhibitor console ──
  Future<List<MyCompany>> myCompanies() async =>
      [for (final j in asJsonList(asJson(await _api.get('me/companies'))['items'])) MyCompany.fromJson(j)];
  String _co(String id) => 'exhibitor/companies/${_s(id)}';
  Future<Json> console(String companyId) async => asJson(await _api.get('${_co(companyId)}/console'));
  Future<EventsPage<Enquiry>> companyLeads(String companyId, {String? cursor}) async =>
      EventsPage.fromJson(await _api.get('${_co(companyId)}/enquiries', query: {'cursor': cursor}), Enquiry.console);
  Future<List<LeadMessage>> companyThread(String companyId, String leadId) async => [
        for (final m in asJsonList(asJson(await _api.get('${_co(companyId)}/enquiries/${_s(leadId)}'))['messages']))
          LeadMessage.fromJson(m)
      ];
  Future<void> companyReply(String companyId, String leadId, String message) => _api.post(
      '${_co(companyId)}/enquiries/${_s(leadId)}/messages', body: {'clientRef': newClientId(), 'message': message.trim()});
  Future<EventsPage<Json>> companyScans(String companyId, {String? cursor}) async =>
      EventsPage.fromJson(await _api.get('${_co(companyId)}/scans', query: {'cursor': cursor}), (j) => j);
  Future<EventsPage<Json>> companyMeetings(String companyId, {String? cursor}) async =>
      EventsPage.fromJson(await _api.get('${_co(companyId)}/meeting-requests', query: {'cursor': cursor}), (j) => j);
  Future<Json> company(String companyId) async => asJson(await _api.get(_co(companyId)));

  /// Only the changed fields; "" clears one (the server's rule).
  Future<void> saveCompany(String companyId, Map<String, Object?> changes) => _api.put(_co(companyId), body: changes);

  // ── M23 CCT ──
  Future<EventsPage<Referral>> referrals(String slug, {required bool received, String? cursor}) async => EventsPage.fromJson(
      await _api.get('events/${_s(slug)}/referrals/${received ? 'received' : 'sent'}', query: {'cursor': cursor}), Referral.fromJson);
  Future<void> markReferralsRead(String slug) => _api.post('events/${_s(slug)}/referrals/read');
  Future<void> sendReferral(String slug,
          {required String toUserId, required String name, String? company, String? phone, String? email, required String note}) =>
      _api.post('events/${_s(slug)}/referrals', body: {
        'toUserId': toUserId,
        'referredName': name.trim(),
        if (company != null && company.trim().isNotEmpty) 'referredCompany': company.trim(),
        if (phone != null && phone.trim().isNotEmpty) 'referredPhone': phone.trim(),
        if (email != null && email.trim().isNotEmpty) 'referredEmail': email.trim(),
        'note': note.trim(),
      });
}

/// One scan waiting to be sent (no signal at the gate), with the event and booth it was made at. [clientScanId] makes
/// the retry idempotent on the server.
class QueuedScan {
  const QueuedScan(this.eventId, this.boothId, this.qrData, this.clientScanId, this.scannedAt);
  factory QueuedScan.fromJson(Json j) =>
      QueuedScan(strOr(j['e']), strOr(j['b']), strOr(j['q']), strOr(j['id']), dateOf(j['at']) ?? DateTime.now());
  final String eventId;
  final String boothId;
  final String qrData;
  final String clientScanId;
  final DateTime scannedAt;
  Json toJson() => {'e': eventId, 'b': boothId, 'q': qrData, 'id': clientScanId, 'at': scannedAt.toUtc().toIso8601String()};
}

/// The offline scan queue, kept in secure storage (QR texts are passes, not for plain files).
class GateScanQueue {
  GateScanQueue([EventsService? service]) : _service = service ?? EventsService();

  final EventsService _service;
  static const _key = 'events_scan_queue_v2'; // v1 held booth-login scans (no event / booth)
  static const _storage = FlutterSecureStorage();

  Future<List<QueuedScan>> load() async {
    try {
      final raw = await _storage.read(key: _key);
      return raw == null ? [] : [for (final j in asJsonList(jsonDecode(raw))) QueuedScan.fromJson(j)];
    } catch (_) {
      return [];
    }
  }

  Future<void> _save(List<QueuedScan> q) => _storage.write(key: _key, value: jsonEncode([for (final s in q) s.toJson()]));

  Future<void> add(QueuedScan s) async => _save([...await load(), s]);

  /// Sends the queue in order; stops at the first network failure and keeps the rest. Returns the answers.
  Future<List<GateScanResult>> flush() async {
    final queue = await load();
    final done = <GateScanResult>[];
    var sent = 0;
    for (final s in queue) {
      try {
        done.add(await _service.scan(s.eventId, s.boothId, s.qrData, s.clientScanId));
        sent++;
      } on NetworkException {
        break;
      } on TimeoutException {
        break;
      } on ApiException catch (e) {
        if (e is EventsApiException && e.isUnavailable) break;
        sent++; // the server answered (a refusal); the scan is settled
      }
    }
    await _save(queue.sublist(sent));
    return done;
  }
}
