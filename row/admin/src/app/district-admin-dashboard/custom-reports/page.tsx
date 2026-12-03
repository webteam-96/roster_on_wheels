"use client";

// District Admin Dashboard › Report builder: AG fork in DistrictReportBuilder.tsx; covers every club of the district.
import DistrictReportBuilder from "./DistrictReportBuilder";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictCustomReportsPage() {
  const { selectedDistrictId: districtId } = useAuth();
  if (!districtId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a district first.</p>;
  return <DistrictReportBuilder key={districtId} scopeId={districtId} />;
}
