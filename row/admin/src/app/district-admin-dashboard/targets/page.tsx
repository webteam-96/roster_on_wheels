"use client";

// District Admin · Targets: live target against actual per club and for the district (feature target_dashboard),
// plus target proposals to clubs. AG design fork of the shared TargetDashboard + DistrictTargetProposals.

import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import DistrictTargets from "./DistrictTargets";

export default function DistrictTargetsPage() {
  const { selectedDistrictId } = useAuth();
  const yearId = Number(useSearchParams()?.get("yearId")) || null;
  return <DistrictTargets districtId={selectedDistrictId} yearId={yearId} clubPageHref={(id) => `/district-admin-dashboard/clubs/${id}`} />;
}
