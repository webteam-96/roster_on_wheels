import { describe, expect, it, vi } from "vitest";

const request = vi.fn();
const publicRequest = vi.fn();
vi.mock("@/services/api", () => ({
  apiClient: { request: (...a: unknown[]) => request(...a), get: vi.fn() },
  publicApiClient: { request: (...a: unknown[]) => publicRequest(...a) },
}));
vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

import {
  EVENTS_FEATURE_OFF, EVENTS_MODULE_OFF, EventsApiError, eventsErrorMessage, eventsFetch, isEventsUnavailable, json, publicEventsFetch,
  toEventsApiError, unwrapEnvelope,
} from "./http";

describe("unwrapEnvelope", () => {
  it("returns data of a success envelope", () => {
    expect(unwrapEnvelope({ ok: true, data: { id: "e1" } })).toEqual({ id: "e1" });
  });
  it("throws the envelope error with its code and fields", () => {
    try {
      unwrapEnvelope({ ok: false, error: { code: "VALIDATION", message: "Name is required.", fields: { name: ["Required"] } } });
      throw new Error("no throw");
    } catch (e) {
      expect(e).toBeInstanceOf(EventsApiError);
      expect((e as EventsApiError).code).toBe("VALIDATION");
      expect((e as EventsApiError).fields).toEqual({ name: ["Required"] });
    }
  });
  it("passes a plain body through (ROW-only endpoints)", () => {
    expect(unwrapEnvelope([{ scopeId: 1 }])).toEqual([{ scopeId: 1 }]);
  });
});

describe("toEventsApiError", () => {
  it("maps an HTTP error envelope", () => {
    const e = toEventsApiError({ response: { status: 403, data: { ok: false, error: { code: "FORBIDDEN", message: "You do not have access." } } } });
    expect([e.status, e.code, e.message]).toEqual([403, "FORBIDDEN", "You do not have access."]);
  });
  it("maps 503 to EVENTS_UNAVAILABLE with a plain message", () => {
    const e = toEventsApiError({ response: { status: 503, data: {} } });
    expect(e.code).toBe("EVENTS_UNAVAILABLE");
    expect(isEventsUnavailable(e)).toBe(true);
    expect(e.message).toMatch(/unavailable/);
  });
  it("maps the ROW-shaped 503 body", () => {
    expect(toEventsApiError({ response: { status: 503, data: { code: "EVENTS_UNAVAILABLE", message: "x" } } }).code).toBe("EVENTS_UNAVAILABLE");
  });
  it("maps a network failure", () => {
    const e = toEventsApiError({ message: "Network Error" });
    expect([e.status, e.code]).toEqual([0, "NETWORK"]);
  });
});

describe("eventsFetch", () => {


  it("calls the bridge path and unwraps data", async () => {
    request.mockResolvedValueOnce({ data: { ok: true, data: { version: 3 } } });
    await expect(eventsFetch("/events/abc/form", json("PUT", { a: 1 }))).resolves.toEqual({ version: 3 });
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ url: "/api/events/events/abc/form", method: "PUT", data: '{"a":1}' }));
  });

  it("throws EventsApiError on 503", async () => {
    request.mockImplementationOnce(() => Promise.reject(Object.assign(new Error("Request failed"), { response: { status: 503, data: { ok: false, error: { code: "EVENTS_UNAVAILABLE", message: "down" } } } })));
    const err = await eventsFetch("events").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EventsApiError);
    expect(err).toMatchObject({ status: 503, code: "EVENTS_UNAVAILABLE" });
  });
});

describe("E12 module error codes", () => {
  it("maps 403 EVENTS_MODULE_OFF to the module-off text", () => {
    const e = toEventsApiError({ response: { status: 403, data: { code: "EVENTS_MODULE_OFF", message: "Events and QR is not assigned to this club." } } });
    expect([e.status, e.code, e.message]).toEqual([403, EVENTS_MODULE_OFF, "Events and QR is not switched on for this district or club."]);
    expect(isEventsUnavailable(e)).toBe(false);
  });
  it("maps the bridge's enveloped EVENTS_MODULE_OFF the same way", () => {
    const e = toEventsApiError({ response: { status: 403, data: { ok: false, error: { code: "EVENTS_MODULE_OFF", message: "x" } } } });
    expect(eventsErrorMessage(e)).toBe("Events and QR is not switched on for this district or club.");
  });
  it("treats 503 EVENTS_BUSY as unavailable (retry)", () => {
    const e = toEventsApiError({ response: { status: 503, data: { ok: false, error: { code: "EVENTS_BUSY", message: "being created" } } } });
    expect(isEventsUnavailable(e)).toBe(true);
    expect(eventsErrorMessage(e)).toMatch(/unavailable/);
  });
  it("maps the platform switch 404 { feature: events_qr } to switched off", () => {
    const e = toEventsApiError({ response: { status: 404, data: { message: "This feature is not available.", feature: "events_qr" } } });
    expect([e.code, e.message]).toEqual([EVENTS_FEATURE_OFF, "Events and QR is switched off."]);
  });
  it("leaves a 404 of another feature or a plain 404 alone", () => {
    expect(toEventsApiError({ response: { status: 404, data: { feature: "grants", message: "No." } } }).code).toBe("HTTP_404");
  });
});

describe("publicEventsFetch", () => {
  it("always uses the public client; sends the ROW token only when signed in", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null });
    publicRequest.mockResolvedValueOnce({ data: { ok: true, data: 1 } });
    await publicEventsFetch("events/x");
    const anon = publicRequest.mock.calls.at(-1)![0];
    expect(anon.url).toBe("/api/events/public/events/x");
    expect(anon.headers.Authorization).toBeUndefined();

    store.set("auth_token", "t");
    publicRequest.mockResolvedValueOnce({ data: { ok: true, data: 2 } });
    await expect(publicEventsFetch("events/y")).resolves.toBe(2);
    const signed = publicRequest.mock.calls.at(-1)![0];
    expect(signed.url).toBe("/api/events/public/events/y");
    expect(signed.headers.Authorization).toBe("Bearer t");
    expect(request).not.toHaveBeenCalledWith(expect.objectContaining({ url: "/api/events/public/events/y" })); // never the redirecting client
    vi.unstubAllGlobals();
  });
});
