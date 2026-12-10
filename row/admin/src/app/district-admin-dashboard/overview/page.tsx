"use client";

/**
 * District Admin Dashboard: Overview, AG design (owner 3 Dec). Navy lead card with district chips and figure tiles,
 * membership donut, TRF share bar, clubs side by side (heatmap), ranked leaderboard, service avenues and district
 * awards. Same data as before: DistrictAdminDashboardCacheContext (GET /api/district-admin-dashboard/overview) plus
 * the District Awards activation flag (getDistrictAwardsConfig).
 */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getDistrictAwardsConfig } from "@/services/api";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt, fmtUsd, fmtUsdShort } from "@/components/dashboard/formatters";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut, AgShareBar } from "@/components/ag/AgCharts";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgHero, HeroChip, HeroTile, clubColor } from "@/app/ag-dashboard/membership/agPageParts";

/* Wave 13A4 additive fields, read through a local view-model so this file compiles even when shared types lag. */
interface AvenueRow { avenueKey?: string; avenueName?: string; name?: string; completed?: number; current?: number }
interface CitationCategoryRow {
  categoryId?: number; categoryName?: string; category?: string; pointsEarned?: number; points?: number; maxPoints?: number;
  completeClubs?: number; partialClubs?: number; incompleteClubs?: number;
}
interface ClubRow { clubId?: number; clubName?: string; members?: number; meetings?: number; projects?: number; trfInr?: number }
interface LeaderboardRow { clubId?: number; clubName?: string; score?: number; percentile?: number }
interface OverviewVM {
  district?: { districtNumber?: string; yearLabel?: string; totalClubs?: number };
  totalClubs?: number; activeClubs?: number; totalMembers?: number; newMembersThisYear?: number; terminatedThisYear?: number;
  trfTotalInr?: number; districtCitationScore?: number; qualifiedCitationClubs?: number;
  maleMembers?: number; femaleMembers?: number; honoraryMembers?: number; inactiveMembers?: number;
  phfMembers?: number; majorDonors?: number;
  fundTypeBreakdown?: { fundName?: string; amountInr?: number }[];
  trfGoal?: { percentAchieved?: number; raisedInr?: number; totalTargetInr?: number | null };
  serviceProjects?: { totalProjects?: number; clubServicesCount?: number; avenues?: AvenueRow[] };
  citation?: { totalPoints?: number; qualifiedClubs?: number; categories?: CitationCategoryRow[] };
  top20ClubsByMembers?: ClubRow[];
  clubLeaderboard?: LeaderboardRow[];
}

const LB_TOP = 3; // owner 7 Dec: top 3 clubs on a podium, no search or pages

export default function DistrictAdminOverviewPage() {
  const { overview, status } = useDistrictAdminCache();
  const data = (overview as unknown as OverviewVM) ?? null;


  // District Awards activation flag (per district + year). Disabled / not created = "not activated" card.
  const { selectedDistrictId } = useAuth();
  const searchParams = useSearchParams();
  const awardsYearId = searchParams?.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const [awardsEnabled, setAwardsEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!selectedDistrictId || !awardsYearId) { setAwardsEnabled(null); return; }
    getDistrictAwardsConfig(selectedDistrictId, awardsYearId)
      .then((c) => { if (!cancelled) setAwardsEnabled(c.isEnabled); })
      .catch(() => { if (!cancelled) setAwardsEnabled(false); });
    return () => { cancelled = true; };
  }, [selectedDistrictId, awardsYearId]);

  if (status === "loading" && !data) return <AgPageSkeleton />;
  if (status === "error" && !data) return <AgError message="Failed to load overview." />;
  if (!data) return null;

  const lbPageRows = [...(data.clubLeaderboard ?? [])].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, LB_TOP);
  // Clubs with no District Citation points yet, so admins can chase them.

  const totalClubs = data.totalClubs ?? data.district?.totalClubs ?? 0;
  const activeClubs = data.activeClubs ?? totalClubs;
  const totalMembers = data.totalMembers ?? 0;
  const trfRaised = data.trfGoal?.raisedInr ?? data.trfTotalInr ?? 0;
  const trfTarget = data.trfGoal?.totalTargetInr ?? null;
  const trfPct = data.trfGoal?.percentAchieved ?? 0;
  const qualifiedClubs = data.citation?.qualifiedClubs ?? data.qualifiedCitationClubs ?? 0;
  const male = data.maleMembers ?? 0;
  const female = data.femaleMembers ?? 0;
  const honorary = data.honoraryMembers ?? 0;
  const inactive = data.inactiveMembers ?? 0;
  const genderUnknown = Math.max(0, totalMembers - male - female);
  const newThisYear = data.newMembersThisYear ?? 0;
  const terminated = data.terminatedThisYear ?? 0;
  const yearLabel = data.district?.yearLabel ?? "";
  const districtNumber = data.district?.districtNumber;

  // Every active fund, zero ones included, so admins see which funds are unused this year.
  const fundRows = data.fundTypeBreakdown ?? [];
  const fundTotal = fundRows.reduce((s, r) => s + (r.amountInr ?? 0), 0);
  const avenues = data.serviceProjects?.avenues ?? [];
  const totalProjects = data.serviceProjects?.totalProjects ?? 0;
  const clubServicesCount = data.serviceProjects?.clubServicesCount ?? 0;
  const avenueBars = [
    // Club Services (club meetings) shown, but excluded from Total projects.
    ...(clubServicesCount > 0 ? [{ name: "Club Services", count: clubServicesCount }] : []),
    ...avenues.map((a) => ({ name: a.avenueName ?? a.name ?? a.avenueKey ?? "–", count: a.completed ?? a.current ?? 0 })),
  ];
  const categories = [...(data.citation?.categories ?? [])].sort(
    (a, b) => (b.pointsEarned ?? b.points ?? 0) - (a.pointsEarned ?? a.points ?? 0),
  );
  const awardsOff = awardsEnabled === false || categories.length === 0;


  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {yearLabel || "–"}</HeroChip>
          {districtNumber && <HeroChip>District {districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(activeClubs)} of {fmtInt(totalClubs)} clubs active</HeroChip>
          <HeroChip dot={awardsOff ? AG.gold : "#4ADE80"}>District Awards {awardsOff ? "not activated" : "active"}</HeroChip>
        </>}
        title=""
        lead={<>Membership, The Rotary Foundation, service projects and district awards across every club{yearLabel ? ` for RY ${yearLabel}` : ""}.</>}
      >
        <HeroTile label="Clubs" value={fmtInt(totalClubs)} sub={`${fmtInt(qualifiedClubs)} qualified for district citation`} />
        <HeroTile label="Members" value={fmtInt(totalMembers)} sub={`+${fmtInt(newThisYear)} joined · ${fmtInt(terminated)} left this RY`} />
        <HeroTile
          label="TRF Contribution"
          value={fmtUsdShort(fundTotal || trfRaised)}
          sub={trfTarget ? (
            <span className="flex flex-col gap-2">
              <span>{Math.round(trfPct)}% of {fmtUsdShort(trfTarget)} goal</span>
              <AgProgress dark value={trfPct} label="TRF raised against district goal" />
            </span>
          ) : "All funds · no district goal set"}
        />
        <HeroTile label="Total Projects" value={fmtInt(totalProjects)} sub={`5 avenues · plus ${fmtInt(clubServicesCount)} club services`} />
      </AgHero>


      {/* Bento grid, same as the club overview (owner 10 Dec): one 12-column grid, cards sized by weight.
          xl: Membership 8 + TRF 4 / Top Clubs 4 + Total Projects 8. */}
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <AgCard className="lg:col-span-2 xl:col-span-8">
          <AgSectionHead title="Membership" hint={`${fmtInt(totalClubs)} clubs${yearLabel ? ` · RY ${yearLabel}` : ""}`} />
          <AgDonut
            metric="Members"
            total={fmtInt(totalMembers)}
            items={[
              { id: "male", name: "Male", value: male, display: fmtInt(male) },
              { id: "female", name: "Female", value: female, display: fmtInt(female) },
              { id: "unknown", name: "Not recorded", value: genderUnknown, display: fmtInt(genderUnknown) },
            ]}
            extra={[
              { label: "Honorary", display: fmtInt(honorary) },
              { label: "Inactive", display: fmtInt(inactive) },
              { label: "Terminated", display: fmtInt(terminated) },
            ]}
          />
        </AgCard>

        <AgCard className="xl:col-span-4">
          <AgSectionHead title="TRF Contribution" hint="By fund type · district aggregate of all clubs" />
          {fundRows.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No fund types configured.</p>
          ) : (
            <AgShareBar
              metric="TRF raised"
              total={fmtUsd(fundTotal || trfRaised)}
              items={fundRows.map((r, i) => ({ id: `${r.fundName}-${i}`, name: r.fundName ?? "–", value: r.amountInr ?? 0, display: fmtUsd(r.amountInr ?? 0) }))}

              extra={[
                { label: "Paul Harris Fellows", display: fmtInt(data.phfMembers ?? 0) },
                { label: "Major Donors", display: fmtInt(data.majorDonors ?? 0) },
              ]}
            />
          )}
        </AgCard>

        <AgCard className="xl:col-span-4">
          <AgSectionHead
            title="Top Clubs"
          />
          {lbPageRows.length === 0 ? (
            <p className="m-0 py-8 text-center text-body-regular text-text-secondary">
              No clubs to show.
            </p>
          ) : (
            <>
            {/* Podium (owner 7 Dec): 2nd, 1st, 3rd on steps sized by rank, not points */}
            <ol aria-label="Top clubs by district award points" className="m-0 flex list-none items-end justify-center gap-3 p-0">
              {[1, 0, 2].filter((r) => r < lbPageRows.length).map((r) => {
                const c = lbPageRows[r];
                return (
                  <li key={c.clubId ?? r} className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
                    <AgClubMark name={c.clubName ?? "–"} lead={r === 0} size={r === 0 ? 44 : 36} />
                    <span className="line-clamp-2 text-body-2-medium text-text-primary" title={c.clubName}>{c.clubName ?? "–"}</span>
                    <span className="text-body-semibold tabular-nums text-text-primary">{fmtInt(c.score ?? 0)} pts</span>
                    <span
                      className="flex w-full items-start justify-center rounded-t-lg pt-2 text-title-2-medium text-white"
                      style={{ height: [130, 95, 70][r], background: r === 0 ? AG.gold : AG.navy, color: r === 0 ? AG.navy : "#fff" }}
                    >
                      {r + 1}
                    </span>
                  </li>
                );
              })}
            </ol>
            </>
          )}
        </AgCard>

        <AgCard className="lg:col-span-1 xl:col-span-8">
          <AgSectionHead
            title="Total Projects"
            hint="Projects completed by avenue this RY"
            action={<span className="text-headline-semibold tabular-nums text-accent-950">{fmtInt(totalProjects)}</span>}
          />
          {avenueBars.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No project data yet. Projects appear here as clubs record them.</p>
          ) : (
            // Owner 9 Dec: columns instead of the treemap; one per avenue, figure and share printed, nothing moves on hover.
            <ul role="img" aria-label={avenueBars.map((a) => `${a.name} ${a.count}`).join(", ")}
              className="m-0 grid list-none gap-2 p-0" style={{ gridTemplateColumns: `repeat(${avenueBars.length}, minmax(0, 1fr))` }}>
              {avenueBars.map((a, i) => {
                const max = Math.max(1, ...avenueBars.map((x) => x.count));
                return (
                  <li key={a.name} className="flex min-w-0 flex-col">
                    <div className="flex h-[200px] items-end justify-center border-b border-separator-border">
                      <span className="w-full max-w-[56px] rounded-t-md" style={{ height: `${(a.count / max) * 100}%`, minHeight: a.count > 0 ? 4 : 0, background: clubColor(i) }} />
                    </div>
                    <span className="pt-2 text-center text-title-3-medium tabular-nums text-text-primary">{fmtInt(a.count)}</span>
                    {/* Club Services are not in the total, so they get no share. */}
                    <span className="text-center text-body-2-medium tabular-nums text-text-secondary">
                      {a.name === "Club Services" ? "Not in total" : `${totalProjects > 0 ? Math.round((a.count / totalProjects) * 100) : 0}%`}
                    </span>
                    <span className="line-clamp-2 text-center text-body-2-medium text-text-secondary" title={a.name}>{a.name}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </AgCard>
      </div>

    </div>
  );
}
