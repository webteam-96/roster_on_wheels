// M24 for part 1: event overview figures and registration reports. Shapes from
// Kaizen.Application/Reports/EventAnalyticsDtos.cs (payment parts are not read: payments wait for Stripe).
import { eventsFetch } from "./http";

export interface EventAnalytics {
  range: { from: string; to: string };
  byStatus: Record<string, number>;
  bySource: Record<string, number>;
  daily: { day: string; registrations: number; confirmed: number }[];
  coupons: { code: string; uses: number }[];
}

export const getEventAnalytics = (eventId: string, from?: string, to?: string) => {
  const p = new URLSearchParams();
  if (from) p.set("from", from);
  if (to) p.set("to", to);
  const q = p.toString();
  return eventsFetch<EventAnalytics>(`events/${encodeURIComponent(eventId)}/analytics${q ? `?${q}` : ""}`);
};

export const SOURCE_LABEL: Record<string, string> = {
  web: "Web form", app: "App", admin: "Added by admin", google_form: "Google Form", import: "Import", kiosk: "Kiosk",
};
