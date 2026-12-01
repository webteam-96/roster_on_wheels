// M21 exhibitors (Events: EventExhibitorsController, ExhibitorLoginsController under events/{eventId}/exhibitors).
import { eventsFetch, eventsDownload } from "@/lib/events/http";
import { ev, enc, qs, type Paged } from "@/lib/events/shared";

export const PARTICIPATION_STATUSES = ["pending", "approved", "draft", "rejected", "taken_down"] as const;
export type ParticipationStatus = (typeof PARTICIPATION_STATUSES)[number];
export const STATUS_LABELS: Record<string, string> = { pending: "Waiting for review", approved: "Approved", draft: "Draft", rejected: "Rejected", taken_down: "Taken down" };

export type AdminAction = "approve" | "reject" | "takedown" | "requeue" | "remove";
const ACTIONS: Record<string, AdminAction[]> = {
  pending: ["approve", "reject", "remove"],
  draft: ["approve", "remove"],
  approved: ["takedown", "requeue", "remove"],
  rejected: ["requeue", "remove"],
  taken_down: ["requeue", "remove"],
};
export const actionsFor = (s: string): AdminAction[] => ACTIONS[s] ?? ["remove"];
export const ACTION_LABELS: Record<AdminAction, string> = { approve: "Approve", reject: "Reject", takedown: "Take down", requeue: "Back to review", remove: "Remove" };

export interface AdminExhibitorRow {
  id: string; companyId: string; companyName: string; logoUrl?: string | null; status: ParticipationStatus; stallNo?: string | null;
  zoneId?: string | null; zone?: string | null; documentTypes: string[]; createdAt: string; reviewedAt?: string | null;
}
export interface AdminExhibitor extends AdminExhibitorRow { eventId: string; companySlug: string; rejectionReason?: string | null; qrReady: boolean; featured: boolean; updatedAt: string }
export interface ExhibitorQuery { status: ParticipationStatus; q?: string; zoneId?: string; page: number }

export interface RemovedExhibitor { participationId: string; companyId: string; companyName: string; stallNo?: string | null; removedAt: string; removedBy?: string | null }

export interface AddExhibitorBody {
  companyName: string; contactName?: string; email?: string; phone?: string; state?: string; sector?: string; sendInvite: boolean; sendForReview: boolean;
}
export interface ImportResult {
  total: number; approved: number; invited: number; created: number; noEmail: number; skipped: number; errors: number;
  rows: { row: number; company: string; outcome: string; message?: string | null }[]; dryRun: boolean;
}
export interface ExhibitorLogin { userId?: string | null; email: string; phone?: string | null; fullName?: string | null; passwordSet?: boolean; invitedAt?: string | null; pending?: boolean }
export interface StallQrCard { participationId: string; companyName: string; logoUrl?: string | null; stallNo?: string | null; zone?: string | null; token: string; scanPath: string; scanUrl?: string | null }
export interface Zone { id: string; name: string }

const base = (eventId: string) => `${ev(eventId)}/exhibitors`;

export const getExhibitors = (eventId: string, q: ExhibitorQuery, signal?: AbortSignal) =>
  eventsFetch<Paged<AdminExhibitorRow>>(`${base(eventId)}${qs({ status: q.status, q: q.q, zoneId: q.zoneId, page: q.page, pageSize: 25 })}`, { signal });
export const getExhibitor = (eventId: string, id: string, signal?: AbortSignal) => eventsFetch<AdminExhibitor>(`${base(eventId)}/${enc(id)}`, { signal });

export function exhibitorAction(eventId: string, id: string, action: AdminAction, extra?: { reason?: string; zoneId?: string; stallNo?: string; autoAssignStall?: boolean }) {
  if (action === "remove") return eventsFetch<unknown>(`${base(eventId)}/${enc(id)}`, { method: "DELETE" });
  const body = action === "reject" ? { reason: extra?.reason ?? "" } : action === "approve" ? { zoneId: extra?.zoneId, stallNo: extra?.stallNo, autoAssignStall: extra?.autoAssignStall } : {};
  return eventsFetch<AdminExhibitor>(`${base(eventId)}/${enc(id)}/${action}`, { method: "POST", body });
}
export const setStall = (eventId: string, id: string, body: { zoneId?: string; stallNo?: string }) =>
  eventsFetch<AdminExhibitor>(`${base(eventId)}/${enc(id)}/stall`, { method: "POST", body });
export const assignStalls = (eventId: string) => eventsFetch<{ assigned: number; skipped: number }>(`${base(eventId)}/assign-stalls`, { method: "POST", body: {} });

export const getRemoved = (eventId: string, signal?: AbortSignal) => eventsFetch<RemovedExhibitor[]>(`${base(eventId)}/removed`, { signal });
export const restoreExhibitor = (eventId: string, id: string) => eventsFetch<unknown>(`${base(eventId)}/${enc(id)}/restore`, { method: "POST" });

export const addExhibitor = (eventId: string, body: AddExhibitorBody) => eventsFetch<AdminExhibitor>(base(eventId), { method: "POST", body });
export function importExhibitors(eventId: string, file: File, opts: { sendInvites: boolean; sendForReview: boolean; dryRun: boolean }) {
  const form = new FormData();
  form.append("file", file);
  form.append("sendInvites", String(opts.sendInvites));
  form.append("sendForReview", String(opts.sendForReview));
  form.append("dryRun", String(opts.dryRun));
  return eventsFetch<ImportResult>(`${base(eventId)}/import`, { method: "POST", body: form });
}

export const getExhibitorLogin = (eventId: string, id: string, signal?: AbortSignal) => eventsFetch<ExhibitorLogin | null>(`${base(eventId)}/${enc(id)}/login`, { signal });
export const setExhibitorLogin = (eventId: string, id: string, body: { email: string; phone?: string; fullName?: string }) =>
  eventsFetch<ExhibitorLogin>(`${base(eventId)}/${enc(id)}/login`, { method: "PUT", body });
export const resendExhibitorInvite = (eventId: string, id: string) => eventsFetch<unknown>(`${base(eventId)}/${enc(id)}/resend-invite`, { method: "POST" });

export const getQrCards = (eventId: string, signal?: AbortSignal) => eventsFetch<StallQrCard[]>(`${base(eventId)}/qr-cards`, { signal });
export const getZones = (eventId: string, signal?: AbortSignal) => eventsFetch<Zone[]>(`${ev(eventId)}/zones`, { signal });

export const exportExhibitors = (eventId: string, q: { status?: string; q?: string; zoneId?: string }, format: "xlsx" | "csv") =>
  eventsDownload(`${base(eventId)}/export${qs({ ...q, format })}`, `exhibitors.${format}`);
