import { describe, expect, it } from "vitest";
import { monthsDue } from "./monthsDue";

describe("monthsDue", () => {
  it("counts the fully past months of the Rotary year", () => {
    expect(monthsDue("2026-27", new Date(2026, 11, 9))).toBe(5); // Dec: Jul..Nov
    expect(monthsDue("2026-27", new Date(2026, 6, 15))).toBe(0); // July: nothing due yet
    expect(monthsDue("2026-27", new Date(2027, 0, 1))).toBe(6); // Jan: Jul..Dec
  });
  it("is 12 for a past year, 0 for a future or unknown one", () => {
    expect(monthsDue("2024-25", new Date(2026, 11, 9))).toBe(12);
    expect(monthsDue("2027-28", new Date(2026, 11, 9))).toBe(0);
    expect(monthsDue(undefined)).toBe(0);
  });
});
