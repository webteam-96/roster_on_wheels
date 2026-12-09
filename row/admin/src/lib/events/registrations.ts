// M09 Registrations. Shapes from Kaizen.Application/Registrations/RegistrationAdminDtos.cs, RegistrationExtrasDtos.cs,
// RegistrationEditDtos.cs and Integrations/GoogleFormDtos.cs, SheetSyncDtos.cs. Payment fields of the detail
// (payments, refunds, cash receipt, totals) are not read: ROW payments wait for Stripe (plan E8).
import { eventsDownload, eventsFetch, json } from "./http";

export const REG_STATUSES = ["pending_payment", "confirmed", "cancelled", "expired", "no_show"] as const;
export const REG_STATUS_LABEL: Record<string, string> = {
  pending_payment: "Pending", confirmed: "Confirmed", cancelled: "Cancelled", expired: "Expired", no_show: "No show",
};

export interface RegistrationRow {
  id: string;
  /** Null until the registration is confirmed (Events D-61). */
  reference: string | null;
  status: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  source: string;
  createdAt: string;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface RegistrationAnswer { fieldId: string; label: string; type: string; value: string }
export interface RegistrationFile {
  id: string;
  fieldId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  scanStatus: string;
  removed: boolean;
}
export interface RegistrationDetail {
  id: string;
  /** Null until the registration is confirmed (Events D-61). */
  reference: string | null;
  status: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  source: string;
  createdAt: string;
  formVersion: number;
  answers: RegistrationAnswer[];
  cancelledAt?: string | null;
  cancelReason?: string | null;
  confirmedAt?: string | null;
  files?: RegistrationFile[] | null;
  checkIn?: { at: string; via: string } | null;
  editVersion?: string | null;
  answerValues?: Record<string, unknown> | null;
}

export interface RegistrationSummary {
  total: number;
  today: number;
  last7Days: number;
  daily14: { day: string; count: number }[];
  byStatus: Record<string, number>;
}

export interface RegistrationQuery { search?: string; status?: string; page?: number; pageSize?: number }

const r = (eventId: string) => `events/${encodeURIComponent(eventId)}/registrations`;
const qs = (q: RegistrationQuery) => {
  const p = new URLSearchParams();
  if (q.search) p.set("search", q.search);
  if (q.status) p.set("status", q.status);
  if (q.page) p.set("page", String(q.page));
  if (q.pageSize) p.set("pageSize", String(q.pageSize));
  return p.toString();
};

export const listRegistrations = (eventId: string, q: RegistrationQuery) => eventsFetch<Paged<RegistrationRow>>(`${r(eventId)}?${qs(q)}`);
export const getRegistration = (eventId: string, id: string) => eventsFetch<RegistrationDetail>(`${r(eventId)}/${encodeURIComponent(id)}`);
export const cancelRegistration = (eventId: string, id: string, reason: string) =>
  eventsFetch<RegistrationDetail>(`${r(eventId)}/${encodeURIComponent(id)}/cancel`, json("POST", { reason: reason || null }));
/** Answers only; file answers are kept. 409 REGISTRATION_CHANGED when someone else edited first. */
export const editRegistration = (eventId: string, id: string, version: string | null | undefined, answers: Record<string, unknown>) =>
  eventsFetch<{ registration: RegistrationDetail }>(`${r(eventId)}/${encodeURIComponent(id)}`, json("PUT", { version, answers }));
export const getRegistrationSummary = (eventId: string) => eventsFetch<RegistrationSummary>(`${r(eventId)}/summary`);
export const fileLink = (eventId: string, id: string, uploadId: string) =>
  eventsFetch<{ url: string }>(`${r(eventId)}/${encodeURIComponent(id)}/files/${encodeURIComponent(uploadId)}/link`, json("POST"));
export const exportRegistrations = (eventId: string, q: RegistrationQuery, format: "csv" | "xlsx", filename: string) =>
  eventsDownload(`${r(eventId)}/export?${qs({ search: q.search, status: q.status })}&format=${format}`, filename);

// ─── Google Form / Sheet sync ──────────────────────────────────────────────────────────────────────────────
export interface GoogleFormIntegration {
  webhookUrl: string;
  isActive: boolean;
  lastReceivedAt: string | null;
  rowsReceived: number;
  rowsAdded: number;
  lastError: string | null;
  columns: { header: string; field: string | null; overridden: boolean }[];
  hasPhoneColumn: boolean;
  createdAt: string;
}
export interface SheetSync {
  spreadsheetUrl: string;
  sharedWith: string | null;
  isActive: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  pending: number;
  createdAt: string;
}
const g = (eventId: string) => `events/${encodeURIComponent(eventId)}/integrations`;
export const getGoogleForm = (eventId: string) => eventsFetch<GoogleFormIntegration | null>(`${g(eventId)}/google-forms`);
/** The script carries the link's secret token: shown once, never stored by ROW. */
export const connectGoogleForm = (eventId: string) =>
  eventsFetch<{ integration: GoogleFormIntegration; script: string }>(`${g(eventId)}/google-forms`, json("POST"));
export const updateGoogleForm = (eventId: string, body: { isActive?: boolean; columnMap?: Record<string, string> }) =>
  eventsFetch<GoogleFormIntegration>(`${g(eventId)}/google-forms`, json("PUT", body));
export const disconnectGoogleForm = (eventId: string) => eventsFetch<unknown>(`${g(eventId)}/google-forms`, json("DELETE"));
export const getSheetSync = (eventId: string) => eventsFetch<SheetSync | null>(`${g(eventId)}/google-sheets`);
export const connectSheet = (eventId: string, shareWith: string) =>
  eventsFetch<SheetSync>(`${g(eventId)}/google-sheets`, json("POST", { shareWith: shareWith || null }));
export const updateSheet = (eventId: string, isActive: boolean) => eventsFetch<SheetSync>(`${g(eventId)}/google-sheets`, json("PUT", { isActive }));
export const resyncSheet = (eventId: string) => eventsFetch<SheetSync>(`${g(eventId)}/google-sheets/resync`, json("POST"));
export const disconnectSheet = (eventId: string) => eventsFetch<unknown>(`${g(eventId)}/google-sheets`, json("DELETE"));
