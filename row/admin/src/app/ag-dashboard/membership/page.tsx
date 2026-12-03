"use client";

import { getAgDashboardMembership } from "@/services/api";
import type { AgMembershipResponse, AgMembershipClubRow } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { fmtInt, fmtInr, fmtInrShort } from "@/components/dashboard/formatters";
import { AgClubColumns } from "@/components/ag/AgCharts";
import { cx } from "@/utils/cx";
import { AgClubBars } from "@/components/ag/AgClubBars";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { useAgData } from "@/components/ag/useAgData";
import { AgHero, ClubAvatar, HeroChip, HeroTile } from "./agPageParts";

// Wave 13A2: backend sends `goalsCitations` per club but the shared TS type
// hasn't been regenerated yet — extend it locally so we can render the GCs
// column without breaking the contract type.
type ClubRow = AgMembershipClubRow & { goalsCitations?: number };

// One colour per metric across the page (owner, 2026-12-01): Members blue, Club service gold, Projects navy.
const SERIES = [
  { key: "members", label: "Members", tone: "blue", dot: "text-accent-500" },
  { key: "clubService", label: "Club service", tone: "gold", dot: "text-marigold" },
  { key: "totalProjects", label: "Projects", tone: "navy", dot: "text-accent-950" },
] as const;

export default function AgMembershipPage() {
  const { selectedDistrictId } = useAuth();
  const yearId = useAgYearId();

  // Wave 9G: scope to AG-selected district when set.
  const { data, error, loading, refreshing } = useAgData<AgMembershipResponse>(
    `ag-membership:${yearId}:${selectedDistrictId}`,
    () => getAgDashboardMembership(yearId, null, selectedDistrictId),
  );

  if (loading) return <AgPageSkeleton />;
  if (error && !data) return <AgPage><AgError message="Failed to load membership." /></AgPage>;
  if (!data) return null;

  const clubs = data.clubs as ClubRow[];
  const clubCount = Math.max(1, clubs.length);
  const totalMembers = data.totalMembers || 0;
  const plural = clubs.length === 1 ? "" : "s";
  // totalMembers counts each person once (someone in two of these clubs counts once, API DistrictMemberCounts);
  // the club rows count memberships per club. Shares must use the sum of the rows or they do not add up to 100%.
  const membershipSum = clubs.reduce((s, c) => s + c.members, 0);
  const share = (members: number) => (membershipSum > 0 ? (members / membershipSum) * 100 : 0);
  // Each column scaled to its own leading club; the figure beside each bar is exact.
  const colMax = Object.fromEntries(SERIES.map((x) => [x.key, Math.max(1, ...clubs.map((c) => c[x.key]))])) as Record<(typeof SERIES)[number]["key"], number>;

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {data.ag.yearLabel || "–"}</HeroChip>
          <HeroChip>District {data.ag.districtNumber || "–"}</HeroChip>
          {data.ag.name && <HeroChip>AG {data.ag.name}</HeroChip>}
        </>}
        title="Membership"
        lead={<>Members, club service, projects and TRF across your {clubs.length} club{plural}.{refreshing && <span className="ml-2" aria-live="polite">Updating…</span>}</>}
      >
        <HeroTile label="Members" value={fmtInt(totalMembers)} sub={`People across ${clubs.length} club${plural}, each counted once`} />
        <HeroTile label="Club service" value={fmtInt(data.totalClubService)} sub={`Avg ${(data.totalClubService / clubCount).toFixed(1)} per club`} />
        <HeroTile label="Projects" value={fmtInt(data.totalProjects)} sub={`Avg ${(data.totalProjects / clubCount).toFixed(1)} per club`} />
        <HeroTile label="TRF contributions" value={fmtInr(data.totalTrfInr)} sub="All TRF funds combined" />
      </AgHero>

      <AgBento>
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Club-by-club" hint="Each column scaled to its leading club" />
          {clubs.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No clubs yet.</p>
          ) : (
            // One row per club, one column per figure: stays short with many clubs; scrolls inside past ~8.
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[520px] border-collapse">
                <caption className="sr-only">Members, club service and projects by club</caption>
                <thead className="sticky top-0 z-1 bg-background-primary-default">
                  <tr className="text-start text-caption-1-medium text-text-secondary">
                    <th scope="col" className="pb-2 text-start font-medium">Club</th>
                    {SERIES.map((x) => (
                      <th key={x.key} scope="col" className="w-[24%] pb-2 ps-4 text-start font-medium">
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cx("size-2 rounded-full bg-current", x.dot)} />{x.label}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {clubs.map((c, i) => (
                    <tr key={c.clubId} className="border-t border-separator-border">
                      <th scope="row" className="py-2.5 text-start font-normal">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <ClubAvatar name={c.clubName} index={i} size={24} />
                          <span className="truncate text-body-semibold text-text-primary" title={c.clubName}>{c.clubName}</span>
                        </span>
                      </th>
                      {SERIES.map((x) => (
                        <td key={x.key} className="py-2.5 ps-4">
                          <div className="grid grid-cols-[1fr_40px] items-center gap-2">
                            <AgProgress value={(c[x.key] / colMax[x.key]) * 100} tone={x.tone} label={`${c.clubName}: ${x.label} ${fmtInt(c[x.key])}`} />
                            <span className="text-end text-body-2-medium tabular-nums text-text-primary">{fmtInt(c[x.key])}</span>
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AgCard>

        <AgCard className="lg:col-span-4">
          <AgSectionHead
            title="Members by club"
            hint={membershipSum === totalMembers
              ? "Share of your group"
              : `Club memberships. ${fmtInt(totalMembers)} people; someone in two clubs counts in each.`}
          />
          <div className="mb-4 flex items-baseline gap-2">
            <span className="text-display-4-medium tabular-nums text-text-primary">{fmtInt(membershipSum)}</span>
            <span className="text-body-medium text-text-secondary">{membershipSum === totalMembers ? "members" : "memberships"}</span>
          </div>
          <AgClubBars
            metric="Members"
            items={[...clubs].sort((x, y) => y.members - x.members).map((c) => ({ id: c.clubId, name: c.clubName, value: c.members, display: `${fmtInt(c.members)} · ${share(c.members).toFixed(1)}%` }))}
          />
        </AgCard>
      </AgBento>

      <AgCard>
        <AgSectionHead title="Club-wise detail" hint="Each metric scaled to its leading club; figures above the columns" />
        <AgClubColumns
          clubs={clubs.map((c) => ({ id: c.clubId, name: c.clubName }))}
          extra={(i) => clubs[i].projectRank ? <span className="text-text-secondary">· Rank {fmtInt(clubs[i].projectRank)} of {fmtInt(data.totalClubsInDistrict)}</span> : null}
          metrics={[
            { label: "Members", values: clubs.map((c) => c.members), fmt: fmtInt },
            { label: "Club service", values: clubs.map((c) => c.clubService), fmt: fmtInt },
            { label: "Projects", values: clubs.map((c) => c.totalProjects), fmt: fmtInt },
            { label: "TRF", values: clubs.map((c) => c.trf), fmt: fmtInrShort },
            { label: "GCs", values: clubs.map((c) => c.goalsCitations ?? 0), fmt: fmtInt },
          ]}
        />
        <p className="m-0 mt-4 text-body-2-medium text-text-secondary">
          <b className="text-text-primary">Members</b> = active members on each club roster; someone in two clubs counts in each ·{" "}
          <b className="text-text-primary">Club service</b> = club service projects filed this Rotary year ·{" "}
          <b className="text-text-primary">GCs</b> = district goals and citations earned ·{" "}
          <b className="text-text-primary">Rank</b> = by total projects among {fmtInt(data.totalClubsInDistrict)} clubs in this district
        </p>
      </AgCard>
    </AgPage>
  );
}
