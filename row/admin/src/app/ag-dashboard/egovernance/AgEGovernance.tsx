"use client";

// AG dashboard · E-Governance (owner 8 Dec): which monthly reports each of the AG's clubs has sent to the district,
// month by month for the Rotary year. Same grid the District Admin sees, limited to this AG's clubs
// (GET /api/ag-dashboard/egovernance).

import { getAgDashboardEGovernance } from "@/services/api";
import type { AgCmrMonth, AgEGovernanceResponse } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { fmtInt } from "@/components/dashboard/formatters";
import { useAgData } from "@/components/ag/useAgData";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { cx } from "@/utils/cx";
import { AgHero, HeroChip, HeroTile } from "../membership/agPageParts";

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];

const CELL: Record<AgCmrMonth["status"], { label: string; className: string }> = {
  submitted: { label: "Sent", className: "bg-[#DCFCE7] text-[#166534]" },
  late: { label: "Late", className: "bg-[#FFE0A0] text-[#8A5B08]" },
  pending: { label: "Draft", className: "bg-[#FFE0A0] text-[#8A5B08]" },
  not_started: { label: "None", className: "text-text-tertiary" },
};

export default function AgEGovernancePage() {
  const { selectedDistrictId } = useAuth();
  const { yearId, ready } = useAgYearId();
  const { data, error, loading } = useAgData<AgEGovernanceResponse>(
    ready ? `ag-egov:${yearId}:${selectedDistrictId}` : null,
    () => getAgDashboardEGovernance(yearId, null, selectedDistrictId),
  );

  if (loading || !ready) return <AgPageSkeleton />;
  if (error) return <AgPage><AgError message="Failed to load e-governance." /></AgPage>;
  if (!data) return null;

  const clubs = data.clubs;
  const sent = clubs.reduce((s, c) => s + c.submitted, 0);
  const drafts = clubs.reduce((s, c) => s + c.pending, 0);
  const latest = Math.max(0, ...clubs.flatMap((c) => c.months.filter((m) => m.status !== "not_started").map((m) => m.month)));

  return (
    <AgPage>
      <AgHero
        chips={<>
          {data.ag.yearLabel && <HeroChip dot="#F7A81B">RY {data.ag.yearLabel}</HeroChip>}
          {data.ag.districtNumber && <HeroChip>District {data.ag.districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(clubs.length)} club{clubs.length === 1 ? "" : "s"}</HeroChip>
        </>}
        title="E-Governance"
        lead="Club monthly reports your clubs have sent to the district this Rotary year."
      >
        <HeroTile label="Reports sent" value={fmtInt(sent)} />
        <HeroTile label="Saved, not sent" value={fmtInt(drafts)} />
        <HeroTile label="Latest month reported" value={latest ? MONTHS[latest - 1] : "None yet"} />
      </AgHero>

      <AgCard>
        <AgSectionHead title="Monthly reports by club" hint="Sent: sent to the district. Draft: saved by the club, not sent yet. None: not started." />
        {clubs.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">No clubs in your group for this year.</p>
        ) : (
          <AgTable label="Monthly reports by club">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Club</th>
                {MONTHS.map((m) => <th key={m} scope="col" className={cx(agTh, "text-center")}>{m}</th>)}
                <th scope="col" className={cx(agTh, "text-end")}>Sent</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.clubId}>
                  <th scope="row" className={cx(agTd, "text-start font-medium")}>
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <AgClubMark name={c.clubName} size={28} />
                      {c.clubName}
                    </span>
                  </th>
                  {c.months.map((m) => {
                    const cell = CELL[m.status] ?? CELL.not_started;
                    return (
                      <td key={m.month} className={cx(agTd, "px-1.5 text-center")}>
                        <span
                          title={m.submittedDate ? `Sent ${m.submittedDate}` : undefined}
                          className={cx("inline-block min-w-[3rem] rounded-md px-1.5 py-1 text-caption-1-medium", cell.className)}
                        >
                          {cell.label}
                        </span>
                      </td>
                    );
                  })}
                  <td className={cx(agTd, "text-end tabular-nums")}>{c.submitted} of 12</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>
    </AgPage>
  );
}
