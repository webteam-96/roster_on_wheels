import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", () => ({ apiClient: {}, publicApiClient: {} }));
vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

import { FORM_TEMPLATES, applyTemplate, newFieldId } from "./forms";
import { membersCsv } from "./members";
import { pageErrors, safeUrl } from "./public";

describe("events helpers", () => {
  it("quotes CSV cells that need it", () => {
    expect(membersCsv([{ name: 'Rao, "Ravi"', phone: "98", email: "" }])).toBe('name,phone,email\r\n"Rao, ""Ravi""",98,');
  });
  it("gives field keys from the type, numbering repeats", () => {
    expect(newFieldId("text", [{ id: "text" }, { id: "text_2" }])).toBe("text_3");
    expect(applyTemplate(FORM_TEMPLATES[0]).fields.map((f) => f.id)).toEqual(["name", "email", "phone", "text"]);
  });
  it("checks only the shown fields of a page", () => {
    expect(pageErrors(["a", "b", "c"], ["b"], { a: "Required", b: "Required", d: "x" })).toEqual({ a: "Required" });
  });
  it("allows only http(s) links", () => {
    expect(safeUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeUrl("https://x.test/a.png")).toBe("https://x.test/a.png");
  });
});
