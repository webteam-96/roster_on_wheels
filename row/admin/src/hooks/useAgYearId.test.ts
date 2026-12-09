import { describe, expect, it } from "vitest";
import { pickAgYear, resolveAgYear } from "./useAgYearId";

const years = { districtId: 1, ids: [46, 47], currentYearId: 47 };

describe("AG year settles before pages load (bug 14)", () => {
  it("waits while the AG's years are loading or belong to another district", () => {
    expect(resolveAgYear(47, null, 1)).toEqual({ yearId: null, ready: false });
    expect(resolveAgYear(47, years, 2)).toEqual({ yearId: null, ready: false });
  });

  it("a held URL year is ready at once and kept", () => {
    expect(resolveAgYear(46, years, 1)).toEqual({ yearId: 46, ready: true });
    expect(pickAgYear(46, years)).toBe(46);
  });

  it("a foreign or missing URL year is not ready and is replaced by the current, else first, held year", () => {
    expect(resolveAgYear(1, years, 1)).toEqual({ yearId: null, ready: false });
    expect(resolveAgYear(null, years, 1)).toEqual({ yearId: null, ready: false });
    expect(pickAgYear(1, years)).toBe(47);
    expect(pickAgYear(null, { ...years, currentYearId: 99 })).toBe(46);
  });

  it("an AG with no years is ready with no year (one load, no loop)", () => {
    const none = { districtId: 1, ids: [], currentYearId: null };
    expect(resolveAgYear(null, none, 1)).toEqual({ yearId: null, ready: true });
    expect(resolveAgYear(5, none, 1)).toEqual({ yearId: null, ready: true });
    expect(pickAgYear(5, none)).toBeNull();
  });
});
