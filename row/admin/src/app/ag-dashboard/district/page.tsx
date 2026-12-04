"use client";

// AG District View, BoardUI edition (2026-12-02): navy lead card with group totals, four leader cards, head-to-head
// as grouped columns (owner: a chart, not a table) and one share bar per metric. Charts are CSS on BoardUI tokens:
// drawn once, figures printed, nothing redraws on hover.
//
// Backend contract: getAgDashboardDistrict(yearId, clubId, districtId) returns AgDistrictResponse
// (types/agDashboard.ts). DCK = ocv (district citation surrogate); National Rank is not published yet.

import {
  RiBriefcase4Line, RiCalendarCheckLine, RiDownloadLine, RiGroupLine, RiHandHeartLine,
} from "@remixicon/react";
import { getAgDashboardDistrict } from "@/services/api";
import type { AgDistrictResponse } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { fmtInt, fmtUsd } from "@/components/dashboard/formatters";
import { exportToCSV } from "@/utils/csvExport";
import { useAgData } from "@/components/ag/useAgData";
import { AgDonut, AgHeatmap } from "@/components/ag/AgCharts";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { AgHero, HeroChip, HeroTile } from "../membership/agPageParts";

type IconType = typeof RiGroupLine;
type MetricKey = "trfTotalInr" | "totalProjects" | "members" | "clubService";
const METRICS: Array<{ key: MetricKey; title: string; total: string; leader: string; unit: string; unitOne: string; icon: IconType; fmt: (v: number) => string }> = [
  { key: "trfTotalInr", title: "TRF giving", total: "Total TRF giving", leader: "Top TRF giving", unit: "", unitOne: "", icon: RiHandHeartLine, fmt: fmtUsd },
  { key: "totalProjects", title: "Projects", total: "Total projects", leader: "Most projects", unit: "projects", unitOne: "project", icon: RiBriefcase4Line, fmt: fmtInt },
  { key: "members", title: "Members", total: "Members (people)", leader: "Largest club", unit: "members", unitOne: "member", icon: RiGroupLine, fmt: fmtInt },
  { key: "clubService", title: "Club service", total: "Total club service", leader: "Most active", unit: "club service", unitOne: "club service", icon: RiCalendarCheckLine, fmt: fmtInt },
];

type ColKey = "members" | "clubService" | "totalProjects" | "trfTotalInr" | "ocv" | "vocationalService" | "internationalService" | "newGenerationService";
const COLUMNS: Array<{ label: string; key: ColKey; money?: boolean }> = [
  { label: "Members", key: "members" },
  { label: "Club service", key: "clubService" },
  { label: "Projects", key: "totalProjects" },
  { label: "TRF (USD)", key: "trfTotalInr", money: true },
  { label: "DCK", key: "ocv" },
  { label: "Vocational", key: "vocationalService" },
  { label: "International", key: "internationalService" },
  { label: "NewGen", key: "newGenerationService" },
];

export default function AgDistrictPage() {
  const { selectedDistrictId } = useAuth();
  const yearId = useAgYearId();

  const { data, error, loading } = useAgData<AgDistrictResponse>(
    `ag-district:${yearId}:${selectedDistrictId}`,
    () => getAgDashboardDistrict(yearId, null, selectedDistrictId),
  );

  if (loading) return <AgPageSkeleton />;
  if (error) return <AgPage><AgError message="Failed to load district view." /></AgPage>;
  if (!data) return null;

  const clubs = data.clubs;
  const totals: Record<MetricKey, number> = {
    trfTotalInr: data.totalTrfInr, totalProjects: data.totalProjects, members: data.totalMembers, clubService: data.totalClubService,
  };

  const exportComparison = () => exportToCSV(
    clubs.map((c) => ({
      clubName: c.clubName, members: c.members, clubService: c.clubService, totalProjects: c.totalProjects,
      trfTotalInr: fmtUsd(c.trfTotalInr), ocv: c.ocv, nationalRank: "Pending",
      vocationalService: c.vocationalService, internationalService: c.internationalService, newGenerationService: c.newGenerationService,
    })),
    `district_view_${data.ag.yearLabel || "ry"}`,
    [
      { key: "clubName", label: "Club" },
      ...COLUMNS.slice(0, 5).map((c) => ({ key: c.key, label: c.label })),
      { key: "nationalRank", label: "National Rank" },
      ...COLUMNS.slice(5).map((c) => ({ key: c.key, label: c.label })),
    ],
    { title: "Club Performance Comparison", subtitle: `AG ${data.ag.name || "-"}, District ${data.ag.districtNumber || "-"}, RY ${data.ag.yearLabel || "-"}` },
  );

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#F7A81B">RY {data.ag.yearLabel || "-"}</HeroChip>
          <HeroChip>District {data.ag.districtNumber || "-"}</HeroChip>
          {data.ag.name && <HeroChip>AG {data.ag.name}</HeroChip>}
        </>}
        title="District View"
        lead={<>How your {clubs.length === 1 ? "club compares" : `${clubs.length} clubs compare`} this Rotary year.</>}
        action={
          <Button variant="secondary" leadingIcon={RiDownloadLine} onClick={exportComparison} disabled={clubs.length === 0}>
            Export comparison
          </Button>
        }
      >
        {METRICS.map((m) => {
          const lead = [...clubs].sort((a, b) => b[m.key] - a[m.key])[0];
          return (
            <HeroTile key={m.key} label={m.total} value={m.fmt(totals[m.key])} sub={lead ? `${lead.clubName} leads with ${m.fmt(lead[m.key])}` : undefined} />
          );
        })}
      </AgHero>

      <AgCard>
        <AgSectionHead title="Head-to-head" hint="Darker cells lead that measure. National rank awaits publication." />
        <AgHeatmap
          clubs={clubs.map((c) => ({ id: c.clubId, name: c.clubName }))}
          metrics={COLUMNS.map((col) => ({ label: col.label, values: clubs.map((c) => c[col.key] as number), fmt: col.money ? fmtUsd : fmtInt }))}
        />
      </AgCard>

      {clubs.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {METRICS.map((m) => (
            <AgCard key={m.key}>
              {/* A person in two clubs is one person in the total but a membership in each club, so the
                  members slices add up to club memberships, not to the people in the centre. */}
              <AgSectionHead title={m.title} hint={m.key === "members"
                ? `Each club's share of ${fmtInt(clubs.reduce((s, c) => s + c.members, 0))} club memberships`
                : "Each club's share of the group"} />
              <AgDonut
                metric={m.key === "members" ? "people" : m.title}
                total={m.fmt(totals[m.key])}
                items={clubs.map((c) => ({ id: c.clubId, name: c.clubName, value: c[m.key], display: m.fmt(c[m.key]) }))}
              />
            </AgCard>
          ))}
        </div>
      )}
    </AgPage>
  );
}
