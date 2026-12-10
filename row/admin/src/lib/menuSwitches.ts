"use client";

import { useEffect, useState } from "react";
import { getMenuSwitches, type MenuSwitch } from "@/services/api";
import type { NavItem } from "@/components/dashboard/DashboardShell";

// Super Admin > Menus (owner 2026-12-10): every club / district side menu entry can be shown or hidden without a code
// change. The menu files list every entry; `defaultOff` entries (the ones removed on 9 Dec) start hidden. The API keeps
// only the Super Admin's changes (api/Controllers/MenuSwitchesController.cs). Menu only: pages still open by URL.

export type MenuKey = MenuSwitch["menu"];

/** Is this entry in the menu? The Super Admin's saved choice, else the menu file's default. */
export function isMenuEntryOn(menu: MenuKey, item: Pick<NavItem, "to" | "defaultOff">, switches: MenuSwitch[]): boolean {
  const saved = switches.find((s) => s.menu === menu && s.path === item.to);
  return saved ? saved.visible : !item.defaultOff;
}

export function applyMenuSwitches<T extends NavItem>(menu: MenuKey, nav: T[], switches: MenuSwitch[]): T[] {
  return nav.filter((n) => isMenuEntryOn(menu, n, switches));
}

export const MENU_SWITCHES_CHANGED = "row:menu-switches-changed";

// One copy for every menu on the page; reloaded when Super Admin > Menus saves a change.
let cache: MenuSwitch[] | null = null;
let pending: Promise<MenuSwitch[]> | null = null;

function load(): Promise<MenuSwitch[]> {
  pending ??= getMenuSwitches()
    .then((s) => (cache = s))
    // On failure the defaults apply (the removed entries stay hidden), and the next page load tries again.
    .catch(() => (cache = cache ?? []))
    .finally(() => { pending = null; });
  return pending;
}

/** The saved switches; empty (= defaults) until they have loaded. */
export function useMenuSwitches(): MenuSwitch[] {
  const [switches, setSwitches] = useState<MenuSwitch[]>(cache ?? []);
  useEffect(() => {
    let live = true;
    const refresh = (force: boolean) => {
      if (force) cache = null;
      (cache ? Promise.resolve(cache) : load()).then((s) => { if (live) setSwitches(s); });
    };
    refresh(false);
    const onChange = () => refresh(true);
    window.addEventListener(MENU_SWITCHES_CHANGED, onChange);
    return () => { live = false; window.removeEventListener(MENU_SWITCHES_CHANGED, onChange); };
  }, []);
  return switches;
}
