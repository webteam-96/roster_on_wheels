import '../routing/route_names.dart';

/// Kaizen Events app routes ("deep links") as Events puts them in an inbox row and in a push's `data.deepLink`
/// (Kaizen.Domain/Notifications/PushRules.cs, EngagementNotifier, CctNotifier), and the stall QR codes Events prints.
/// The ROW app opens its own events_hub screen for each; anything it does not know opens the event inbox.
enum EventsLinkKind {
  inbox,
  registrations,
  badges,
  enquiries,
  enquiry,
  cctReferral,
  exhibitorLeads,
  exhibitorLead,
  exhibitorMeetings,
  exhibitorReviews,
  event,
  eventRegister,
  stallQr,
}

class EventsLink {
  const EventsLink(this.kind, {this.id, this.eventSlug});

  static const inbox = EventsLink(EventsLinkKind.inbox);

  final EventsLinkKind kind;

  /// The lead, referral or badge id, or the stall QR token.
  final String? id;
  final String? eventSlug;

  @override
  bool operator ==(Object other) =>
      other is EventsLink && other.kind == kind && other.id == id && other.eventSlug == eventSlug;

  @override
  int get hashCode => Object.hash(kind, id, eventSlug);

  @override
  String toString() => 'EventsLink($kind, $id, $eventSlug)';
}

final _guid = RegExp(r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$');
final _slug = RegExp(r'^[a-z0-9]+(?:-[a-z0-9]+)*$');

bool isEventsSlug(String s) => s.length <= 60 && _slug.hasMatch(s) && s != 'active' && !_guid.hasMatch(s);

/// The Events push `data.type` values (Kaizen.Domain/Notifications/Push.cs InboxTypes).
const eventsPushTypes = {'announcement', 'lead', 'meeting', 'review', 'system', 'approval', 'reply', 'referral'};

/// A push sent by Events (`type` from [eventsPushTypes] and an app route in `deepLink`); ROW's own pushes have neither.
bool isEventsPush(Map<String, dynamic> data) {
  final link = data['deepLink'];
  return eventsPushTypes.contains('${data['type'] ?? ''}') && link is String && link.startsWith('/');
}

/// The ROW route for a tapped Events push: the Events hub with the link, event and inbox row as query values.
String eventsHubRouteFor(Map<String, dynamic> data) {
  final q = <String, String>{
    'link': '${data['deepLink']}',
    if (data['eventSlug'] is String && (data['eventSlug'] as String).isNotEmpty) 'event': data['eventSlug'] as String,
    if (data['notificationId'] is String && (data['notificationId'] as String).isNotEmpty)
      'nid': data['notificationId'] as String,
  };
  return Uri(path: RouteNames.eventsHub, queryParameters: q).toString();
}

/// The screen for [deepLink]. [eventSlug] is the push's `data.eventSlug` (a CCT referral needs it).
EventsLink parseEventsLink(String? deepLink, {String? eventSlug}) {
  final slug = eventSlug != null && isEventsSlug(eventSlug.trim()) ? eventSlug.trim() : null;
  final path = deepLink?.trim() ?? '';
  if (!path.startsWith('/') || path.startsWith('//') || path.contains('?') || path.contains('#')) return EventsLink.inbox;
  final qr = StallQr.tokenOfPath(path);
  if (qr != null) return EventsLink(EventsLinkKind.stallQr, id: qr);
  final p = path.substring(1).split('/');
  bool guid(int i) => p.length > i && _guid.hasMatch(p[i]);
  switch (p.first) {
    case 'registrations' when p.length == 1:
      return const EventsLink(EventsLinkKind.registrations);
    case 'badges' when p.length == 1 || (p.length == 2 && guid(1)):
      return EventsLink(EventsLinkKind.badges, id: p.length == 2 ? p[1] : null);
    case 'enquiries' when p.length == 1:
      return const EventsLink(EventsLinkKind.enquiries);
    case 'enquiries' when p.length == 2 && guid(1):
      return EventsLink(EventsLinkKind.enquiry, id: p[1]);
    case 'cct' when p.length == 3 && p[1] == 'referrals' && guid(2) && slug != null:
      return EventsLink(EventsLinkKind.cctReferral, id: p[2], eventSlug: slug);
    case 'exhibitor' when p.length == 2 && p[1] == 'meetings':
      return const EventsLink(EventsLinkKind.exhibitorMeetings);
    case 'exhibitor' when p.length == 2 && p[1] == 'reviews':
      return const EventsLink(EventsLinkKind.exhibitorReviews);
    case 'exhibitor' when p.length == 2 && p[1] == 'participations':
      return const EventsLink(EventsLinkKind.exhibitorLeads);
    case 'exhibitor' when p.length == 3 && p[1] == 'enquiries' && guid(2):
      return EventsLink(EventsLinkKind.exhibitorLead, id: p[2]);
    case 'event' when p.length == 2 && isEventsSlug(p[1]):
      return EventsLink(EventsLinkKind.event, eventSlug: p[1]);
    case 'event' when p.length == 3 && isEventsSlug(p[1]) && p[2] == 'register':
      return EventsLink(EventsLinkKind.eventRegister, eventSlug: p[1]);
  }
  return EventsLink.inbox;
}

/// Stall QR codes as the Events app reads them: the bare 12-character token, or a link whose path is
/// `/api/v1/qr/<token>` or `/api/api/v1/qr/<token>` (Events' printed cards), or ROW's bridge `/api/events/qr/<token>`.
abstract final class StallQr {
  static const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  static const length = 12;

  static bool isWellFormed(String token) => token.length == length && token.split('').every(alphabet.contains);

  /// The token in a scanned [raw] text, or null when it is not a stall QR code.
  static String? tokenOf(String raw) {
    final s = raw.trim();
    if (isWellFormed(s)) return s;
    final uri = Uri.tryParse(s);
    if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http') || uri.host.isEmpty) return null;
    return tokenOfPath(uri.path);
  }

  static String? tokenOfPath(String path) {
    final parts = path.split('/');
    if (parts.isEmpty || parts.first.isNotEmpty) return null;
    final p = parts.sublist(1);
    final ok = (p.length == 4 && p[0] == 'api' && p[1] == 'v1' && p[2] == 'qr') ||
        (p.length == 5 && p[0] == 'api' && p[1] == 'api' && p[2] == 'v1' && p[3] == 'qr') ||
        (p.length == 4 && p[0] == 'api' && p[1] == 'events' && p[2] == 'qr');
    if (!ok) return null;
    return isWellFormed(p.last) ? p.last : null;
  }
}
