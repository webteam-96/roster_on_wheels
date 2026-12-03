"use client";

import { useSearchParams } from "next/navigation";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import FoundationGoalsCard from "@/components/dashboard/FoundationGoalsCard";
import ClubFoundationAchievedCard from "@/components/dashboard/ClubFoundationAchievedCard";
import { TrfV2View } from "@/app/clubs/[id]/trf/v2/view";
import { AgError, AgPageSkeleton } from "@/components/ag/AgUi";

// User 2026-10-08: the page shows only the Goal Setting Foundation Achieved figures (as on the last
// import). The goals editor and Contribution Records are HIDDEN, not removed - flip this to true to
// bring them back if a client asks.
const SHOW_LEGACY_FOUNDATION_SECTIONS = false;

export default function ClubAdminFoundationPage() {
  const { foundation, overview, status } = useClubAdminCache();
  const searchParams = useSearchParams();
  const globalYearId = searchParams?.get("yearId") ? Number(searchParams.get("yearId")) : null;

  if (status === "loading" && !foundation) {
    return <AgPageSkeleton />;
  }
  if (status === "error" && !foundation) {
    return <AgError message="Failed to load foundation." />;
  }
  if (!foundation) return null;
  const clubId = foundation.club.clubId ?? overview?.club.clubId ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Foundation Achieved — same figures as Club Goal Setting (TRF), as on the last import. */}
      {clubId != null && <ClubFoundationAchievedCard clubId={clubId} yearId={globalYearId} />}

      {SHOW_LEGACY_FOUNDATION_SECTIONS && (
        <>
          {/* Set Foundation Collection Goals (live editor, USD). */}
          <FoundationGoalsCard />

          {/* TRF contributions — list / add / edit / delete, embedded (same as /clubs/[id]/trf/v2).
              Add/Edit reuse the shared v2 form; returnTo routes back here after save. */}
          {clubId != null && <TrfV2View clubId={clubId} embedded yearId={globalYearId} />}
        </>
      )}
    </div>
  );
}
