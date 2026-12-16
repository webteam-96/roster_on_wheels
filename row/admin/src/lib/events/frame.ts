// Which dashboard an Events page belongs to. The events of a district or club open inside its own dashboard (owner
// 16 Dec), also from a link straight to /events/org/{org} or /events/{event}.
import { getEvent } from "./events";
import { getEventsLinks, type ScopeType } from "./orgs";

export interface EventsScope { scopeType: ScopeType; scopeId: number }

const scopes = new Map<string, EventsScope>();
const eventOrgs = new Map<string, string>();

export const rememberOrgScope = (orgId: string, s: EventsScope) => void scopes.set(orgId, s);
export const rememberEventOrg = (eventId: string, orgId: string) => void eventOrgs.set(eventId, orgId);

/** The pages of the whole platform, for Super Admins. */
export const isPlatformPath = (pathname: string) => /^\/events\/(manage|approvals)(\/|$)/.test(pathname);

/** The org or the event in an Events address. */
export function eventsTarget(pathname: string): { orgId?: string; eventId?: string } {
  const org = /^\/events\/org\/([^/]+)/.exec(pathname)?.[1];
  if (org) return { orgId: org };
  const ev = /^\/events\/([^/]+)/.exec(pathname)?.[1];
  return ev && !isPlatformPath(pathname) && ev !== "org" ? { eventId: ev } : {};
}

/** The district or club of an Events address when this tab already knows it. */
export function knownScope(pathname: string): EventsScope | undefined {
  const t = eventsTarget(pathname);
  const orgId = t.orgId ?? (t.eventId ? eventOrgs.get(t.eventId) : undefined);
  return orgId ? scopes.get(orgId) : undefined;
}

/** The org of an event. */
export async function orgOfEvent(eventId: string): Promise<string> {
  const known = eventOrgs.get(eventId);
  if (known) return known;
  const { organizationId } = await getEvent(eventId);
  rememberEventOrg(eventId, organizationId);
  return organizationId;
}

/** Asks Events and ROW for it. Null: not one of the caller's districts or clubs (a helper of a single event). */
export async function findScope(pathname: string): Promise<EventsScope | null> {
  const t = eventsTarget(pathname);
  const orgId = t.orgId ?? (t.eventId ? await orgOfEvent(t.eventId) : undefined);
  if (!orgId) return null;
  if (!scopes.has(orgId))
    for (const l of await getEventsLinks(true)) if (l.eventsOrgId) rememberOrgScope(l.eventsOrgId, { scopeType: l.scopeType, scopeId: l.scopeId });
  return scopes.get(orgId) ?? null;
}
