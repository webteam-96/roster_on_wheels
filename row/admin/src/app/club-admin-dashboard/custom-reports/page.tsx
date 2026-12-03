"use client";

// Club Admin Dashboard › Report builder (components/custom-reports/ReportBuilder.tsx).
import ReportBuilder from "@/components/custom-reports/ReportBuilder";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubCustomReportsPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a club first.</p>;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="m-0 text-title-2-semibold text-text-primary">Report builder</h2>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">Build a report on the club&apos;s members, attendance, dues, projects or contacts, then export it or email it to the officers every month.</p>
      </div>
      <ReportBuilder key={clubId} scope="club" scopeId={clubId} />
    </div>
  );
}
