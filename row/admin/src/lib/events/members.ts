// M10 Members & invitations. Shapes from Kaizen.Application/Registrations/MemberDtos.cs (MembersController,
// InvitationsController). The Events member list is the event's invite list: name, phone, optional email.
import { eventsDownload, eventsFetch, json } from "./http";
import type { Paged } from "./registrations";

export interface EventMember {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  registrationReference: string | null;
  invitation: { status: "none" | "live" | "expired" | "revoked"; expiresAt?: string | null };
  lastEmail?: { purpose: string; status: string; deliveryStatus: string | null; at: string } | null;
}
export interface MemberImportResult { added: number; skipped: number; errors: { row: number; message: string }[]; errorCount: number }
export interface InvitationLink { token: string; expiresAt: string; path: string; url?: string | null }
export interface MemberQuery { search?: string; status?: "" | "registered" | "not_registered"; page?: number; pageSize?: number }

const m = (eventId: string) => `events/${encodeURIComponent(eventId)}/members`;
const qs = (q: MemberQuery) => {
  const p = new URLSearchParams();
  if (q.search) p.set("search", q.search);
  if (q.status) p.set("status", q.status);
  if (q.page) p.set("page", String(q.page));
  if (q.pageSize) p.set("pageSize", String(q.pageSize));
  return p.toString();
};

export const listMembers = (eventId: string, q: MemberQuery) => eventsFetch<Paged<EventMember>>(`${m(eventId)}?${qs(q)}`);
export const addMember = (eventId: string, body: { name: string; phone: string; email?: string }) =>
  eventsFetch<EventMember>(m(eventId), json("POST", body));
export const deleteMember = (eventId: string, id: string) => eventsFetch<unknown>(`${m(eventId)}/${encodeURIComponent(id)}`, json("DELETE"));
/** A .csv with a header row (name, phone, email); at most 1 MB and 5000 rows (Events limit). */
export function importMembers(eventId: string, file: File): Promise<MemberImportResult> {
  const form = new FormData();
  form.append("file", file);
  return eventsFetch<MemberImportResult>(`${m(eventId)}/import`, { method: "POST", body: form });
}
/** A new 30-day link (older ones stop working); the link is shown once. */
export const sendInvitation = (eventId: string, id: string) =>
  eventsFetch<InvitationLink>(`${m(eventId)}/${encodeURIComponent(id)}/invitation`, json("POST"));
export const revokeInvitation = (eventId: string, id: string) =>
  eventsFetch<{ revoked: number }>(`${m(eventId)}/${encodeURIComponent(id)}/invitation`, json("DELETE"));
export const exportMembers = (eventId: string, q: MemberQuery, filename: string) =>
  eventsDownload(`${m(eventId)}/export?${qs({ search: q.search, status: q.status })}`, filename);

/** CSV text for ROW members picked in the import dialog (the same file the Events import reads). */
export function membersCsv(rows: { name: string; phone: string; email: string }[]): string {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return ["name,phone,email", ...rows.map((r) => [r.name, r.phone, r.email].map((v) => cell(v ?? "")).join(","))].join("\r\n");
}
