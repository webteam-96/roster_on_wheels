// Joins the guide's text (guideTopics.ts) to the real menus, so a renamed or moved page shows its new name here by itself.

import { AG_NAV } from "@/app/ag-dashboard/nav";
import { CLUB_ADMIN_NAV } from "@/app/club-admin-dashboard/nav";
import { DISTRICT_ADMIN_NAV } from "@/app/district-admin-dashboard/nav";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import {
  APP_TABS, CLUBS_TABS, DISTRICTS_TABS, MODULES_FEATURES_TABS, PAYMENTS_DUES_TABS, REPORTS_TABS, ROTARY_ORG_TABS, SETUP_TABS, SYSTEM_TABS,
} from "@/components/superadmin/superAdminNav";
import { isMenuEntryOn } from "@/lib/menuSwitches";
import type { MenuSwitch } from "@/services/api";
import { GUIDE, WORDS, type GuideTopic, type Role } from "./guideTopics";
import type { SearchEntry } from "./search";

export const ROLE_NAME: Record<Role, string> = {
  super: "Super Admin", district: "District admin", ag: "Assistant Governor", club: "Club admin", member: "Member",
};

/** The Settings cards that open tabs, and the cards that are one page. */
const SUPER_TABS: [string, { href: string; label: string }[]][] = [
  ["Setup", SETUP_TABS], ["Districts", DISTRICTS_TABS], ["Clubs", CLUBS_TABS], ["App Maintenance", APP_TABS], ["System", SYSTEM_TABS], ["Reports", REPORTS_TABS],
  ["Rotary.org", ROTARY_ORG_TABS], ["Modules and Features", MODULES_FEATURES_TABS], ["Payments & Dues", PAYMENTS_DUES_TABS],
];
const SUPER_CARDS: Record<string, string> = {
  "/settings/global-search": "Global Search", "/settings/global-member-search": "Global Member Search", "/settings/email-log": "Email Log",
  "/settings/goal-imports": "Goal Setting | Data Import", "/settings/international-president": "International President", "/settings/wallet": "Wallet",
  "/settings/booth-signups": "Booth sign-ups", "/events/manage": "Events and QR",
};

const NAVS: Record<"district" | "ag" | "club", NavItem[]> = { district: DISTRICT_ADMIN_NAV, ag: AG_NAV, club: CLUB_ADMIN_NAV };

export type Place = {
  /** The way there, as written on the screen: ["Members", "Contacts"]. */
  path: string[];
  to: string;
  /** Not in the menu now: a Super Admin has to switch it on. */
  hidden: boolean;
};

function superPlace(to: string): Place | null {
  if (SUPER_CARDS[to]) return { path: ["Settings", SUPER_CARDS[to]], to, hidden: false };
  for (const [card, tabs] of SUPER_TABS) {
    const tab = tabs.find((t) => t.href === to);
    if (tab) return { path: tab.label === card ? ["Settings", card] : ["Settings", card, tab.label], to, hidden: false };
  }
  return null;
}

/** Where a role finds the topic's pages. A page that is no longer in a menu is left out (guide.test.ts reports it). */
export function placesOf(topic: GuideTopic, role: Role, switches: MenuSwitch[] = []): Place[] {
  if (role === "member") return [];
  return (topic.pages?.[role] ?? []).flatMap((to) => {
    if (role === "super") return superPlace(to) ?? [];
    const item = NAVS[role].find((n) => n.to === to);
    if (!item) return [];
    const path = item.section && item.section !== item.label ? [item.section, item.label] : [item.label];
    return { path, to, hidden: role !== "ag" && !isMenuEntryOn(role, item, switches) };
  });
}

/** Every menu page of a role, for the test that no page is left unexplained. */
export function menuPages(role: Exclude<Role, "member">): string[] {
  return role === "super" ? [...SUPER_TABS.flatMap(([, tabs]) => tabs.map((t) => t.href)), ...Object.keys(SUPER_CARDS)] : NAVS[role].map((n) => n.to);
}

export const TOPICS: GuideTopic[] = GUIDE.flatMap((g) => g.topics);
export const topicById = (id?: string): GuideTopic | undefined => TOPICS.find((t) => t.id === id);
export const groupOf = (id: string) => GUIDE.find((g) => g.topics.some((t) => t.id === id))!;

/** The topics in which a role has something to do or a page to open. */
export function topicsFor(role: Role): GuideTopic[] {
  return TOPICS.filter((t) => t.how.some((h) => h.who === role) || (role !== "member" && (t.pages?.[role]?.length ?? 0) > 0));
}

export const GUIDE_ENTRIES: SearchEntry[] = [
  ...TOPICS.map((t): SearchEntry => ({
    section: "guide", title: t.title, sub: t.what, item: t.id,
    also: [t.also, t.why, ...t.how.flatMap((h) => h.steps), ...(t.know ?? [])].join(" ").replace(/\*\*/g, ""),
  })),
  ...WORDS.map(([word, meaning]): SearchEntry => ({ section: "words", title: word, sub: meaning })),
];
