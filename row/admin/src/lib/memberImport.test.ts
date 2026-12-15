import { describe, expect, it } from "vitest";
import { cellText, mapMemberRows } from "./memberImport";

describe("mapMemberRows", () => {
  it("reads the columns whatever their order, and keeps each row's line in the file", () => {
    const rows = mapMemberRows([["E-mail", "Full Name", "Rotary ID"], ["a@example.org", "Ana", 123], ["", "", ""], ["b@example.org", "Ben", ""]]);
    expect(rows.map((r) => [r.row, r.name, r.email, r.rotaryId])).toEqual([[2, "Ana", "a@example.org", "123"], [4, "Ben", "b@example.org", ""]]);
  });

  it("joins first and last name when there is no name column", () => {
    expect(mapMemberRows([["First name", "Last name", "Email"], ["Ana", "Example", "a@example.org"]])[0].name).toBe("Ana Example");
  });

  it("sends a real date as year-month-day and leaves a typed date alone", () => {
    expect(cellText(new Date(2024, 6, 31))).toBe("2024-07-31");
    expect(cellText(new Date(2024, 6, 30, 23, 59, 50))).toBe("2024-07-31");
    expect(cellText("05/06/2020")).toBe("05/06/2020");
  });
});
