"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { useEffect, useState } from "react";
import { getMenuSwitches, getMenuTesting, setMenuSwitch, setMenuTesting, type MenuSwitch } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { cx } from "@/utils/cx";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import { CLUB_ADMIN_NAV } from "@/app/club-admin-dashboard/nav";
import { DISTRICT_ADMIN_NAV } from "@/app/district-admin-dashboard/nav";
import { useIsPathOff } from "@/components/FeatureGate";
import { useComingSoonModules } from "@/hooks/useComingSoonModules";
import { useBrand } from "@/contexts/BrandContext";
import { isFeatureOn } from "@/lib/brand";
import { MENU_SWITCHES_CHANGED, isMenuEntryOn, type MenuKey } from "@/lib/menuSwitches";

// Super Admin > Menus (owner 10 Dec): show or hide any entry of the club and district admin side menus, so the menus
// change without a new build. Built from the menu files themselves, so a new entry gets a switch here by itself.
// The app follows the same switches for its own tiles (mobile lib/core/features/menu_switches.dart).
// Testing switch (owner 15 Dec): shows every entry hidden by default at once; off brings the saved choices back. While it
// is on those entries cannot be switched one by one, because it would not show.
// Menu only: a hidden entry's page still opens by URL, and Modules / Features still switch modules on top: an entry
// that is shown here but held back there says so, or the switch looks broken.
// Same card tint as Features: light green when shown, light red when hidden.

const MENUS: { key: MenuKey; title: string; nav: NavItem[] }[] = [
  { key: "club", title: "Club admin menu", nav: CLUB_ADMIN_NAV },
  { key: "district", title: "District admin menu", nav: DISTRICT_ADMIN_NAV },
];

function bySection(nav: NavItem[]): { section: string; items: NavItem[] }[] {
  const groups: { section: string; items: NavItem[] }[] = [];
  for (const n of nav) {
    const name = n.section ?? "Other";
    const g = groups.find((x) => x.section === name);
    if (g) g.items.push(n);
    else groups.push({ section: name, items: [n] });
  }
  return groups;
}

const HIDDEN_BY_DEFAULT = MENUS.flatMap((m) => m.nav.filter((n) => n.defaultOff).map((n) => ({ menu: m.key, path: n.to })));

export default function MenusPage() {
  const { isSuperAdmin } = useAuth();
  const [switches, setSwitches] = useState<MenuSwitch[] | null>(null);
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isPathOff = useIsPathOff();
  const { byKey: comingSoon } = useComingSoonModules();
  const brand = useBrand();

  /** Why an entry stays out of the menu although its switch is on, or null. */
  function heldBack(n: NavItem): string | null {
    if (n.feature && !isFeatureOn(brand, n.feature)) return "Shown, but not available on this site";
    if (isPathOff(n.to)) return "Shown, but its module is off in Features";
    if (n.moduleKey && comingSoon[n.moduleKey]?.isComingSoon) return "Shown, but marked Coming Soon in Modules";
    return null;
  }

  useEffect(() => {
    if (!isSuperAdmin) return;
    Promise.all([getMenuSwitches(), getMenuTesting()]).then(([s, t]) => { setTesting(t); setSwitches(s); }).catch(() => setErrorMessage("Could not load the menu settings."));
  }, [isSuperAdmin]);

  async function toggle(menu: MenuKey, path: string, visible: boolean) {
    const id = `${menu}:${path}`;
    setBusy(id);
    try {
      await setMenuSwitch({ menu, path, visible });
      setSwitches((list) => [...(list ?? []).filter((s) => !(s.menu === menu && s.path === path)), { menu, path, visible }]);
      window.dispatchEvent(new Event(MENU_SWITCHES_CHANGED));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErrorMessage(message || "Could not change the menu.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleTesting(on: boolean) {
    setBusy("testing");
    try {
      await setMenuTesting(on, on ? HIDDEN_BY_DEFAULT : []);
      setTesting(on);
      setSwitches(await getMenuSwitches());
      window.dispatchEvent(new Event(MENU_SWITCHES_CHANGED));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErrorMessage(message || "Could not change the menus.");
    } finally {
      setBusy(null);
    }
  }

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  const all = MENUS.flatMap((m) => m.nav.map((n) => ({ menu: m.key, n })));
  const shown = switches ? all.filter(({ menu, n }) => isMenuEntryOn(menu, n, switches)).length : 0;

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />}
          swapKey="menus"
          title="Menus"
          lead="Show or hide pages in the club and district admin menus. The app follows the same switches. A hidden page still opens from its link."
        >
          <HeroTile label="Shown" value={switches ? shown.toLocaleString() : "-"} sub="menu entries" />
          <HeroTile label="Hidden" value={switches ? (all.length - shown).toLocaleString() : "-"} sub="menu entries" />
          <HeroTile label="Entries" value={all.length.toLocaleString()} sub="in both menus" />
        </AgHero>

        {switches == null ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading menus">
            {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-[64px] rounded-2lg" />)}
          </div>
        ) : (
          <>
          <div className={cx("flex items-center gap-4 rounded-2lg border px-4 py-3", testing ? "border-yellow-500/40 bg-yellow-500/[0.08]" : "border-border-primary", busy === "testing" && "opacity-60")}>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-headline-semibold text-text-primary">Testing: show all ClubRunner and DACdb pages</p>
              <p className="m-0 mt-1 text-caption-1-medium text-text-primary">
                {busy === "testing" ? "Saving" : testing
                  ? `On. ${HIDDEN_BY_DEFAULT.length} hidden pages are shown to every club and district admin. Switch off to go back to your own choices.`
                  : `Off. Switch on to show all ${HIDDEN_BY_DEFAULT.length} hidden pages to every club and district admin.`}
              </p>
            </div>
            <Switch aria-label={`Testing, show all ClubRunner and DACdb pages: ${testing ? "on" : "off"}`} isSelected={testing} isDisabled={busy !== null} onChange={toggleTesting} className="shrink-0" />
          </div>
          {MENUS.map((m) => (
            <section key={m.key} aria-labelledby={`menu-${m.key}`} className="flex flex-col gap-4">
              <h2 id={`menu-${m.key}`} className="m-0 text-title-3-semibold text-text-primary">{m.title}</h2>
              {bySection(m.nav).map((g) => (
                <div key={g.section} className="flex flex-col gap-2">
                  <h3 className="m-0 text-body-semibold text-text-secondary">{g.section}</h3>
                  <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                    {g.items.map((n) => {
                      const on = isMenuEntryOn(m.key, n, switches);
                      const id = `${m.key}:${n.to}`;
                      const held = on ? heldBack(n) : null;
                      return (
                        <li
                          key={n.to}
                          className={cx(
                            "flex items-center gap-4 rounded-2lg border px-4 py-3 transition-colors duration-200",
                            held ? "border-yellow-500/40 bg-yellow-500/[0.08]" : on ? "border-green-500/25 bg-green-500/[0.07]" : "border-red-500/25 bg-red-500/[0.07]",
                            busy === id && "opacity-60",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-headline-semibold text-text-primary">{n.label}</p>
                            <p className={cx("m-0 mt-1 text-caption-1-medium", held ? "text-text-primary" : on ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400")}>
                              {busy === id ? "Saving" : held ?? (on ? "Shown" : "Hidden")}
                            </p>
                          </div>
                          <Switch
                            aria-label={`${m.title}, ${n.label}: ${on ? "shown" : "hidden"}`}
                            isSelected={on}
                            isDisabled={busy === id || busy === "testing" || (testing && !!n.defaultOff)}
                            onChange={(v) => toggle(m.key, n.to, v)}
                            className="shrink-0"
                          />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          </>
        )}

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
