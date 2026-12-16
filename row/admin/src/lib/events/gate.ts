// M18 gate (Events: GateCategoriesController, GateLimitsController, GateSettingsController, ScannerBoothsController,
// GateScansController, GateReportsController; all under events/{eventId}/gate). Booth WhatsApp-on-scan is never shown
// or sent from ROW.
import { eventsFetch, eventsDownload } from "@/lib/events/http";
import { ev, enc, qs, type Paged } from "@/lib/events/shared";
import type { Category } from "@/lib/events/badges";

export type { Category };
const gate = (eventId: string) => `${ev(eventId)}/gate`;

export interface GateSettings { badgesEnabled: boolean; badgeCount: number; loginCode?: string | null }
export interface GateStats {
  totalBadges: number; activeBadges: number; checkedIn: number; totalScans: number; todayScans: number;
  byStatus: Record<string, number>; booths: { boothId: string; name: string; type: string; total: number; today: number }[];
}
export interface SaveCategoryBody { name?: string; color?: string | null; description?: string | null; displayOrder?: number }

export interface LimitMatrix {
  booths: { id: string; name: string; type: string }[];
  categories: { id: string; name: string }[];
  boothTypes: string[];
  boothCategory: { boothId: string; categoryId: string; limit: number | null }[];
  categoryType: { categoryId: string; boothType: string; limit: number | null }[];
}
export interface LimitCell { level: "booth_category" | "category_type"; boothId?: string; categoryId: string; boothType?: string; limit: number | null }

export const BOOTH_TYPES = ["entry", "exit", "meal", "drinks", "kit", "gift", "tshirt", "lounge", "snacks", "photo", "custom"] as const;
export interface Booth {
  id: string; name: string; type: string; username: string; isActive: boolean; allowedCategoryIds: string[];
  lockedUntil: string | null; lastLoginAt: string | null; createdAt: string;
}
export interface SaveBoothBody { name?: string; type?: string; username?: string; password?: string; isActive?: boolean; allowedCategoryIds?: string[] }
/** A sign-in name made from the scanner's name; the Events server wants 3 to 50 letters, digits, '.', '-' or '_'. */
export function boothUsername(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return slug.length >= 3 ? slug : `scanner-${slug || Math.random().toString(36).slice(2, 8)}`;
}
export interface BoothCredentials { username: string; password: string; eventSlug: string }

export const SCAN_STATUSES = ["success", "limit_exceeded", "unauthorized", "invalid", "unregistered", "voided"] as const;
export const SCAN_STATUS_LABELS: Record<string, string> = {
  success: "Allowed", limit_exceeded: "Limit reached", unauthorized: "Not allowed here", invalid: "Invalid code", unregistered: "Not registered", voided: "Voided badge",
};
export interface ScanLogRow {
  id: string; scannedAt: string; boothId: string; boothName: string | null; code: string | null; name: string | null;
  status: string; kind: string; scanNumber: number | null; reason: string | null; voided: boolean;
}
export interface ScanLogFilters { boothId?: string; status?: string; from?: string; to?: string; page?: number }

export interface GateTotals { badgesEnabled: boolean; registrants: number; checkedIn: number; checkInRatePercent: number; totalScans: number }
export interface GateScanFeedRow { scanId: string; at: string; boothName: string; code: string | null; name: string | null; status: string; kind: string }
export interface GateLive {
  badgesEnabled: boolean;
  realtime: { registrants: number; checkedIn: number; ratePercent: number; scansToday: number; lastHour: number; last5Minutes: number; perMinute: number; busiestBoothToday: { name: string; scans: number } | null; asOf: string };
  feed: GateScanFeedRow[];
  cursor: string | null;
}
export interface GateSummaryReport {
  totals: GateTotals;
  booths: { boothId: string; name: string; type: string }[];
  rows: Paged<{ badgeId: string; code: string; name: string | null; categories: { id: string; name: string }[]; totalScans: number; perBooth: { boothId: string; count: number }[] }>;
}
export interface GateAnalytics {
  date: string;
  totals: GateTotals;
  hourly: { hour: number; scans: number }[];
  daily: { day: string; scans: number; newCheckIns: number }[];
  byBooth: { boothId: string; name: string; type: string; scans: number; today: number }[];
  byStatus: Record<string, number>;
  byCategory: { categoryId: string | null; name: string; people: number; checkedIn: number; ratePercent: number }[];
}

export const getGateSettings = (eventId: string, signal?: AbortSignal) => eventsFetch<GateSettings>(`${gate(eventId)}/settings`, { signal });
export const saveGateSettings = (eventId: string, body: { badgesEnabled?: boolean; loginCode?: string }) =>
  eventsFetch<GateSettings>(`${gate(eventId)}/settings`, { method: "PUT", body });
export const getGateStats = (eventId: string, signal?: AbortSignal) => eventsFetch<GateStats>(`${gate(eventId)}/stats`, { signal });

export const getCategories = (eventId: string, signal?: AbortSignal) => eventsFetch<Category[]>(`${gate(eventId)}/categories`, { signal });
export const saveCategory = (eventId: string, id: string | null, body: SaveCategoryBody) =>
  id ? eventsFetch<Category>(`${gate(eventId)}/categories/${enc(id)}`, { method: "PUT", body }) : eventsFetch<Category>(`${gate(eventId)}/categories`, { method: "POST", body });
export const deleteCategory = (eventId: string, id: string) => eventsFetch<unknown>(`${gate(eventId)}/categories/${enc(id)}`, { method: "DELETE" });

export const getLimits = (eventId: string, signal?: AbortSignal) => eventsFetch<LimitMatrix>(`${gate(eventId)}/limits`, { signal });
export const saveLimits = (eventId: string, cells: LimitCell[]) => eventsFetch<LimitMatrix>(`${gate(eventId)}/limits`, { method: "PUT", body: { cells } });

export const getBooths = (eventId: string, signal?: AbortSignal) => eventsFetch<Booth[]>(`${gate(eventId)}/booths`, { signal });
export const updateBooth = (eventId: string, id: string, body: SaveBoothBody) =>
  eventsFetch<Booth>(`${gate(eventId)}/booths/${enc(id)}`, { method: "PUT", body });
/** A new booth answers with its sign-in once; it is shown and never stored. */
export const createBooth = (eventId: string, body: SaveBoothBody) =>
  eventsFetch<{ id: string; booth: Booth; credentials: BoothCredentials }>(`${gate(eventId)}/booths`, { method: "POST", body });
export const deleteBooth = (eventId: string, id: string) => eventsFetch<unknown>(`${gate(eventId)}/booths/${enc(id)}`, { method: "DELETE" });
export const resetBoothPassword = (eventId: string, id: string) =>
  eventsFetch<BoothCredentials>(`${gate(eventId)}/booths/${enc(id)}/credentials/reset`, { method: "POST", body: {} });

export const getScanLog = (eventId: string, f: ScanLogFilters, signal?: AbortSignal) =>
  eventsFetch<Paged<ScanLogRow>>(`${gate(eventId)}/scans${qs({ ...f })}`, { signal });
export const exportScanLog = (eventId: string, f: ScanLogFilters) =>
  eventsDownload(`${gate(eventId)}/scans/export${qs({ ...f, page: undefined })}`, "scan-log.xlsx");

export const getGateLive = (eventId: string, after: string | null, signal?: AbortSignal) =>
  eventsFetch<GateLive>(`${gate(eventId)}/live${qs({ after })}`, { signal });
export const getGateSummary = (eventId: string, q: { categoryId?: string; boothId?: string; checkedIn?: "yes" | "no"; q?: string; page?: number }, signal?: AbortSignal) =>
  eventsFetch<GateSummaryReport>(`${gate(eventId)}/reports/summary${qs({ ...q, pageSize: 25 })}`, { signal });
export const getGateAnalytics = (eventId: string, q: { from?: string; to?: string }, signal?: AbortSignal) =>
  eventsFetch<GateAnalytics>(`${gate(eventId)}/analytics${qs(q)}`, { signal });
export const exportGateReport = (eventId: string, kind: "summary" | "attendees", format: "xlsx" | "csv", categoryId?: string) =>
  eventsDownload(`${gate(eventId)}/reports/${kind}/export${qs({ format, categoryId })}`, `${kind === "summary" ? "scan-summary" : "attendees"}.${format}`);
