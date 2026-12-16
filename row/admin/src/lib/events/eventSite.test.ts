import { describe, expect, it } from "vitest";
import { contrast, daysUntil, eventHref, filledSections, registerHref, siteColors, siteSections } from "./eventSite";
import type { PublicEvent } from "./public";

const event = (x: Partial<PublicEvent> = {}): PublicEvent => ({ slug: "a", name: "A", preview: false, registration: { open: true }, ...x });

describe("event site", () => {
  it("keeps text readable on any event colour", () => {
    for (const primaryColor of ["#17458F", "#F7A81B", "#ffffff", "#000", "#7f7f7f", "#d41367"]) {
      const c = siteColors({ landing: { theme: { primaryColor }, showRegistrationButton: true, sections: [] } });
      expect(contrast(c.main, c.onMain)).toBeGreaterThanOrEqual(3.7);
      expect(contrast(c.button, c.onButton)).toBeGreaterThanOrEqual(3.7);
      expect(contrast(c.main, c.button)).toBeGreaterThanOrEqual(2);
    }
  });
  it("ignores a colour that is not a hex colour", () => expect(siteColors({ brandColor: "red;}" }).main).toBe("#17458F"));
  it("leaves out hidden sections, empty sections and empty items", () => {
    const got = filledSections([
      { id: "a", type: "faq", title: "Questions", visible: true, items: [{}] },
      { id: "b", type: "about", title: "About", visible: true },
      { id: "c", type: "about", content: "Hidden", visible: false },
      { id: "d", type: "speakers", title: "Speakers", visible: true, items: [{ name: "Asha" }, {}] },
    ]);
    expect(got.map((s) => [s.id, s.items?.length])).toEqual([["d", 1]]);
  });
  it("builds a page from the event's details when no landing page was made", () => {
    expect(siteSections(event({ description: "Hello", contactEmail: "a@b.org" })).map((s) => s.type)).toEqual(["about", "contact"]);
  });
  it("keeps the invitation and preview tokens between the two pages", () => {
    expect(registerHref("a b", { invite: "x y" })).toBe("/register/a%20b?invite=x+y");
    expect(eventHref("a", { preview: "p" })).toBe("/e/a?preview=p");
    expect(registerHref("a", {})).toBe("/register/a");
  });
  it("counts the days to the event", () => {
    const now = new Date(2026, 11, 16, 23, 30);
    expect([daysUntil("2026-12-20", now), daysUntil("2026-12-16", now), daysUntil("2026-12-15", now), daysUntil(null, now)]).toEqual([4, 0, null, null]);
  });
});
