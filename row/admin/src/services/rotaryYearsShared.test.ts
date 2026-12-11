import { describe, it, expect, vi } from "vitest";

// Several parts of one screen ask for the Rotary years at the same moment: they must share one request,
// each with its own array, and nothing may be kept once the request has answered.
const h = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("axios", () => {
  const instance = () => ({
    get: h.get, post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
    defaults: { headers: { common: {} } },
  });
  return { default: { create: instance, isAxiosError: () => false }, isAxiosError: () => false };
});

import { getRotaryYears } from "./api";

describe("getRotaryYears", () => {
  it("shares one request between callers that overlap, and asks again afterwards", async () => {
    h.get.mockResolvedValue({ data: [{ id: 47, yearLabel: "2026-27", isCurrent: true }] });
    const [a, b] = await Promise.all([getRotaryYears(), getRotaryYears()]);
    expect(h.get).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a).not.toBe(b); // one caller sorting its list must not reorder another's

    await getRotaryYears();
    expect(h.get).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed request", async () => {
    h.get.mockReset();
    h.get.mockRejectedValueOnce(new Error("offline"));
    await expect(getRotaryYears()).rejects.toThrow("offline");
    h.get.mockResolvedValue({ data: [] });
    await expect(getRotaryYears()).resolves.toEqual([]);
  });
});
