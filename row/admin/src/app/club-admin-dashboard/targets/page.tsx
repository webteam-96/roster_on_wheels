"use client";

// Club Admin · Targets: the club's live target against actual for the Rotary year (feature target_dashboard).

import { useAuth } from "@/contexts/AuthContext";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import ClubTargets from "@/components/targets/ClubTargets";
import { ClubTargetProposals } from "@/components/targets/TargetProposals";

export default function ClubTargetsPage() {
  const { selectedClubId } = useAuth();
  const { yearId } = useClubAdminCache();
  return (
    <div className="flex flex-col gap-6">
      <div className="min-w-0">
        <h1 className="m-0 text-title-1-medium text-text-primary">Targets</h1>
        <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">
          The club&apos;s targets for this Rotary year against what it has reached so far, and the targets the district proposed.
        </p>
      </div>
      <ClubTargets clubId={selectedClubId} yearId={yearId} />
      <ClubTargetProposals clubId={selectedClubId} yearId={yearId} />
    </div>
  );
}
