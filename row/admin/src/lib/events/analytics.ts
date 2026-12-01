// M24 event analytics (Events: EventAnalyticsController, GateReportsController analytics, registration summary,
// registration export). Payment figures wait for the Stripe phase and are not read here.
import { eventsFetch, eventsDownload } from "@/lib/events/http";
import { ev, qs } from "@/lib/events/shared";
import type { GateAnalytics } from "@/lib/events/gate";

export type { GateAnalytics };

export interface EventAnalytics {
  range: { from: string; to: string };
  byStatus: Record<string, number>;
  bySource: Record<string, number>;
  daily: { day: string; registrations: number; confirmed: number }[];
  coupons: { code: string; uses: number }[];
}
export interface RegistrationSummary { total: number; today: number; last7Days: number; daily14: { day: string; count: number }[] }
export interface Range { from?: string; to?: string }

export const getEventAnalytics = (eventId: string, r: Range, signal?: AbortSignal) =>
  eventsFetch<EventAnalytics>(`${ev(eventId)}/analytics${qs({ ...r })}`, { signal });
export const getRegistrationSummary = (eventId: string, signal?: AbortSignal) =>
  eventsFetch<RegistrationSummary>(`${ev(eventId)}/registrations/summary`, { signal });
export const getGateAnalytics = (eventId: string, r: Range, signal?: AbortSignal) =>
  eventsFetch<GateAnalytics>(`${ev(eventId)}/gate/analytics${qs({ ...r })}`, { signal });
export const exportRegistrations = (eventId: string, format: "xlsx" | "csv", status?: string) =>
  eventsDownload(`${ev(eventId)}/registrations/export${qs({ format, status })}`, `registrations.${format}`);
