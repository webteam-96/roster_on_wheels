// M17 badges & QR (Events: BadgeTemplatesController, BadgePrintJobsController, BlankBadgesController, BadgeSendsController,
// PassMappingController; all under events/{eventId}/gate). Badge sends are email only in ROW.
import { eventsFetch } from "@/lib/events/http";
import { ev, enc, eventsBlob } from "@/lib/events/shared";

const gate = (eventId: string) => `${ev(eventId)}/gate`;

/** One field on a badge. Positions and sizes are millimetres from the top-left corner. */
export interface BadgeField {
  field_id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  font_size?: number;
  font_family?: string;
  font_color?: string;
  bg_color?: string;
  text_align?: "left" | "center" | "right";
  visible?: boolean;
  label?: string;
  font_weight?: string;
}

export const QR_FIELD = "qr_code";

export interface BadgeTemplate {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  pageSize: string;
  version: number;
  hasDesign: boolean;
  thumbnailUrl: string | null;
  updatedAt: string;
}
export interface BadgeTemplateDetail extends BadgeTemplate { widthMm: number; heightMm: number; layout: BadgeField[] }

export interface PageSize { key: string; widthMm: number; heightMm: number }
export interface BadgeFieldCatalog {
  standard: { id: string; label: string }[];
  customKeys: string[];
  formFields: { id: string; label: string | null; type: string }[];
  pageSizes: PageSize[];
  fonts: string[];
}

export interface Category { id: string; name: string; color: string | null; description: string | null; displayOrder: number; attendeeCount: number }

export type PrintJobStatus = "queued" | "running" | "done" | "failed" | "cancelled" | "expired";
export interface PrintJob {
  id: string;
  kind: "badges" | "blank";
  format: "pdf" | "png_zip";
  status: PrintJobStatus;
  total: number;
  doneCount: number;
  failedCount: number;
  hasOutput: boolean;
  createdAt: string;
  finishedAt: string | null;
  expiresAt: string | null;
}
export interface StartPrintJobBody { kind: "badges" | "blank"; format: "pdf" | "png_zip"; categoryId?: string; status?: string; batchId?: string; printed?: boolean }

export interface BlankBatch {
  batchId: string; prefix: string; firstCode: string; lastCode: string; categoryId: string | null; categoryName: string | null;
  total: number; available: number; active: number; voided: number; printed: number; createdAt: string;
}

export type BadgeSendStatus = "queued" | "running" | "done" | "cancelled" | "failed";
export interface BadgeSendJob {
  id: string; status: BadgeSendStatus; channels: string[]; total: number; processed: number; staged: number;
  skipped: Record<string, number>; failed: number; categoryId: string | null; onlyNeverSent: boolean; createdAt: string; finishedAt: string | null;
}
export interface BadgeDeliveryStats { channels: { channel: string; total: number; byStatus: Record<string, number> }[]; badgesSent: number; badgesNeverSent: number }

export interface PassType { option: string; code: string; categoryId: string | null; count?: { fieldKey?: string | null; fixed?: number | null } | null }
export interface PassMapping { passTypeFieldKey: string; passTypes: PassType[] }
export interface PassField { key: string; label: string; type: string; options: { value: string; label: string }[] }
export interface PassMappingView { mapping: PassMapping | null; codesInUse: string[]; fields: PassField[] }
export interface PassProblem { registrationId: string; reference: string; name: string | null; warnings: string[]; noBadge: boolean }
export interface PassPreview { registrations: number; badges: number; perCategory: { categoryId: string; name: string; count: number }[]; problems: PassProblem[] }
export interface PassApplyResult { registrations: number; created: number; cancelled: number; reactivated: number; problems: number }

export const getCategories = (eventId: string, signal?: AbortSignal) => eventsFetch<Category[]>(`${gate(eventId)}/categories`, { signal });

export const getTemplates = (eventId: string, signal?: AbortSignal) => eventsFetch<BadgeTemplate[]>(`${gate(eventId)}/badge-templates`, { signal });
export const getTemplate = (eventId: string, id: string, signal?: AbortSignal) =>
  eventsFetch<BadgeTemplateDetail>(`${gate(eventId)}/badge-templates/${enc(id)}`, { signal });
export const createTemplate = (eventId: string, body: { categoryId?: string | null; name?: string; pageSize?: string }) =>
  eventsFetch<BadgeTemplateDetail>(`${gate(eventId)}/badge-templates`, { method: "POST", body });
export const saveTemplate = (eventId: string, id: string, body: { name?: string; pageSize?: string; layout?: BadgeField[] }) =>
  eventsFetch<BadgeTemplateDetail>(`${gate(eventId)}/badge-templates/${enc(id)}`, { method: "PUT", body });
export const deleteTemplate = (eventId: string, id: string) =>
  eventsFetch<unknown>(`${gate(eventId)}/badge-templates/${enc(id)}`, { method: "DELETE" });
export function uploadTemplateDesign(eventId: string, id: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return eventsFetch<BadgeTemplateDetail>(`${gate(eventId)}/badge-templates/${enc(id)}/design`, { method: "POST", body: form });
}
export const removeTemplateDesign = (eventId: string, id: string) =>
  eventsFetch<BadgeTemplateDetail>(`${gate(eventId)}/badge-templates/${enc(id)}/design`, { method: "DELETE" });
/** A PNG of the badge with sample data, from the unsaved layout. */
export const previewTemplate = (eventId: string, id: string, layout: BadgeField[], pageSize: string) =>
  eventsBlob(`${gate(eventId)}/badge-templates/${enc(id)}/preview`, { layout, pageSize });
export const getBadgeFields = (eventId: string, signal?: AbortSignal) => eventsFetch<BadgeFieldCatalog>(`${gate(eventId)}/badge-fields`, { signal });

export const getPrintJobs = (eventId: string, signal?: AbortSignal) => eventsFetch<PrintJob[]>(`${gate(eventId)}/print-jobs`, { signal });
export const startPrintJob = (eventId: string, body: StartPrintJobBody) => eventsFetch<PrintJob>(`${gate(eventId)}/print-jobs`, { method: "POST", body });
export const cancelPrintJob = (eventId: string, id: string) => eventsFetch<PrintJob>(`${gate(eventId)}/print-jobs/${enc(id)}/cancel`, { method: "POST" });
/** A short-lived signed link to the finished file. */
export const printJobLink = (eventId: string, id: string) =>
  eventsFetch<{ url: string; expiresAt: string }>(`${gate(eventId)}/print-jobs/${enc(id)}/download`);

export const getBlankBatches = (eventId: string, signal?: AbortSignal) => eventsFetch<BlankBatch[]>(`${gate(eventId)}/blank-badges/batches`, { signal });
export const generateBlanks = (eventId: string, body: { quantity: number; prefix: string; categoryId?: string }) =>
  eventsFetch<{ batchId: string; count: number; firstCode: string; lastCode: string }>(`${gate(eventId)}/blank-badges`, { method: "POST", body });

export const getBadgeSends = (eventId: string, signal?: AbortSignal) => eventsFetch<BadgeSendJob[]>(`${gate(eventId)}/badge-sends`, { signal });
export const getBadgeSendStats = (eventId: string, signal?: AbortSignal) => eventsFetch<BadgeDeliveryStats>(`${gate(eventId)}/badge-sends/stats`, { signal });
export const startBadgeSend = (eventId: string, body: { categoryId?: string; onlyNeverSent?: boolean }) =>
  eventsFetch<BadgeSendJob>(`${gate(eventId)}/badge-sends`, { method: "POST", body: { ...body, channels: ["email"] } });
export const badgeSendAction = (eventId: string, id: string, action: "cancel" | "retry-failed") =>
  eventsFetch<BadgeSendJob>(`${gate(eventId)}/badge-sends/${enc(id)}/${action}`, { method: "POST" });
/** Email the badge when a registration is confirmed (WhatsApp stays off in ROW). */
export const saveAutoSend = (eventId: string, email: boolean) =>
  eventsFetch<unknown>(`${gate(eventId)}/settings/auto-send`, { method: "PUT", body: { email, whatsApp: false } });
export const getGateSettings = (eventId: string, signal?: AbortSignal) =>
  eventsFetch<{ badgesEnabled: boolean; badgeCount: number; autoSendBadgeEmail?: boolean; passMappingSet?: boolean; loginCode?: string | null }>(`${gate(eventId)}/settings`, { signal });

export const getPassMapping = (eventId: string, signal?: AbortSignal) => eventsFetch<PassMappingView>(`${gate(eventId)}/pass-mapping`, { signal });
export const savePassMapping = (eventId: string, mapping: PassMapping) =>
  eventsFetch<PassMappingView>(`${gate(eventId)}/pass-mapping`, { method: "PUT", body: { mapping } });
export const suggestPassMapping = (eventId: string) => eventsFetch<PassMapping>(`${gate(eventId)}/pass-mapping/suggest`, { method: "POST" });
export const previewPassMapping = (eventId: string, mapping: PassMapping) =>
  eventsFetch<PassPreview>(`${gate(eventId)}/pass-mapping/preview`, { method: "POST", body: { mapping } });
export const applyPassMapping = (eventId: string) => eventsFetch<PassApplyResult>(`${gate(eventId)}/pass-mapping/apply`, { method: "POST" });

/** Keeps a field inside the page. */
export function clampField(f: BadgeField, widthMm: number, heightMm: number): BadgeField {
  const w = Math.min(f.width ?? 20, widthMm);
  const h = Math.min(f.height ?? 8, heightMm);
  const r = (n: number) => Math.round(n * 2) / 2;
  return { ...f, width: w, height: h, x: r(Math.max(0, Math.min(f.x, widthMm - w))), y: r(Math.max(0, Math.min(f.y, heightMm - h))) };
}
