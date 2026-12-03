"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { prefetchAgData } from "@/components/ag/useAgData";
import { prefetchOfficerProgressions } from "@/components/OfficerProgressionPanel";
import { useAuth } from "@/contexts/AuthContext";
import { getClubAdminDashboardBod, getClubAdminDashboardDirectory } from "@/services/api";
import { cx } from "@/utils/cx";

interface DashboardTab {
  href: string;
  label: string;
}

const DASHBOARD_TABS: DashboardTab[] = [
  { href: "/club-admin-dashboard/dashboard/overview",            label: "Overview" },
  { href: "/club-admin-dashboard/dashboard/directory",           label: "Directory" },
  { href: "/club-admin-dashboard/dashboard/board-of-directors",  label: "Board of Directors" },
  { href: "/club-admin-dashboard/dashboard/past-presidents",     label: "Past Presidents" },
  { href: "/club-admin-dashboard/dashboard/anniversaries",       label: "Anniversaries" },
  { href: "/club-admin-dashboard/dashboard/profile-updates",     label: "Profile Updates" },
  { href: "/club-admin-dashboard/dashboard/rollover",            label: "Year-end Rollover" },
  // Rotary Network moved into the E-Governance tab strip (after District Awards).
];

// BoardUI pill tabs (gray style of components/base/tabs/pill-tab). Links, not PillTab buttons: these tabs are routes.
// useSearchParams needs a Suspense boundary for the build; the fallback is the same bar without the query.
export default function DashboardTabs() {
  return (
    <Suspense fallback={<TabBar query="" />}>
      <TabBarWithYear />
    </Suspense>
  );
}

function TabBarWithYear() {
  const query = useSearchParams()?.toString() ?? "";
  return <TabBar query={query} />;
}

function TabBar({ query }: { query: string }) {
  const pathname = usePathname() || "";
  const { selectedClubId } = useAuth();
  const yearId = parseInt(new URLSearchParams(query).get("yearId") ?? "", 10) || null;
  // Load the Directory and Board tabs in the background so their first open shows data, not a skeleton
  // (owner 3 Dec). Keys and calls must match the pages' useAgData.
  useEffect(() => {
    prefetchAgData(`club-directory:${selectedClubId}`, () => getClubAdminDashboardDirectory(null, selectedClubId));
    prefetchAgData(`club-bod:${selectedClubId}:${yearId}`, () => getClubAdminDashboardBod(yearId, selectedClubId));
    if (selectedClubId) prefetchOfficerProgressions("club", selectedClubId);
  }, [selectedClubId, yearId]);

  return (
    <nav aria-label="Dashboard sections" className="mb-5 overflow-x-auto">
      <div className="inline-flex items-center gap-1 rounded-2lg border border-border-button-default bg-background-primary-default p-1">
        {DASHBOARD_TABS.map((tab) => {
          const isActive = pathname === tab.href || pathname.startsWith(tab.href + "/");
          return (
            <Link
              key={tab.href}
              // Tabs keep the query (the chosen ?yearId), so a tab opens on the same year instead of loading twice.
              href={query ? `${tab.href}?${query}` : tab.href}
              className={cx(
                "flex shrink-0 items-center rounded-2lg px-3 py-[5px] text-body-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                isActive ? "bg-background-tertiary-default text-text-primary" : "text-text-secondary hover:bg-background-primary-hover",
              )}
              aria-current={isActive ? "page" : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
