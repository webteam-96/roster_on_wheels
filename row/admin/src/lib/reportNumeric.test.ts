import { describe, expect, it } from "vitest";
import { withNumericColumns } from "./reportNumeric";

describe("withNumericColumns", () => {
  const cols = [
    { key: "clubName", label: "Club" },
    { key: "clubId", label: "Club ID" },
    { key: "districtNumber", label: "District" },
    { key: "projectCount", label: "Projects" },
    { key: "cost", label: "Cost" },
    { key: "theme", label: "Template" },
    { key: "filePath", label: "Document", hyperlink: true },
  ];

  it("marks counts and amounts, leaves ids, district numbers, text and links alone", () => {
    const out = withNumericColumns(cols, [
      { clubName: "A", clubId: 12, districtNumber: "5656", projectCount: 4, cost: "1500.50", theme: "Classic", filePath: "1" },
      { clubName: "B", clubId: 13, districtNumber: "5657", projectCount: 0, cost: null, theme: "", filePath: "2" },
    ]);
    expect(out.filter((c) => c.numeric).map((c) => c.key)).toEqual(["projectCount", "cost"]);
  });

  it("keeps a column as text when one value is not a plain number", () => {
    const out = withNumericColumns(cols, [
      { projectCount: "007", cost: "N/A", theme: "2024" },
      { projectCount: 3, cost: 10, theme: "Classic" },
    ]);
    expect(out.some((c) => c.numeric)).toBe(false);
  });

  it("does not mark an empty column", () => {
    expect(withNumericColumns(cols, [{ clubName: "A" }]).some((c) => c.numeric)).toBe(false);
  });
});
