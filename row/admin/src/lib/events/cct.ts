// M23 CCT, the contact and referral exchange (Events: CctAdminController, CctSessionsController under events/{eventId}/cct).
import { eventsFetch, eventsDownload } from "@/lib/events/http";
import { ev, enc, qs } from "@/lib/events/shared";

const cct = (eventId: string) => `${ev(eventId)}/cct`;

export interface CctSettings {
  groups: string[]; locked: boolean; eventTileLabel?: string | null; myTileLabel?: string | null;
  tiles: { eventTotal: string; myCct: string }; cctOn: boolean;
}
export interface SaveCctSettingsBody { groups?: string[]; locked?: boolean; eventTileLabel?: string; myTileLabel?: string }
export const CCT_GROUPS_MAX = 30;
export const CCT_LABEL_MAX = 60;

export interface CctSession { id: string; name: string; startedAt?: string | null; endedAt?: string | null; notes: number; isCurrent: boolean }
export interface CctDashboard {
  eventName: string;
  generatedAt: string;
  totals: { references: number; lastHour: number; last24h: number; withdrawn: number; referrers: number; receivers: number; members: number; participation: number; toMembers: number; toOutsiders: number };
  groups: { group: string; members: number; given: number; received: number; referrals: number; lastHour: number }[];
  topReferrers: { userId?: string | null; name: string; company?: string | null; group?: string | null; count: number }[];
  topReceivers: { userId?: string | null; name: string; company?: string | null; group?: string | null; count: number }[];
  topFlows: { from: string; to: string; count: number }[];
  recent: { id: string; fromName: string; toName: string; referredName: string; referredCompany?: string | null; withdrawn: boolean; createdAt: string }[];
  session: { id: string; name: string; isCurrent: boolean };
}
export interface CctUsage { group: string; first: number; total: number }

export const getCctSettings = (eventId: string, signal?: AbortSignal) => eventsFetch<CctSettings>(`${cct(eventId)}/settings`, { signal });
export const saveCctSettings = (eventId: string, body: SaveCctSettingsBody) => eventsFetch<CctSettings>(`${cct(eventId)}/settings`, { method: "PUT", body });
export const getCctUsage = (eventId: string, signal?: AbortSignal) => eventsFetch<CctUsage[]>(`${cct(eventId)}/usage`, { signal });
export const getCctDashboard = (eventId: string, session: string | undefined, signal?: AbortSignal) =>
  eventsFetch<CctDashboard>(`${cct(eventId)}/dashboard${qs({ session })}`, { signal });
export const getCctSessions = (eventId: string, signal?: AbortSignal) => eventsFetch<CctSession[]>(`${cct(eventId)}/sessions`, { signal });
// Start, delete and delete-referrals need the session passkey set on the Events server (Cct__SessionPasskey).
const passkeyHeader = (passkey: string) => ({ "X-Cct-Passkey": passkey });
/** Starts a new session; the current one ends. */
export const startCctSession = (eventId: string, passkey: string, name?: string) =>
  eventsFetch<CctSession>(`${cct(eventId)}/sessions`, { method: "POST", body: { name: name || undefined }, headers: passkeyHeader(passkey) });
export const deleteCctSession = (eventId: string, id: string, passkey: string) =>
  eventsFetch<{ deleted: boolean }>(`${cct(eventId)}/sessions/${enc(id)}`, { method: "DELETE", headers: passkeyHeader(passkey) });
export const deleteCctNotes = (eventId: string, session: string, passkey: string) =>
  eventsFetch<{ notes: number }>(`${cct(eventId)}/sessions/${enc(session)}/delete-notes`, { method: "POST", body: {}, headers: passkeyHeader(passkey) });
export const exportCct = (eventId: string, session: string | undefined, format: "xlsx" | "csv") =>
  eventsDownload(`${cct(eventId)}/export${qs({ session, format })}`, `cct.${format}`);
