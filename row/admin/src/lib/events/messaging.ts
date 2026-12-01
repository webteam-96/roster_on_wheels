// M16 event messaging (Events: EventMessagingController, MessageTemplatesController, MemberMessagesController,
// NotificationsController event log, AnnouncementsController). ROW is email + push only: WhatsApp fields are never
// sent and WhatsApp rows are never shown.
import { eventsFetch } from "@/lib/events/http";
import { ev, enc, qs, type Paged } from "@/lib/events/shared";

export interface EventSender { id: string; name: string; email: string; usable: boolean }

export interface EventMessaging {
  emailEnabled: boolean;
  senderName?: string | null;
  replyTo?: string | null;
  updatedAt?: string | null;
  senderId?: string | null;
  sender?: EventSender | null;
  fromEmail?: string | null;
}

export interface SaveEventMessagingBody { emailEnabled?: boolean; senderName?: string; replyTo?: string; senderId?: string }

/** MessageTriggers.All in the server's order, without the wallet ones (wallet waits for the Stripe phase). */
export const TRIGGERS = ["registration_confirmed", "payment_received", "registration_reminder", "invitation", "badge_delivery"] as const;
export type Trigger = (typeof TRIGGERS)[number];
export const TRIGGER_LABELS: Record<string, string> = {
  registration_confirmed: "Registration confirmed",
  payment_received: "Payment received",
  registration_reminder: "Registration reminder",
  invitation: "Invitation",
  badge_delivery: "Badge delivery",
};
export const triggerLabel = (t: string) => TRIGGER_LABELS[t] ?? t;

export interface MessageTemplate {
  channel: "email" | "whatsapp";
  trigger: string;
  isActive: boolean;
  subject?: string | null;
  bodyHtml?: string | null;
  replyTo?: string | null;
  cc?: string[] | null;
  bcc?: string[] | null;
  updatedAt: string;
}
export interface Placeholder { name: string; description: string; triggers: string[] }
export interface MessageTemplates { templates: MessageTemplate[]; placeholders: Placeholder[]; triggers: string[] }

export interface SaveEmailTemplateBody { isActive?: boolean; subject?: string; bodyHtml?: string; replyTo?: string; cc?: string[]; bcc?: string[] }

export interface MessagePreview {
  subject?: string | null;
  html?: string | null;
  fromName?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
  unknownPlaceholders: string[];
}

export interface QueuedMessages { messages: MessageRow[]; fromEmail?: string | null }

export interface MessageRow {
  id: string;
  channel: string;
  purpose: string;
  recipient: string;
  summary: string;
  status: string;
  attempts: number;
  lastError?: string | null;
  deliveryStatus?: string | null;
  createdAt: string;
  sentAt?: string | null;
}

export const MESSAGE_STATUS_LABELS: Record<string, string> = { queued: "Queued", sending: "Sending", sent: "Sent", captured: "Captured (not sent)", failed: "Failed" };
const NOT_RETRYABLE = new Set(["otp", "invitation", "reminder", "staff_invite", "exhibitor_invite", "venue_code"]);
/** The server refuses a retry of codes and links (send a fresh one instead) and of anything but a failed message. */
export const canRetry = (m: MessageRow) => m.status === "failed" && !NOT_RETRYABLE.has(m.purpose);

export interface MessageFilters { channel?: "email" | "push"; status?: string; search?: string; page?: number }

export interface SendMemberMessagesBody { trigger: "invitation" | "registration_reminder"; channels: ["email"]; memberIds?: string[]; after?: { name: string; id: string } }
export interface MemberMessagesResult {
  members: number; email: number; skippedRegistered: number; skippedNoAddress: number; remaining: number;
  failed: number; notFound: number; skippedRecent: number; nextAfter?: { name: string; id: string } | null;
}

export const AUDIENCES = ["everyone", "members", "registrants"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABELS: Record<Audience, string> = { everyone: "Everyone", members: "Members", registrants: "Registrants" };
export interface Announcement {
  id: string; title: string; body: string; audience: Audience; push: boolean; status: "sending" | "sent";
  recipients: number; pushQueued: number; createdAt: string; sentAt?: string | null;
}
export interface AnnouncementAudience { audience: Audience; people: number; withDevice: number }
export const ANNOUNCEMENT_TITLE_MAX = 190;
export const ANNOUNCEMENT_BODY_MAX = 500;

export const getMessaging = (eventId: string, signal?: AbortSignal) => eventsFetch<EventMessaging>(`${ev(eventId)}/messaging`, { signal });
export const saveMessaging = (eventId: string, body: SaveEventMessagingBody) =>
  eventsFetch<EventMessaging>(`${ev(eventId)}/messaging`, { method: "PUT", body });
export const getSenders = (eventId: string, signal?: AbortSignal) => eventsFetch<EventSender[]>(`${ev(eventId)}/messaging/senders`, { signal });

export async function getEmailTemplates(eventId: string, signal?: AbortSignal): Promise<MessageTemplates> {
  const all = await eventsFetch<MessageTemplates>(`${ev(eventId)}/message-templates`, { signal });
  return { ...all, templates: all.templates.filter((t) => t.channel === "email") };
}
const tpl = (eventId: string, trigger: string) => `${ev(eventId)}/message-templates/email/${enc(trigger)}`;
export const saveEmailTemplate = (eventId: string, trigger: string, body: SaveEmailTemplateBody) =>
  eventsFetch<MessageTemplate>(tpl(eventId, trigger), { method: "PUT", body });
export const previewEmailTemplate = (eventId: string, trigger: string, draft: SaveEmailTemplateBody) =>
  eventsFetch<MessagePreview>(`${tpl(eventId, trigger)}/preview`, { method: "POST", body: { draft } });
export const testEmailTemplate = (eventId: string, trigger: string) =>
  eventsFetch<QueuedMessages>(`${tpl(eventId, trigger)}/test`, { method: "POST" });

export const sendMemberMessages = (eventId: string, body: SendMemberMessagesBody) =>
  eventsFetch<MemberMessagesResult>(`${ev(eventId)}/members/messages`, { method: "POST", body });

export const getMessageLog = (eventId: string, f: MessageFilters, signal?: AbortSignal) =>
  eventsFetch<Paged<MessageRow>>(`${ev(eventId)}/messages${qs({ channel: f.channel, status: f.status, search: f.search, page: f.page, pageSize: 25 })}`, { signal });
export const retryMessage = (eventId: string, id: string) =>
  eventsFetch<MessageRow>(`${ev(eventId)}/messages/${enc(id)}/retry`, { method: "POST" });

export const getAnnouncements = (eventId: string, page: number, signal?: AbortSignal) =>
  eventsFetch<Paged<Announcement>>(`${ev(eventId)}/announcements${qs({ page, pageSize: 20 })}`, { signal });
export const getAnnouncementAudience = (eventId: string, audience: Audience, signal?: AbortSignal) =>
  eventsFetch<AnnouncementAudience>(`${ev(eventId)}/announcements/audience${qs({ audience })}`, { signal });
export const createAnnouncement = (eventId: string, body: { title: string; body: string; audience: Audience; push: boolean }) =>
  eventsFetch<Announcement>(`${ev(eventId)}/announcements`, { method: "POST", body });
