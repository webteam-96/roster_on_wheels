"use client";

import { ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import DashboardGuard from "@/components/dashboard/DashboardGuard";
import AgShell from "@/components/ag/AgShell";
import ClubScope from "@/components/dashboard/ClubScope";
import { CLUB_ADMIN_ICONS } from "./navIcons";
import DashboardYearSelector from "@/components/dashboard/DashboardYearSelector";
import DashboardYearFooterText from "@/components/dashboard/DashboardYearFooterText";
import ClubAdminTopbarStatus from "@/components/dashboard/ClubAdminTopbarStatus";
import PlanningBanner from "@/components/planning/PlanningBanner";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { ClubAdminDashboardCacheProvider, useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { getClubDuesOfficerClubs } from "@/services/api";
import { CLUB_ADMIN_NAV, CLUB_ADMIN_PAGE_TITLES } from "./nav";
import { applyMenuSwitches, useMenuSwitches } from "@/lib/menuSwitches";
import { useEventsMenuVisible } from "@/components/events/useEventsMenu";
import { keepNavItem } from "@/lib/events/menu";
import SubscriptionLock, { isLockedPath, useSubscriptionLevel } from "@/components/subscriptions/SubscriptionLock";

// Pages that list every rotary year at once — the global year selector has nothing
// to act on there, so we hide it rather than leave a control that appears dead.
// Matched exactly, never by prefix: sibling routes must opt in on their own.
// District Dues: each dues has its own fixed year and the page lists them all, so a year picked here
// would change nothing (user 2026-11-10, same as the Club Dues member list).
// Pages with their own Rotary-year picker hide the global one, so the page never shows two year controls that disagree.
const HIDE_YEAR_SELECTOR_PATHS = new Set(["/club-admin-dashboard/past-presidents", "/club-admin-dashboard/club-dues",
  "/club-admin-dashboard/ri-data", "/club-admin-dashboard/grants",
  "/club-admin-dashboard/committees", "/club-admin-dashboard/youth-programs"]);

export default function ClubAdminDashboardLayoutClient({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/club-admin-dashboard";
  const { selectedClubId } = useAuth();
  const inEvents = pathname.startsWith("/events/"); // one event, its groups: no Rotary year there
  const title = inEvents ? "Events" : CLUB_ADMIN_PAGE_TITLES[pathname] ?? "Club Dashboard";
  const showYearSelector = !inEvents && !HIDE_YEAR_SELECTOR_PATHS.has(pathname);

  // Officer-only nav items (District Dues) are shown only when the signed-in member is a
  // President / Secretary / Treasurer of THE CLUB OPEN ON THIS DASHBOARD and that club's
  // district has an active dues campaign (user 2026-10-08: it used to follow the person, so an
  // officer of club A saw District Dues while viewing club B). Hidden until confirmed so
  // non-officers never see it flash in. Server re-enforces access on every officer endpoint.
  const [officerClubIds, setOfficerClubIds] = useState<number[]>([]);
  useEffect(() => {
    let alive = true;
    getClubDuesOfficerClubs()
      .then((rows) => { if (alive) setOfficerClubIds(Array.isArray(rows) ? rows.map((r) => r.clubId) : []); })
      .catch(() => { if (alive) setOfficerClubIds([]); });
    return () => { alive = false; };
  }, []);

  return (
    <DashboardGuard kind="club-admin">
      {/* Suspense required because the cache provider + year selector both
          call useSearchParams() internally. */}
      <Suspense fallback={null}>
        <ClubAdminDashboardCacheProvider>
          <ClubAdminShell
            title={title}
            showYearSelector={showYearSelector}
            officerClubIds={officerClubIds}
            selectedClubId={selectedClubId}
          >
            {children}
          </ClubAdminShell>
        </ClubAdminDashboardCacheProvider>
      </Suspense>
    </DashboardGuard>
  );
}

// Inside the cache provider so the open club (overview) is known when no club is picked yet.
function ClubAdminShell({ title, showYearSelector, officerClubIds, selectedClubId, children }: {
  title: string; showYearSelector: boolean;
  officerClubIds: number[]; selectedClubId: number | null; children: ReactNode;
}) {
  const { overview } = useClubAdminCache();
  const openClubId = selectedClubId ?? overview?.club?.clubId ?? null;
  const isOfficer = openClubId != null && officerClubIds.includes(openClubId);
  // Wallet holds one balance and is spent NOW, so it belongs to whoever
  // administers the current Rotary year — not to a past-year admin who happens
  // to still have a login. Hidden from the sidebar AND unreachable by URL below.
  // The dashboard's global year picker writes ?yearId=; fall back to the current
  // year when it is absent (first load).
  const { user, isSuperAdmin } = useAuth();
  const searchParams = useSearchParams();
  const { currentYearId } = useRotaryYears();
  const selectedYearId = searchParams?.get("yearId")
    ? Number(searchParams.get("yearId")) : currentYearId;
  const isAdminForSelectedYear = canEditYear(
    clubYearRights(user?.scopedRoles, openClubId ?? 0), selectedYearId, isSuperAdmin);
  // KIS/ROW/SUB/01: under the District subscription alone, club features stay in the sidebar marked as locked.
  const subscription = useSubscriptionLevel("club", openClubId);
  const eventsVisible = useEventsMenuVisible();
  const menuSwitches = useMenuSwitches();
  const nav = useMemo(
    () => applyMenuSwitches("club", isOfficer ? CLUB_ADMIN_NAV : CLUB_ADMIN_NAV.filter((n) => !n.officerOnly), menuSwitches)
      .filter((n) => (!n.adminYearOnly || isAdminForSelectedYear) && keepNavItem(n.to, eventsVisible))
      .map((n) => (isLockedPath("club", subscription.level, n.to) ? { ...n, label: `${n.label} (locked)` } : n)),
    [isOfficer, isAdminForSelectedYear, subscription.level, eventsVisible, menuSwitches]
  );
  return (
    // Same shell as the AG dashboard (owner 2 Dec): logo, search and account in the header, navy sidebar.
    <AgShell
      kind="club-admin"
      roleLabel="Club Admin"
      nav={nav}
      pageTitle={title}
      icons={CLUB_ADMIN_ICONS}
      sidebarFooter={<DashboardYearFooterText />}
      scope={<ClubScope />}
      topbarEnd={
        <>
          <ClubAdminTopbarStatus />
          {showYearSelector && <DashboardYearSelector />}
        </>
      }
    >
      <PlanningBanner clubId={openClubId} />
      <SubscriptionLock kind="club" level={subscription.level} loading={subscription.loading}>{children}</SubscriptionLock>
    </AgShell>
  );
}
