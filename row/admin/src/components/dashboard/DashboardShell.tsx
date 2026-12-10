"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowLeft, type LucideIcon } from "@/components/icons";
import HelplineBar from "@/components/v2/HelplineBar";
import {
  useAuth,
  useSelectedClub,
  useClubAdminClubs,
  useSelectedDistrict,
  useDistrictAdminDistricts,
  useAgDistricts,
  decodeJwt,
} from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import Sidebar from "./Sidebar";
import ComingSoonStub from "./ComingSoonStub";
import ScopePicker from "./ScopePicker";
import { useComingSoonModules } from "@/hooks/useComingSoonModules";
import { useBrand } from "@/contexts/BrandContext";
import { isFeatureOn } from "@/lib/brand";
import { withBase } from "@/lib/basePath";
import { getClub } from "@/services/api";

export interface NavItem {
  to: string;
  label: string;
  /** Side menu entry hidden unless a Super Admin turns it on (Settings > Menus, lib/menuSwitches.ts). */
  defaultOff?: boolean;
  icon?: LucideIcon;
  /** Accepted for callers that still pass it; the menu is one flat list. */
  group?: string;
  /** Club and district menus (AgShell): the collapsible menu item this page sits under (components/ag/navSections.ts). */
  section?: string;
  /** The section's pages draw their tabs themselves (e.g. in their hero), so AgShell shows no tab header and no
   *  page fade between them. */
  ownTabs?: boolean;
  /** Other paths that belong to this menu page (highlight it there too), e.g. District Team covers /ag. */
  alsoActiveOn?: string[];
  /** Optional module_master.moduleKey — when set and the module is Coming Soon
   *  (and the user is NOT SuperAdmin), the item is hidden from the sidebar and
   *  visiting its URL directly shows a ComingSoonStub instead of the page. */
  moduleKey?: string;
  /** If true, the item is ALWAYS shown in the sidebar (never filtered out) AND
   *  a small "Coming Soon" pill is rendered next to the label. Use this when the
   *  module should be surfaced as a teaser even though it's not yet wired. */
  comingSoon?: boolean;
  /** If true, the item is shown ONLY to SuperAdmin (hidden from district/club/other
   *  admins). Use for a module not yet ready for general rollout. */
  superAdminOnly?: boolean;
  /** If true, the item is only shown to club office bearers (President / Secretary /
   *  Treasurer). The consuming layout resolves officer status and filters these out
   *  for everyone else BEFORE passing `nav` to the shell. */
  officerOnly?: boolean;
  /** If true, the item is hidden unless the viewer administers the Rotary year
   *  currently SELECTED in the dashboard year picker.
   *
   *  ⚠️ Note for wallet: club_credits carries no year — there is ONE credit pool
   *  per club, with FromDate/ToDate validity. So this shows the section on an
   *  administered past year even though the credits it spends are the current
   *  ones. That is a deliberate product decision (2026-09-21), not an oversight. */
  adminYearOnly?: boolean;
  /** Instance feature flag (lib/brand.ts FEATURE_DEFAULTS). When the flag is off the
   *  item is hidden for everyone, SuperAdmin included, and its URL shows a notice.
   *  Unlike moduleKey (per district/club), this is an instance-wide switch. */
  feature?: string;
}

export interface DashboardShellProps {
  brand: string;
  identityLabel?: string;
  identityName: string;
  identityRole: string;
  initials: string;
  nav: NavItem[];
  footerText: ReactNode;
  pageTitle: string;
  pageSubtitle?: ReactNode;
  variant?: "icon" | "dot";
  switcherKind?: "ag" | "club-admin" | "district-admin";
  /** Optional element rendered between the page title (left) and the scope
   *  picker (right) in the topbar. Used by Club Admin Dashboard to host the
   *  global Rotary-year selector — kept generic so other dashboards can
   *  inject their own controls without diverging the shell. */
  topbarCenter?: ReactNode;
  /** Optional element rendered FIRST (left-most) in the right-aligned topbar
   *  group — before the scope picker. Used to host status chips (e.g. credits). */
  topbarStart?: ReactNode;
  /** Optional element rendered in the sidebar footer, directly ABOVE the
   *  dashboard switcher ("role list"). Used by the District Admin dashboard to
   *  host its club switcher. */
  switcherTop?: ReactNode;
  children: ReactNode;
}

// ROW "Fellowship": a light sidebar so the full-colour ROW mark sits on its natural
// white surface; azure (Rotary Royal Blue) marks the selected item.
const SIDEBAR_BG = "#EDF4FB";
const ACTIVE_BG = "#17458F";
const ACTIVE_TEXT = "#FCFDFE";

export default function DashboardShell({
  brand,
  identityLabel,
  identityName,
  identityRole,
  initials,
  nav,
  footerText,
  pageTitle,
  pageSubtitle,
  variant = "dot",
  switcherKind,
  topbarCenter,
  topbarStart,
  switcherTop,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The menu drawer closes with Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const { logout, user, selectScope, selectedClubId, token } = useAuth();
  // The JWT keeps SuperAdmin even when a borrowed scope strips it from user.roles.
  const isSuperAdminLogin = !!token && (decodeJwt(token)?.roles ?? []).includes("SuperAdmin");
  const isSuperAdmin = user?.roles?.includes("SuperAdmin") ?? false;
  const { byKey: comingSoonByKey } = useComingSoonModules();

  // Wave 9C: scope-aware topbar indicator. Picks the right list per dashboard.
  const selectedClub = useSelectedClub();
  const clubAdminClubs = useClubAdminClubs();

  // District-Admin-opened club (id + name), remembered by the club switcher.
  // A district-access club isn't in accessibleClubs, so without this the topbar
  // would fall back to the DA's own admin club name. Read once on mount (the
  // switcher hard-reloads, so a fresh read is always current).
  const [daActiveClub, setDaActiveClub] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("da_active_club");
      setDaActiveClub(raw ? JSON.parse(raw) : null);
    } catch { setDaActiveClub(null); }
  }, []);
  // True when the DA is currently viewing a district-access club (not one of
  // their own real club-admin clubs).
  const viewingDaClub =
    !!daActiveClub &&
    daActiveClub.id === selectedClubId &&
    !clubAdminClubs.some((c) => c.id === selectedClubId);

  // A /clubs/{id}/... page opened by link names its own club; the header showed the session's selected club
  // instead (QA 2026-11-23: "Thane City View" on ROW Test Club pages). Look the URL's club up when they differ.
  const urlClubId = Number(/^\/clubs\/(\d+)(\/|$)/.exec(pathname ?? "")?.[1]) || null;
  const [urlClub, setUrlClub] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    if (!urlClubId || urlClubId === selectedClubId) { setUrlClub(null); return; }
    let cancelled = false;
    getClub(urlClubId).then((c) => { if (!cancelled) setUrlClub({ id: urlClubId, name: c.clubName }); }).catch(() => {});
    return () => { cancelled = true; };
  }, [urlClubId, selectedClubId]);

  // Set when this club dashboard was opened from somewhere that wants a way back
  // (currently SuperAdmin's /settings/global-search "New Dashboard"). Only then do
  // we show a Back button — the normal club/district/AG flows never set it.
  const [returnTo, setReturnTo] = useState<string | null>(null);
  // The district a SuperAdmin borrowed from global search (id + number/name). Needed because
  // useSelectedDistrict() falls back to accessibleDistricts[0] — i.e. the SA's OWN district —
  // for a district they don't belong to, which showed the wrong number in the topbar.
  const [saActiveDistrict, setSaActiveDistrict] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    try { setReturnTo(sessionStorage.getItem("club_dash_return_to")); } catch { setReturnTo(null); }
    try {
      const raw = localStorage.getItem("sa_active_district");
      setSaActiveDistrict(raw ? JSON.parse(raw) : null);
    } catch { setSaActiveDistrict(null); }
  }, []);

  // TRUE only for the SuperAdmin "New Dashboard" flow launched from /settings/global-search.
  // A normal District / Club / AG login NEVER sets club_dash_return_to, so everything gated on
  // this flag is invisible to them — their dashboards behave exactly as before.
  const fromSuperAdminSearch = !!returnTo && isSuperAdmin;
  const handleBack = () => {
    try {
      sessionStorage.removeItem("club_dash_return_to");
      localStorage.removeItem("da_active_club");
      localStorage.removeItem("sa_active_district");
    } catch { /* ignore */ }
    // Drop the borrowed scope (club AND district) so it doesn't linger on the SA's session.
    selectScope({ clubId: null, districtId: null });
    window.location.assign(withBase(returnTo || "/settings")); // OMS ROW-49: a raw path skipped the /admin base path and hit a 404
  };
  const selectedDistrict = useSelectedDistrict();
  const districtAdminDistricts = useDistrictAdminDistricts();
  // Wave 9G: AG district picker — list of distinct districts where the user is AG.
  const agDistricts = useAgDistricts();

  // SuperAdmin sees everything regardless of Coming Soon flags — matches the
  // existing pattern on the old club dashboard.
  const brandInfo = useBrand();
  const instanceNav = nav.filter((n) => !n.feature || isFeatureOn(brandInfo, n.feature));
  const visibleNav = isSuperAdmin
    ? instanceNav
    : instanceNav.filter((n) => !n.superAdminOnly && (!n.moduleKey || !comingSoonByKey[n.moduleKey]?.isComingSoon));

  // Does the CURRENT route map to a module that's Coming Soon? If so, render
  // the stub in place of the page content (covers users who hit a deep link
  // before we filtered the sidebar).
  const currentItem = nav.find(
    (n) => pathname === n.to || pathname?.startsWith(n.to + "/")
  );
  // Page is "Coming Soon" if EITHER:
  //   (a) the nav item is statically flagged `comingSoon: true` (always shown
  //       in sidebar with a Coming Soon pill — clicking it should land on the
  //       Coming Soon stub, not the actual page), OR
  //   (b) the nav item has a moduleKey and module_master flags it Coming Soon
  //       (and the user isn't SuperAdmin — SA always sees the real page so
  //       they can finish wiring it).
  const currentIsComingSoon =
    !!currentItem?.comingSoon ||
    (!isSuperAdmin &&
      !!currentItem?.moduleKey &&
      !!comingSoonByKey[currentItem.moduleKey]?.isComingSoon);
  const currentComingSoonDate = currentIsComingSoon && currentItem?.moduleKey
    ? comingSoonByKey[currentItem.moduleKey]?.comingSoonDate ?? null
    : null;

  // CRITICAL: do NOT define this as `const SidebarContent = () => (...)`.
  // Inline component definitions create a NEW function reference on every
  // render of DashboardShell, which React treats as a different component
  // type — unmounting + remounting the entire subtree (including the
  // DashboardSwitcher, whose `open` state would reset to false every time).
  // That was the real cause of "dropdown closes immediately": not a close
  // event, but a parent-re-render-triggered remount of the switcher.
  // Storing the JSX as a value (not a component) keeps the element type
  // stable across renders, so React reconciles instead of remounts.
  // A <Sidebar> ELEMENT stored as a value (stable module-level component type), so
  // React reconciles instead of remounting the DashboardSwitcher — see the note above.
  const sidebar = (
    <Sidebar
      brand={brand}
      identityName={identityName}
      identityRole={fromSuperAdminSearch ? "Super Admin" : identityRole}
      identityLabel={identityLabel}
      initials={initials}
      nav={visibleNav}
      pathname={pathname}
      variant={variant}
      footerText={footerText}
      switcherTop={switcherTop}
      switcherKind={switcherKind}
      fromSuperAdminSearch={fromSuperAdminSearch}
      onNavigate={() => setOpen(false)}
      onSignOut={() => logout()}
    />
  );

  return (
    <div
      className="fixed inset-0 z-60 flex h-screen overflow-hidden bg-[#F7F9FC]"
      style={{ top: 0, left: 0 }}
    >
      {/* Desktop sidebar */}
      <aside
        className="hidden lg:flex flex-col w-[264px] shrink-0 border-r border-(--row-line)"
        style={{ background: SIDEBAR_BG }}
      >
        {sidebar}
      </aside>

      {/* Mobile overlay */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-[#1B2C42]/50"
            onClick={() => setOpen(false)}
          />
          <aside
            className="relative flex flex-col w-[264px] z-10 border-r border-(--row-line)"
            style={{ background: SIDEBAR_BG }}
          >
            <button
              type="button"
              aria-label="Close menu"
              className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Support helpline strip — pinned above the header on every authenticated dashboard
            (Club Admin / District Admin / AG all render through this shell). */}
        <HelplineBar />

        <header
          className="bg-[#F7F9FC] border-b border-(--row-line) px-4 md:px-8 min-h-16 py-2 flex flex-wrap items-center justify-between shrink-0 gap-x-3 gap-y-2"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              className="lg:hidden flex h-11 w-11 items-center justify-center rounded-full text-[#1B2C42] hover:bg-[#EDF4FB]" aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <p className="font-display text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[#1B2C42] truncate">
                {pageTitle}
              </p>
              {pageSubtitle && (
                <p className="text-[14px] text-[#64748B] mt-0.5 truncate">{pageSubtitle}</p>
              )}
            </div>
          </div>
          {/* Right-side cluster.
              Order per switcherKind:
                • club-admin:      Club picker → Year picker
                  (user request 2026-06-12 — "Club Name → Year")
                • district-admin:  District picker → Year picker
                  (user request 2026-07-09 — swap: district on left, year on right)
                • ag:              Year picker → District picker
                  (user request 2026-07-03 — "first rotary year then district")
              Hidden on mobile so the picker stays the prominent control. */}
          {/* Wraps under the title when both do not fit: it used to cover it (ROW-93). */}
          <div className="ml-auto flex flex-wrap items-center gap-3 justify-end min-w-0">
            <div className="hidden md:flex flex-wrap items-center justify-end gap-3">
          {topbarStart}
          {switcherKind === "club-admin" ? (
            <>
              {urlClub ? (
                <span className="hidden sm:block text-xs font-semibold text-slate-700 truncate max-w-[260px]">
                  {urlClub.name}
                </span>
              ) : viewingDaClub ? (
                // District Admin viewing a district-access club — show that club's name.
                <span className="hidden sm:block text-xs font-semibold text-slate-700 truncate max-w-[260px]">
                  {daActiveClub!.name}
                </span>
              ) : clubAdminClubs.length > 0 ? (
                <ScopePicker
                  label="Club"
                  items={clubAdminClubs}
                  selectedId={selectedClub?.id ?? null}
                  onSelect={(id) => selectScope({ clubId: id })}
                />
              ) : selectedClub ? (
                <span className="hidden sm:block text-xs text-slate-500 truncate max-w-[260px]">
                  {selectedClub.name}
                </span>
              ) : null}
              {topbarCenter}
            </>
          ) : switcherKind === "district-admin" ? (
            <>
              {fromSuperAdminSearch && saActiveDistrict ? (
                // SuperAdmin borrowed THIS district from global search. Their own district
                // picker would show accessibleDistricts[0] (the SA's own district), so show
                // the borrowed one read-only instead.
                <span className="hidden sm:block text-xs font-semibold text-slate-700 truncate max-w-[260px]">
                  {saActiveDistrict.name}
                </span>
              ) : districtAdminDistricts.length > 0 ? (
                <ScopePicker
                  label="District"
                  items={districtAdminDistricts.map((d) => ({ id: d.id, name: d.number }))}
                  selectedId={selectedDistrict?.id ?? null}
                  onSelect={(id) => selectScope({ districtId: id })}
                />
              ) : selectedDistrict ? (
                <span className="hidden sm:block text-xs text-slate-500 truncate max-w-[260px]">
                  {selectedDistrict.number}
                </span>
              ) : null}
              {topbarCenter}
            </>
          ) : switcherKind === "ag" ? (
            <>
              {topbarCenter}
              {agDistricts.length > 1 ? (
                // Only render when there is a real choice to make. A single-district AG
                // used to get a static district-number label here — noise, since they
                // can't act on it. Multi-district AGs still need the picker to scope data.
                <ScopePicker
                  label="District"
                  items={agDistricts.map((d) => ({ id: d.id, name: d.number }))}
                  selectedId={selectedDistrict?.id ?? null}
                  onSelect={(id) => selectScope({ districtId: id })}
                />
              ) : null}
            </>
          ) : (
            <>{topbarCenter}</>
          )}
            </div>
            {/* Back — SuperAdmin global-search flow only. Right corner so it's the clear
                way out of a borrowed dashboard; stays visible on mobile. */}
            {(fromSuperAdminSearch || isSuperAdminLogin) && (
              <button
                onClick={handleBack}
                title="Back to search"
                className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold shadow-sm ring-1 ring-black/5 hover:brightness-95 active:brightness-90 transition-all shrink-0"
                style={{ background: ACTIVE_BG, color: ACTIVE_TEXT }}
              >
                <ArrowLeft size={16} strokeWidth={2.5} />
                <span>Back to Search</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-8">
          {currentItem?.feature && !isFeatureOn(brandInfo, currentItem.feature) ? (
            <div className="flex min-h-[60vh] items-center justify-center text-center">
              <div className="max-w-md rounded-2xl border bg-card p-8 shadow-sm">
                <h2 className="text-xl font-bold text-slate-800">{currentItem.label}</h2>
                <p className="mt-3 text-sm text-slate-600">This section is not available on {brandInfo.productName}.</p>
              </div>
            </div>
          ) : currentIsComingSoon && currentItem ? (
            <ComingSoonStub
              moduleName={currentItem.label}
              comingSoonDate={currentComingSoonDate}
            />
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
