"use client";

/**
 * District Awards (V2) — standalone admin page.
 *
 * Thin wrapper: ProtectedRoute + back nav + SectionHeader, with the actual
 * 5-tab management module rendered by <DistrictAwardsModule />. The module
 * is also embedded inside /district-admin-dashboard/egovernance so the two
 * stay in lock-step.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
// AG fork of the shared module (same state, API calls and permissions); the shared one stays for other callers.
import DistrictAwardsModule from "@/app/district-admin-dashboard/_goal-forms/DistrictAwardsModule";
import { getDistrict } from "@/services/api";
import { AgPage } from "@/components/ag/AgUi";
import { PageHead, ListSkeleton } from "@/app/districts/agAdminParts";

export default function DistrictCitationV2Page() {
  const params = useParams();
  const districtId = Number(params.id);
  const [districtName, setDistrictName] = useState("");
  const [districtNumber, setDistrictNumber] = useState("");
  const [headerLoading, setHeaderLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const d = await getDistrict(districtId);
        setDistrictName(`District ${d.districtNumber}`);
        setDistrictNumber(d.districtNumber || "");
      } catch {}
      finally { setHeaderLoading(false); }
    })();
  }, [districtId]);

  if (headerLoading) {
    return <ProtectedRoute><AgPage><ListSkeleton /></AgPage></ProtectedRoute>;
  }

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/dashboard`}
          title={districtName ? `${districtName} awards` : "District awards"}
          lead={`Award criteria, auto and manual questions, and the club points leaderboard${districtNumber ? ` for District ${districtNumber}` : ""}.`}
        />
        <DistrictAwardsModule districtId={districtId} />
      </AgPage>
    </ProtectedRoute>
  );
}
