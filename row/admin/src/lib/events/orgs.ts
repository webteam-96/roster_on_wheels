// M05 Organizations: ROW-only events-links (api/Controllers/EventsLinksController.cs) and the Events org reads
// (Kaizen OrganizationsController: GET orgs/{orgId}, orgs/{orgId}/dashboard).
import { eventsFetch, requestEnvelope } from "./http";

export type ScopeType = "district" | "club";

export interface EventsLink {
  scopeType: ScopeType;
  scopeId: number;
  name: string;
  /** null until its Events page is opened for the first time (getEventsLink). */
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

/** The districts and clubs the caller manages (a Super Admin: all of them). `linkedOnly`: those whose Events was opened before. */
export const getEventsLinks = (linkedOnly = false): Promise<EventsLink[]> =>
  requestEnvelope<EventsLink[]>(`/api/events-links${linkedOnly ? "?linkedOnly=true" : ""}`);

/** Events needs unique org names, so ROW adds its own id there ("District 5656 (ROW district 1)"); people do not need it. */
export const orgName = (name: string | null | undefined): string => (name ?? "").replace(/ \(ROW (?:district|club) \d+\)$/, "");

/** One scope; links it to Events when it is not linked yet (its Events page). */
export const getEventsLink = (scopeType: ScopeType, scopeId: number): Promise<EventsLink> =>
  requestEnvelope<EventsLink>(`/api/events-links/${scopeType}/${scopeId}`);

export const syncRoles = (scopeType: ScopeType, scopeId: number): Promise<unknown> =>
  requestEnvelope(`/api/events-links/${scopeType}/${scopeId}/sync`, { method: "POST" });

export const getOrgDashboard = (orgId: string): Promise<OrgDashboard> =>
  eventsFetch<OrgDashboard>(`orgs/${encodeURIComponent(orgId)}/dashboard`);
