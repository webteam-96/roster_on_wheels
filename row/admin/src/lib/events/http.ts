import { saveAs } from "file-saver";
import { apiClient, publicApiClient } from "@/services/api";

/**
 * Kaizen Events through the ROW API bridge (docs/plans/2026-12-01-events-qr-integration.md, E1/E3). The admin never
 * calls Events itself: `/api/events/{path}` on the ROW API forwards to Events `/api/v1/{path}` with the signed-in
 * user's Events token. Events answers `{ ok:true, data }` or `{ ok:false, error:{ code, message, fields? } }`.
 */
export class EventsApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fields?: Record<string, string[]>) {
    super(message);
    this.name = "EventsApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const EVENTS_UNAVAILABLE = "EVENTS_UNAVAILABLE";
export const EVENTS_UNAVAILABLE_TEXT = "Events is unavailable right now. Please try again later.";
/** The link to Events is being created by another request (plan E12): retry like unavailable. */
export const EVENTS_BUSY = "EVENTS_BUSY";
/** The events_qr module is not assigned to the district / club (403). */
export const EVENTS_MODULE_OFF = "EVENTS_MODULE_OFF";
export const EVENTS_MODULE_OFF_TEXT = "Events and QR is not switched on for this district or club.";
/** The platform switch events_qr is off: the ROW API answers 404 `{ feature: "events_qr" }`. */
export const EVENTS_FEATURE_OFF = "EVENTS_FEATURE_OFF";
export const EVENTS_FEATURE_OFF_TEXT = "Events and QR is switched off.";
const FALLBACK = "Something went wrong. Please try again.";

/** RequestInit whose body may also be a plain object (axios sends it as JSON). */
export type EventsInit = Omit<RequestInit, "body"> & { body?: unknown };

/** True when Events is down or switched off (the bridge answers 503 EVENTS_UNAVAILABLE). */
export function isEventsUnavailable(err: unknown): boolean {
  return err instanceof EventsApiError && (err.code === EVENTS_UNAVAILABLE || err.code === EVENTS_BUSY || err.status === 503);
}

/** Text for an error state or alert. */
export function eventsErrorMessage(err: unknown): string {
  if (isEventsUnavailable(err)) return EVENTS_UNAVAILABLE_TEXT;
  if (err instanceof EventsApiError) return err.message || FALLBACK;
  return FALLBACK;
}

/** `data` of a success envelope; a body without an envelope (ROW-only endpoints) is returned as it is. */
export function unwrapEnvelope<T>(body: unknown): T {
  if (body && typeof body === "object" && "ok" in body) {
    const env = body as { ok: boolean; data?: T; error?: { code?: string; message?: string; fields?: Record<string, string[]> } };
    if (env.ok) return env.data as T;
    throw new EventsApiError(200, env.error?.code || "ERROR", env.error?.message || FALLBACK, env.error?.fields);
  }
  return body as T;
}

/** Any failure of a call (axios error, envelope error, network) as one EventsApiError. */
export function toEventsApiError(err: unknown): EventsApiError {
  if (err instanceof EventsApiError) return err;
  const e = err as { response?: { status?: number; data?: unknown }; message?: string } | null;
  const status = e?.response?.status ?? 0;
  if (!e?.response) return new EventsApiError(0, "NETWORK", "Could not reach the server. Check your connection and try again.");
  const data = (e.response.data ?? {}) as {
    error?: { code?: string; message?: string; fields?: Record<string, string[]> };
    code?: string;
    message?: string;
    feature?: string;
  };
  const code =
    status === 404 && data.feature === "events_qr"
      ? EVENTS_FEATURE_OFF
      : data.error?.code || data.code || (status === 503 ? EVENTS_UNAVAILABLE : `HTTP_${status}`);
  const message =
    code === EVENTS_UNAVAILABLE || code === EVENTS_BUSY
      ? EVENTS_UNAVAILABLE_TEXT
      : code === EVENTS_MODULE_OFF
        ? EVENTS_MODULE_OFF_TEXT
        : code === EVENTS_FEATURE_OFF
          ? EVENTS_FEATURE_OFF_TEXT
          : data.error?.message || (typeof data.message === "string" && data.message) || FALLBACK;
  return new EventsApiError(status, code, message, data.error?.fields);
}

export const toEventsError = toEventsApiError;

/** One call to a ROW API url (absolute path), unwrapped. Used by eventsFetch and the ROW-only events-links calls. */
export async function requestEnvelope<T>(url: string, init?: EventsInit, anonymous = false): Promise<T> {
  const body = init?.body;
  try {
    const res = await (anonymous ? publicApiClient : apiClient).request({
      url,
      method: init?.method ?? "GET",
      data: body ?? undefined,
      signal: init?.signal ?? undefined,
      headers: {
        ...(init?.headers as Record<string, string> | undefined),
        ...(typeof FormData !== "undefined" && body instanceof FormData ? { "Content-Type": "multipart/form-data" } : {}),
      },
    });
    return unwrapEnvelope<T>(res.data);
  } catch (err) {
    throw toEventsApiError(err);
  }
}

const eventsUrl = (path: string) => `/api/events/${path.replace(/^\/+/, "")}`;

/** `path` is relative to `/api/events/` (e.g. `events/{id}/form`). A JSON body is passed as a string (JSON.stringify). */
export async function eventsFetch<T>(path: string, init?: EventsInit): Promise<T> {
  return requestEnvelope<T>(eventsUrl(path), init);
}

/** True when a ROW sign-in token is stored (the key apiClient reads). */
function rowToken(): string | null {
  try {
    return typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
  } catch {
    return null;
  }
}

export function hasRowToken(): boolean {
  return !!rowToken();
}

/** The public bridge (`/api/events/public/{path}`) for the public event pages: sends the ROW token when the visitor
 *  is signed in (plan E12, members-only events and prefill), anonymous otherwise. */
export async function publicEventsFetch<T>(path: string, init?: EventsInit): Promise<T> {
  // Always the public client (it never redirects to /login): an expired ROW sign-in on a public event page must not
  // bounce the visitor; the API treats a bad token on a public route as anonymous.
  const token = rowToken();
  const withAuth = token ? { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` } } : init;
  return requestEnvelope<T>(eventsUrl(`public/${path.replace(/^\/+/, "")}`), withAuth, true);
}

/** A JSON body for eventsFetch. */
export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Downloads a file export (CSV / XLSX) through the bridge and saves it as `filename`. */
export async function eventsDownload(path: string, filename: string): Promise<void> {
  let blob: Blob;
  try {
    const res = await apiClient.get(eventsUrl(path), { responseType: "blob", timeout: 120000 });
    blob = res.data as Blob;
  } catch (err) {
    // An error body arrives as a Blob too: read it so the message is the server's.
    const data = (err as { response?: { data?: unknown } })?.response?.data;
    if (typeof Blob !== "undefined" && data instanceof Blob) {
      try {
        (err as { response: { data: unknown } }).response.data = JSON.parse(await data.text());
      } catch {
        /* not JSON: keep the generic message */
      }
    }
    throw toEventsApiError(err);
  }
  saveAs(blob, filename);
}
