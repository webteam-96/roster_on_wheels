// M03 Event team. Shapes from Kaizen.Application/Staff/StaffDtos.cs (EventStaffController, OrgStaffController).
import { eventsFetch, json } from "./http";

export type EventTeamRole = "event_admin" | "scanner";
export const ROLE_LABEL: Record<string, string> = {
  org_admin: "Organization admin", accountant: "Accountant", event_admin: "Event admin", scanner: "Scanner volunteer",
};

export interface StaffMember {
  membershipId: string;
  userId: string;
  name: string;
  email: string | null;
  role: string;
  scopeType: string;
  scopeName: string;
  isActive: boolean;
  since: string;
  /** An event admin's setup lanes (Events ba4de77f); null for the full event manager and every other role. */
  lanes?: string[] | null;
}

export interface StaffInvite {
  id: string;
  email: string;
  fullName: string;
  role: string;
  createdAt: string;
  expiresAt: string;
  lanes?: string[] | null;
}

export interface StaffList {
  members: StaffMember[];
  invites: StaffInvite[];
}

const s = (eventId: string) => `events/${encodeURIComponent(eventId)}/staff`;

export const getEventStaff = (eventId: string) => eventsFetch<StaffList>(s(eventId));
export const getOrgStaff = (orgId: string) => eventsFetch<StaffList>(`orgs/${encodeURIComponent(orgId)}/staff`);
export const inviteEventStaff = (eventId: string, body: { email: string; fullName: string; role: EventTeamRole; lanes?: string[] }) =>
  eventsFetch<StaffInvite>(`${s(eventId)}/invites`, json("POST", body));
export const revokeEventInvite = (eventId: string, inviteId: string) =>
  eventsFetch<unknown>(`${s(eventId)}/invites/${encodeURIComponent(inviteId)}`, json("DELETE"));
export const removeEventStaff = (eventId: string, membershipId: string) =>
  eventsFetch<unknown>(`${s(eventId)}/${encodeURIComponent(membershipId)}`, json("DELETE"));

/** Limit an event admin to some setup lanes, or lift the limit with []. */
export const setEventStaffLanes = (eventId: string, membershipId: string, lanes: string[]) =>
  eventsFetch<StaffMember>(`${s(eventId)}/${encodeURIComponent(membershipId)}/lanes`, json("PUT", { lanes }));

// Setup lanes (Events 8b0fc211, 10 Dec): an event admin is the event manager (every lane) or a lead of one lane. The
// leads are presets of the event_admin role; Events refuses a lead's writes outside their lane.
export type TeamChoice = "scanner" | "event_admin" | "registration_lead" | "operations_lead";
export const TEAM_CHOICES: { value: TeamChoice; label: string }[] = [
  { value: "scanner", label: "Scanner volunteer" },
  { value: "event_admin", label: "Event manager (everything)" },
  { value: "registration_lead", label: "Registration lead (registration)" },
  { value: "operations_lead", label: "Operations lead (badges and gate)" },
];
const LEAD_LANES: Partial<Record<TeamChoice, string[]>> = { registration_lead: ["registration"], operations_lead: ["badges"] };
const MANAGER_LANES = ["event", "registration", "badges"];
const LANE_TITLE: Record<string, string> = { event: "Event and app", registration: "Registration", badges: "Badges and gate" };

/** The role and lanes to send for a choice ([] = the full event manager). */
export function choiceToRole(c: TeamChoice): { role: EventTeamRole; lanes: string[] } {
  return { role: c === "scanner" ? "scanner" : "event_admin", lanes: LEAD_LANES[c] ?? [] };
}

/** The lanes a stored list means: null for the full event manager (none, or all three). */
function normalLanes(lanes: readonly string[] | null | undefined): string[] | null {
  const picked = MANAGER_LANES.filter((l) => lanes?.includes(l));
  return picked.length === 0 || picked.length === MANAGER_LANES.length ? null : picked;
}

/** The choice a stored event admin matches; null for another mix of lanes (set in Events itself). */
export function choiceOf(role: string, lanes: readonly string[] | null | undefined): TeamChoice | null {
  if (role === "scanner") return "scanner";
  const n = normalLanes(lanes);
  if (!n) return "event_admin";
  if (n.length === 1 && n[0] === "registration") return "registration_lead";
  if (n.length === 1 && n[0] === "badges") return "operations_lead";
  return null;
}

/** What a team member does, as the team list shows it. */
export function teamRoleLabel(role: string, lanes?: readonly string[] | null): string {
  if (role !== "event_admin") return ROLE_LABEL[role] ?? role;
  const c = choiceOf(role, lanes);
  if (c === "event_admin") return "Event manager";
  if (c === "registration_lead") return "Registration lead";
  if (c === "operations_lead") return "Operations lead";
  return `Event admin: ${(normalLanes(lanes) ?? []).map((l) => LANE_TITLE[l] ?? l).join(", ")}`;
}
