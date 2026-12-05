import { describe, expect, it } from "vitest";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import { activeMenuPath, buildMenu, sectionTabs } from "./navSections";

const nav: NavItem[] = [
  { section: "Dashboard", to: "/c/overview", label: "Overview" },
  { section: "Meetings & Events", to: "/c/attendance", label: "Attendance" },
  { section: "Meetings & Events", to: "/c/speakers", label: "Speakers & Duties" },
  { section: "Money", to: "/c/accounts", label: "Accounts" },
  { to: "/c/loose", label: "Loose page" },
];

describe("buildMenu", () => {
  it("keeps the order, groups pages under their section, and a one-page section is a direct link named after it", () => {
    const menu = buildMenu(nav);
    expect(menu.map((e) => (e.kind === "page" ? `link:${e.label}:${e.item.to}` : `section:${e.name}:${e.items.length}`))).toEqual([
      "link:Dashboard:/c/overview",
      "section:Meetings & Events:2",
      "link:Money:/c/accounts",
      "link:Loose page:/c/loose",
    ]);
  });

  it("a section whose pages are all hidden is gone (the caller drops switched-off pages first)", () => {
    expect(buildMenu(nav.filter((n) => n.section !== "Meetings & Events")).some((e) => e.kind === "section")).toBe(false);
  });

  it("search finds a page inside a section and keeps the section around it", () => {
    expect(buildMenu(nav, "attend")).toEqual([{ kind: "section", name: "Meetings & Events", items: [nav[1]], found: true }]);
  });

  it("search by section name keeps all its pages; a direct link matches its page label too", () => {
    expect(buildMenu(nav, "meetings")).toEqual([{ kind: "section", name: "Meetings & Events", items: [nav[1], nav[2]] }]);
    expect(buildMenu(nav, "accounts").map((e) => e.kind === "page" && e.item.to)).toEqual(["/c/accounts"]);
    expect(buildMenu(nav, "nothing")).toEqual([]);
  });
});

describe("activeMenuPath", () => {
  const items: NavItem[] = [
    { to: "/d/district-committee", label: "District Team", alsoActiveOn: ["/d/ag"] },
    { to: "/d/goal-setting", label: "Goal Setting" },
    { to: "/d/goal-setting/clubs", label: "Club Goals" },
  ];
  it("takes the longest menu path the URL is under, its other paths included", () => {
    expect(activeMenuPath(items, "/d/goal-setting/clubs/4")).toBe("/d/goal-setting/clubs");
    expect(activeMenuPath(items, "/d/goal-setting/x")).toBe("/d/goal-setting");
    expect(activeMenuPath(items, "/d/ag")).toBe("/d/district-committee");
    expect(activeMenuPath(items, "/d/agenda")).toBeUndefined();
    expect(activeMenuPath(items, "/d/ag", "/d/goal-setting")).toBe("/d/goal-setting");
  });
});

describe("sectionTabs", () => {
  it("lists the open page's section pages in menu order", () => {
    expect(sectionTabs(nav, "/c/speakers").map((n) => n.to)).toEqual(["/c/attendance", "/c/speakers"]);
  });
  it("shows no tabs for a page outside a section, a one-page section, or no open page", () => {
    expect(sectionTabs(nav, "/c/loose")).toEqual([]);
    expect(sectionTabs(nav, "/c/accounts")).toEqual([]);
    expect(sectionTabs(nav.filter((n) => n.to !== "/c/speakers"), "/c/attendance")).toEqual([]);
    expect(sectionTabs(nav, undefined)).toEqual([]);
  });
  it("keeps the tabs on a sub-page but not on one record's pages", () => {
    expect(sectionTabs(nav, "/c/attendance", "/c/attendance/standing")).toHaveLength(2);
    expect(sectionTabs(nav, "/c/attendance", "/c/attendance")).toHaveLength(2);
    expect(sectionTabs(nav, "/c/attendance", "/c/attendance/12/edit")).toEqual([]);
    expect(sectionTabs(nav, "/c/attendance", "/c/attendance/12")).toEqual([]);
  });
});
