"use client";

/**
 * DistrictAdminShell: chrome for the district /v2 pages whose URLs are not under /district-admin-dashboard.
 * Since 3 Dec it is the same AG shell as the district admin dashboard (owner: one design for every login); it only
 * adds an explicit menu item to highlight and the page title above the content. Old version: git history.
 */
import { ReactNode, Suspense } from "react";
import AgShell from "@/components/ag/AgShell";
import DashboardGuard from "@/components/dashboard/DashboardGuard";
import DashboardYearFooterText from "@/components/dashboard/DashboardYearFooterText";
import DistrictAdminTopbarStatus from "@/components/dashboard/DistrictAdminTopbarStatus";
import DistrictAdminYearSelector from "@/components/dashboard/DistrictAdminYearSelector";
import DistrictScope from "@/components/dashboard/DistrictScope";
import { DISTRICT_ADMIN_NAV } from "@/app/district-admin-dashboard/nav";
import { applyMenuSwitches, useMenuSwitches } from "@/lib/menuSwitches";
import { DISTRICT_ADMIN_ICONS } from "@/app/district-admin-dashboard/navIcons";
import { useEventsMenuVisible } from "@/components/events/useEventsMenu";
import { keepNavItem } from "@/lib/events/menu";

export interface DistrictAdminShellProps {
  /** Page title above the content (V2 pages know their own title). */
  pageTitle: string;
  /** Kept for callers; the pages draw their own title and line (94 of 105 /v2 pages), so the shell shows neither. */
  pageSubtitle?: string;
  /** Menu item to highlight (exact match); omit to use the URL. */
  activeNavHref?: string;
  children: ReactNode;
}

export default function DistrictAdminShell({ pageTitle, activeNavHref, children }: DistrictAdminShellProps) {
  const eventsVisible = useEventsMenuVisible();
  // Goal Setting is always visible (no coming-soon gate), so its module key is not passed on.
  const menuSwitches = useMenuSwitches();
  const nav = applyMenuSwitches("district", DISTRICT_ADMIN_NAV, menuSwitches)
    .filter((n) => keepNavItem(n.to, eventsVisible))
    .map((n) => (n.moduleKey === "goal_setting" ? { ...n, moduleKey: undefined } : n));
  return (
    <DashboardGuard kind="district-admin">
      <AgShell
        kind="district-admin"
        roleLabel="District Admin"
        nav={nav}
        pageTitle={pageTitle}
        activeHref={activeNavHref}
        icons={DISTRICT_ADMIN_ICONS}
        sidebarFooter={<DashboardYearFooterText />}
        scope={<><DistrictAdminTopbarStatus /><DistrictScope /></>}
        topbarEnd={<Suspense fallback={null}><DistrictAdminYearSelector /></Suspense>}
      >
        {children}
      </AgShell>
    </DashboardGuard>
  );
}
