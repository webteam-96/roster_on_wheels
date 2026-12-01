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
}

export interface StaffInvite {
  id: string;
  email: string;
  fullName: string;
  role: string;
  createdAt: string;
  expiresAt: string;
}

export interface StaffList {
  members: StaffMember[];
  invites: StaffInvite[];
}

const s = (eventId: string) => `events/${encodeURIComponent(eventId)}/staff`;

export const getEventStaff = (eventId: string) => eventsFetch<StaffList>(s(eventId));
export const getOrgStaff = (orgId: string) => eventsFetch<StaffList>(`orgs/${encodeURIComponent(orgId)}/staff`);
export const inviteEventStaff = (eventId: string, body: { email: string; fullName: string; role: EventTeamRole }) =>
  eventsFetch<StaffInvite>(`${s(eventId)}/invites`, json("POST", body));
export const revokeEventInvite = (eventId: string, inviteId: string) =>
  eventsFetch<unknown>(`${s(eventId)}/invites/${encodeURIComponent(inviteId)}`, json("DELETE"));
export const removeEventStaff = (eventId: string, membershipId: string) =>
  eventsFetch<unknown>(`${s(eventId)}/${encodeURIComponent(membershipId)}`, json("DELETE"));
