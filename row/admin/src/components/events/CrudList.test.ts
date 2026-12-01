import { describe, expect, it } from "vitest";
import { toBody, type CrudField } from "./CrudList";

const fields: CrudField[] = [
  { key: "name", label: "Name", required: true },
  { key: "tier", label: "Tier" },
  { key: "sortOrder", label: "Order", type: "number" },
  { key: "isActive", label: "On", type: "switch" },
];

describe("CrudList toBody", () => {
  it("leaves empty optional fields out on create", () => {
    expect(toBody(fields, { name: " Acme ", tier: "", sortOrder: "", isActive: true })).toEqual({ name: "Acme", isActive: true });
  });

  it("on edit sends an emptied text field as \"\" and keeps fields the form does not show", () => {
    const row = { id: "1", name: "Acme", tier: "Gold", sortOrder: 3, isActive: true, sectorKey: "agri" };
    expect(toBody(fields, { name: "Acme", tier: "", sortOrder: "", isActive: false }, row))
      .toEqual({ id: "1", name: "Acme", tier: "", isActive: false, sectorKey: "agri" });
  });
});
