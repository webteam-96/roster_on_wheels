"use client";

// AG "My Clubs" (owner 8 Dec: each tab shows its own figures). This page is the state of each club: officers in place,
// website, Rotary.org sync, and what needs following up (member counts are on Membership). Activity has its own tabs: membership movement on
// Membership, projects on Projects, monthly reports on E-Governance, targets (incl. Foundation giving) on Targets.
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowRightLine,
  RiBuilding2Line,
  RiDownloadLine,
  RiGlobalLine,
  RiRefreshLine,
  RiSearchLine,
  RiUserStarLine,
} from "@remixicon/react";
import { getAgDashboardClubs } from "@/services/api";
import type { AgClubsResponse, AgClubSummary } from "@/types/agDashboard";
import { exportToCSV } from "@/utils/csvExport";
import { fmtInt } from "@/components/dashboard/formatters";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import { StatCards, type Stat } from "@/components/application/dashboard/stat-cards";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgHero } from "../membership/agPageParts";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { useAgData } from "@/components/ag/useAgData";
import { cx } from "@/utils/cx";

const PAGE_SIZE = 20;

type SortKey = "name" | "attention";
const SORT_OPTIONS: { key: SortKey; label: string; caption: string }[] = [
  { key: "attention", label: "Needs attention", caption: "Clubs with the most open gaps first" },
  { key: "name", label: "Name", caption: "Sorted by name" },
];
/** Open gaps for a club: officer seats empty, website expired, not synced with Rotary.org. */
const gaps = (c: AgClubSummary) =>
  (c.presidentName ? 0 : 1) + (c.secretaryName ? 0 : 1) + (c.clubWebsiteStatus === "expired" ? 1 : 0) + (c.isSyncedFromRotaryOrg ? 0 : 1);
function sortClubs(clubs: AgClubSummary[], key: SortKey): AgClubSummary[] {
  const by: Record<SortKey, (a: AgClubSummary, b: AgClubSummary) => number> = {
    attention: (a, b) => gaps(b) - gaps(a),
    name: () => 0,
  };
  return [...clubs].sort((a, b) => by[key](a, b) || a.clubName.localeCompare(b.clubName));
}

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

/** One compact row per club (owner 2 Dec: cards grew too long once a group has many clubs). */
function ClubRow({ club, navigating, otherNavigating, onNavigate }: {
  club: AgClubSummary;
  navigating: boolean;
  otherNavigating: boolean;
  onNavigate: () => void;
}) {
  const href = `/ag-dashboard/clubs/${club.clubId}`;
  const open = gaps(club);
  return (
    <tr className={cx(otherNavigating && "pointer-events-none opacity-50")}>
      <th scope="row" className={cx(agTd, "text-start font-normal")}>
        <div className="flex min-w-[200px] items-center gap-3">
          <AgClubMark name={club.clubName} size={36} />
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
      <td className={cx(agTd, "max-w-[240px] text-body-2-medium")}>
        <div className="truncate"><span className="text-text-secondary">President </span>{club.presidentName || <span className="text-[#9F1239]">Not assigned</span>}</div>
        <div className="truncate"><span className="text-text-secondary">Secretary </span>{club.secretaryName || <span className="text-[#9F1239]">Not assigned</span>}</div>
      </td>
      <td className={cx(agTd, "whitespace-nowrap")}>
        {club.isSyncedFromRotaryOrg ? <AgPill tone="good">Synced</AgPill> : <AgPill tone="warn">Not synced</AgPill>}
      </td>
      <td className={cx(agTd, "whitespace-nowrap")}>
        {open === 0 ? <AgPill tone="good">All in order</AgPill> : <AgPill tone="warn">{open} open</AgPill>}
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
  const { yearId, ready } = useAgYearId();
  const [search, setSearch] = useState("");
  // The sort lives in the URL (?sort=) so Back from a club returns to the same order.
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const sortParam = searchParams.get("sort");
  const sort: SortKey = SORT_OPTIONS.some((o) => o.key === sortParam) ? (sortParam as SortKey) : "attention";
  const setSort = (k: SortKey) => {
    const next = new URLSearchParams(searchParams.toString());
    if (k === "attention") next.delete("sort"); else next.set("sort", k);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const [page, setPage] = useState(1);
  const [navigatingClubId, setNavigatingClubId] = useState<number | null>(null);

  const { data, error, loading } = useAgData<AgClubsResponse>(
    ready ? `ag-clubs:${yearId}:${selectedDistrictId}` : null,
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
  if (loading || !ready) return <AgPageSkeleton />;
  if (error) return <AgPage><AgError message="Failed to load AG clubs." /></AgPage>;
  if (!data) return null;

  const clubs = data.clubs;
  const n = clubs.length;
  const district = data.ag?.districtNumber || clubs[0]?.districtNumber;
  const seatsFilled = clubs.reduce((s, c) => s + (c.presidentName ? 1 : 0) + (c.secretaryName ? 1 : 0), 0);
  const synced = clubs.filter((c) => c.isSyncedFromRotaryOrg).length;
  const sitesActive = clubs.filter((c) => c.clubWebsiteStatus === "active").length;
  const expired = clubs.filter((c) => c.clubWebsiteStatus === "expired");
  const noPresident = clubs.filter((c) => !c.presidentName);
  const noSecretary = clubs.filter((c) => !c.secretaryName);
  const notSynced = clubs.filter((c) => !c.isSyncedFromRotaryOrg);
  const names = (list: AgClubSummary[]) => list.map((c) => c.clubName).join(", ");
  const followUps: { title: string; detail: string }[] = [
    ...(noPresident.length ? [{ title: `${noPresident.length} ${noPresident.length === 1 ? "club has" : "clubs have"} no president`, detail: names(noPresident) }] : []),
    ...(noSecretary.length ? [{ title: `${noSecretary.length} ${noSecretary.length === 1 ? "club has" : "clubs have"} no secretary`, detail: names(noSecretary) }] : []),
    ...expired.map((c) => ({ title: `${c.clubName}: website expired`, detail: "Renewal due" })),
    ...(notSynced.length ? [{ title: `${notSynced.length} ${notSynced.length === 1 ? "club is" : "clubs are"} not synced with Rotary.org`, detail: names(notSynced) }] : []),
  ];
  const of = (k: number) => `${fmtInt(k)} of ${fmtInt(n)}`;
  const kpis: Stat[] = [
    { icon: RiBuilding2Line, label: "Clubs", value: fmtInt(n), caption: "District", delta: district ? String(district) : "-", deltaColor: "neutral", tone: "blue" },
    { icon: RiUserStarLine, label: "Officer seats filled", value: `${fmtInt(seatsFilled)} of ${fmtInt(n * 2)}`, caption: "President and secretary", delta: seatsFilled === n * 2 ? "All filled" : `${n * 2 - seatsFilled} empty`, deltaColor: seatsFilled === n * 2 ? "lime" : "rose", tone: "blue" },
    { icon: RiRefreshLine, label: "Synced with Rotary.org", value: of(synced), caption: "Not synced", delta: fmtInt(n - synced), deltaColor: synced === n ? "lime" : "rose", tone: "blue" },
    { icon: RiGlobalLine, label: "Websites active", value: of(sitesActive), caption: "Expired", delta: fmtInt(expired.length), deltaColor: expired.length ? "rose" : "lime", tone: "blue" },
  ];

  const exportClubs = () => exportToCSV(
    sortClubs(clubs, sort).map((c) => ({
      clubName: c.clubName, president: c.presidentName || "Not assigned", secretary: c.secretaryName || "Not assigned",
      website: c.clubWebsiteStatus === "active" ? clubWebsiteUrl(c.clubWebsiteSubdomain) || "Active" : c.clubWebsiteStatus === "expired" ? "Expired" : "None",
      synced: c.isSyncedFromRotaryOrg ? "Synced" : "Not synced", open: gaps(c),
    })),
    `my_clubs_${data.ag?.yearLabel || "ry"}`,
    [
      { key: "clubName", label: "Club" }, { key: "president", label: "President" }, { key: "secretary", label: "Secretary" },
      { key: "website", label: "Website" }, { key: "synced", label: "Rotary.org" },
      { key: "open", label: "Open gaps" },
    ],
    { title: "My Clubs", subtitle: `AG ${data.ag?.name || "-"}, District ${district || "-"}, RY ${data.ag?.yearLabel || "-"}` },
  );

  return (
    <AgPage>
      <AgHero
        title="My Clubs"
        action={<Button variant="secondary" leadingIcon={RiDownloadLine} onClick={exportClubs} disabled={n === 0}>Export</Button>}
      />

      <StatCards variant="footer" stats={kpis} />

      {/* Follow-ups: only facts the club data shows. */}
      <AgCard>
        <AgSectionHead
          title="Follow-ups"
          hint="Gaps to raise with your clubs"
          action={<AgPill tone={followUps.length ? "warn" : "good"}>{followUps.length ? `${followUps.length} open` : "None open"}</AgPill>}
        />
        {followUps.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">Every club has a president and a secretary, a working website and a Rotary.org sync.</p>
        ) : (
          <ul className="m-0 grid list-none gap-x-8 p-0 md:grid-cols-2">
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
              className="w-[180px]"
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
                  <th scope="col" className={agTh}>Club</th>
                  <th scope="col" className={agTh}>Officers</th>
                  <th scope="col" className={agTh}>Rotary.org</th>
                  <th scope="col" className={agTh}>Gaps</th>
                  <th scope="col" className={agTh}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.map((club) => (
                  <ClubRow
                    key={club.clubId}
                    club={club}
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
