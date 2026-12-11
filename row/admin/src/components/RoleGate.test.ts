import { describe, expect, it } from "vitest";
import { clubDistrictNeeded, mayOpen } from "./RoleGate";
import { isAuthorized } from "./dashboard/DashboardGuard";

const member = { isSuperAdmin: false, roles: ["Member"], scopedRoles: [{ roleName: "Member", scope: "club", clubId: 341, districtId: 5 }] };
const clubAdmin = { isSuperAdmin: false, roles: ["Member", "Admin"], scopedRoles: [{ roleName: "Admin", scope: "club", clubId: 341 }] };
const districtAdmin = { isSuperAdmin: false, roles: ["Member", "Admin"], scopedRoles: [{ roleName: "Admin", scope: "district", districtId: 5 }] };
// An AG who is also a plain member of club 341 (the login of the 10 Dec crawl).
const ag = {
  isSuperAdmin: false, roles: ["Member", "AG"],
  scopedRoles: [{ roleName: "AG", scope: "district", districtId: 5 }, { roleName: "Member", scope: "club", clubId: 341, districtId: 5 }],
  clubDistricts: { 341: 5 },
};
const superAdmin = { isSuperAdmin: true, roles: ["SuperAdmin"], scopedRoles: [] };

describe("role gate", () => {
  it("keeps the Super Admin area to Super Admins", () => {
    const pages = [
      "/settings/audit-log", "/goal-overviews", "/zones/1/clubs", "/zones/1/districts", "/zones/new", "/admin/login-logs",
      "/admin/modules/new", "/clubs", "/clubs/new", "/clubs/edit/341", "/districts", "/districts/new", "/districts/edit/5",
    ];
    for (const page of pages) {
      for (const u of [member, clubAdmin, districtAdmin, ag]) expect(mayOpen(page, u), page).toBe(false);
      expect(mayOpen(page, superAdmin), page).toBe(true);
    }
  });

  it("leaves the role home and the pages for every login open", () => {
    for (const u of [member, clubAdmin, districtAdmin, ag]) {
      expect(mayOpen("/admin", u)).toBe(true);
      expect(mayOpen("/admin/about-us", u)).toBe(true);
      expect(mayOpen("/account", u)).toBe(true);
    }
  });

  it("leaves the club admins' dues plan page open", () => {
    expect(mayOpen("/settings/membership-dues/create", clubAdmin)).toBe(true);
    expect(mayOpen("/settings/membership-duesX", clubAdmin)).toBe(false);
  });

  it("opens a district's pages to its own District Admin only", () => {
    expect(mayOpen("/districts/5/mass-emails", districtAdmin)).toBe(true);
    expect(mayOpen("/districts/6/mass-emails", districtAdmin)).toBe(false);
    expect(mayOpen("/districts/5/dashboard", clubAdmin)).toBe(false);
    expect(mayOpen("/districts/5/dashboard", ag)).toBe(false);
    expect(mayOpen("/districts/5/dashboard", member)).toBe(false);
    expect(mayOpen("/districts/5", superAdmin)).toBe(true);
  });

  it("opens a club's pages to the club's own admin only", () => {
    expect(mayOpen("/clubs/341/announcements", clubAdmin)).toBe(true);
    expect(mayOpen("/clubs/341/mass-emails", clubAdmin)).toBe(true);
    expect(mayOpen("/clubs/342/announcements/add", clubAdmin)).toBe(false);
    expect(mayOpen("/clubs/342/mass-emails/compose", clubAdmin)).toBe(false);
  });

  it("keeps an AG and a plain member out of club pages, their own club included", () => {
    for (const u of [ag, member]) {
      expect(mayOpen("/clubs/341/announcements", u)).toBe(false);
      expect(mayOpen("/clubs/341/attendance/add", u)).toBe(false);
      expect(mayOpen("/clubs/341/dashboard", u)).toBe(false);
      expect(mayOpen("/clubs/341/club-report/v2", u)).toBe(false);
      expect(clubDistrictNeeded("/clubs/341/dashboard", u)).toBe(null); // refused without asking the API
    }
  });

  it("opens a club to a District Admin only when the club is in an own district", () => {
    expect(mayOpen("/clubs/341/dashboard", { ...districtAdmin, clubDistricts: { 341: 5 } })).toBe(true);
    expect(mayOpen("/clubs/341/dashboard", { ...districtAdmin, clubDistricts: { 341: 6 } })).toBe(false);
    // District not known yet: the gate asks for it first, and without an answer (0) the club stays closed.
    expect(clubDistrictNeeded("/clubs/341/dashboard", districtAdmin)).toBe(341);
    expect(mayOpen("/clubs/341/dashboard", districtAdmin)).toBe(false);
    expect(clubDistrictNeeded("/clubs/341/dashboard", { ...districtAdmin, clubDistricts: { 341: 0 } })).toBe(null);
    expect(mayOpen("/clubs/341/dashboard", { ...districtAdmin, clubDistricts: { 341: 0 } })).toBe(false);
    // All-clubs access names the district too.
    const allClubs = { isSuperAdmin: false, roles: ["Admin"], scopedRoles: [{ roleName: "Member", scope: "club", clubId: 9 }], districtClubAccess: [{ id: 5, number: "5" }] };
    expect(mayOpen("/clubs/341/dashboard", { ...allClubs, clubDistricts: { 341: 5 } })).toBe(true);
    expect(mayOpen("/clubs/341/dashboard", { ...allClubs, clubDistricts: { 341: 6 } })).toBe(false);
  });

  it("lets a Super Admin open any club or district (Global Search), with no lookup", () => {
    expect(mayOpen("/clubs/999/dashboard", superAdmin)).toBe(true);
    expect(mayOpen("/districts/999/dashboard", superAdmin)).toBe(true);
    expect(clubDistrictNeeded("/clubs/999/dashboard", superAdmin)).toBe(null);
  });

  it("keeps the edit member form to admins and the add member form to Super Admins", () => {
    expect(mayOpen("/members/new", ag)).toBe(false);
    expect(mayOpen("/members/new-v2", member)).toBe(false);
    expect(mayOpen("/members/edit-v2/7", clubAdmin)).toBe(true);
    // Only a Super Admin may add a member (the API refuses the rest on Save), so the form is closed like the button.
    for (const page of ["/members/new", "/members/new-v2"]) {
      expect(mayOpen(page, clubAdmin), page).toBe(false);
      expect(mayOpen(page, districtAdmin), page).toBe(false);
      expect(mayOpen(page, superAdmin), page).toBe(true);
    }
  });

  it("lets an older session without scopes through for an Admin only (the API checks)", () => {
    expect(mayOpen("/clubs/341/dashboard", { isSuperAdmin: false, roles: ["Member", "Admin"] })).toBe(true);
    expect(mayOpen("/clubs/341/dashboard", { isSuperAdmin: false, roles: ["Member", "AG"] })).toBe(false);
  });

  it("does not touch other pages", () => {
    expect(mayOpen("/ag-dashboard/reports", ag)).toBe(true);
    expect(mayOpen("/ag-dashboard/clubs/341", ag)).toBe(true);
    expect(mayOpen("/districtsX", clubAdmin)).toBe(true);
  });
});

describe("dashboard guard", () => {
  const rows = (u: { scopedRoles?: { roleName: string; scope: string }[] }) => u.scopedRoles as never;
  it("opens the club admin dashboard to club admins, all-clubs District Admins and Super Admins", () => {
    expect(isAuthorized("club-admin", clubAdmin.roles, rows(clubAdmin), undefined)).toBe(true);
    expect(isAuthorized("club-admin", superAdmin.roles, rows(superAdmin), undefined)).toBe(true);
    expect(isAuthorized("club-admin", districtAdmin.roles, rows(districtAdmin), [{ id: 5, number: "5" }])).toBe(true);
    expect(isAuthorized("club-admin", districtAdmin.roles, rows(districtAdmin), undefined)).toBe(false);
    expect(isAuthorized("club-admin", ag.roles, rows(ag), undefined)).toBe(false);
    expect(isAuthorized("club-admin", member.roles, rows(member), undefined)).toBe(false);
  });
  it("opens the district admin dashboard to District Admins and Super Admins", () => {
    expect(isAuthorized("district-admin", districtAdmin.roles, rows(districtAdmin), undefined)).toBe(true);
    expect(isAuthorized("district-admin", superAdmin.roles, rows(superAdmin), undefined)).toBe(true);
    for (const u of [clubAdmin, ag, member]) expect(isAuthorized("district-admin", u.roles, rows(u), undefined)).toBe(false);
  });
  it("keeps the AG dashboard to AGs and Super Admins", () => {
    expect(isAuthorized("ag", ag.roles, rows(ag), undefined)).toBe(true);
    for (const u of [clubAdmin, districtAdmin, member]) expect(isAuthorized("ag", u.roles, rows(u), undefined)).toBe(false);
  });
});
