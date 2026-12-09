import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import { buildMenu } from "@/components/ag/navSections";
import { CLUB_ADMIN_NAV } from "../club-admin-dashboard/nav";
import { DISTRICT_ADMIN_NAV, DISTRICT_ADMIN_PAGE_TITLES, districtPageTitle } from "./nav";

describe("districtPageTitle", () => {
  it("uses the exact route, else the nearest mapped parent", () => {
    expect(districtPageTitle("/district-admin-dashboard/rcc/clubs/goals")).toBe("RCC Club Goals");
    expect(districtPageTitle("/district-admin-dashboard/grants/42")).toBe("Grants");
    expect(districtPageTitle("/district-admin-dashboard/quick-links/web-links/7/edit")).toBe("Web Links");
    expect(districtPageTitle("/district-admin-dashboard")).toBe("District Dashboard");
  });

  it("every static page under the folder has its own title", () => {
    const dir = __dirname;
    const routes: string[] = [];
    const walk = (d: string, route: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) { if (!n.startsWith("[")) walk(p, `${route}/${n}`); }
        else if (n === "page.tsx") routes.push(route);
      }
    };
    walk(dir, "/district-admin-dashboard");
    expect(routes.filter((r) => !DISTRICT_ADMIN_PAGE_TITLES[r])).toEqual([]);
  });
});

describe("side menus (owner's change document, 4 Dec)", () => {
  const sections = (nav: NavItem[]) => [...new Set(nav.map((n) => n.section))];
  const pageExists = (to: string) => existsSync(join(__dirname, "..", to.replace(/^\//, ""), "page.tsx"));

  it("district: 10 menu items in the document's order, every page in one of them and on disk", () => {
    expect(sections(DISTRICT_ADMIN_NAV)).toEqual(["Overview", "Members & Clubs", "Goals & Awards", "Club Reporting",
      "Projects & Events", "Foundation & Giving", "Communication", "Dues & Payments",
      "District Website", "Settings"]);
    expect(DISTRICT_ADMIN_NAV.filter((n) => !n.section || !pageExists(n.to))).toEqual([]);
    expect(DISTRICT_ADMIN_NAV.filter((n) => n.section === "Members & Clubs").map((n) => n.label))
      .toEqual(["Directory", "District Committee", "Assistant Governors", "Clubs"]);
  });

  it("club: menu items in the document's order, every page in one of them and on disk", () => {
    expect(sections(CLUB_ADMIN_NAV)).toEqual(["Dashboard", "Meetings & Events",
      "Projects", "Foundation & Giving", "Goals", "Club Reporting", "Communication", "Club Dues",
      "Club Website", "Settings"]);
    expect(CLUB_ADMIN_NAV.filter((n) => n.section === "Dashboard").map((n) => n.label))
      .toEqual(["Overview", "Directory", "Board of Directors", "Past Presidents"]);
    expect(CLUB_ADMIN_NAV.filter((n) => n.section === "Goals" || n.section === "Club Reporting").map((n) => n.label))
      .toEqual(["RCC Goals", "E-Governance"]);
    expect(CLUB_ADMIN_NAV.filter((n) => !n.section || !pageExists(n.to))).toEqual([]);
    expect(CLUB_ADMIN_NAV.filter((n) => n.section === "Meetings & Events").map((n) => n.label))
      .toEqual(["Events"]);
    // One member list: the old Dashboard > Directory is not a menu page any more.
    expect(CLUB_ADMIN_NAV.some((n) => /directory$/.test(n.to) && !/business-directory$/.test(n.to))).toBe(false);
  });

  it("menu search finds a page inside a section", () => {
    const hit = buildMenu(CLUB_ADMIN_NAV, "Past Presidents");
    expect(hit).toHaveLength(1);
    expect(hit[0].kind === "section" && [hit[0].name, hit[0].items.map((i) => i.label)]).toEqual(["Dashboard", ["Past Presidents"]]);
  });
});
