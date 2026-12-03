"use client";

/**
 * District Admin Dashboard: Overview, AG design (owner 3 Dec). Navy lead card with district chips and figure tiles,
 * membership donut, TRF share bar, clubs side by side (heatmap), ranked leaderboard, service avenues and district
 * awards. Same data as before: DistrictAdminDashboardCacheContext (GET /api/district-admin-dashboard/overview) plus
 * the District Awards activation flag (getDistrictAwardsConfig).
 */

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/contexts/AuthContext";
import { getDistrictAwardsConfig } from "@/services/api";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt, fmtUsd, fmtUsdShort } from "@/components/dashboard/formatters";
import DistrictGrowthCard from "@/components/growth/DistrictGrowthCard";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut, AgHeatmap, AgShareBar } from "@/components/ag/AgCharts";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Pagination } from "@/components/base/pagination/pagination";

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

const axisTick = { fontSize: 12, fill: AG.muted };
const tooltipStyle = { fontSize: 12, borderRadius: 8, border: `1px solid ${AG.line}`, boxShadow: "none" };
const LB_PAGE_SIZE = 10;
const HEAT_CLUBS = 10;
const shortClub = (n?: string) => (n ?? "").replace(/^Rotary\s+Club\s+of\s+/i, "").replace(/^RC\s+/i, "").trim() || "–";

export default function DistrictAdminOverviewPage() {
  const { overview, status } = useDistrictAdminCache();
  const data = (overview as unknown as OverviewVM) ?? null;

  const [lbSearch, setLbSearch] = useState("");
  const [lbPage, setLbPage] = useState(1);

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

  const filteredLeaderboard = useMemo(() => {
    const rows = data?.clubLeaderboard ?? [];
    const q = lbSearch.trim().toLowerCase();
    return q ? rows.filter((r) => (r.clubName ?? "").toLowerCase().includes(q)) : rows;
  }, [data, lbSearch]);

  if (status === "loading" && !data) return <AgPageSkeleton />;
  if (status === "error" && !data) return <AgError message="Failed to load overview." />;
  if (!data) return null;

  const lbTotalPages = Math.max(1, Math.ceil(filteredLeaderboard.length / LB_PAGE_SIZE));
  const lbEffectivePage = Math.min(lbPage, lbTotalPages);
  const lbPageRows = filteredLeaderboard.slice((lbEffectivePage - 1) * LB_PAGE_SIZE, lbEffectivePage * LB_PAGE_SIZE);
  const lbTop = Math.max(1, ...(data.clubLeaderboard ?? []).map((r) => r.score ?? 0));
  // Clubs with no District Citation points yet, so admins can chase them.
  const lbZeroPoints = (data.clubLeaderboard ?? []).filter((r) => (r.score ?? 0) === 0).length;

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

  const scoreById = new Map((data.clubLeaderboard ?? []).map((r) => [r.clubId, r.score ?? 0]));
  const heatClubs = (data.top20ClubsByMembers ?? []).slice(0, HEAT_CLUBS);

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {yearLabel || "–"}</HeroChip>
          {districtNumber && <HeroChip>District {districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(activeClubs)} of {fmtInt(totalClubs)} clubs active</HeroChip>
          <HeroChip dot={awardsOff ? AG.gold : "#4ADE80"}>District Awards {awardsOff ? "not activated" : "active"}</HeroChip>
        </>}
        title={districtNumber ? `District ${districtNumber}` : "District Dashboard"}
        lead={<>Membership, The Rotary Foundation, service projects and district awards across every club{yearLabel ? ` for RY ${yearLabel}` : ""}.</>}
      >
        <HeroTile label="Clubs" value={fmtInt(totalClubs)} sub={`${fmtInt(qualifiedClubs)} qualified for district citation`} />
        <HeroTile label="Members" value={fmtInt(totalMembers)} sub={`+${fmtInt(newThisYear)} joined · ${fmtInt(terminated)} left this RY`} />
        <HeroTile
          label="TRF Raised"
          value={fmtUsdShort(fundTotal || trfRaised)}
          sub={trfTarget ? (
            <span className="flex flex-col gap-2">
              <span>{Math.round(trfPct)}% of {fmtUsdShort(trfTarget)} goal</span>
              <AgProgress dark value={trfPct} label="TRF raised against district goal" />
            </span>
          ) : "All funds · no district goal set"}
        />
        <HeroTile label="Service Projects" value={fmtInt(totalProjects)} sub={`5 avenues · plus ${fmtInt(clubServicesCount)} club services`} />
      </AgHero>

      {selectedDistrictId && <DistrictGrowthCard districtId={selectedDistrictId} yearId={awardsYearId} />}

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
          />
          <dl className="m-0 mt-5 grid grid-cols-3 gap-3">
            {[["Honorary", honorary], ["Inactive", inactive], ["Terminated", terminated]].map(([k, v]) => (
              <div key={k} className="rounded-2lg bg-background-secondary-default p-3">
                <dt className="text-body-2-medium text-text-secondary">{k}</dt>
                <dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{fmtInt(Number(v))}</dd>
              </div>
            ))}
          </dl>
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
            />
          )}
          <dl className="m-0 mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2lg bg-background-secondary-default p-4">
              <dt className="text-body-medium text-text-secondary">Paul Harris Fellows</dt>
              <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{fmtInt(data.phfMembers ?? 0)}</dd>
            </div>
            <div className="rounded-2lg bg-background-secondary-default p-4">
              <dt className="text-body-medium text-text-secondary">Major Donors</dt>
              <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{fmtInt(data.majorDonors ?? 0)}</dd>
            </div>
          </dl>
        </AgCard>
      </div>

      <AgCard>
          <AgSectionHead
            title="Clubs side by side"
            hint={`Top ${Math.min(HEAT_CLUBS, heatClubs.length)} clubs by members. Darker cells lead that measure.`}
          />
          <AgHeatmap
            clubs={heatClubs.map((c, i) => ({ id: c.clubId ?? i, name: shortClub(c.clubName) }))}
            metrics={[
              { label: "Members", values: heatClubs.map((c) => c.members ?? 0), fmt: fmtInt },
              { label: "Projects", values: heatClubs.map((c) => c.projects ?? 0), fmt: fmtInt },
              { label: "Meetings", values: heatClubs.map((c) => c.meetings ?? 0), fmt: fmtInt },
              { label: "TRF", values: heatClubs.map((c) => c.trfInr ?? 0), fmt: fmtUsdShort },
              { label: "Award pts", values: heatClubs.map((c) => scoreById.get(c.clubId) ?? 0), fmt: fmtInt },
            ]}
          />
      </AgCard>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <AgCard className="xl:col-span-5">
          <AgSectionHead
            title="Club Leaderboard"
            hint="Ranked by district award points"
            action={lbZeroPoints > 0 ? <Chip variant="subtle" color="rose">{fmtInt(lbZeroPoints)} with 0 points</Chip> : undefined}
          />
          <SearchField aria-label="Search club" placeholder="Search club" value={lbSearch} onChange={(v) => { setLbSearch(v); setLbPage(1); }} />
          {lbPageRows.length === 0 ? (
            <p className="m-0 py-8 text-center text-body-regular text-text-secondary">
              {(data.clubLeaderboard ?? []).length === 0 ? "No clubs to show." : "No club matches that search."}
            </p>
          ) : (
            <ol className="m-0 mt-3 flex list-none flex-col p-0">
              {lbPageRows.map((c, idx) => {
                const rank = (lbEffectivePage - 1) * LB_PAGE_SIZE + idx + 1;
                const score = c.score ?? 0;
                return (
                  <li key={c.clubId ?? rank} className="grid grid-cols-[1.75rem_auto_1fr] items-center gap-3 border-t border-separator-border py-3 first:border-t-0">
                    <span className="text-end text-body-semibold tabular-nums text-text-secondary">{rank}</span>
                    <AgClubMark name={c.clubName ?? "–"} lead={rank === 1 && score > 0} size={28} />
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex justify-between gap-2 text-body-medium">
                        <span className="truncate text-text-primary" title={c.clubName}>{c.clubName ?? "–"}</span>
                        <span className="whitespace-nowrap tabular-nums text-text-primary">{fmtInt(score)}</span>
                      </div>
                      <AgProgress value={(score / lbTop) * 100} tone={rank <= 5 && score > 0 ? "blue" : "navy"} label={`${c.clubName}: ${score} points`} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {lbTotalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-body-2-medium tabular-nums text-text-secondary">
                {(lbEffectivePage - 1) * LB_PAGE_SIZE + 1} to {Math.min(lbEffectivePage * LB_PAGE_SIZE, filteredLeaderboard.length)} of {fmtInt(filteredLeaderboard.length)}
              </span>
              <Pagination page={lbEffectivePage} totalPages={lbTotalPages} onChange={setLbPage} />
            </div>
          )}
        </AgCard>

        <AgCard className="xl:col-span-7">
          <AgSectionHead
            title="Service Projects & Public Image"
            hint="Projects completed by avenue this RY"
            action={<Chip variant="subtle" color="gray">Total projects <span className="ms-1 tabular-nums">{fmtInt(totalProjects)}</span></Chip>}
          />
          {avenueBars.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No project data yet. Projects appear here as clubs record them.</p>
          ) : (
            <ResponsiveContainer width="100%" height={avenueBars.length * 40 + 16}>
              <BarChart data={avenueBars} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
                <CartesianGrid horizontal={false} stroke={AG.line} />
                <XAxis type="number" allowDecimals={false} hide />
                <YAxis type="category" dataKey="name" width={150} tick={axisTick} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={false} formatter={(v) => [fmtInt(Number(v)), "Projects"]} />
                <Bar dataKey="count" name="Projects" fill={AG.blue} radius={[0, 4, 4, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: AG.ink }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </AgCard>
      </div>

      <AgCard>
          <AgSectionHead
            title="District Awards"
            hint="Points by category, highest first"
            action={awardsOff ? undefined : <Chip variant="subtle" color="gray">Total points <span className="ms-1 tabular-nums">{fmtInt(citationPoints)}</span></Chip>}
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
