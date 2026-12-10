"use client";

/**
 * ClubAdminShell: chrome for the club /v2 pages (add, edit, view) whose URLs are not under /club-admin-dashboard.
 * Since 3 Dec it is the same AG shell as the club admin dashboard (owner: one design for every login); it only adds
 * what a /v2 page needs: an explicit menu item to highlight and the page title above the content.
 * The old light-sidebar version is in git history (before 3 Dec).
 *
 * Usage:
 *   <ClubAdminShell pageTitle="Add Board Member" pageSubtitle="Create a new BOD entry" activeNavHref="/club-admin-dashboard/dashboard">
 *     {bodyJsx}
 *   </ClubAdminShell>
 */
import { ReactNode, Suspense } from "react";
import AgShell from "@/components/ag/AgShell";
import DashboardGuard from "@/components/dashboard/DashboardGuard";
import DashboardYearSelector from "@/components/dashboard/DashboardYearSelector";
import DashboardYearFooterText from "@/components/dashboard/DashboardYearFooterText";
import ClubScope from "@/components/dashboard/ClubScope";
import { CLUB_ADMIN_NAV } from "@/app/club-admin-dashboard/nav";
import { applyMenuSwitches, useMenuSwitches } from "@/lib/menuSwitches";
import { CLUB_ADMIN_ICONS } from "@/app/club-admin-dashboard/navIcons";
import { useEventsMenuVisible } from "@/components/events/useEventsMenu";
import { keepNavItem } from "@/lib/events/menu";

export interface ClubAdminShellProps {
  /** Page title above the content (V2 pages know their own title). */
  pageTitle: string;
  /** Kept for callers; the pages draw their own title and line (94 of 105 /v2 pages), so the shell shows neither. */
  pageSubtitle?: string;
  /** Menu item to highlight (exact match); omit to use the URL. */
  activeNavHref?: string;
  /** Hide the global year selector - for pages that show ONE record whose year is fixed (e.g. one
   *  dues' member list): a year picked there would change nothing (user 2026-11-10). */
  hideYearSelector?: boolean;
  children: ReactNode;
}

export default function ClubAdminShell({ pageTitle, activeNavHref, hideYearSelector, children }: ClubAdminShellProps) {
  const eventsVisible = useEventsMenuVisible();
  // Goal Setting is always visible to club admins (no coming-soon gate), so its module key is not passed on.
  const menuSwitches = useMenuSwitches();
  const nav = applyMenuSwitches("club", CLUB_ADMIN_NAV, menuSwitches)
    .filter((n) => keepNavItem(n.to, eventsVisible))
    .map((n) => (n.moduleKey === "goal_setting" ? { ...n, moduleKey: undefined } : n));
  return (
    <DashboardGuard kind="club-admin">
      <AgShell
        kind="club-admin"
        roleLabel="Club Admin"
        nav={nav}
        pageTitle={pageTitle}
        activeHref={activeNavHref}
        icons={CLUB_ADMIN_ICONS}
        sidebarFooter={<DashboardYearFooterText />}
        scope={<ClubScope />}
        topbarEnd={hideYearSelector ? undefined : <Suspense fallback={null}><DashboardYearSelector /></Suspense>}
      >
        {children}
      </AgShell>
    </DashboardGuard>
  );
}
