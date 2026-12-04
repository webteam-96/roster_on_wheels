"use client";

// AG "My Clubs", BoardUI edition (2026-12-02): every control is a BoardUI component (StatCards, Chip, Avatar via
// AgClubMark, Meter, StatusDot, SearchField, Select, Pagination, Button, Spinner, Skeleton). Data and behaviour as before.
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowRightLine,
  RiBarChartBoxLine,
  RiBriefcase4Line,
  RiCalendarCheckLine,
  RiGlobalLine,
  RiGroupLine,
  RiHandHeartLine,
  RiSearchLine,
} from "@remixicon/react";
import { getAgDashboardClubs } from "@/services/api";
import type { AgClubsResponse, AgClubSummary } from "@/types/agDashboard";
import { fmtInt, fmtInrShort } from "@/components/dashboard/formatters";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import { appLocale } from "@/lib/appFormat";
import { StatCards, type Stat } from "@/components/application/dashboard/stat-cards";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { ButtonLink } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { useAgData } from "@/components/ag/useAgData";
import { cx } from "@/utils/cx";
import motion from "@/components/ag/agMotion.module.css";

const PAGE_SIZE = 20;

type SortKey = "rank" | "members" | "projects" | "trf" | "name";
const SORT_OPTIONS: { key: SortKey; label: string; caption: string }[] = [
  { key: "rank", label: "Rank", caption: "Sorted by district rank" },
  { key: "members", label: "Members", caption: "Sorted by members" },
  { key: "projects", label: "Projects", caption: "Sorted by projects" },
  { key: "trf", label: "TRF", caption: "Sorted by TRF" },
  { key: "name", label: "Name", caption: "Sorted by name" },
];
function sortClubs(clubs: AgClubSummary[], key: SortKey): AgClubSummary[] {
  const rank = (c: AgClubSummary) => (c.projectRank > 0 ? c.projectRank : Number.MAX_SAFE_INTEGER);
  const by: Record<SortKey, (a: AgClubSummary, b: AgClubSummary) => number> = {
    rank: (a, b) => rank(a) - rank(b),
    members: (a, b) => b.members - a.members,
    projects: (a, b) => b.totalProjects - a.totalProjects,
    trf: (a, b) => b.trfTotalInr - a.trfTotalInr,
    name: () => 0,
  };
  return [...clubs].sort((a, b) => by[key](a, b) || a.clubName.localeCompare(b.clubName));
}

const avg = (total: number, n: number) =>
  new Intl.NumberFormat(appLocale(), { maximumFractionDigits: 1 }).format(n > 0 ? total / n : 0);

function WebsiteLine({ club }: { club: AgClubSummary }) {
  const url = clubWebsiteUrl(club.clubWebsiteSubdomain);
  // An active site shows its URL; one with an unusable subdomain must not claim a link we cannot build.
  if (club.clubWebsiteStatus === "active" && url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex max-w-full items-center gap-1.5 truncate rounded-sm text-body-regular text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <RiGlobalLine className="size-4 shrink-0" aria-hidden /> <span className="truncate">{url.replace(/^https:\/\//, "")}</span>
      </a>
    );
  }
  if (club.clubWebsiteStatus === "active") return <Chip variant="caption" color="lime">Website active</Chip>;
  if (club.clubWebsiteStatus === "expired") return <Chip variant="caption" color="rose">Website expired</Chip>;
  return <span className="text-body-regular text-text-secondary">No website</span>;
}

type ColMax = { members: number; clubService: number; totalProjects: number; trfTotalInr: number };

/** Figure with a thin bar under it, scaled to the leading club in that column. */
function DataBar({ value, max, text, color }: { value: number; max: number; text: string; color: string }) {
  return (
    <div className="ms-auto flex w-16 flex-col items-end gap-1.5">
      <span className="tabular-nums">{text}</span>
      <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-background-tertiary-default">
        <span className={cx("block h-full rounded-full", motion.wipe)} style={{ width: `${max > 0 ? (Math.max(0, value) / max) * 100 : 0}%`, background: color }} />
      </span>
    </div>
  );
}

/** One compact row per club (owner 2 Dec: cards grew too long once a group has many clubs). */
function ClubRow({ club, max, navigating, otherNavigating, onNavigate }: {
  club: AgClubSummary;
  max: ColMax;
  navigating: boolean;
  otherNavigating: boolean;
  onNavigate: () => void;
}) {
  const href = `/ag-dashboard/clubs/${club.clubId}`;
  const num = cx(agTd, "whitespace-nowrap text-end tabular-nums");
  return (
    <tr className={cx(otherNavigating && "pointer-events-none opacity-50")}>
      <td className={cx(agTd, "w-14 text-center")}>
        {club.projectRank > 0
          ? <Chip variant="bold" color={club.projectRank === 1 ? "yellow" : "neutral"}>{club.projectRank}</Chip>
          : <span className="text-text-tertiary">–</span>}
      </td>
      <th scope="row" className={cx(agTd, "text-start font-normal")}>
        <div className="flex min-w-[200px] items-center gap-3">
          <AgClubMark name={club.clubName} lead={club.projectRank === 1} size={36} />
          <div className="min-w-0">
            <Link
              href={href}
              onClick={onNavigate}
              className="block truncate rounded-sm text-body-semibold text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              {club.clubName}
            </Link>
            <div className="mt-0.5 min-w-0 text-caption-1-medium"><WebsiteLine club={club} /></div>
          </div>
        </div>
      </th>
      <td className={cx(agTd, "max-w-[200px] text-body-2-medium")}>
        <div className="truncate"><span className="text-text-secondary">President </span>{club.presidentName || <span className="text-text-tertiary">Not assigned</span>}</div>
        <div className="truncate"><span className="text-text-secondary">Secretary </span>{club.secretaryName || <span className="text-text-tertiary">Not assigned</span>}</div>
      </td>
      <td className={num}><DataBar value={club.members} max={max.members} text={fmtInt(club.members)} color="var(--color-accent-500)" /></td>
      <td className={num}><DataBar value={club.clubService} max={max.clubService} text={fmtInt(club.clubService)} color="var(--color-marigold)" /></td>
      <td className={num}><DataBar value={club.totalProjects} max={max.totalProjects} text={fmtInt(club.totalProjects)} color="#0E8A6A" /></td>
      <td className={num}><DataBar value={club.trfTotalInr} max={max.trfTotalInr} text={fmtInrShort(club.trfTotalInr)} color="var(--color-accent-950)" /></td>
      <td className={cx(agTd, "whitespace-nowrap")}>
        {club.isSyncedFromRotaryOrg ? <AgPill tone="good">Synced</AgPill> : <AgPill>Not synced</AgPill>}
      </td>
      <td className={cx(agTd, "w-24 text-end")}>
        {navigating
          ? <Spinner size="sm" aria-label={`Opening ${club.clubName}`} />
          : <ButtonLink href={href} onClick={onNavigate} variant="ghost" size="small" trailingIcon={RiArrowRightLine} aria-label={`Open ${club.clubName}`}>Open</ButtonLink>}
      </td>
    </tr>
  );
}

export default function AgClubsPage() {
  // An AG may belong to 1 or many districts. The topbar scope picker writes the selection here; we refetch on change.
  const { selectedDistrictId } = useAuth();
  const yearId = useAgYearId();
  const [search, setSearch] = useState("");
  // The sort lives in the URL (?sort=) so Back from a club returns to the same order.
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const sortParam = searchParams.get("sort");
  const sort: SortKey = SORT_OPTIONS.some((o) => o.key === sortParam) ? (sortParam as SortKey) : "rank";
  const setSort = (k: SortKey) => {
    const next = new URLSearchParams(searchParams.toString());
    if (k === "rank") next.delete("sort"); else next.set("sort", k);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const [page, setPage] = useState(1);
  const [navigatingClubId, setNavigatingClubId] = useState<number | null>(null);

  const { data, error, loading } = useAgData<AgClubsResponse>(
    `ag-clubs:${yearId}:${selectedDistrictId}`,
    () => getAgDashboardClubs(yearId, null, selectedDistrictId),
  );

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const hits = q
      ? data.clubs.filter((c) => c.clubName.toLowerCase().includes(q) || (c.presidentName || "").toLowerCase().includes(q))
      : data.clubs;
    return sortClubs(hits, sort);
  }, [data, search, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Search and sort go back to page 1 in their handlers; a scope change with fewer clubs is clamped here.
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const allClubs = data?.clubs ?? [];
  const colMax: ColMax = {
    members: Math.max(0, ...allClubs.map((c) => c.members)),
    clubService: Math.max(0, ...allClubs.map((c) => c.clubService)),
    totalProjects: Math.max(0, ...allClubs.map((c) => c.totalProjects)),
    trfTotalInr: Math.max(0, ...allClubs.map((c) => c.trfTotalInr)),
  };
  if (loading) return <AgPageSkeleton />;
  if (error) return <AgPage><AgError message="Failed to load AG clubs." /></AgPage>;
  if (!data) return null;

  const n = data.clubs.length;
  const asOf = new Date().toLocaleDateString(appLocale(), { day: "numeric", month: "short", year: "numeric" });
  const district = data.ag?.districtNumber || data.clubs[0]?.districtNumber;
  const leaders = sortClubs(data.clubs, "projects").slice(0, 5);
  const topProjects = Math.max(1, leaders[0]?.totalProjects ?? 0);
  const expired = data.clubs.filter((c) => c.clubWebsiteStatus === "expired");
  const noPresident = data.clubs.filter((c) => !c.presidentName).length;
  const noSecretary = data.clubs.filter((c) => !c.secretaryName).length;
  const followUps: { title: string; detail: string }[] = [
    ...expired.map((c) => ({ title: `${c.clubName}: website expired`, detail: "Renewal due" })),
    ...(noPresident + noSecretary > 0
      ? [{
          title: `${noPresident + noSecretary} officer ${noPresident + noSecretary === 1 ? "seat" : "seats"} not assigned`,
          detail: `${noPresident} without a president, ${noSecretary} without a secretary`,
        }]
      : []),
  ];
  const perClub = (total: number) => `${avg(total, n)} per club`;
  const kpis: Stat[] = [
    { icon: RiGroupLine, label: "Members", value: fmtInt(data.totalMembers), caption: "Average", delta: perClub(data.totalMembers), deltaColor: "neutral", tone: "blue" },
    { icon: RiBriefcase4Line, label: "Service projects", value: fmtInt(data.totalProjects), caption: "Average", delta: perClub(data.totalProjects), deltaColor: "neutral", tone: "blue" },
    { icon: RiHandHeartLine, label: "TRF giving", value: fmtInrShort(data.totalTrfInr), caption: "Across", delta: `${n} ${n === 1 ? "club" : "clubs"}`, deltaColor: "neutral", tone: "blue" },
    { icon: RiCalendarCheckLine, label: "Club service", value: fmtInt(data.totalClubService), caption: "Average", delta: perClub(data.totalClubService), deltaColor: "neutral", tone: "blue" },
  ];

  return (
    <AgPage>
      {/* Lead card: title, scope chips and the one primary action */}
      <AgCard dark className="flex flex-wrap items-end justify-between gap-6 p-7">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            {data.ag?.yearLabel && <Chip variant="subtle" color="blue">RY {data.ag.yearLabel}</Chip>}
            {district && <Chip variant="subtle" color="blue">District {district}</Chip>}
            <Chip variant="subtle" color="blue">Data as of {asOf}</Chip>
          </div>
          <h1 className="m-0 mt-5 text-display-3-medium text-white">My Clubs</h1>
          <p className="m-0 mt-2 text-body-regular text-accent-200">{n} {n === 1 ? "club" : "clubs"} in your group.</p>
        </div>
        <ButtonLink href="/ag-dashboard/district" variant="secondary" leadingIcon={RiBarChartBoxLine}>District view</ButtonLink>
      </AgCard>

      <StatCards variant="footer" stats={kpis} />

      <AgBento>
        {/* Project leaderboard */}
        <AgCard className="lg:col-span-6">
          <AgSectionHead
            title="Project leaderboard"
            hint="Clubs by service projects this year"
            action={<ButtonLink href="/ag-dashboard/district" variant="ghost" size="small" trailingIcon={RiArrowRightLine}>Compare</ButtonLink>}
          />
          {leaders.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No clubs yet.</p>
          ) : (
            <ol className="m-0 list-none p-0">
              {leaders.map((c, i) => (
                <li key={c.clubId} className="grid grid-cols-[auto_auto_1fr] items-center gap-3 border-t border-separator-border py-3">
                  <span className="w-5 text-body-medium tabular-nums text-text-tertiary" aria-label={`Position ${i + 1}`}>{i + 1}</span>
                  <AgClubMark name={c.clubName} lead={i === 0} size={32} />
                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex justify-between gap-2 text-body-medium">
                      <span className="truncate text-text-primary">{c.clubName}</span>
                      <span className="whitespace-nowrap tabular-nums text-text-secondary">{fmtInt(c.totalProjects)} {c.totalProjects === 1 ? "project" : "projects"}</span>
                    </div>
                    <AgProgress value={(c.totalProjects / topProjects) * 100} label={`${c.clubName} projects against the leader`} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </AgCard>

        {/* Follow-ups: only facts the club data shows (expired websites, officer seats not assigned). */}
        <AgCard className="lg:col-span-6">
          <AgSectionHead
            title="Follow-ups"
            hint="Gaps the club data shows"
            action={<AgPill tone={followUps.length ? "warn" : "good"}>{followUps.length ? `${followUps.length} open` : "None open"}</AgPill>}
          />
          {followUps.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">Every club has a president, a secretary and no expired website.</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {followUps.map((f) => (
                <li key={f.title} className="flex items-start gap-3 border-t border-separator-border py-3">
                  <StatusDot color="yellow" className="mt-1.5" aria-hidden />
                  <div className="min-w-0">
                    <div className="text-body-semibold text-text-primary">{f.title}</div>
                    <div className="mt-0.5 text-body-regular text-text-secondary">{f.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AgCard>
      </AgBento>

      {/* Your clubs */}
      <section aria-labelledby="ag-your-clubs" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="ag-your-clubs" className="m-0 text-title-2-semibold text-text-primary">Your clubs</h2>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">{SORT_OPTIONS.find((o) => o.key === sort)?.caption}</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <SearchField
              aria-label="Search clubs"
              placeholder="Search clubs or presidents"
              value={search}
              onChange={(v) => { setSearch(v); setPage(1); }}
              className="min-w-0 flex-1 sm:w-[280px] sm:flex-none"
            />
            <Select
              aria-label="Sort clubs"
              className="w-[140px]"
              selectedKey={sort}
              onSelectionChange={(k) => { if (k != null) { setSort(k as SortKey); setPage(1); } }}
            >
              {SORT_OPTIONS.map((o) => <SelectItem key={o.key} id={o.key}>{o.label}</SelectItem>)}
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <p className="m-0 text-body-medium text-text-secondary">
              {search ? "No clubs match your search." : "No clubs assigned to you yet."}
            </p>
          </AgCard>
        ) : (
          <>
            <AgTable label="Your clubs">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, "text-center")}>Rank</th>
                  <th scope="col" className={agTh}>Club</th>
                  <th scope="col" className={agTh}>Officers</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Members</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Club service</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Projects</th>
                  <th scope="col" className={cx(agTh, "text-end")}>TRF</th>
                  <th scope="col" className={agTh}>Rotary.org</th>
                  <th scope="col" className={agTh}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.map((club) => (
                  <ClubRow
                    key={club.clubId}
                    club={club}
                    max={colMax}
                    navigating={navigatingClubId === club.clubId}
                    otherNavigating={navigatingClubId !== null && navigatingClubId !== club.clubId}
                    onNavigate={() => setNavigatingClubId(club.clubId)}
                  />
                ))}
              </tbody>
            </AgTable>
            {totalPages > 1 && <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />}
          </>
        )}
      </section>
    </AgPage>
  );
}
