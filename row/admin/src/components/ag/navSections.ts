import type { NavItem } from "@/components/dashboard/DashboardShell";

// Side menu with collapsible sections (owner's side menu change, 4 Dec): club and district pages carry a `section`;
// each section is one menu item that expands to its pages. Pure, so the rules below are unit-tested (navSections.test.ts).

export type MenuEntry =
  | { kind: "page"; item: NavItem; label: string }
  | { kind: "section"; name: string; items: NavItem[] };

const has = (text: string, q: string) => text.toLocaleLowerCase().includes(q);

/**
 * `items` are the pages the user may see (module switches and roles already applied). A section left with one page
 * is a direct link to it under the section's name; a section with none is gone. The search keeps pages whose label
 * or section name matches, and a match inside a section keeps the section around it ("Attendance" finds
 * Meetings & Events > Attendance).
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
      return hits.length ? [{ ...e, items: hits }] : [];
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
