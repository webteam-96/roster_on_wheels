import { describe, expect, it } from "vitest";
import { formatValue } from "./csvExport";

// AG web test bug 15: member exports printed join dates as "13 Jul 2026, 12:00 am".
describe("csvExport formatValue", () => {
  it("prints a midnight date without a time", () => {
    const out = formatValue("2026-07-13T00:00:00");
    expect(out).toContain("2026");
    expect(out).not.toMatch(/\d{1,2}:\d{2}/);
  });
  it("keeps the time on a real date-time", () => {
    expect(formatValue("2026-07-13T14:05:00")).toMatch(/\d{1,2}:05/);
  });
});
