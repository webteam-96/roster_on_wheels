// Kaizen Events models (shapes of the Events API DTOs, camelCase, read through ROW's /api/events bridge).
// Readers are tolerant: Events leaves nulls out, so a missing key is null, never a crash.

typedef Json = Map<String, dynamic>;

Json asJson(Object? v) => v is Map ? v.cast<String, dynamic>() : const {};
List<Json> asJsonList(Object? v) => v is List ? [for (final e in v) asJson(e)] : const [];
String? str(Object? v) => v is String ? v : (v == null ? null : '$v');
String strOr(Object? v, [String fallback = '']) => str(v) ?? fallback;
String? nonEmpty(Object? v) {
  final s = str(v)?.trim();
  return s == null || s.isEmpty ? null : s;
}

int? intOf(Object? v) => v is int ? v : (v is num ? v.toInt() : (v is String ? int.tryParse(v) : null));
num? numOf(Object? v) => v is num ? v : (v is String ? num.tryParse(v) : null);
bool boolOf(Object? v) => v is bool && v;
List<String> strList(Object? v) => v is List ? [for (final e in v) '$e'] : const [];
DateTime? dateOf(Object? v) => v is String ? DateTime.tryParse(v)?.toLocal() : null;

/// A cursor page (`{ items, nextCursor }`).
class EventsPage<T> {
  const EventsPage(this.items, this.nextCursor);
  factory EventsPage.fromJson(Object? data, T Function(Json) item) {
    final j = asJson(data);
    return EventsPage([for (final i in asJsonList(j['items'])) item(i)], nonEmpty(j['nextCursor']));
  }
  final List<T> items;
  final String? nextCursor;
}

/// `AppEventCardDto` (me/events/joined, me/events/discover). `eventId` is the slug.
class EventCard {
  const EventCard({required this.slug, required this.name, this.venue, this.city, this.startDate, this.endDate,
      this.bannerUrl, this.logoUrl, this.joined = false, this.selfJoined = false, this.features = const []});
  factory EventCard.fromJson(Json j) => EventCard(
        slug: strOr(j['eventId']),
        name: strOr(j['name']),
        venue: nonEmpty(j['venue']),
        city: nonEmpty(j['city']),
        startDate: dateOf(j['startDate']),
        endDate: dateOf(j['endDate']),
        bannerUrl: nonEmpty(j['bannerUrl']),
        logoUrl: nonEmpty(j['logoUrl']),
        joined: boolOf(j['joined']),
        selfJoined: boolOf(j['selfJoined']),
        features: strList(j['features']),
      );
  final String slug;
  final String name;
  final String? venue;
  final String? city;
  final DateTime? startDate;
  final DateTime? endDate;
  final String? bannerUrl;
  final String? logoUrl;
  final bool joined;
  final bool selfJoined;
  final List<String> features;
}

/// `AppEventDetailDto` (events/{slug}).
class EventDetail {
  const EventDetail({required this.slug, required this.name, this.tagline, this.venue, this.city, this.startDate,
      this.endDate, this.bannerUrl, this.description, this.highlights, this.chiefGuest, this.organizerName,
      this.contactEmail, this.contactPhone, this.website, this.floorPlanUrl, this.features = const []});
  factory EventDetail.fromJson(Json j) => EventDetail(
        slug: strOr(j['eventId']),
        name: strOr(j['name']),
        tagline: nonEmpty(j['tagline']),
        venue: nonEmpty(j['venue']),
        city: nonEmpty(j['city']),
        startDate: dateOf(j['startDate']),
        endDate: dateOf(j['endDate']),
        bannerUrl: nonEmpty(j['bannerUrl']),
        description: nonEmpty(j['description']),
        highlights: nonEmpty(j['highlights']),
        chiefGuest: nonEmpty(j['chiefGuest']),
        organizerName: nonEmpty(j['organizerName']),
        contactEmail: nonEmpty(j['contactEmail']),
        contactPhone: nonEmpty(j['contactPhone']),
        website: nonEmpty(j['website']),
        floorPlanUrl: nonEmpty(j['floorPlanUrl']),
        features: strList(j['features']),
      );
  final String slug;
  final String name;
  final String? tagline;
  final String? venue;
  final String? city;
  final DateTime? startDate;
  final DateTime? endDate;
  final String? bannerUrl;
  final String? description;
  final String? highlights;
  final String? chiefGuest;
  final String? organizerName;
  final String? contactEmail;
  final String? contactPhone;
  final String? website;
  final String? floorPlanUrl;
  final List<String> features;
}

// ── M09 registration form ────────────────────────────────────────────────

class FormOption {
  const FormOption(this.label, this.value);
  factory FormOption.fromJson(Json j) => FormOption(strOr(j['label']), strOr(j['value']));
  final String label;
  final String value;
}

/// `PublicFieldDto`. Rules are not sent: the server evaluates them (form/evaluate).
class FormFieldDef {
  const FormFieldDef({required this.id, required this.type, this.label, this.helpText, this.placeholder,
      this.required = false, this.visibility, this.options = const [], this.minLength, this.maxLength,
      this.minSelections, this.maxSelections, this.minValue, this.maxValue, this.maxRating, this.content,
      this.accept = const [], this.maxSizeMb});
  factory FormFieldDef.fromJson(Json j) => FormFieldDef(
        id: strOr(j['id']),
        type: strOr(j['type']),
        label: nonEmpty(j['label']),
        helpText: nonEmpty(j['helpText']),
        placeholder: nonEmpty(j['placeholder']),
        required: boolOf(j['required']),
        visibility: str(j['visibility']),
        options: [for (final o in asJsonList(j['options'])) FormOption.fromJson(o)],
        minLength: intOf(j['minLength']),
        maxLength: intOf(j['maxLength']),
        minSelections: intOf(j['minSelections']),
        maxSelections: intOf(j['maxSelections']),
        minValue: numOf(j['minValue']),
        maxValue: numOf(j['maxValue']),
        maxRating: intOf(j['maxRating']),
        content: nonEmpty(j['content']),
        accept: strList(j['accept']),
        maxSizeMb: intOf(j['maxSizeMb']),
      );

  static const displayOnlyTypes = {'section_header', 'rich_text', 'price'};

  final String id;
  final String type;
  final String? label;
  final String? helpText;
  final String? placeholder;
  final bool required;
  final String? visibility;
  final List<FormOption> options;
  final int? minLength;
  final int? maxLength;
  final int? minSelections;
  final int? maxSelections;
  final num? minValue;
  final num? maxValue;
  final int? maxRating;
  final String? content;

  /// file_upload: allowed extensions (".pdf" or "pdf"; empty = the server's default list) and the size limit.
  final List<String> accept;
  final int? maxSizeMb;

  bool get isDisplayOnly => displayOnlyTypes.contains(type);
  bool get disabled => visibility == 'disabled';
  String get displayLabel => label ?? id;
}

class FormPageDef {
  const FormPageDef(this.number, this.fieldIds, this.title);
  factory FormPageDef.fromJson(Json j) => FormPageDef(intOf(j['number']) ?? 1, strList(j['fieldIds']), nonEmpty(j['title']));
  final int number;
  final List<String> fieldIds;
  final String? title;
}

class EventForm {
  EventForm({required this.version, required this.basePrice, required this.chargesMoney, this.fields = const [],
      this.pages = const []})
      : _byId = {for (final f in fields) f.id: f};
  factory EventForm.fromJson(Json j) => EventForm(
        version: intOf(j['version']) ?? 0,
        basePrice: numOf(j['basePrice']) ?? 0,
        chargesMoney: boolOf(j['chargesMoney']),
        fields: [for (final f in asJsonList(j['fields'])) FormFieldDef.fromJson(f)],
        pages: [for (final p in asJsonList(j['pages'])) FormPageDef.fromJson(p)],
      );
  final int version;
  final num basePrice;
  final bool chargesMoney;
  final List<FormFieldDef> fields;
  final List<FormPageDef> pages;
  final Map<String, FormFieldDef> _byId;

  FormFieldDef? field(String id) => _byId[id];
  FormPageDef? page(int number) {
    for (final p in pages) {
      if (p.number == number) return p;
    }
    return null;
  }
}

/// `PublicEventDto` (public/events/{slug}).
class PublicEventInfo {
  const PublicEventInfo({required this.slug, required this.name, required this.registrationOpen, this.closedMessage, this.form});
  factory PublicEventInfo.fromJson(Json j) {
    final reg = asJson(j['registration']);
    return PublicEventInfo(
      slug: strOr(j['slug']),
      name: strOr(j['name']),
      registrationOpen: boolOf(reg['open']),
      closedMessage: nonEmpty(reg['message']),
      form: j['form'] is Map ? EventForm.fromJson(asJson(j['form'])) : null,
    );
  }
  final String slug;
  final String name;
  final bool registrationOpen;
  final String? closedMessage;
  final EventForm? form;
}

class PricePreview {
  const PricePreview({this.subtotal = 0, this.discount = 0, this.total = 0, this.currency = '', this.couponError});
  factory PricePreview.fromJson(Json j) => PricePreview(
        subtotal: numOf(j['subtotal']) ?? 0,
        discount: numOf(j['discount']) ?? 0,
        total: numOf(j['total']) ?? 0,
        currency: strOr(j['currency']),
        couponError: nonEmpty(j['couponError']),
      );
  final num subtotal;
  final num discount;
  final num total;
  final String currency;
  final String? couponError;
}

/// `POST public/events/{slug}/form/evaluate`: hidden fields, page path, price, field errors.
class FormEvaluation {
  const FormEvaluation({required this.formVersion, required this.hiddenFieldIds, required this.pagePath,
      required this.price, this.fieldErrors = const {}});
  factory FormEvaluation.fromJson(Json j) {
    final path = [for (final n in (j['pagePath'] is List ? j['pagePath'] as List : const [])) intOf(n)].whereType<int>().toList();
    return FormEvaluation(
      formVersion: intOf(j['formVersion']) ?? 0,
      hiddenFieldIds: strList(j['hiddenFieldIds']).toSet(),
      pagePath: path.isEmpty ? const [1] : path,
      price: PricePreview.fromJson(asJson(j['price'])),
      fieldErrors: {for (final e in asJson(j['fieldErrors']).entries) e.key: '${e.value}'},
    );
  }
  final int formVersion;
  final Set<String> hiddenFieldIds;
  final List<int> pagePath;
  final PricePreview price;
  final Map<String, String> fieldErrors;
}

/// `RegistrationReceiptDto`: the answer to a submit.
class SubmitReceipt {
  const SubmitReceipt({required this.reference, required this.status, this.total = 0, this.currency = '', this.registrationId});
  factory SubmitReceipt.fromJson(Json j) => SubmitReceipt(
        reference: strOr(j['reference']),
        status: strOr(j['status']),
        total: numOf(j['total']) ?? 0,
        currency: strOr(j['currency']),
        registrationId: nonEmpty(j['registrationId']),
      );
  final String reference;
  final String status;
  final num total;
  final String currency;
  final String? registrationId;
  bool get isPendingPayment => status == 'pending_payment';
}

/// me/registrations item.
class MyRegistration {
  const MyRegistration({required this.id, required this.reference, required this.eventSlug, required this.eventName,
      required this.status, this.total = 0, this.currency = '', this.createdAt});
  factory MyRegistration.fromJson(Json j) => MyRegistration(
        id: strOr(j['registrationId']),
        reference: strOr(j['reference']),
        eventSlug: strOr(j['eventSlug']),
        eventName: strOr(j['eventName']),
        status: strOr(j['status']),
        total: numOf(j['total']) ?? 0,
        currency: strOr(j['currency']),
        createdAt: dateOf(j['createdAt']),
      );
  final String id;
  final String reference;
  final String eventSlug;
  final String eventName;
  final String status;
  final num total;
  final String currency;
  final DateTime? createdAt;
}

class ReceiptPayment {
  const ReceiptPayment({required this.status, this.id = '', this.amount = 0, this.method, this.paidAt});
  factory ReceiptPayment.fromJson(Json j) => ReceiptPayment(
        id: strOr(j['paymentId']),
        status: strOr(j['status']),
        amount: (numOf(j['amountPaise']) ?? 0) / 100,
        method: nonEmpty(j['method']),
        paidAt: dateOf(j['paidAt']),
      );
  final String id;
  final String status;
  final num amount;
  final String? method;
  final DateTime? paidAt;

  /// An invoice exists only for a paid payment with an id (Events `PaymentStatuses.Paid`).
  bool get hasInvoice => id.isNotEmpty && status == 'paid';
}

/// me/registrations/{id}: the owner's receipt.
class RegistrationReceipt {
  const RegistrationReceipt({required this.registration, this.name, this.confirmedAt, this.payments = const [], this.invoiceUrl});
  factory RegistrationReceipt.fromJson(Json j) => RegistrationReceipt(
        registration: MyRegistration.fromJson(j),
        name: nonEmpty(j['name']),
        confirmedAt: dateOf(j['confirmedAt']),
        payments: [for (final p in asJsonList(j['payments'])) ReceiptPayment.fromJson(p)],
        invoiceUrl: nonEmpty(j['invoiceUrl']),
      );
  final MyRegistration registration;
  final String? name;
  final DateTime? confirmedAt;
  final List<ReceiptPayment> payments;
  final String? invoiceUrl;
}

// ── M17 badge ────────────────────────────────────────────────────────────

class MyBadge {
  const MyBadge({required this.badgeId, required this.eventSlug, required this.eventName, required this.code,
      required this.qrText, required this.status, this.holderName, this.venue, this.eventStartsOn,
      this.categoryNames = const [], this.checkedInAt, this.raw = const {}});
  factory MyBadge.fromJson(Json j) => MyBadge(
        badgeId: strOr(j['badgeId']),
        eventSlug: strOr(j['eventSlug']),
        eventName: strOr(j['eventName']),
        code: strOr(j['code']),
        qrText: strOr(j['qrText']),
        status: strOr(j['status']),
        holderName: nonEmpty(j['holderName']),
        venue: nonEmpty(j['venue']),
        eventStartsOn: dateOf(j['eventStartsOn']),
        categoryNames: strList(j['categoryNames']),
        checkedInAt: dateOf(j['checkedInAt']),
        raw: j,
      );
  final String badgeId;
  final String eventSlug;
  final String eventName;
  final String code;
  final String qrText;
  final String status;
  final String? holderName;
  final String? venue;
  final DateTime? eventStartsOn;
  final List<String> categoryNames;
  final DateTime? checkedInAt;

  /// The JSON it came from, kept so the offline cache stores exactly what the server sent.
  final Json raw;

  bool get isActive => status == 'active';
}

// ── M18 gate ─────────────────────────────────────────────────────────────

/// `ScanResultDto`. Status: success, invalid, unauthorized, limit_exceeded, unregistered, voided.
class GateScanResult {
  const GateScanResult({required this.success, required this.status, required this.message, this.name, this.code,
      this.categoryName, this.scanNumber, this.limit, this.remaining, this.lastScannedAt, this.lastBoothName});
  factory GateScanResult.fromJson(Json j) {
    final badge = asJson(j['badge']);
    final scan = asJson(j['scan']);
    final prev = asJson(j['previous']);
    return GateScanResult(
      success: boolOf(j['success']),
      status: strOr(j['status']),
      message: strOr(j['message']),
      name: nonEmpty(badge['name']),
      code: nonEmpty(badge['code']),
      categoryName: nonEmpty(badge['categoryName']),
      scanNumber: intOf(scan['scanNumber']),
      limit: intOf(scan['limit']) ?? intOf(prev['limit']),
      remaining: intOf(scan['remaining']),
      lastScannedAt: dateOf(prev['lastScannedAt']),
      lastBoothName: nonEmpty(prev['lastBoothName']),
    );
  }
  final bool success;
  final String status;
  final String message;
  final String? name;
  final String? code;
  final String? categoryName;
  final int? scanNumber;
  final int? limit;
  final int? remaining;
  final DateTime? lastScannedAt;
  final String? lastBoothName;

  /// allowed / limit / blocked: the three result screens.
  String get outcome => success ? 'allowed' : (status == 'limit_exceeded' ? 'limit' : 'blocked');
}

/// `GateBoothInfoDto` (events/{eventId}/gate/user-booths): an active, non-vendor booth a scanner can pick.
class GateBooth {
  const GateBooth(this.id, this.name, this.type);
  factory GateBooth.fromJson(Json j) => GateBooth(strOr(j['id']), strOr(j['name']), strOr(j['type']));
  final String id;
  final String name;
  final String type;
}

/// `GET me`: memberships decide scanner mode and the exhibitor area.
class EventsMembership {
  const EventsMembership(this.scopeType, this.scopeId, this.role);
  factory EventsMembership.fromJson(Json j) => EventsMembership(strOr(j['scopeType']), strOr(j['scopeId']), strOr(j['role']));
  final String scopeType;
  final String scopeId;
  final String role;
}

// ── M16 inbox ────────────────────────────────────────────────────────────

class InboxItem {
  const InboxItem(
      {required this.id, required this.title, this.body, this.type, this.read = false, this.createdAt, this.deepLink});
  factory InboxItem.fromJson(Json j) => InboxItem(
        id: strOr(j['id']),
        title: strOr(j['title']),
        body: nonEmpty(j['body']),
        type: nonEmpty(j['type']),
        read: boolOf(j['read']),
        createdAt: dateOf(j['createdAt']),
        deepLink: nonEmpty(j['deepLink']),
      );
  final String id;
  final String title;
  final String? body;
  final String? type;

  /// The Events app route the item is about ("/enquiries/<id>"), or null.
  final String? deepLink;
  final bool read;
  final DateTime? createdAt;
  InboxItem markRead() =>
      InboxItem(id: id, title: title, body: body, type: type, read: true, createdAt: createdAt, deepLink: deepLink);
}

// ── M20 content ──────────────────────────────────────────────────────────

class EventSession {
  const EventSession({required this.id, required this.title, this.description, this.speakerName, this.speakerTitle,
      this.speakerPhotoUrl, this.startAt, this.endAt, this.zone});
  factory EventSession.fromJson(Json j) => EventSession(
        id: strOr(j['id']),
        title: strOr(j['title']),
        description: nonEmpty(j['description']),
        speakerName: nonEmpty(j['speakerName']),
        speakerTitle: nonEmpty(j['speakerTitle']),
        speakerPhotoUrl: nonEmpty(j['speakerPhotoUrl']),
        startAt: dateOf(j['startAt']),
        endAt: dateOf(j['endAt']),
        zone: nonEmpty(j['zone']),
      );
  final String id;
  final String title;
  final String? description;
  final String? speakerName;
  final String? speakerTitle;
  final String? speakerPhotoUrl;
  final DateTime? startAt;
  final DateTime? endAt;
  final String? zone;
}

class Sponsor {
  const Sponsor({required this.id, required this.name, this.tier, this.logoUrl, this.description, this.website});
  factory Sponsor.fromJson(Json j) => Sponsor(
        id: strOr(j['id']),
        name: strOr(j['name']),
        tier: nonEmpty(j['tier']),
        logoUrl: nonEmpty(j['logoUrl']),
        description: nonEmpty(j['description']),
        website: nonEmpty(j['website']),
      );
  final String id;
  final String name;
  final String? tier;
  final String? logoUrl;
  final String? description;
  final String? website;
}

class VenueZone {
  const VenueZone({required this.id, required this.name, this.code, this.hall, this.stallCount});
  factory VenueZone.fromJson(Json j) => VenueZone(
        id: strOr(j['id']),
        name: strOr(j['name']),
        code: nonEmpty(j['code']),
        hall: nonEmpty(j['hall']),
        stallCount: intOf(j['stallCount']),
      );
  final String id;
  final String name;
  final String? code;
  final String? hall;
  final int? stallCount;
}

// ── M21-M23 engagement ───────────────────────────────────────────────────

/// Exhibitor card (events/{slug}/exhibitors, visitor/bookmarks).
class ExhibitorCard {
  const ExhibitorCard({required this.slug, required this.name, this.eventSlug, this.eventName, this.zone, this.stall,
      this.rating, this.reviews, this.logoUrl});
  factory ExhibitorCard.fromJson(Json j) => ExhibitorCard(
        slug: strOr(j['id']),
        name: strOr(j['name']),
        eventSlug: nonEmpty(j['eventSlug']),
        eventName: nonEmpty(j['eventName']),
        zone: nonEmpty(j['zone']),
        stall: nonEmpty(j['stall']),
        rating: numOf(j['rating']),
        reviews: intOf(j['reviews']),
        logoUrl: nonEmpty(j['logoUrl']),
      );
  final String slug;
  final String name;
  final String? eventSlug;
  final String? eventName;
  final String? zone;
  final String? stall;
  final num? rating;
  final int? reviews;
  final String? logoUrl;
}

class StallDetail {
  const StallDetail({required this.slug, required this.name, this.blurb, this.zone, this.stall, this.rating,
      this.reviews, this.logoUrl, this.tags = const [], this.products = const [], this.reviewsList = const [],
      this.myLeadId, this.bookmarked = false});
  factory StallDetail.fromJson(Json j) => StallDetail(
        slug: strOr(j['id']),
        name: strOr(j['name']),
        blurb: nonEmpty(j['blurb']),
        zone: nonEmpty(j['zone']),
        stall: nonEmpty(j['stall']),
        rating: numOf(j['rating']),
        reviews: intOf(j['reviews']),
        logoUrl: nonEmpty(j['logoUrl']),
        tags: strList(j['tags']),
        products: [for (final p in asJsonList(j['products'])) strOr(p['name'])],
        reviewsList: [
          for (final r in asJsonList(j['reviewsList']))
            (author: strOr(r['author']), rating: intOf(r['rating']) ?? 0, comment: nonEmpty(r['comment']))
        ],
        myLeadId: nonEmpty(j['myLeadId']),
        bookmarked: boolOf(j['bookmarked']),
      );
  final String slug;
  final String name;
  final String? blurb;
  final String? zone;
  final String? stall;
  final num? rating;
  final int? reviews;
  final String? logoUrl;
  final List<String> tags;
  final List<String> products;
  final List<({String author, int rating, String? comment})> reviewsList;
  final String? myLeadId;
  final bool bookmarked;
}

class LeadMessage {
  const LeadMessage({required this.senderRole, required this.message, this.createdAt});
  factory LeadMessage.fromJson(Json j) =>
      LeadMessage(senderRole: strOr(j['senderRole']), message: strOr(j['message']), createdAt: dateOf(j['createdAt']));
  final String senderRole;
  final String message;
  final DateTime? createdAt;
}

/// visitor/enquiries item and the console's lead (both reduced to what the list shows).
class Enquiry {
  const Enquiry({required this.id, required this.title, this.subtitle, this.purpose, this.createdAt, this.replied = false});
  factory Enquiry.visitor(Json j) => Enquiry(
        id: strOr(j['leadId']),
        title: strOr(j['exhibitorName']),
        subtitle: nonEmpty(j['eventName']),
        purpose: nonEmpty(j['purpose']),
        createdAt: dateOf(j['createdAt']),
        replied: j['repliedAt'] != null,
      );
  factory Enquiry.console(Json j) => Enquiry(
        id: strOr(j['id']),
        title: strOr(j['visitorName']),
        subtitle: nonEmpty(j['visitorCompany']) ?? nonEmpty(j['event']),
        purpose: nonEmpty(j['purpose']),
        createdAt: dateOf(j['createdAt']),
        replied: j['repliedAt'] != null,
      );
  final String id;
  final String title;
  final String? subtitle;
  final String? purpose;
  final DateTime? createdAt;
  final bool replied;
}

/// me/companies: the exhibitor companies I am staff of.
class MyCompany {
  const MyCompany(this.id, this.name, this.logoUrl);
  factory MyCompany.fromJson(Json j) => MyCompany(strOr(j['id']), strOr(j['name']), nonEmpty(j['logoUrl']));
  final String id;
  final String name;
  final String? logoUrl;
}

/// Event member card (events/{slug}/members), used to pick CCT recipients.
class EventMember {
  const EventMember(this.userId, this.name, this.company);
  factory EventMember.fromJson(Json j) => EventMember(strOr(j['userId']), strOr(j['name']), nonEmpty(j['company']));
  final String userId;
  final String name;
  final String? company;
}

class Referral {
  const Referral({required this.id, required this.referredName, this.referredCompany, this.referredPhone,
      this.referredEmail, this.note, this.fromName, this.toName, this.createdAt, this.unread = false});
  factory Referral.fromJson(Json j) => Referral(
        id: strOr(j['id']),
        referredName: strOr(j['referredName']),
        referredCompany: nonEmpty(j['referredCompany']),
        referredPhone: nonEmpty(j['referredPhone']),
        referredEmail: nonEmpty(j['referredEmail']),
        note: nonEmpty(j['note']),
        fromName: nonEmpty(j['fromName']),
        toName: nonEmpty(j['toName']),
        createdAt: dateOf(j['createdAt']),
        unread: boolOf(j['unread']),
      );
  final String id;
  final String referredName;
  final String? referredCompany;
  final String? referredPhone;
  final String? referredEmail;
  final String? note;
  final String? fromName;
  final String? toName;
  final DateTime? createdAt;
  final bool unread;
}

// ── M19 wallet (behind kEventsWalletEnabled) ─────────────────────────────

/// `GET me/wallets` item. Amounts come in paise and are kept as whole currency units here. With the event's app
/// access off the wallet has no figures ([appAccess] false).
class EventsWallet {
  const EventsWallet({required this.id, this.eventName = '', this.groupName, this.appAccess = false, this.balance,
      this.toppedUp, this.spent, this.currency = 'INR', this.status = '', this.canTopUp = false});
  factory EventsWallet.fromJson(Json j) => EventsWallet(
        id: strOr(j['walletId']),
        eventName: strOr(j['eventName']),
        groupName: nonEmpty(j['groupName']),
        appAccess: boolOf(j['appAccess']),
        balance: _paise(j['balancePaise']),
        toppedUp: _paise(j['toppedUpPaise']),
        spent: _paise(j['spentPaise']),
        currency: strOr(j['currency'], 'INR'),
        status: strOr(j['status']),
        canTopUp: boolOf(j['canTopUp']),
      );
  static List<EventsWallet> listOf(Object? data) =>
      [for (final i in asJsonList(asJson(data)['items'])) EventsWallet.fromJson(i)]..removeWhere((w) => w.id.isEmpty);
  final String id;
  final String eventName;
  final String? groupName;
  final bool appAccess;
  final num? balance;
  final num? toppedUp;
  final num? spent;
  final String currency;
  final String status;
  final bool canTopUp;
}

num? _paise(Object? v) {
  final n = numOf(v);
  return n == null ? null : n / 100;
}

/// One wallet history row (`WalletTransactionDto`); also the wallet receipt (`WalletReceiptDto`), which adds the
/// balance before, the holder and the fee lines.
class WalletTxn {
  const WalletTxn({required this.id, this.number = 0, this.type = '', this.credit = false, this.amount = 0,
      this.balanceBefore, this.balanceAfter = 0, this.eventName, this.boothName, this.items, this.at, this.holder,
      this.fee, this.feeTax, this.charged});
  factory WalletTxn.fromJson(Json j) {
    final fee = asJson(j['fee']);
    return WalletTxn(
      id: strOr(j['id']),
      number: intOf(j['number']) ?? 0,
      type: strOr(j['type']),
      credit: j['direction'] == 'credit',
      amount: _paise(j['amountPaise']) ?? 0,
      balanceBefore: _paise(j['balanceBeforePaise']),
      balanceAfter: _paise(j['balanceAfterPaise']) ?? 0,
      eventName: nonEmpty(j['eventName']),
      boothName: nonEmpty(j['boothName']),
      items: nonEmpty(j['itemsDescription']),
      at: dateOf(j['at']),
      holder: nonEmpty(j['holderFirstName']),
      fee: _paise(fee['feePaise']),
      feeTax: _paise(fee['gstPaise']),
      charged: _paise(fee['chargedPaise']),
    );
  }
  static List<WalletTxn> pageOf(Object? data) =>
      [for (final i in asJsonList(asJson(data)['items'])) WalletTxn.fromJson(i)]..removeWhere((t) => t.id.isEmpty);
  final String id;
  final int number;
  final String type;
  final bool credit;
  final num amount;
  final num? balanceBefore;
  final num balanceAfter;
  final String? eventName;
  final String? boothName;
  final String? items;
  final DateTime? at;
  final String? holder;
  final num? fee;
  final num? feeTax;
  final num? charged;

  /// `top_up` -> "Top up"; unknown types are shown as sent, made readable.
  String get typeLabel => switch (type) {
        'top_up' => 'Top up',
        'purchase' => 'Purchase',
        'adjustment' => 'Adjustment',
        '' => 'Transaction',
        _ => type.replaceAll('_', ' '),
      };
}
