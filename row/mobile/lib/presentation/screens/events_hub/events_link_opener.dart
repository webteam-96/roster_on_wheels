import 'package:flutter/material.dart';

import 'package:rotary_flutter_app/core/services/events_links.dart';
import 'package:rotary_flutter_app/core/services/events_service.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/badge_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/cct_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/engagement_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/event_detail_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/events_widgets.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/exhibitor_console_screens.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/inbox_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registration_form_screen.dart';
import 'package:rotary_flutter_app/presentation/screens/events_hub/registrations_screens.dart';

/// Opens the events_hub screen for an Events deep link (push tap, inbox row, stall QR).
Future<void> openEventsLink(BuildContext context, EventsLink link, {EventsService? service}) async {
  final s = service ?? EventsService();
  final nav = Navigator.of(context);
  Future<void> open(Widget w) => nav.push(MaterialPageRoute(builder: (_) => w));

  switch (link.kind) {
    case EventsLinkKind.inbox:
      return open(const EventsInboxScreen());
    case EventsLinkKind.registrations:
      return open(const MyRegistrationsScreen());
    case EventsLinkKind.badges:
      return open(const MyBadgesScreen());
    case EventsLinkKind.enquiries:
      return open(const MyEnquiriesScreen());
    case EventsLinkKind.enquiry:
      final id = link.id!;
      return open(ChatThreadScreen(
        title: 'Enquiry',
        mySide: 'visitor',
        load: () => s.enquiryThread(id),
        send: (m) => s.sendEnquiryMessage(id, m),
      ));
    case EventsLinkKind.cctReferral:
      return open(CctScreen(slug: link.eventSlug!));
    case EventsLinkKind.event:
      return open(EventDetailScreen(slug: link.eventSlug!, title: 'Event'));
    case EventsLinkKind.eventRegister:
      return open(RegistrationFormScreen(slug: link.eventSlug!, eventName: 'Registration'));
    case EventsLinkKind.stallQr:
      return openStallQr(context, link.id!, service: s);
    case EventsLinkKind.exhibitorLeads:
    case EventsLinkKind.exhibitorLead:
    case EventsLinkKind.exhibitorMeetings:
    case EventsLinkKind.exhibitorReviews:
      try {
        final companies = await s.myCompanies();
        // The link does not say which company; with several, the person picks one under My area.
        if (companies.length != 1) return await open(const EventsInboxScreen());
        final c = companies.single;
        final tab = link.kind == EventsLinkKind.exhibitorMeetings ? 2 : 0;
        if (!context.mounted) return;
        // Not awaited: the thread goes on top of the console, so Back returns to the leads list.
        final console = open(ExhibitorConsoleScreen(company: c, initialTab: tab));
        if (link.kind != EventsLinkKind.exhibitorLead) return await console;
        final id = link.id!;
        return await open(ChatThreadScreen(
          title: 'Enquiry',
          mySide: 'exhibitor',
          load: () => s.companyThread(c.id, id),
          send: (m) => s.companyReply(c.id, id, m),
        ));
      } catch (e) {
        if (context.mounted) showEventsSnack(context, eventsErrorMessage(e));
      }
  }
}

/// Resolves a stall QR token through `qr/{token}` and opens the stall page; an invalid, expired, not-yet-open or
/// ended code shows the server's words.
Future<void> openStallQr(BuildContext context, String token, {EventsService? service}) async {
  try {
    final r = await (service ?? EventsService()).resolveStallQr(token);
    if (!context.mounted) return;
    if (r.eventSlug.isEmpty || r.exhibitorSlug.isEmpty) {
      showEventsSnack(context, 'This QR code is invalid or expired.');
      return;
    }
    await Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => StallScreen(eventSlug: r.eventSlug, exhibitorSlug: r.exhibitorSlug, title: r.name)));
  } catch (e) {
    if (context.mounted) showEventsSnack(context, eventsErrorMessage(e));
  }
}
