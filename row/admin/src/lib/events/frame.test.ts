import { describe, expect, it } from "vitest";
import { eventsTarget, isPlatformPath, knownScope, rememberEventOrg, rememberOrgScope } from "./frame";
import { orgName } from "./orgs";
import { mayOpen } from "@/components/RoleGate";

describe("events open inside the dashboard they belong to", () => {
  it("reads the org or the event from the address", () => {
    expect(eventsTarget("/events/org/o1/groups")).toEqual({ orgId: "o1" });
    expect(eventsTarget("/events/e1/form")).toEqual({ eventId: "e1" });
    expect(eventsTarget("/events/manage")).toEqual({});
    expect(eventsTarget("/events/approvals")).toEqual({});
  });

  it("finds the district or club once the org is known", () => {
    expect(knownScope("/events/e1")).toBeUndefined();
    rememberEventOrg("e1", "o1");
    rememberOrgScope("o1", { scopeType: "district", scopeId: 7 });
    expect(knownScope("/events/e1/badges")).toEqual({ scopeType: "district", scopeId: 7 });
    expect(knownScope("/events/org/o2")).toBeUndefined();
  });

  it("keeps all districts and clubs and the approvals for Super Admins", () => {
    const admin = { isSuperAdmin: false, roles: ["Admin"], scopedRoles: [] };
    for (const path of ["/events/manage", "/events/approvals"]) {
      expect(isPlatformPath(path)).toBe(true);
      expect(mayOpen(path, admin)).toBe(false);
      expect(mayOpen(path, { ...admin, isSuperAdmin: true })).toBe(true);
    }
    expect(mayOpen("/events/org/o1", admin)).toBe(true);
  });

  it("shows a district or club by its own name", () => {
    expect(orgName("District 5656 (ROW district 1)")).toBe("District 5656");
    expect(orgName("Thane (West) (ROW club 12)")).toBe("Thane (West)");
    expect(orgName(null)).toBe("");
  });
});
