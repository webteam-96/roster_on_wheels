"use client";

// AG dashboard · Targets: live target against actual for this Assistant Governor's clubs (feature target_dashboard).
// The API limits the district view to the clubs assigned to the AG for the selected Rotary year.

import { useSelectedDistrict } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import AgTargets from "./AgTargets";

export default function AgTargetsPage() {
  const district = useSelectedDistrict();
  const { yearId, ready } = useAgYearId();
  return (
    <AgTargets districtId={district?.id ?? null} districtNumber={district?.number} yearId={yearId} ready={ready}
      clubPageHref={(id) => `/ag-dashboard/clubs/${id}`} />
  );
}
