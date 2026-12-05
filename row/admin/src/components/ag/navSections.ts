import type { NavItem } from "@/components/dashboard/DashboardShell";

// Side menu sections (owner's side menu change, 4 Dec): club and district pages carry a `section`; each section is one
// menu item that opens its first page, and the section's pages are tabs above the content (sectionTabs). Pure, so the rules below are unit-tested (navSections.test.ts).

export type MenuEntry =
  | { kind: "page"; item: NavItem; label: string }
  | { kind: "section"; name: string; items: NavItem[]; found?: true };

const has = (text: string, q: string) => text.toLocaleLowerCase().includes(q);

/**
 * `items` are the pages the user may see (module switches and roles already applied). A section left with one page
 * is a direct link to it under the section's name; a section with none is gone. The search keeps pages whose label
 * or section name matches, and a match inside a section keeps the section around it ("Attendance" finds
 * Meetings & Events > Attendance); those pages are marked `found`, so the menu lists them by name.
 */
export function buildMenu(items: NavItem[], query = ""): MenuEntry[] {
  const q = query.trim().toLocaleLowerCase();
  const entries: MenuEntry[] = [];
  for (const item of items) {
    if (!item.section) { entries.push({ kind: "page", item, label: item.label }); continue; }
    const s = entries.find((e): e is Extract<MenuEntry, { kind: "section" }> => e.kind === "section" && e.name === item.section);
    if (s) s.items.push(item); else entries.push({ kind: "section", name: item.section, items: [item] });
  }
  return entries
    .map((e): MenuEntry => (e.kind === "section" && e.items.length === 1 ? { kind: "page", item: e.items[0], label: e.name } : e))
    .flatMap((e): MenuEntry[] => {
      if (!q) return [e];
      if (e.kind === "page") return has(e.label, q) || has(e.item.label, q) ? [e] : [];
      if (has(e.name, q)) return [e];
      const hits = e.items.filter((i) => has(i.label, q));
      return hits.length ? [{ ...e, items: hits, found: true }] : [];
    });
}

/** The menu path the URL belongs to: the explicit one, else the longest menu path the URL is under. */
export function activeMenuPath(items: NavItem[], pathname: string | null, activeHref?: string): string | undefined {
  const under = (p: string) => pathname === p || !!pathname?.startsWith(p + "/");
  return activeHref ?? items
    .map((n) => ({ to: n.to, len: Math.max(0, ...[n.to, ...(n.alsoActiveOn ?? [])].filter(under).map((p) => p.length)) }))
    .filter((m) => m.len > 0)
    .reduce<{ to: string; len: number } | undefined>((best, m) => (!best || m.len > best.len ? m : best), undefined)?.to;
}

/**
 * The tabs above the content: the pages of the section the open page belongs to, in menu order. `items` are the
 * pages the user may see. Empty when the page is in no section or its section has only one page left, and on a
 * page for one record under a tab (an id next in the URL, e.g. /districts/12/members): the section's tabs would
 * switch away from that record, not between its views.
 */
export function sectionTabs(items: NavItem[], activeTo: string | undefined, pathname?: string | null): NavItem[] {
  const section = items.find((n) => n.to === activeTo)?.section;
  if (!section || !activeTo) return [];
  if (pathname && /^\/\d+(\/|$)/.test(pathname.slice(activeTo.length))) return [];
  const pages = items.filter((n) => n.section === section);
  return pages.length > 1 ? pages : [];
}
