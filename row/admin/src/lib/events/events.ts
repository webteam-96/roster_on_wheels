// M06 Events & groups. Shapes from Kaizen.Application/Events/EventDtos.cs, EventListDtos.cs, EventLifecycleDtos.cs.
import { eventsFetch, json } from "./http";

export type EventStatus = "draft" | "active" | "paused" | "closed" | "completed" | "archived";
export const EVENT_STATUSES: EventStatus[] = ["draft", "active", "paused", "closed", "completed", "archived"];
export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft", active: "Active", paused: "Paused", closed: "Closed", completed: "Completed", archived: "Archived",
};
export type EventKind = "registrant" | "exhibition" | "custom";
export const KIND_LABEL: Record<EventKind, string> = { registrant: "Registration event", exhibition: "Exhibition", custom: "Custom" };
export type RegistrationVisibility = "public" | "invited_only";

export interface EventListItem {
  id: string;
  slug: string;
  name: string;
  status: EventStatus;
  kind: string;
  organizationId: string;
  organizationName: string;
  eventGroupId: string | null;
  eventGroupName: string | null;
  logoUrl: string | null;
  startsOn: string | null;
  endsOn: string | null;
  registrationVisibility: RegistrationVisibility;
  mobileAppEnabled: boolean;
  registrationsCurrent: number;
  registrationsMax: number | null;
  createdAt: string;
}

export interface EventListResult {
  items: EventListItem[];
  page: number;
  pageSize: number;
  total: number;
  statusCounts: Record<string, number>;
}

export interface EventListQuery {
  organizationId: string;
  status?: string;
  search?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface EventDetail {
  id: string;
  organizationId: string;
  organizationName: string;
  eventGroupId: string | null;
  eventGroupName: string | null;
  slug: string;
  name: string;
  shortName: string | null;
  kind: EventKind;
  status: EventStatus;
  registrationVisibility: RegistrationVisibility;
  mobileAppEnabled: boolean;
  canEditMobileAppAccess: boolean;
  features: string[];
  startsOn: string | null;
  endsOn: string | null;
  venue: string | null;
  city: string | null;
  tagline: string | null;
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  website: string | null;
  organizerName: string | null;
  registrationEnabled: boolean;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  maxRegistrations: number | null;
  registrationClosedMessage: string | null;
  nextStatuses: EventStatus[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Create and edit share one shape: undefined/null = unchanged, "" = clear (SaveEventRequest). */
export interface SaveEvent {
  name?: string;
  slug?: string;
  shortName?: string;
  kind?: EventKind;
  eventGroupId?: string;
  startsOn?: string;
  endsOn?: string;
  registrationVisibility?: RegistrationVisibility;
  mobileAppEnabled?: boolean;
  venue?: string;
  city?: string;
  tagline?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  bannerUrl?: string;
  website?: string;
  organizerName?: string;
  registrationEnabled?: boolean;
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  maxRegistrations?: number;
  registrationClosedMessage?: string;
}

export interface EventStats {
  eventId: string;
  currentRegistrations: number;
  maxRegistrations: number | null;
  registrationEnabled: boolean;
  registrationOpen: boolean;
  registrationClosedReason: string | null;
  registrationMessage: string | null;
}

export interface EventGroup {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  brandColor: string | null;
  eventCount: number;
  createdAt: string;
}

export interface DeletedEvent {
  id: string;
  slug: string;
  name: string;
  status: string;
  organizationId: string;
  organizationName: string;
  startsOn: string | null;
  deletedAt: string;
  registrations: number;
}

const e = (id: string) => `events/${encodeURIComponent(id)}`;
const o = (id: string) => `orgs/${encodeURIComponent(id)}`;

export function listEvents(q: EventListQuery): Promise<EventListResult> {
  const p = new URLSearchParams({ organizationId: q.organizationId, page: String(q.page ?? 1), pageSize: String(q.pageSize ?? 20) });
  if (q.status) p.set("status", q.status);
  if (q.search) p.set("search", q.search);
  if (q.sort) p.set("sort", q.sort);
  return eventsFetch<EventListResult>(`events?${p}`);
}

export const getEvent = (id: string) => eventsFetch<EventDetail>(e(id));
export const createEvent = (orgId: string, body: SaveEvent) => eventsFetch<EventDetail>(`${o(orgId)}/events`, json("POST", body));
export const updateEvent = (id: string, body: SaveEvent) => eventsFetch<EventDetail>(e(id), json("PUT", body));
export const changeEventStatus = (id: string, status: EventStatus) => eventsFetch<EventDetail>(`${e(id)}/status`, json("POST", { status }));
export const archiveEvent = (id: string) => eventsFetch<EventDetail>(`${e(id)}/archive`, json("POST"));
export const unarchiveEvent = (id: string) => eventsFetch<EventDetail>(`${e(id)}/unarchive`, json("POST"));
export const deleteEvent = (id: string) => eventsFetch<{ deleted: true }>(e(id), json("DELETE"));
/** Events D-69: delete up to 100 events at once; an active one is archived first. Each event gets its own outcome. */
export interface BulkDeleteResult {
  deleted: number;
  alreadyDeleted: number;
  failed: number;
  results: { eventId: string; name: string | null; outcome: "deleted" | "already_deleted" | "failed"; archived: boolean; code: string | null; message: string | null }[];
}
export const bulkDeleteEvents = (eventIds: string[]) => eventsFetch<BulkDeleteResult>("events/bulk-delete", json("POST", { eventIds }));
export const restoreEvent = (id: string) => eventsFetch<EventDetail>(`${e(id)}/restore`, json("POST"));
export const getEventStats = (id: string) => eventsFetch<EventStats>(`${e(id)}/stats`);

// shortcut: Events lists deleted events only at platform/deleted-events (super admin; the ROW bridge blocks platform/**).
// Filtered to the org here; switch to an org-scoped endpoint when Events adds one (plan section 8).
export async function listDeletedEvents(orgId: string): Promise<DeletedEvent[]> {
  const r = await eventsFetch<{ items: DeletedEvent[] } | DeletedEvent[]>("platform/deleted-events?pageSize=100");
  const items = Array.isArray(r) ? r : r.items;
  return items.filter((d) => d.organizationId === orgId);
}

export const listEventGroups = (orgId: string) => eventsFetch<EventGroup[]>(`${o(orgId)}/event-groups`);
export const createEventGroup = (orgId: string, body: { name: string; brandColor?: string }) =>
  eventsFetch<EventGroup>(`${o(orgId)}/event-groups`, json("POST", body));
export const updateEventGroup = (orgId: string, groupId: string, body: { name?: string; brandColor?: string }) =>
  eventsFetch<EventGroup>(`${o(orgId)}/event-groups/${encodeURIComponent(groupId)}`, json("PUT", body));
