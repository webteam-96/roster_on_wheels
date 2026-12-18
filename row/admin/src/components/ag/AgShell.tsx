"use client";

// AG dashboard shell, BoardUI edition (2026-12-02): BoardUI's floating sidebar panel with its NavItem rows, Avatar,
// IconButton, Select and Button. Used by AG and (since 2 Dec) club admin; district admin keeps DashboardShell. The access rules
// below (feature flags, Coming Soon modules, SuperAdmin back, AG district picker) mirror DashboardShell so the AG
// area behaves as before.
import { useEffect, useRef, useState, ViewTransition, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import motion from "./agMotion.module.css";
import {
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiFileList3Line,
  RiBriefcase4Line,
  RiCloseLine,
  RiDashboardLine,
  RiFileChartLine,
  RiFocus3Line,
  RiHandHeartLine,
  RiLineChartLine,
  RiLogoutBoxRLine,
  RiMenuLine,
  RiMedalLine,
  RiTeamLine,
} from "@remixicon/react";
import HelplineBar from "@/components/v2/HelplineBar";
import LanguagePicker from "@/components/LanguagePicker";
import ComingSoonStub from "@/components/dashboard/ComingSoonStub";
import DashboardSwitcher from "@/components/dashboard/DashboardSwitcher";
import type { NavItem as AdminNavItem } from "@/components/dashboard/DashboardShell";
import { NavItem } from "@/components/application/dashboard/dashboard-sidebar";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Dropdown, DropdownDivider, DropdownItem, DropdownPopover, DropdownTrigger } from "@/components/base/dropdown/dropdown";
import { Kbd } from "@/components/base/kbd/kbd";
import { useAuth, useAgDistricts, useSelectedDistrict, decodeJwt } from "@/contexts/AuthContext";
import { useComingSoonModules } from "@/hooks/useComingSoonModules";
import { useIsPathOff } from "@/components/FeatureGate";
import { activeMenuPath, buildMenu, sectionTabs } from "./navSections";
import Glide from "@/components/motion/Glide";
import { useBrand } from "@/contexts/BrandContext";
import { isFeatureOn } from "@/lib/brand";
import { withBase } from "@/lib/basePath";
import { cx } from "@/utils/cx";
import { AgCard, AgSectionHead } from "./AgUi";
import { AgHero, HeroChip, HeroTitleHidden } from "@/app/ag-dashboard/membership/agPageParts";

export type IconComponent = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

// Remix icons (BoardUI's set) per AG route; unknown routes get the dashboard glyph.
const ROUTE_ICONS: Record<string, IconComponent> = {
  "/ag-dashboard/clubs": RiDashboardLine,
  "/ag-dashboard/membership": RiTeamLine,
  "/ag-dashboard/projects": RiBriefcase4Line,
  "/ag-dashboard/egovernance": RiFileList3Line,
  "/ag-dashboard/targets": RiFocus3Line,
  "/ag-dashboard/reports": RiFileChartLine,
  "/ag-dashboard/trf": RiHandHeartLine,
  "/ag-dashboard/excellence": RiMedalLine,
  "/ag-dashboard/youth": RiLineChartLine,
};

const NAV_LABEL = { "ag": "AG dashboard", "club-admin": "Club dashboard", "district-admin": "District dashboard", "super-admin": "Super admin" } as const;

function initialsOf(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "AG";
}

interface AgShellProps {
  nav: AdminNavItem[];
  pageTitle: string;
  /** Link for the page title in the breadcrumb when the page is a child of it (club detail). */
  pageTitleHref?: string;
  /** Last breadcrumb step under the page title (club detail). */
  crumb?: string;
  /** Right side of the top bar (the AG year selector). */
  topbarEnd?: ReactNode;
  /** Which dashboard this is: picks the role switcher entry, and the AG district picker shows only for "ag". */
  kind?: "ag" | "club-admin" | "district-admin" | "super-admin";
  /** Menu item to highlight when the URL is not under it (the /v2 add and edit pages). */
  activeHref?: string;
  /** Title (and line) above the content, for pages that have no heading of their own (the /v2 pages). */
  heading?: string;
  subheading?: string;
  /** Role under the user's name, e.g. "Club Admin". */
  roleLabel?: string;
  /** Icon per route; unknown routes get the dashboard glyph. */
  icons?: Record<string, IconComponent>;
  /** Scope control before topbarEnd (the club picker). */
  scope?: ReactNode;
  /** Bottom of the sidebar (the club admin year note). */
  sidebarFooter?: ReactNode;
  /** Sections whose sub-pages are tabs under one tab bar: moving between them keeps the page still and only the
   *  tab content crossfades (the section's layout wraps its children in AgTabSwap). */
  tabbedSections?: string[];
  /** Menu as one row of tabs under the header instead of the sidebar (AG dashboard, owner 8 Dec). */
  topNav?: boolean;
  children: ReactNode;
}

export default function AgShell({ nav, topbarEnd, kind = "ag", roleLabel = "Assistant Governor", icons = ROUTE_ICONS, scope, sidebarFooter, tabbedSections = [], topNav = false, activeHref, heading, subheading, children }: AgShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);
  // Ctrl/Cmd+L jumps to the menu search (BoardUI sidebar shortcut).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "l" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setMenuOpen(true);
        requestAnimationFrame(() => searchRef.current?.querySelector("input")?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const { logout, user, selectScope, token } = useAuth();
  const isSuperAdminLogin = !!token && (decodeJwt(token)?.roles ?? []).includes("SuperAdmin");
  const isSuperAdmin = user?.roles?.includes("SuperAdmin") ?? false;
  const { byKey: comingSoonByKey } = useComingSoonModules();
  const brandInfo = useBrand();
  const agDistricts = useAgDistricts();
  const selectedDistrict = useSelectedDistrict();

  // Same as DashboardShell: only the SuperAdmin global-search flow sets this.
  const [returnTo, setReturnTo] = useState<string | null>(null);
  useEffect(() => {
    try { setReturnTo(sessionStorage.getItem("club_dash_return_to")); } catch { setReturnTo(null); }
  }, []);
  const fromSuperAdminSearch = !!returnTo && isSuperAdmin;
  const handleBack = () => {
    try {
      sessionStorage.removeItem("club_dash_return_to");
      localStorage.removeItem("da_active_club");
      localStorage.removeItem("sa_active_district");
    } catch { /* ignore */ }
    selectScope({ clubId: null, districtId: null });
    window.location.assign(withBase(returnTo || "/settings"));
  };

  // The narrow-screen menu closes on Escape and when a link in it is followed.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  // Platform module switches (FeatureGate) hide a page here, so a menu section whose pages are all off goes too.
  const isPathOff = useIsPathOff();
  const instanceNav = nav.filter((n) => (!n.feature || isFeatureOn(brandInfo, n.feature)) && !isPathOff(n.to));
  const visibleNav = isSuperAdmin
    ? instanceNav
    : instanceNav.filter((n) => !n.superAdminOnly && (!n.moduleKey || !comingSoonByKey[n.moduleKey]?.isComingSoon));
  // One highlighted item: the explicit one, else the longest menu path the URL is under ("/settings/x" beats "/settings").
  const activeTo = activeMenuPath(nav, pathname, activeHref);
  const isActive = (to: string) => to === activeTo;
  const currentItem = nav.find((n) => isActive(n.to));
  const currentIsComingSoon =
    !!currentItem?.comingSoon ||
    (!isSuperAdmin && !!currentItem?.moduleKey && !!comingSoonByKey[currentItem.moduleKey]?.isComingSoon);
  const comingSoonDate = currentIsComingSoon && currentItem?.moduleKey
    ? comingSoonByKey[currentItem.moduleKey]?.comingSoonDate ?? null
    : null;

  const groups: { name: string; items: AdminNavItem[] }[] = [];
  const q = query.trim().toLocaleLowerCase();
  // Sectioned pages (club and district menus) are matched in buildMenu, which also looks at the section name.
  for (const item of visibleNav.filter((n) => !q || n.section || n.label.toLocaleLowerCase().includes(q))) {
    const name = item.group ?? "";
    const g = groups.find((x) => x.name === name);
    if (g) g.items.push(item); else groups.push({ name, items: [item] });
  }
  // The open page's section pages, shown as tabs above the content (none outside a section or for a one-page section).
  const tabs = currentItem?.ownTabs ? [] : sectionTabs(visibleNav, activeTo, pathname);

  // Smooth scroll (owner 3 Dec: Lenis). The shell scrolls inside its own fixed container, not the window.
  // allowNestedScroll keeps the sidebar, wide tables and listboxes scrolling on their own; Lenis turns itself off
  // under prefers-reduced-motion.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  useEffect(() => {
    const wrapper = scrollerRef.current;
    const content = wrapper?.firstElementChild as HTMLElement | null;
    if (!wrapper || !content) return;
    const lenis = new Lenis({ wrapper, content, autoRaf: true, allowNestedScroll: true });
    lenisRef.current = lenis;
    return () => { lenis.destroy(); lenisRef.current = null; };
  }, []);
  // The header wraps to two rows below ~1340px, so the sticky sidebar sits under its real height, not a fixed 73px.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    const wrapper = scrollerRef.current;
    if (!header || !wrapper) return;
    const ro = new ResizeObserver(() => wrapper.style.setProperty("--ag-header-h", `${header.offsetHeight}px`));
    ro.observe(header);
    return () => ro.disconnect();
  }, []);
  // Each page opens at the top.
  useEffect(() => { lenisRef.current?.scrollTo(0, { immediate: true, force: true }); }, [pathname]);

  // The page transition runs when the section changes, not between tabs of one section.
  // Pages that draw their own section tabs share one key, so switching tabs keeps the page and only their content
  // crossfades (AgHero swapKey / AgTabSwap); their sub-pages change as usual.
  const ownTabsKey = currentItem?.ownTabs && pathname === currentItem.to ? `section:${currentItem.section}` : undefined;
  const pageKey = ownTabsKey ?? tabbedSections.find((s) => pathname === s || pathname.startsWith(s + "/")) ?? pathname;

  const name = user?.name ?? "Assistant Governor";
  const role = fromSuperAdminSearch || isSuperAdminLogin ? "Super Admin" : roleLabel;

  return (
    <div ref={scrollerRef} className="fixed inset-0 z-60 overflow-y-auto bg-background-full text-text-primary">
      <div>
      <HelplineBar />
      {/* Full-width header: logo, menu search and account (owner 2 Dec); year and district controls on the right */}
      <header ref={headerRef} className={cx("sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b-[3px] border-marigold bg-background-full px-3 py-2 min-[1101px]:gap-4 min-[1101px]:px-5", topNav && "max-sm:gap-y-2 min-[1600px]:justify-between")}>
        {!topNav && <div className="min-[1101px]:hidden">
          <IconButton
            icon={menuOpen ? RiCloseLine : RiMenuLine}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="ag-menu"
            onClick={() => setMenuOpen((o) => !o)}
          />
        </div>}
        <img src={withBase("/brand/row-logo.png")} alt={brandInfo.productName || "Roster On Wheels"} className={cx("w-auto shrink-0", topNav ? "h-10 max-sm:order-[-1] sm:h-14" : "h-14")} />
        {topNav && (
          // Owner 9 Dec: on wide screens the tabs sit in the header row, beside the logo; narrower, they take a row of their own.
          // The menu as tabs (no sidebar): a navy bar whose marigold pill glides to the open page. Scrolls sideways on narrow screens.
          <nav id="ag-tabs" aria-label={NAV_LABEL[kind]} className={cx("order-last w-full overflow-x-auto [scrollbar-width:none] min-[1600px]:order-none min-[1600px]:w-auto min-[1600px]:min-w-0 min-[1600px]:shrink", !menuOpen && "max-sm:hidden")}>
            <ul className="relative m-0 inline-flex list-none items-center gap-1 rounded-lg bg-accent-950 p-1 max-sm:flex max-sm:w-full max-sm:flex-col max-sm:items-stretch">
              {/* The sliding pill measures sideways; the phone menu is a column, so it marks the open page with a fill instead. */}
              <Glide className="rounded-md bg-marigold max-sm:hidden" />
              {visibleNav.map((item) => {
                const selected = isActive(item.to);
                return (
                  <li key={item.to} className="shrink-0">
                    <Link
                      href={item.to}
                      aria-current={selected ? "page" : undefined}
                      className={cx(
                        "relative block whitespace-nowrap rounded-md px-4 py-2 text-headline-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        selected ? "text-accent-950 max-sm:bg-marigold" : "text-white hover:bg-white/10",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        {!topNav && <div ref={searchRef} className="relative order-last w-full sm:order-none sm:ms-4 sm:w-[300px]">
          <SearchField aria-label="Search the menu" placeholder="Search" value={query} onChange={(v) => { setQuery(v); if (v) setMenuOpen(true); }} />
          {!query && (
            <span className="pointer-events-none absolute inset-y-0 end-2 hidden items-center opacity-40 min-[1101px]:flex" aria-hidden>
              <Kbd>Ctrl L</Kbd>
            </span>
          )}
        </div>}
        {/* Owner 9 Dec: one row of three parts (logo | tabs | the rest) with equal space between them. */}
        {/* Phone (owner 9 Dec: the header took half the screen; "in mobile there is a thing called hamburger menu"): this group
            dissolves into the header's rows: logo, account menu and the menu button in one row; the tabs, language and year
            open under it from the menu button. */}
        <div className={cx("ms-auto flex flex-wrap items-center gap-2", topNav && "max-sm:contents min-[1600px]:ms-0")}>
          <div className={cx("flex flex-wrap items-center gap-2", topNav && "max-sm:order-last max-sm:w-full", topNav && !menuOpen && "max-sm:hidden")}>
          {scope}
          {/* Every signed-in shell (club, district, AG, Super Admin) offers the language choice, not only sign-in. */}
          <LanguagePicker signedIn className="h-10 rounded-2lg border-border-button-default bg-background-primary-default text-text-primary" />
          {topbarEnd}
          {kind === "ag" && agDistricts.length > 1 && (
            <Select
              aria-label="District"
              className="min-w-[150px]"
              selectedKey={selectedDistrict?.id != null ? String(selectedDistrict.id) : null}
              onSelectionChange={(key) => { if (key != null) selectScope({ districtId: Number(key) }); }}
              placeholder="District"
            >
              {agDistricts.map((d) => (
                <SelectItem key={d.id} id={String(d.id)} textValue={`District ${d.number}`}>District {d.number}</SelectItem>
              ))}
            </Select>
          )}
          {(fromSuperAdminSearch || isSuperAdminLogin) && kind !== "super-admin" && (
            <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={handleBack}>
              Back to Search
            </Button>
          )}
          {/* Owner 9 Dec: a Super Admin goes back with "Back to Search"; the switcher is for people with several dashboards of their own. */}
          {topNav && !fromSuperAdminSearch && !isSuperAdminLogin && <DashboardSwitcher currentKind={kind} />}
          </div>
          {/* BoardUI user menu */}
          <div className={cx(topNav && "max-sm:order-[-1] max-sm:ms-auto")}>
          <Dropdown>
            <DropdownTrigger
              aria-label={`${name}, ${role}. Account menu`}
              className="flex cursor-pointer items-center gap-2.5 rounded-2lg p-1.5 text-start outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <Avatar size="md" color="blue" initials={initialsOf(name)} aria-hidden />
              <span className="hidden min-w-0 max-w-[180px] sm:block">
                <span className="block truncate text-body-semibold text-text-primary">{name}</span>
                <span className="block truncate text-caption-1-medium text-text-secondary">{role}</span>
              </span>
              <RiArrowDownSLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
            </DropdownTrigger>
            <DropdownPopover aria-label="Account" placement="bottom end">
              <div className="px-2 py-1.5">
                <div className="truncate text-body-semibold text-text-primary">{name}</div>
                <div className="truncate text-caption-1-medium text-text-secondary">{role}</div>
              </div>
              <DropdownDivider />
              <DropdownItem onSelect={() => logout()}>
                <span className="flex items-center gap-2"><RiLogoutBoxRLine className="size-4" aria-hidden /> Sign out</span>
              </DropdownItem>
            </DropdownPopover>
          </Dropdown>
          </div>
          {topNav && (
            <div className="sm:hidden max-sm:order-[-1]">
              <IconButton icon={menuOpen ? RiCloseLine : RiMenuLine} aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen} aria-controls="ag-tabs" onClick={() => setMenuOpen((o) => !o)} />
            </div>
          )}
          {topNav && <div aria-hidden className="hidden h-0 basis-full max-sm:order-[-1] max-sm:block" />}
        </div>
      </header>

      <div className="min-[1101px]:flex min-[1101px]:items-start">
        {!topNav && <div className={cx(menuOpen ? "block" : "hidden", "p-3 min-[1101px]:sticky min-[1101px]:top-[var(--ag-header-h,73px)] min-[1101px]:block min-[1101px]:h-[calc(100vh-var(--ag-header-h,73px))] min-[1101px]:shrink-0 min-[1101px]:pe-0")}>
          {/* Navy sidebar (owner 2 Dec); no collapse button (owner: it did not look good in the header) */}
          <aside
            id="ag-menu"
            className={cx(
              "flex h-full w-full flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-2lg bg-accent-950 p-3 [scrollbar-width:none]",
              motion.nav,
              "min-[1101px]:w-[260px]",
            )}
          >
            <nav aria-label={NAV_LABEL[kind]} className="flex flex-col gap-4">
              {groups.every((g) => buildMenu(g.items, query).length === 0) && <p className="m-0 px-2 text-body-regular text-accent-200">No section matches.</p>}
              {groups.map((g) => (
                <div key={g.name || "main"} className="flex flex-col gap-0.5">
                  {g.name && (
                    <div className="px-2 pb-1 text-[14px] font-semibold uppercase tracking-[0.16em] text-yellow-300">{g.name}</div>
                  )}
                  {buildMenu(g.items, query).map((e) => {
                    if (e.kind === "page") {
                      return (
                        <NavItem
                          key={e.item.to}
                          href={e.item.to}
                          label={e.label}
                          icon={icons[e.item.to] ?? (e.item.section ? icons[e.item.section] : undefined) ?? RiDashboardLine}
                          isSelected={isActive(e.item.to)}
                        />
                      );
                    }
                    const Icon = icons[e.name] ?? RiDashboardLine;
                    // A search that matched pages inside the section lists them by name ("Meetings & Events › Attendance").
                    if (e.found) {
                      return e.items.map((item) => (
                        <NavItem key={item.to} href={item.to} label={`${e.name} › ${item.label}`} icon={Icon} isSelected={isActive(item.to)} />
                      ));
                    }
                    // One link per section: it opens the section's first page; its pages are the tabs above the content.
                    return (
                      <NavItem key={e.name} href={e.items[0].to} label={e.name} icon={Icon} isSelected={e.items.some((i) => isActive(i.to))} />
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="mt-auto flex flex-col gap-3 pt-4 empty:hidden">
              {!fromSuperAdminSearch && (
                // Shared role switcher (all dashboards use it). Its trigger uses the light-theme text colour, so it is
                // made light here to read on the navy sidebar.
                <div className="empty:hidden [&>div>button]:border-white/25 [&>div>button]:text-accent-50 [&>div>button:hover]:bg-white/10">
                  <DashboardSwitcher currentKind={kind} onNavigate={() => setMenuOpen(false)} />
                </div>
              )}
              {sidebarFooter && <div className="px-2 text-caption-1-medium text-accent-200">{sidebarFooter}</div>}
            </div>
          </aside>
        </div>}

        <main className="min-w-0 flex-1 pt-6 pb-14">
          <div className="px-[clamp(16px,2.6vw,36px)]">
            {tabs.length > 0 && currentItem?.section && (() => {
              return (
                // Section header: which menu item you are in, and its pages as tabs. The navy pill glides to the open
                // page; the header stays still while the page under it changes. Each tab is its own URL. The links (not the
                // <li>s) are `relative`: Glide measures offsetLeft from the list, and the text must sit above the pill.
                <nav aria-label={`${currentItem.section} pages`} data-curtain="off" className="mb-5 flex">
                  <div className="min-w-0 max-w-full flex-1 overflow-x-auto [scrollbar-width:none]">
                    <ul className="relative m-0 inline-flex list-none items-center gap-1 rounded-lg bg-accent-950 p-1">
                      <Glide className="rounded-md bg-marigold" />
                      {tabs.map((t) => {
                        const selected = isActive(t.to);
                        return (
                          <li key={t.to} className="shrink-0">
                            <Link
                              href={t.to}
                              aria-current={selected ? "page" : undefined}
                              className={cx(
                                "relative block whitespace-nowrap rounded-md px-3.5 py-1.5 text-body-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                                selected ? "text-accent-950" : "text-white hover:bg-white/10",
                              )}
                            >
                              {t.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </nav>
              );
            })()}
            {currentItem?.feature && !isFeatureOn(brandInfo, currentItem.feature) ? (
              <div className="flex flex-col gap-5">
                <AgHero chips={<HeroChip>Not switched on</HeroChip>} title={currentItem.label}
                  lead={`This section is not available on ${brandInfo.productName}.`}>{null}</AgHero>
                <AgCard>
                  <AgSectionHead title="Why you see this" />
                  {/* Body text, not a heading hint: hints are hidden everywhere, which left this card empty (DWL-02). */}
                  <p className="m-0 text-body-regular text-text-secondary">
                    {`${currentItem.label} is turned off for ${brandInfo.productName}. Ask ROW support if your club or district needs it.`}
                  </p>
                </AgCard>
              </div>
            ) : currentIsComingSoon && currentItem ? (
              <ComingSoonStub moduleName={currentItem.label} comingSoonDate={comingSoonDate} />
            ) : (
              // Page change: the browser crossfades the old page into the new one (styles/page-transitions.css sets the timing).
              <ViewTransition key={pageKey} default="none" enter="ag-page-in" exit="ag-page-out">
                <div>
                  {heading && (
                    <div className="mb-5">
                      <h1 className="m-0 text-title-2-semibold text-text-primary">{heading}</h1>
                      {subheading && <p className="m-0 mt-1 text-body-regular text-text-secondary">{subheading}</p>}
                    </div>
                  )}
                  <HeroTitleHidden.Provider value={topNav}>{children}</HeroTitleHidden.Provider>
                </div>
              </ViewTransition>
            )}
          </div>
        </main>
      </div>
      </div>
    </div>
  );
}
