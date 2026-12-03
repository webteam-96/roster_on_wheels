"use client";

// Club Admin Dashboard › Report builder: the AG report builder of the district page, club scope.
import DistrictReportBuilder from "@/app/district-admin-dashboard/custom-reports/DistrictReportBuilder";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubCustomReportsPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <DistrictReportBuilder key={clubId} scope="club" scopeId={clubId} />;
}
