import { describe, expect, it } from "vitest";
import { splitLabel } from "./featureLabel";

describe("splitLabel", () => {
  it("splits on the first colon", () => {
    expect(splitLabel("Service hours: member hours, officer approval, contributions, reports"))
      .toEqual({ name: "Service hours", detail: "member hours, officer approval, contributions, reports" });
  });
  it("splits a trailing parenthesis", () => {
    expect(splitLabel("Grants (district grant cycles and club applications)"))
      .toEqual({ name: "Grants", detail: "district grant cycles and club applications" });
  });
  it("keeps a plain label whole", () => {
    expect(splitLabel("AI Assistant")).toEqual({ name: "AI Assistant", detail: null });
    expect(splitLabel("OCV / Governor visit")).toEqual({ name: "OCV / Governor visit", detail: null });
  });
});
