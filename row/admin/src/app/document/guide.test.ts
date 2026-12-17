import { describe, expect, it } from "vitest";
import { GUIDE, WORDS, type Role } from "./guideTopics";
import { GUIDE_ENTRIES, TOPICS, menuPages, placesOf, topicsFor } from "./guide";
import { searchIndex } from "./search";

const ADMIN_ROLES = ["super", "district", "ag", "club"] as const;
const first = (q: string) => searchIndex(GUIDE_ENTRIES, q).find((g) => g.section === "guide")?.hits.map((h) => h.item) ?? [];

describe("the guide", () => {
  it.each(ADMIN_ROLES)("explains every page in the %s menu", (role) => {
    const explained = new Set(TOPICS.flatMap((t) => t.pages?.[role] ?? []));
    expect(menuPages(role).filter((p) => !explained.has(p))).toEqual([]);
  });

  it.each(ADMIN_ROLES)("names only pages that are in the %s menu", (role) => {
    for (const t of TOPICS) expect(placesOf(t, role).map((p) => p.to), t.id).toEqual(t.pages?.[role] ?? []);
  });

  it("links only to topics that exist, each with its own id", () => {
    const ids = TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOPICS) expect((t.related ?? []).filter((r) => !ids.includes(r) || r === t.id), t.id).toEqual([]);
  });

  it("gives every role something to read", () => {
    for (const r of [...ADMIN_ROLES, "member"] as Role[]) expect(topicsFor(r).length, r).toBeGreaterThan(1);
  });

  it("shows where a page is, and that it is hidden until a Super Admin switches it on", () => {
    const contacts = TOPICS.find((t) => t.id === "contacts")!;
    const [off] = placesOf(contacts, "club");
    expect(off).toMatchObject({ path: ["Members", "Contacts"], hidden: true });
    const [on] = placesOf(contacts, "club", [{ menu: "club", path: off.to, visible: true }]);
    expect(on.hidden).toBe(false);
  });

  it("finds topics by the question a beginner would type", () => {
    expect(first("how do I add a member?")[0]).toBe("directory");
    expect(first("who has not paid")).toContain("club-dues");
    expect(first("missing page")).toContain("switches");
    expect(first("email not received")).toContain("logs");
    expect(first("birthdays")).toContain("engagement");
  });

  it("keeps to the house style: no long dashes, every bold mark closed", () => {
    const text = JSON.stringify([GUIDE, WORDS]);
    expect(text).not.toMatch(/[–—]/);
    for (const t of TOPICS) for (const s of t.how.flatMap((h) => h.steps)) expect(s.split("**").length % 2, s).toBe(1);
  });
});
