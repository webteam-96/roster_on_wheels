// What the public event site (components/events/EventSite) shows, worked out from the event and its landing page.
import type { LandingItem, LandingSection, SectionType } from "./landing";
import type { PublicEvent, PublicTokens } from "./public";

const INK = "#14233A";
const PAPER = "#F7F9FC";
export const DEFAULT_MAIN = "#17458F";
const ROW_GOLD = "#F7A81B";

function luminance(hex: string): number {
  const h = hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Text colour that reads on this background. */
export const inkOn = (bg: string): string => (contrast(bg, PAPER) >= contrast(bg, INK) ? PAPER : INK);
const hex = (v: string | null | undefined): string | null => (v && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : null);

export interface SiteColors { main: string; onMain: string; button: string; onButton: string; heading: string }
export function siteColors(e: Pick<PublicEvent, "landing" | "brandColor">): SiteColors {
  const main = hex(e.landing?.theme?.primaryColor) ?? hex(e.brandColor) ?? DEFAULT_MAIN;
  const onMain = inkOn(main);
  const wanted = hex(e.landing?.theme?.secondaryColor) ?? ROW_GOLD;
  const button = contrast(main, wanted) >= 2 ? wanted : onMain;
  // A light event colour does not read as a heading on the light page.
  return { main, onMain, button, onButton: inkOn(button), heading: contrast(main, PAPER) >= 4.5 ? main : INK };
}

const has = (v: string | undefined | null): boolean => !!v?.trim();
const filledItem = (it: LandingItem): boolean => [it.question, it.name, it.title, it.time, it.answer, it.description].some(has);

/** The sections to draw below the opening: shown, with something in them besides a title. Items left empty are dropped. */
export function filledSections(sections: LandingSection[] | undefined): LandingSection[] {
  return (sections ?? [])
    .filter((s) => s.visible && s.type !== "hero")
    .map((s) => ({ ...s, items: s.items?.filter(filledItem) }))
    .filter((s) => (s.items?.length ?? 0) > 0 || [s.content, s.email, s.phone, s.address].some(has));
}

/** Sections of the page: the builder's own, plus About and Contact from the event's details when the builder has none. */
export function siteSections(e: PublicEvent): LandingSection[] {
  const own = filledSections(e.landing?.sections);
  const needs = (t: SectionType) => !own.some((s) => s.type === t);
  const about: LandingSection[] = needs("about") && has(e.description)
    ? [{ id: "event-about", type: "about", title: "About the event", content: e.description ?? "", visible: true }] : [];
  const contact: LandingSection[] = needs("contact") && (has(e.contactEmail) || has(e.contactPhone))
    ? [{ id: "event-contact", type: "contact", title: "Contact", email: e.contactEmail ?? "", phone: e.contactPhone ?? "", visible: true }] : [];
  return [...about, ...own, ...contact];
}

function pageHref(page: "register" | "e", slug: string, t: PublicTokens): string {
  const q = new URLSearchParams();
  if (t.preview) q.set("preview", t.preview);
  if (t.invite) q.set("invite", t.invite);
  const query = q.toString();
  return `/${page}/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}
/** The registration page of the event; a preview or invitation link keeps its token. */
export const registerHref = (slug: string, t: PublicTokens): string => pageHref("register", slug, t);
export const eventHref = (slug: string, t: PublicTokens): string => pageHref("e", slug, t);

/** Whole days from today to the event's first day, in the viewer's calendar; null when past or not set. */
export function daysUntil(startsOn: string | null | undefined, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(startsOn ?? "");
  if (!m) return null;
  const days = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  return days >= 0 ? days : null;
}

export const mailHref = (v: string): string | undefined => (/^[^\s@?#<>"]+@[A-Za-z0-9.-]+$/.test(v.trim()) ? `mailto:${v.trim()}` : undefined);
export const telHref = (v: string): string | undefined => (/^\+?[\d\s().-]{3,30}$/.test(v.trim()) ? `tel:${v.replace(/[^\d+]/g, "")}` : undefined);
