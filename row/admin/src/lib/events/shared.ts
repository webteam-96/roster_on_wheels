// Helpers shared by the event module clients (messaging, badges, gate, content, exhibitors, engagement, cct, analytics).
import { apiClient } from "@/services/api";
import { EventsApiError } from "@/lib/events/http";

/** Events' page shape for offset lists (PagedResult). */
export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Events' page shape for cursor lists (PageDto). */
export interface CursorPage<T> {
  items: T[];
  nextCursor?: string | null;
}

export type QueryValue = string | number | boolean | null | undefined;

/** "?a=1&b=x" from the set values only, or "". */
export function qs(query: Record<string, QueryValue>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const ev = (eventId: string) => `events/${encodeURIComponent(eventId)}`;
export const enc = encodeURIComponent;

/** A file from the bridge as a Blob (badge previews shown on screen, not saved). */
export async function eventsBlob(path: string, body?: unknown): Promise<Blob> {
  try {
    const res = await apiClient.request({
      url: `/api/events/${path}`,
      method: body === undefined ? "GET" : "POST",
      data: body,
      responseType: "blob",
      timeout: 120000,
    });
    return res.data as Blob;
  } catch (e) {
    const err = e as { response?: { status?: number; data?: unknown } };
    let message = "Could not load the file.";
    if (err?.response?.data instanceof Blob) {
      try { message = JSON.parse(await err.response.data.text())?.error?.message ?? message; } catch { /* not JSON */ }
    }
    throw new EventsApiError(err?.response?.status ?? 503, "ERROR", message);
  }
}

/** Splits "a, b\nc" into ["a","b","c"]. */
export const splitList = (s: string): string[] => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
