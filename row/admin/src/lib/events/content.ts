// M20 content & programme (Events: EventSessionsController, EventScheduleController, EventSponsorsController,
// EventContentSettingsController, zones in EventExhibitorsController, event features on PUT events/{id}).
// Platform banners and the platform About page are Kaizen-only (platform/** is blocked by the bridge).
import { eventsFetch } from "@/lib/events/http";
import { ev, enc } from "@/lib/events/shared";

export interface AdminSession {
  id: string; title: string; description?: string | null; speakerName: string; speakerTitle?: string | null; speakerPhotoUrl?: string | null;
  startAt: string; endAt?: string | null; zone?: string | null; sortOrder: number;
}
export type SaveSessionBody = Partial<{ title: string; description: string; speakerName: string; speakerTitle: string; speakerPhotoUrl: string; startAt: string; endAt: string; zone: string; sortOrder: number }>;

export interface AdminScheduleItem { id: string; title: string; description?: string | null; startAt: string; endAt?: string | null; sortOrder: number }
export type SaveScheduleItemBody = Partial<{ title: string; description: string; startAt: string; endAt: string; sortOrder: number }>;

export interface AdminSponsor {
  id: string; name: string; logoUrl?: string | null; tier?: string | null; website?: string | null; description?: string | null;
  sortOrder: number; isActive: boolean; bannerUrl?: string | null; showBannerOnHome: boolean; contactEmail?: string | null; contactPhone?: string | null;
}
export type SaveSponsorBody = Partial<{ name: string; logoUrl: string; bannerUrl: string; showBannerOnHome: boolean; tier: string; website: string; description: string; isActive: boolean; contactEmail: string; contactPhone: string }>;

export interface ContentSettings {
  gallery: string[];
  stats: { exhibitors?: string | null; delegates?: string | null; visitors?: string | null };
  secretariat: { phone?: string | null; email?: string | null; web?: string | null };
  sponsorsButton: boolean;
  sponsorOrder: "custom" | "az";
  sponsorLayouts: Record<string, "cards" | "list">;
  /** The sponsor tiers top first, lower-cased ([] = the order of each tier's first sponsor). Events f198661b. */
  sponsorTierOrder?: string[];
}
export type SaveContentSettingsBody = Partial<Omit<ContentSettings, "sponsorLayouts" | "sponsorTierOrder">>;
export const GALLERY_MAX = 30;

export interface Zone { id: string; name: string; code?: string | null; color?: string | null; hall?: string | null; sortOrder: number }
export type SaveZoneBody = Partial<{ name: string; code: string; color: string; hall: string; sortOrder: number }>;

export interface ContentImportResult { total: number; created: number; errors: number; rows: { row: number; label?: string; name?: string; outcome: string; message?: string | null }[]; dryRun: boolean }
export type ContentImportKind = "sessions" | "schedule" | "sponsors";

/** Event feature keys in the admin order (EventFeatures.All). Only a custom event picks its own. */
export const FEATURES: { key: string; label: string; needs?: string }[] = [
  { key: "exhibitors", label: "Exhibitors" },
  { key: "qr_scan", label: "Stall QR scan", needs: "exhibitors" },
  { key: "enquiries", label: "Enquiries", needs: "exhibitors" },
  { key: "reviews", label: "Reviews", needs: "exhibitors" },
  { key: "meetings", label: "Meetings", needs: "exhibitors" },
  { key: "schedule", label: "Schedule" },
  { key: "sessions", label: "Sessions and speakers" },
  { key: "visitor_registration", label: "Visitor registration" },
  { key: "members", label: "Member list" },
  { key: "cct", label: "CCT (contact exchange)", needs: "members" },
  { key: "qr_badge", label: "QR badges", needs: "members" },
  { key: "sponsors", label: "Sponsors" },
  { key: "announcements", label: "Announcements" },
];
export interface EventFeaturesView { id: string; kind: string; features: string[] }

type Part = "sessions" | "schedule" | "sponsors";
const list = <T,>(eventId: string, part: Part, signal?: AbortSignal) => eventsFetch<T[]>(`${ev(eventId)}/${part}`, { signal });
const save = <T,>(eventId: string, part: Part, id: string | null, body: unknown) =>
  eventsFetch<T>(id ? `${ev(eventId)}/${part}/${enc(id)}` : `${ev(eventId)}/${part}`, { method: id ? "PUT" : "POST", body });
const remove = (eventId: string, part: Part, id: string) => eventsFetch<unknown>(`${ev(eventId)}/${part}/${enc(id)}`, { method: "DELETE" });

export const getSessions = (eventId: string, signal?: AbortSignal) => list<AdminSession>(eventId, "sessions", signal);
export const saveSession = (eventId: string, id: string | null, body: SaveSessionBody) => save<AdminSession>(eventId, "sessions", id, body);
export const deleteSession = (eventId: string, id: string) => remove(eventId, "sessions", id);

export const getSchedule = (eventId: string, signal?: AbortSignal) => list<AdminScheduleItem>(eventId, "schedule", signal);
export const saveScheduleItem = (eventId: string, id: string | null, body: SaveScheduleItemBody) => save<AdminScheduleItem>(eventId, "schedule", id, body);
export const deleteScheduleItem = (eventId: string, id: string) => remove(eventId, "schedule", id);

export const getSponsors = (eventId: string, signal?: AbortSignal) => list<AdminSponsor>(eventId, "sponsors", signal);
export const saveSponsor = (eventId: string, id: string | null, body: SaveSponsorBody) => save<AdminSponsor>(eventId, "sponsors", id, body);
export const deleteSponsor = (eventId: string, id: string) => remove(eventId, "sponsors", id);
export const orderSponsors = (eventId: string, ids: string[]) => eventsFetch<AdminSponsor[]>(`${ev(eventId)}/sponsors/order`, { method: "PUT", body: { ids } });
/** The order of the sponsor tiers in the app, in both the custom and the A to Z sponsor order (keys as sponsorTiers gives). */
export const saveSponsorTierOrder = (eventId: string, tiers: string[]) =>
  eventsFetch<{ tiers: string[] }>(`${ev(eventId)}/sponsors/tier-order`, { method: "PUT", body: { tiers } });

/** The tiers that have sponsors, in the app's order: saved order first, then the rest by their first sponsor (Events'
 * SponsorOrdering rule). key = trimmed, lower-cased (what Events stores); label as the first sponsor spells it. */
export function sponsorTiers(rows: AdminSponsor[], tierOrder: string[] = []): { key: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const s of rows) {
    const label = s.tier?.trim();
    if (label && !seen.has(label.toLowerCase())) seen.set(label.toLowerCase(), label);
  }
  const rank = (k: string) => (tierOrder.includes(k) ? tierOrder.indexOf(k) : Number.MAX_SAFE_INTEGER);
  return [...seen].map(([key, label]) => ({ key, label })).sort((a, b) => rank(a.key) - rank(b.key));
}

/** A dry run checks the file and writes nothing. */
export function importContent(eventId: string, kind: ContentImportKind, file: File, dryRun: boolean) {
  const form = new FormData();
  form.append("file", file);
  form.append("dryRun", String(dryRun));
  if (kind === "schedule") form.append("replaceDays", "true");
  return eventsFetch<ContentImportResult>(`${ev(eventId)}/${kind}/import`, { method: "POST", body: form });
}

export const getContentSettings = (eventId: string, signal?: AbortSignal) => eventsFetch<ContentSettings>(`${ev(eventId)}/content-settings`, { signal });
export const saveContentSettings = (eventId: string, body: SaveContentSettingsBody) =>
  eventsFetch<ContentSettings>(`${ev(eventId)}/content-settings`, { method: "PUT", body });

export const getZones = (eventId: string, signal?: AbortSignal) => eventsFetch<Zone[]>(`${ev(eventId)}/zones`, { signal });
export const saveZone = (eventId: string, id: string | null, body: SaveZoneBody) =>
  eventsFetch<Zone>(id ? `${ev(eventId)}/zones/${enc(id)}` : `${ev(eventId)}/zones`, { method: id ? "PUT" : "POST", body });
export const deleteZone = (eventId: string, id: string) => eventsFetch<unknown>(`${ev(eventId)}/zones/${enc(id)}`, { method: "DELETE" });

export const getEventFeatures = (eventId: string, signal?: AbortSignal) => eventsFetch<EventFeaturesView>(ev(eventId), { signal });
export const saveEventFeatures = (eventId: string, features: string[]) => eventsFetch<EventFeaturesView>(ev(eventId), { method: "PUT", body: { features } });
