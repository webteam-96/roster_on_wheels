import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", () => ({ apiClient: {}, publicApiClient: {} }));
vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

import { sponsorTiers, type AdminSponsor } from "./content";
import { setupHref, setupLabel } from "./setup";
import { choiceOf, choiceToRole, teamRoleLabel } from "./team";

const sponsor = (name: string, tier: string | null): AdminSponsor =>
  ({ id: name, name, tier, sortOrder: 0, isActive: true, showBannerOnHome: false });

describe("Events catch-up 14 Dec", () => {
  it("links each setup item to its ROW page and names unknown items by key", () => {
    expect(setupHref("badges.booths", "e1")).toBe("/events/e1/gate?tab=booths");
    expect(setupHref("badges.delivery", "e1")).toBe("/events/e1/badges?tab=send");
    expect(setupHref("event.details", "e1")).toBe("/events/e1/edit");
    expect(setupHref("new.item", "e1")).toBeUndefined();
    expect(setupLabel("new.item")).toBe("new.item");
  });

  it("maps team choices to a role and lanes, and back", () => {
    expect(choiceToRole("operations_lead")).toEqual({ role: "event_admin", lanes: ["badges"] });
    expect(choiceToRole("event_admin")).toEqual({ role: "event_admin", lanes: [] });
    expect(choiceToRole("scanner")).toEqual({ role: "scanner", lanes: [] });
    expect(choiceOf("event_admin", null)).toBe("event_admin");
    expect(choiceOf("event_admin", ["badges", "event", "registration"])).toBe("event_admin");
    expect(choiceOf("event_admin", ["registration"])).toBe("registration_lead");
    expect(choiceOf("event_admin", ["event", "badges"])).toBeNull();
    expect(teamRoleLabel("event_admin", ["event", "badges"])).toBe("Event admin: Event and app, Badges and gate");
    expect(teamRoleLabel("scanner")).toBe("Scanner volunteer");
  });

  it("orders sponsor tiers by the saved order, then by first sponsor", () => {
    const rows = [sponsor("a", "Gold"), sponsor("b", " silver "), sponsor("c", null), sponsor("d", "GOLD"), sponsor("e", "Bronze")];
    expect(sponsorTiers(rows)).toEqual([{ key: "gold", label: "Gold" }, { key: "silver", label: "silver" }, { key: "bronze", label: "Bronze" }]);
    expect(sponsorTiers(rows, ["bronze", "gold"]).map((t) => t.key)).toEqual(["bronze", "gold", "silver"]);
  });
});
