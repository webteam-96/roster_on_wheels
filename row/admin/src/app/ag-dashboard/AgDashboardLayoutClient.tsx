"use client";

import { ReactNode, Suspense } from "react";
import { usePathname } from "next/navigation";
import DashboardGuard from "@/components/dashboard/DashboardGuard";
import AgYearSelector from "@/components/dashboard/AgYearSelector";
import AgShell from "@/components/ag/AgShell";
import AgPrefetch from "@/components/ag/AgPrefetch";
import { AG_NAV, AG_PAGE_TITLES } from "./nav";

export default function AgDashboardLayoutClient({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/ag-dashboard";
  const isClubDetail = /^\/ag-dashboard\/clubs\/[^/]+/.test(pathname);
  const title = isClubDetail ? "My Clubs" : AG_PAGE_TITLES[pathname] ?? "AG Dashboard";

  return (
    <DashboardGuard kind="ag">
      <AgShell
        nav={AG_NAV}
        topNav
        pageTitle={title}
        pageTitleHref={isClubDetail ? "/ag-dashboard/clubs" : undefined}
        crumb={isClubDetail ? "Club detail" : undefined}
        topbarEnd={
          // Suspense: the selector reads useSearchParams().
          <Suspense fallback={null}>
            <AgYearSelector />
          </Suspense>
        }
      >
        {/* Suspense: reads useSearchParams() for the year */}
        <Suspense fallback={null}><AgPrefetch /></Suspense>
        {children}
      </AgShell>
    </DashboardGuard>
  );
}
