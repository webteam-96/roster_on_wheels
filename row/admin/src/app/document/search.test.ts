import { describe, expect, it } from "vitest";
import { buildSearchIndex, markdownHeadings, markdownSection, searchIndex, slugify, tidy } from "./search";

const index = buildSearchIndex({
  modules: { modules: [{ name: "audit-log", pages: [{ route: "/settings/audit-log" }] }, { name: "members", pages: [{ route: "/clubs/[id]/members" }] }] },
  api: { endpoints: [{ id: "GET /api/Members", s: "Member list" }, { id: "GET /api/admin/audit-log", s: "Audit Log viewer" }] },
  flows: { files: { "privacy-security.md": "# Privacy and security flows\n\n## audit-log\n\n```mermaid\n# not a heading\n```\n" } },
  catalog: { features: [{ name: "Audit log of every change", area: "Privacy and security" }] },
  design: { hld: "# High level design\n\n## Deployment view\n", lldCommon: "## Member list scoping\n" },
  "bugs-grouped": [{ id: "BUG-001", title: "Member list is global", module: "Members" }],
});

describe("document search", () => {
  it("makes heading anchors the way the flow index writes them", () => {
    expect(slugify("Sign in & forgot password")).toBe("sign-in-forgot-password");
    expect(slugify("audit-log")).toBe("audit-log");
  });

  it("groups hits by section, in section order, with the item to open", () => {
    const groups = searchIndex(index, "audit log");
    expect(groups.map((g) => g.section)).toEqual(["modules", "api", "flows", "catalog"]);
    expect(groups[0].hits.map((h) => h.item)).toEqual(["audit-log", "audit-log"]);
    expect(groups[2].hits[0].item).toBe("privacy-security.md#audit-log");
  });

  it("needs every word, in the title or the second line, in any case", () => {
    expect(searchIndex(index, "MEMBER list").map((g) => g.section)).toEqual(["design", "api", "bugs"]);
    expect(searchIndex(index, "member nothing")).toEqual([]);
  });

  it("finds design headings and grouped bugs", () => {
    expect(searchIndex(index, "bug-001")[0].hits[0].item).toBe("BUG-001");
    expect(searchIndex(index, "deployment")[0].hits[0]).toEqual({ section: "design", title: "Deployment view", sub: "High level design", item: "hld#deployment-view" });
    expect(searchIndex(index, "scoping")[0].hits[0].item).toBe("lld#member-list-scoping");
  });

  it("finds section titles and skips headings inside code fences", () => {
    expect(searchIndex(index, "scaling")[0].hits[0]).toEqual({ section: "scaling", title: "Scaling plan" });
    expect(searchIndex(index, "not a heading")).toEqual([]);
  });

  it("drops the rule characters of divider comments", () => {
    expect(tidy("─── web: second step ══")).toBe("web: second step");
    expect(tidy(undefined)).toBe("");
  });

  it("cuts one section out of a markdown file, up to the next heading of the same or a higher level", () => {
    const text = "# Flows\n\n## about-us\n\nA\n\n### Detail\n\n```mermaid\n## not a heading\n```\n\n## contact\n\nB\n";
    expect(markdownSection(text, "about-us")).toBe("## about-us\n\nA\n\n### Detail\n\n```mermaid\n## not a heading\n```\n");
    expect(markdownSection(text, "contact")).toBe("## contact\n\nB\n");
    expect(markdownSection(text, "missing")).toBeNull();
    expect(markdownHeadings(text).map((h) => `${h.depth}:${h.anchor}`)).toEqual(["1:flows", "2:about-us", "3:detail", "2:contact"]);
  });

  it("returns nothing for an empty query and caps hits per section while counting all", () => {
    expect(searchIndex(index, "   ")).toEqual([]);
    const many = buildSearchIndex({ api: { endpoints: Array.from({ length: 20 }, (_, i) => ({ id: `GET /api/x/${i}` })) } });
    const [g] = searchIndex(many, "api/x", 5);
    expect(g.total).toBe(20);
    expect(g.hits).toHaveLength(5);
  });
});
