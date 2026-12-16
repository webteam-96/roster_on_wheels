"use client";

import { ReactNode, Suspense, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import DashboardGuard from "@/components/dashboard/DashboardGuard";
import AgShell from "@/components/ag/AgShell";
import { DISTRICT_ADMIN_ICONS } from "./navIcons";
import DashboardYearFooterText from "@/components/dashboard/DashboardYearFooterText";
import DistrictAdminYearSelector from "@/components/dashboard/DistrictAdminYearSelector";
import DistrictAdminTopbarStatus from "@/components/dashboard/DistrictAdminTopbarStatus";
import PlanningBanner from "@/components/planning/PlanningBanner";
import SubscriptionLock, { useSubscriptionLevel } from "@/components/subscriptions/SubscriptionLock";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { DistrictAdminDashboardCacheProvider } from "@/contexts/DistrictAdminDashboardCacheContext";
import { DISTRICT_ADMIN_NAV, districtPageTitle } from "./nav";
import { applyMenuSwitches, useMenuSwitches } from "@/lib/menuSwitches";
import { useEventsMenuVisible } from "@/components/events/useEventsMenu";
import { keepNavItem } from "@/lib/events/menu";

// District Dues: the dues is picked from its own dropdown and each dues has a fixed year, so the year
// selector would change nothing there (user 2026-11-10, same as the Club Dues member list).
// Pages with their own Rotary-year picker hide the global one, so the page never shows two year controls that disagree.
const HIDE_YEAR_SELECTOR_PATHS = new Set(["/district-admin-dashboard/club-dues", "/district-admin-dashboard/goal-setting-rotary"]);

export default function DistrictAdminDashboardLayoutClient({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/district-admin-dashboard";
  const { user, selectedDistrictId, isSuperAdmin } = useAuth();
  const inEvents = pathname.startsWith("/events/"); // one event, its groups: no Rotary year there
  const title = inEvents ? "Events" : districtPageTitle(pathname);

  // Wallet holds one balance, spent NOW — so it belongs to the current year's
  // admin, not to someone who only administers a past year.
  // The dashboard's global year picker writes ?yearId=; fall back to the current
  // year when it is absent (first load).
  const searchParams = useSearchParams();
  const { currentYearId } = useRotaryYears();
  const selectedYearId = searchParams?.get("yearId")
    ? Number(searchParams.get("yearId")) : currentYearId;
  const isAdminForSelectedYear = canEditYear(
    districtYearRights(user?.scopedRoles, selectedDistrictId ?? 0), selectedYearId, isSuperAdmin);
  const eventsVisible = useEventsMenuVisible();
  const menuSwitches = useMenuSwitches();
  const nav = useMemo(
    () => applyMenuSwitches("district", DISTRICT_ADMIN_NAV, menuSwitches).filter((n) => (!n.adminYearOnly || isAdminForSelectedYear) && keepNavItem(n.to, eventsVisible)),
    [isAdminForSelectedYear, eventsVisible, menuSwitches]
  );
  // KIS/ROW/SUB/01 section 4.5 step 4: district modules lock when the District subscription stops working.
  const subscription = useSubscriptionLevel("district", selectedDistrictId);

  return (
    <DashboardGuard kind="district-admin">
      {/* Suspense required because the cache provider + year selector both
          call useSearchParams() internally. */}
      <Suspense fallback={null}>
        <DistrictAdminDashboardCacheProvider>
          {/* Same shell as the AG and club dashboards (owner 3 Dec): logo, search and account in the header, navy sidebar. */}
          <AgShell
            kind="district-admin"
            roleLabel="District Admin"
            nav={nav}
            pageTitle={title}
            icons={DISTRICT_ADMIN_ICONS}
            sidebarFooter={<DashboardYearFooterText />}
            scope={<DistrictAdminTopbarStatus />}
            topbarEnd={inEvents || HIDE_YEAR_SELECTOR_PATHS.has(pathname) ? undefined : <DistrictAdminYearSelector />}
          >
            <PlanningBanner districtId={selectedDistrictId} />
            <SubscriptionLock kind="district" level={subscription.level} loading={subscription.loading}>{children}</SubscriptionLock>
          </AgShell>
        </DistrictAdminDashboardCacheProvider>
      </Suspense>
    </DashboardGuard>
  );
}
