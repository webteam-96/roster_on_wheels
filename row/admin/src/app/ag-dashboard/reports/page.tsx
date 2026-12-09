"use client";

/**
 * AG Dashboard · Reports
 * --------------------------------------------------------------------------
 * A replica of the District Admin report, scoped to this AG.
 *
 * Reuses DistrictReportContent rather than forking it, so the two never drift.
 * The scoping is done with two props:
 *   agMemberId  → every request carries it; the backend narrows the whole report
 *                 (and the club dropdown) to the AG's clubs for that year.
 *   initialYearId → the AG's global topbar year, so only that year downloads.
 *
 * District Admin / Club Admin pass neither, so their reports are unchanged.
 */

import { Suspense } from "react";
import DistrictReportContent from "@/components/dashboard/DistrictReportContent";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { AgCard, AgError, AgPage, AgPageSkeleton } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import styles from "./agReports.module.css";

function AgReportsInner() {
  const { user, selectedDistrictId } = useAuth();
  const { yearId, ready } = useAgYearId();
  const agMemberId = user?.memberId ?? 0;

  if (!selectedDistrictId || selectedDistrictId <= 0) {
    return (
      <AgCard className="flex items-center gap-3">
        <Chip variant="bold" color="orange">No district</Chip>
        <p role="status" className="m-0 text-body-medium text-text-primary">No district selected for your AG assignment yet.</p>
      </AgCard>
    );
  }
  if (!agMemberId) {
    return (
      <AgError message="Could not identify your member record." />
    );
  }

  // The report picks its year once (topbar year, else the district's current year): wait until it is settled.
  if (!ready) return <AgPageSkeleton />;

  return (
    // The shared report rows are restyled to the AG design by agReports.module.css (scoped to this wrapper).
    <div className={styles.root}>
      <DistrictReportContent
        districtId={selectedDistrictId}
        initialYearId={yearId ?? undefined}
        agMemberId={agMemberId}
        // Names the downloads after the AG rather than the district — the files hold
        // their clubs only, so "District_5656_..." would misdescribe them.
        agName={user?.name ?? undefined}
      />
    </div>
  );
}

export default function AgReportsPage() {
  // DistrictReportContent reads useSearchParams() internally.
  return (
    <AgPage>
      {/* No navy header: the Reports tab names the page (owner 8 Dec). */}
      <h1 className="sr-only">Reports</h1>
      <Suspense fallback={<AgPageSkeleton />}>
        <AgReportsInner />
      </Suspense>
    </AgPage>
  );
}
