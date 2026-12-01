// M05 Organizations: ROW-only events-links (api/Controllers/EventsLinksController.cs) and the Events org reads
// (Kaizen OrganizationsController: GET orgs/{orgId}, orgs/{orgId}/dashboard).
import { eventsFetch, requestEnvelope } from "./http";

export type ScopeType = "district" | "club";

export interface EventsLink {
  scopeType: ScopeType;
  scopeId: number;
  name: string;
  /** null when Events could not be reached to create or read the link: retry with getEventsLink. */
  eventsOrgId: string | null;
  enabled: boolean | null;
}

export interface OrgDashboardEvent {
  id: string;
  name: string;
  slug: string;
  status: string;
  startsOn: string | null;
}

export interface OrgDashboard {
  organizationId: string;
  name: string;
  totalEvents: number;
  eventsByStatus: Record<string, number>;
  upcomingEvents: OrgDashboardEvent[];
  totalRegistrations: number;
}

/** Only the scopes the caller manages where the events_qr module is on, each linked to Events on the way (plan E12). */
export const getEventsLinks = (): Promise<EventsLink[]> => requestEnvelope<EventsLink[]>("/api/events-links");

/** One scope; links it to Events when it is not linked yet (the hub's Retry). */
export const getEventsLink = (scopeType: ScopeType, scopeId: number): Promise<EventsLink> =>
  requestEnvelope<EventsLink>(`/api/events-links/${scopeType}/${scopeId}`);

export const syncRoles = (scopeType: ScopeType, scopeId: number): Promise<unknown> =>
  requestEnvelope(`/api/events-links/${scopeType}/${scopeId}/sync`, { method: "POST" });

export const getOrgDashboard = (orgId: string): Promise<OrgDashboard> =>
  eventsFetch<OrgDashboard>(`orgs/${encodeURIComponent(orgId)}/dashboard`);
