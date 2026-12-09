"use client";

// AG dashboard · Membership (owner 8 Dec: each tab shows its own figures, nothing repeated from the other tabs).
// Only membership: who joined, who left, net growth and attendance this Rotary year, per club and for the group.
// Projects live on the Projects tab, Foundation giving on Targets, club health (officers, website, sync) on My Clubs.

import { getAgDashboardMembership } from "@/services/api";
import type { AgMembershipResponse } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { useAgData } from "@/components/ag/useAgData";
import { AgHero, ClubAvatar, HeroTile } from "./agPageParts";

const pct = (v: number | null) => (v === null ? "No meetings" : `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(v)}%`);
const signed = (n: number) => (n > 0 ? `+${fmtInt(n)}` : fmtInt(n));

export default function AgMembershipPage() {
  const { selectedDistrictId } = useAuth();
  const { yearId, ready } = useAgYearId();
  const { data, error, loading } = useAgData<AgMembershipResponse>(
    ready ? `ag-membership:${yearId}:${selectedDistrictId}` : null,
    () => getAgDashboardMembership(yearId, null, selectedDistrictId),
  );

  if (loading || !ready) return <AgPageSkeleton />;
  if (error && !data) return <AgPage><AgError message="Failed to load membership." /></AgPage>;
  if (!data) return null;

  // Biggest movers first: the clubs that grew or shrank most are the ones to talk to.
  const clubs = [...data.clubs].sort((a, b) => Math.abs(b.netGrowth) - Math.abs(a.netGrowth) || a.clubName.localeCompare(b.clubName));
  const net = data.totalJoined - data.totalLeft;
  const shrinking = clubs.filter((c) => c.netGrowth < 0).length;
  const maxMove = Math.max(1, ...clubs.map((c) => Math.max(c.joined, c.left)));

  return (
    <AgPage>
      <AgHero title="Membership">
        <HeroTile label="Members now" value={fmtInt(data.totalMembers)} sub="People, each counted once" />
        <HeroTile label="Joined this year" value={fmtInt(data.totalJoined)} />
        <HeroTile label="Left this year" value={fmtInt(data.totalLeft)} />
        <HeroTile label="Net growth" value={signed(net)} sub={shrinking ? `${shrinking} club${shrinking === 1 ? "" : "s"} shrinking` : "No club shrinking"} />
        <HeroTile label="Attendance" value={pct(data.attendancePercent)} sub="All your clubs' meetings this year" />
      </AgHero>

      <AgCard>
        <AgSectionHead title="Membership by club" hint="This Rotary year, honorary members left out. Biggest change first." />
        {clubs.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">No clubs in your group for this year.</p>
        ) : (
          <AgTable label="Membership by club">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Club</th>
                <th scope="col" className={cx(agTh, "text-end")}>Members</th>
                <th scope="col" className={agTh}>Joined and left</th>
                <th scope="col" className={cx(agTh, "text-end")}>Net growth</th>
                <th scope="col" className={cx(agTh, "text-end")}>Attendance</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c, i) => (
                <tr key={c.clubId}>
                  <th scope="row" className={cx(agTd, "text-start font-normal")}>
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <ClubAvatar name={c.clubName} index={i} size={28} />
                      <span className="text-body-semibold text-text-primary">{c.clubName}</span>
                    </span>
                  </th>
                  <td className={cx(agTd, "text-end tabular-nums")}>{fmtInt(c.members)}</td>
                  <td className={cx(agTd, "min-w-[220px]")}>
                    {/* Two bars on one scale: green for joins, red for leavers. */}
                    <div className="flex flex-col gap-1.5" aria-label={`${c.clubName}: ${c.joined} joined, ${c.left} left`}>
                      <div className="grid grid-cols-[56px_1fr] items-center gap-2 text-caption-1-medium text-text-secondary">
                        <span className="tabular-nums">{c.joined ? `+${fmtInt(c.joined)}` : "0"} in</span>
                        <span className="h-2 rounded-full bg-background-tertiary-default"><span className="block h-full rounded-full bg-[#16A34A]" style={{ width: `${(c.joined / maxMove) * 100}%` }} /></span>
                      </div>
                      <div className="grid grid-cols-[56px_1fr] items-center gap-2 text-caption-1-medium text-text-secondary">
                        <span className="tabular-nums">{c.left ? `-${fmtInt(c.left)}` : "0"} out</span>
                        <span className="h-2 rounded-full bg-background-tertiary-default"><span className="block h-full rounded-full bg-[#DC2626]" style={{ width: `${(c.left / maxMove) * 100}%` }} /></span>
                      </div>
                    </div>
                  </td>
                  <td className={cx(agTd, "text-end tabular-nums font-semibold", c.netGrowth > 0 ? "text-[#166534]" : c.netGrowth < 0 ? "text-[#9F1239]" : "text-text-secondary")}>
                    {signed(c.netGrowth)}
                  </td>
                  <td className={cx(agTd, "text-end tabular-nums", c.attendancePercent === null && "text-text-tertiary")}>{pct(c.attendancePercent)}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>
    </AgPage>
  );
}
