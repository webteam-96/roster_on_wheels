"use client";

/**
 * District Report (standalone page). All the content — Summary cards,
 * per-section Excel exports, Photos hyperlink column on service-module
 * tables — lives inside <DistrictReportContent />. The same component is
 * also embedded in /district-admin-dashboard/egovernance Reports sub-tab.
 *
 * Only the wrapping ProtectedRoute, header strip (back arrow + title), and
 * URL ?yearId= forwarding stay here.
 */

import { useParams, useSearchParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictReportContent from "@/components/dashboard/DistrictReportContent";
import { AgPage } from "@/components/ag/AgUi";
import { PageHead } from "@/app/districts/agAdminParts";

export default function DistrictReportPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const districtId = Number(params.id);
  const urlYearIdRaw = searchParams.get("yearId");
  const urlYearId = urlYearIdRaw ? Number(urlYearIdRaw) : undefined;

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/dashboard`}
          title="District report"
          lead="Every district export in one place: members, clubs, service, money and goals, each as an Excel or Word download."
        />

        <DistrictReportContent districtId={districtId} initialYearId={urlYearId} />
      </AgPage>
    </ProtectedRoute>
  );
}
