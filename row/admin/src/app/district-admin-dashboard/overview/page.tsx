"use client";

/**
 * District Admin Dashboard: Overview, AG design (owner 3 Dec). Navy lead card with district chips and figure tiles,
 * membership donut, TRF share bar, clubs side by side (heatmap), ranked leaderboard, service avenues and district
 * awards. Same data as before: DistrictAdminDashboardCacheContext (GET /api/district-admin-dashboard/overview) plus
 * the District Awards activation flag (getDistrictAwardsConfig).
 */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ResponsiveContainer, Treemap } from "recharts";
import { useAuth } from "@/contexts/AuthContext";
import { getDistrictAwardsConfig } from "@/services/api";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt, fmtUsd, fmtUsdShort } from "@/components/dashboard/formatters";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut, AgShareBar } from "@/components/ag/AgCharts";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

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

const BLOCK_COLORS = [AG.navy, AG.blue, AG.gold, "#2F6FD6", AG.blueDark, "#8FB0E0", "#C98A0F"];
/** One treemap block: the avenue's name and project count, printed when the block has room. */
function ProjectBlock(props: { x?: number; y?: number; width?: number; height?: number; index?: number; name?: string; value?: number }) {
  const { x = 0, y = 0, width = 0, height = 0, index = 0, name = "", value = 0 } = props;
  const fill = BLOCK_COLORS[index % BLOCK_COLORS.length];
  const ink = fill === AG.gold || fill === "#8FB0E0" ? AG.navy : "#fff";
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={6} fill={fill} stroke="#fff" strokeWidth={3} />
      {width > 70 && height > 44 && (
        <>
          <text x={x + 12} y={y + 26} fill={ink} stroke="none" fontSize={20} fontWeight={600}>{fmtInt(value)}</text>
          <text x={x + 12} y={y + 46} fill={ink} stroke="none" fontSize={12}>{name.length * 7 > width - 20 ? `${name.slice(0, Math.max(3, Math.floor((width - 20) / 7) - 1))}…` : name}</text>
        </>
      )}
      <title>{`${name}: ${fmtInt(value)} projects`}</title>
    </g>
  );
}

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
  const citationPoints = data.citation?.totalPoints ?? Math.round(data.districtCitationScore ?? 0);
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


      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        <AgCard className="xl:col-span-5">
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

        <AgCard className="xl:col-span-7">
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
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        <AgCard className="xl:col-span-5">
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

        <AgCard className="xl:col-span-7">
          <AgSectionHead
            title="Total Projects"
            hint="Projects completed by avenue this RY"
            action={<span className="text-headline-semibold tabular-nums text-accent-950">{fmtInt(totalProjects)}</span>}
          />
          {avenueBars.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No project data yet. Projects appear here as clubs record them.</p>
          ) : (
            <>{/* Treemap (owner 7 Dec: a chart type not used elsewhere on the page): each block sized by its project count. */}
            <ResponsiveContainer width="100%" height={300}>
              <Treemap data={avenueBars.filter((a) => a.count > 0)} dataKey="count" nameKey="name" stroke="#fff" isAnimationActive={false} content={<ProjectBlock />} />
            </ResponsiveContainer>
            </>
          )}
        </AgCard>
      </div>

      <AgCard>
          <AgSectionHead
            title="District Awards"
            hint="Points by category, highest first"
            action={awardsOff ? undefined : <span className="text-headline-semibold tabular-nums text-accent-950">{fmtInt(citationPoints)} pts</span>}
          />
          {awardsOff ? (
            <div className="flex flex-col gap-2 rounded-2lg bg-background-secondary-default p-6">
              <p className="m-0 text-headline-semibold text-text-primary">District Awards is not activated{yearLabel ? ` for RY ${yearLabel}` : ""}</p>
              <p className="m-0 text-body-regular text-text-secondary">
                Once the district turns on District Awards and sets its categories, each category shows here with the points clubs
                have earned against its maximum, and the leaderboard ranks clubs by those points.
              </p>
            </div>
          ) : (
            <ul className="m-0 grid list-none gap-x-10 gap-y-4 p-0 md:grid-cols-2">
              {categories.map((c, i) => {
                const name = c.categoryName ?? c.category ?? "–";
                const pts = c.pointsEarned ?? c.points ?? 0;
                const done = c.completeClubs ?? 0;
                return (
                  <li key={c.categoryId ?? i} className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="min-w-0 max-w-full truncate text-body-medium text-text-primary" title={name}>{name}</span>
                      <span className="shrink-0 text-body-2-medium tabular-nums text-text-secondary">
                        <span className="text-body-semibold text-text-primary">{fmtInt(pts)}</span> pts · {fmtInt(done)} of {fmtInt(totalClubs)} clubs complete
                      </span>
                    </div>
                    {totalClubs > 0 && <AgProgress value={(done / totalClubs) * 100} label={`${name}: ${done} of ${totalClubs} clubs complete`} />}
                  </li>
                );
              })}
            </ul>
          )}
      </AgCard>
    </div>
  );
}
