// Event setup checklist (Events 7de80218 / 63b51a45, 10 Dec): GET events/{id}/setup and GET me/setup. Events works the
// items out from the event's own data, so they tick themselves; ROW only names them and links each to its ROW page.
import { eventsFetch } from "./http";
import type { EventStatus } from "./events";

export type SetupLane = "event" | "registration" | "badges" | "money";
export type SetupStatus = "done" | "todo" | "waiting";

export interface SetupItem {
  key: string;
  lane: SetupLane;
  status: SetupStatus;
  /** Needed before going live; optional items only warn. */
  required: boolean;
  /** The item this one waits for (status "waiting"). */
  waitingFor?: string | null;
}

export interface EventSetup {
  lanes: SetupLane[];
  items: SetupItem[];
  /** Every required item is done. */
  ready: boolean;
}

export interface MySetupEvent {
  eventId: string;
  eventName: string;
  status: EventStatus;
  startsOn?: string | null;
  lanes: SetupLane[];
  /** Required items still open in the caller's lanes. */
  open: SetupItem[];
  done: number;
  total: number;
  /** Optional items still open (counted only). */
  optionalOpen?: number;
}

export interface MySetup {
  events: MySetupEvent[];
  /** More events are being set up than Events checked (the soonest are listed). */
  truncated: boolean;
}

export const getEventSetup = (eventId: string) => eventsFetch<EventSetup>(`events/${encodeURIComponent(eventId)}/setup`);
export const getMySetup = () => eventsFetch<MySetup>("me/setup");

export const SETUP_LANES: Record<SetupLane, { title: string; owner: string }> = {
  event: { title: "Event and app", owner: "Event manager" },
  registration: { title: "Registration", owner: "Event manager or registration lead" },
  badges: { title: "Badges and gate", owner: "Event manager or operations lead" },
  money: { title: "Money", owner: "Accountant" },
};

/** Each item's wording and the ROW page that fixes it (path under /events/{id}). ROW has no WhatsApp. */
const ITEMS: Record<string, { label: string; hint: string; page: string }> = {
  "event.details": { label: "Dates and venue", hint: "Add the start date and a venue or city.", page: "edit" },
  "event.branding": { label: "Logo or banner", hint: "Add a logo or a banner image.", page: "edit" },
  "event.contact": { label: "Contact email or phone", hint: "Add how visitors can reach the organizer.", page: "edit" },
  "event.landing": { label: "Landing page", hint: "Build the event's public landing page.", page: "landing" },
  "event.app-content": { label: "App content", hint: "Add sessions, sponsors or exhibitors for the app.", page: "content" },
  "registration.form": { label: "Registration form", hint: "Build and save the registration form.", page: "form" },
  "registration.open": { label: "Registration turned on", hint: "Turn registration on in the event details.", page: "edit" },
  "registration.payment-account": { label: "Payment account linked", hint: "The form charges money: link the account that collects it.", page: "payments" },
  "registration.messages": { label: "Confirmation emails", hint: "Turn on confirmation emails.", page: "messaging" },
  "badges.categories": { label: "Badge categories", hint: "Add categories such as Visitor or VIP.", page: "gate?tab=categories" },
  "badges.template": { label: "Badge design", hint: "Design the badge template.", page: "badges" },
  "badges.booths": { label: "Scanner booths", hint: "Add the entry booths and their logins.", page: "gate?tab=booths" },
  "badges.delivery": { label: "Badge delivery", hint: "Send badges by email automatically.", page: "badges?tab=send" },
  "money.payout-account": { label: "Payout bank account", hint: "Add the organizer's bank account for payouts.", page: "finance" },
  "money.first-payment": { label: "Test payment received", hint: "Make one test registration with a payment.", page: "payments" },
};

/** An item's short name (the key itself when ROW does not know it yet: a newer Events item). */
export const setupLabel = (key: string) => ITEMS[key]?.label ?? key;
export const setupHint = (key: string) => ITEMS[key]?.hint ?? "";
/** The ROW page that fixes an item, or undefined for an unknown item. */
export const setupHref = (key: string, eventId: string) =>
  ITEMS[key] ? `/events/${encodeURIComponent(eventId)}/${ITEMS[key].page}` : undefined;

// ---- Comments on a setup item (Events ef89a01b, 14 Dec): everyone who sees the checklist reads and writes ------------

export interface SetupComment {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
  editedAt?: string | null;
  /** The caller wrote it less than 15 minutes ago. */
  canEdit: boolean;
  /** As canEdit, or the caller is a super admin. */
  canDelete: boolean;
}

const setupPath = (eventId: string) => `events/${encodeURIComponent(eventId)}/setup`;
const itemPath = (eventId: string, key: string) => `${setupPath(eventId)}/items/${encodeURIComponent(key)}/comments`;
const commentPath = (eventId: string, id: string) => `${setupPath(eventId)}/comments/${encodeURIComponent(id)}`;

/** Comments per item key; items without comments are left out. */
export const getSetupCommentCounts = async (eventId: string): Promise<Record<string, number>> =>
  Object.fromEntries((await eventsFetch<{ items: { key: string; count: number }[] }>(`${setupPath(eventId)}/comments`)).items.map((i) => [i.key, i.count]));
export const getSetupComments = async (eventId: string, key: string) =>
  (await eventsFetch<{ comments: SetupComment[] }>(itemPath(eventId, key))).comments;
export const addSetupComment = (eventId: string, key: string, text: string) => eventsFetch(itemPath(eventId, key), { method: "POST", body: { text } });
export const editSetupComment = (eventId: string, id: string, text: string) => eventsFetch(commentPath(eventId, id), { method: "PUT", body: { text } });
export const deleteSetupComment = (eventId: string, id: string) => eventsFetch(commentPath(eventId, id), { method: "DELETE" });
