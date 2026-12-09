"use client";

// AG "My Clubs" (owner 9 Dec: one clean page, rich in data). One headline band for the group, follow-ups, ONE scorecard
// row per club (officers, members, attendance, monthly reports, projects, sync) in place of the four per-club tables the
// merged tabs had, then projects by month and by avenue (owner 9 Dec: no project list here; a club's projects are on its own page). Four AG endpoints, all prefetched.
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RiArrowRightLine, RiDownloadLine, RiGlobalLine, RiSearchLine } from "@remixicon/react";
import { getAgDashboardClubs, getAgDashboardEGovernance, getAgDashboardMembership, getAgDashboardProjects } from "@/services/api";
import type {
  AgClubsResponse, AgClubSummary, AgCmrClubRow, AgCmrMonth, AgEGovernanceResponse, AgMembershipClubRow,
  AgMembershipResponse, AgProjectsResponse,
} from "@/types/agDashboard";
import { exportToCSV } from "@/utils/csvExport";
import { fmtInt } from "@/components/dashboard/formatters";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Spinner } from "@/components/base/spinner/spinner";
import { OrdersChartCard } from "@/components/application/dashboard/orders-chart-card";
import { AgHero, HeroChip, HeroTile } from "../membership/agPageParts";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { useAgData } from "@/components/ag/useAgData";
import { monthsDue } from "@/components/ag/monthsDue";
import { cx } from "@/utils/cx";
import { parseMonthKey } from "../projects/AgProjects";

const PAGE_SIZE = 20;
const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const CMR_DOT: Record<AgCmrMonth["status"], { cls: string; word: string }> = {
  submitted: { cls: "bg-[#16A34A]", word: "sent" },
  late: { cls: "bg-[#D97706]", word: "sent late" },
  pending: { cls: "bg-[#F5B83D]", word: "saved, not sent" },
  not_started: { cls: "bg-separator-border", word: "not started" },
};

type Row = {
  club: AgClubSummary;
  mem?: AgMembershipClubRow;
  cmr?: AgCmrClubRow;
  projects: number;
  beneficiaries: number;
  reportsBehind: number;
  gaps: number;
};

type SortKey = "attention" | "name" | "members" | "growth" | "projects";
const SORT_OPTIONS: { key: SortKey; label: string; caption: string }[] = [
  { key: "attention", label: "Needs attention", caption: "Clubs with the most open gaps first" },
  { key: "members", label: "Members", caption: "Biggest clubs first" },
  { key: "growth", label: "Net growth", caption: "Biggest membership change first" },
  { key: "projects", label: "Projects", caption: "Most projects first" },
  { key: "name", label: "Name", caption: "Sorted by name" },
];
const SORTERS: Record<SortKey, (a: Row, b: Row) => number> = {
  attention: (a, b) => b.gaps - a.gaps,
  members: (a, b) => (b.mem?.members ?? b.club.members) - (a.mem?.members ?? a.club.members),
  growth: (a, b) => (b.mem?.netGrowth ?? 0) - (a.mem?.netGrowth ?? 0),
  projects: (a, b) => b.projects - a.projects,
  name: () => 0,
};

function WebsiteLine({ club }: { club: AgClubSummary }) {
  const url = clubWebsiteUrl(club.clubWebsiteSubdomain);
  // An active site shows its URL; one with an unusable subdomain must not claim a link we cannot build.
  if (club.clubWebsiteStatus === "active" && url) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="inline-flex max-w-full items-center gap-1.5 truncate rounded-sm text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        <RiGlobalLine className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
      </a>
    );
  }
  if (club.clubWebsiteStatus === "active") return <Chip variant="caption" color="lime">Website active</Chip>;
  if (club.clubWebsiteStatus === "expired") return <Chip variant="caption" color="rose">Website expired</Chip>;
  return <span className="text-text-tertiary">No website</span>;
}

/** The 12 report months as small squares: colour = status; grey after the due months. */
function ReportStrip({ cmr, due }: { cmr?: AgCmrClubRow; due: number }) {
  if (!cmr) return <span className="text-text-tertiary">-</span>;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-[3px]" role="img" aria-label={`Monthly reports: ${cmr.submitted} sent, ${due} due so far`}>
        {cmr.months.map((m) => {
          const dot = CMR_DOT[m.status] ?? CMR_DOT.not_started;
          const missing = m.status === "not_started" && m.month <= due;
          return (
            <span key={m.month} title={`${MONTHS[m.month - 1]}: ${missing ? "due, not sent" : dot.word}${m.submittedDate ? ` (${m.submittedDate})` : ""}`}
              className={cx("h-4 w-2.5 rounded-[3px]", missing ? "bg-[#FCA5A5]" : dot.cls)} />
          );
        })}
      </div>
      <span className="text-caption-1-medium text-text-secondary tabular-nums">{cmr.submitted} sent of {due} due</span>
    </div>
  );
}

function ScoreRow({ row, due, showMembers, showProjects, navigating, otherNavigating, onNavigate }: {
  row: Row; due: number; showMembers: boolean; showProjects: boolean;
  navigating: boolean; otherNavigating: boolean; onNavigate: () => void;
}) {
  const { club, mem } = row;
  const href = `/ag-dashboard/clubs/${club.clubId}`;
  const growth = mem?.netGrowth ?? 0;
  return (
    <tr className={cx(otherNavigating && "pointer-events-none opacity-50")}>
      <th scope="row" className={cx(agTd, "text-start font-normal")}>
        <div className="flex min-w-[220px] items-center gap-3">
          <AgClubMark name={club.clubName} size={36} />
          <div className="min-w-0">
            <Link href={href} onClick={onNavigate}
              className="block truncate rounded-sm text-body-semibold text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              {club.clubName}
            </Link>
            <div className="mt-0.5 min-w-0 text-caption-1-medium"><WebsiteLine club={club} /></div>
          </div>
        </div>
      </th>
      <td className={cx(agTd, "max-w-[220px] text-body-2-medium")}>
        <div className="truncate"><span className="text-text-secondary">President </span>{club.presidentName || <span className="text-[#9F1239]">Not assigned</span>}</div>
        <div className="truncate"><span className="text-text-secondary">Secretary </span>{club.secretaryName || <span className="text-[#9F1239]">Not assigned</span>}</div>
      </td>
      {showMembers && (
        <td className={cx(agTd, "whitespace-nowrap")}>
          <div className="flex items-baseline gap-2">
            <span className="text-title-3-semibold tabular-nums">{fmtInt(mem?.members ?? club.members)}</span>
            {mem && <span className={cx("text-body-2-semibold tabular-nums", growth > 0 ? "text-[#15803D]" : growth < 0 ? "text-[#B91C1C]" : "text-text-tertiary")}>
              {growth > 0 ? `+${growth}` : growth}
            </span>}
          </div>
          {mem && <div className="text-caption-1-medium text-text-secondary tabular-nums">{mem.joined} in · {mem.left} out</div>}
        </td>
      )}
      {showMembers && (
        <td className={cx(agTd, "w-36")}>
          {mem?.attendancePercent == null ? <span className="text-caption-1-medium text-text-tertiary">No meetings</span> : (
            <div className="flex flex-col gap-1.5">
              <span className="text-body-2-semibold tabular-nums">{mem.attendancePercent.toFixed(mem.attendancePercent < 10 ? 1 : 0)}%</span>
              <AgProgress value={mem.attendancePercent} label={`${club.clubName} attendance`} />
            </div>
          )}
        </td>
      )}
      <td className={agTd}><ReportStrip cmr={row.cmr} due={due} /></td>
      {showProjects && (
        <td className={cx(agTd, "whitespace-nowrap")}>
          <div className="text-title-3-semibold tabular-nums">{fmtInt(row.projects)}</div>
          <div className="text-caption-1-medium text-text-secondary tabular-nums">{fmtInt(row.beneficiaries)} served</div>
        </td>
      )}
      <td className={cx(agTd, "whitespace-nowrap")}>
        <div className="flex flex-col items-start gap-1.5">
          {club.isSyncedFromRotaryOrg ? <AgPill tone="good">Synced</AgPill> : <AgPill tone="warn">Not synced</AgPill>}
          {row.gaps === 0 ? <AgPill tone="good">All in order</AgPill> : <AgPill tone="warn">{row.gaps} open</AgPill>}
        </div>
      </td>
      <td className={cx(agTd, "w-24 text-end")}>
        {navigating
          ? <Spinner size="sm" aria-label={`Opening ${club.clubName}`} />
          : <ButtonLink href={href} onClick={onNavigate} variant="ghost" size="small" trailingIcon={RiArrowRightLine} aria-label={`Open ${club.clubName}`}>Open</ButtonLink>}
      </td>
    </tr>
  );
}

export default function AgMyClubs({ showMembers = true, showProjects = true }: { showMembers?: boolean; showProjects?: boolean }) {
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

  const scope = `${yearId}:${selectedDistrictId}`;
  const clubsRes = useAgData<AgClubsResponse>(ready ? `ag-clubs:${scope}` : null, () => getAgDashboardClubs(yearId, null, selectedDistrictId));
  const memRes = useAgData<AgMembershipResponse>(ready && showMembers ? `ag-membership:${scope}` : null, () => getAgDashboardMembership(yearId, null, selectedDistrictId));
  const egovRes = useAgData<AgEGovernanceResponse>(ready ? `ag-egov:${scope}` : null, () => getAgDashboardEGovernance(yearId, null, selectedDistrictId));
  const projRes = useAgData<AgProjectsResponse>(ready && showProjects ? `ag-projects:${scope}` : null, () => getAgDashboardProjects(yearId, null, selectedDistrictId));
  const data = clubsRes.data;
  const mem = memRes.data;
  const egov = egovRes.data;
  const proj = projRes.data;
  const due = monthsDue(data?.ag?.yearLabel);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const memBy = new Map(mem?.clubs.map((c) => [c.clubId, c]));
    const cmrBy = new Map(egov?.clubs.map((c) => [c.clubId, c]));
    const benBy = new Map<number, number>();
    proj?.projects.forEach((p) => benBy.set(p.clubId, (benBy.get(p.clubId) ?? 0) + (p.beneficiaries || 0)));
    return data.clubs.map((club) => {
      const cmr = cmrBy.get(club.clubId);
      const reportsBehind = cmr ? Math.max(0, due - cmr.months.filter((m) => m.month <= due && m.status !== "not_started" && m.status !== "pending").length) : 0;
      const gaps = (club.presidentName ? 0 : 1) + (club.secretaryName ? 0 : 1) + (club.clubWebsiteStatus === "expired" ? 1 : 0)
        + (club.isSyncedFromRotaryOrg ? 0 : 1) + (reportsBehind > 0 ? 1 : 0);
      return {
        club, mem: memBy.get(club.clubId), cmr,
        projects: proj ? proj.projects.filter((p) => p.clubId === club.clubId).length : club.totalProjects,
        beneficiaries: benBy.get(club.clubId) ?? 0, reportsBehind, gaps,
      };
    });
  }, [data, mem, egov, proj, due]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hits = q ? rows.filter((r) => r.club.clubName.toLowerCase().includes(q) || (r.club.presidentName || "").toLowerCase().includes(q)) : rows;
    return [...hits].sort((a, b) => SORTERS[sort](a, b) || a.club.clubName.localeCompare(b.club.clubName));
  }, [rows, search, sort]);

  const monthly = useMemo(() => (proj ? Object.entries(proj.monthlyProjectCounts)
    .map(([k, v]) => ({ ...parseMonthKey(k), v })).sort((a, b) => a.sort.localeCompare(b.sort)) : []), [proj]);
  const avenues = useMemo(() => {
    const m = new Map<string, number>();
    proj?.projects.forEach((p) => { const a = (p.avenue ?? "").trim() || "Other"; m.set(a, (m.get(a) ?? 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [proj]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Search and sort go back to page 1 in their handlers; a scope change with fewer clubs is clamped here.
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const busy = clubsRes.loading || (showMembers && memRes.loading) || egovRes.loading || (showProjects && projRes.loading);
  if (busy || !ready) return <AgPageSkeleton />;
  if (clubsRes.error) return <AgPage><AgError message="Failed to load AG clubs." /></AgPage>;
  if (!data) return null;

  const n = rows.length;
  const district = data.ag?.districtNumber || data.clubs[0]?.districtNumber;
  const yearLabel = data.ag?.yearLabel;
  const sent = egov?.clubs.reduce((s, c) => s + c.submitted, 0) ?? 0;
  const names = (list: Row[]) => list.map((r) => r.club.clubName).join(", ");
  const noPresident = rows.filter((r) => !r.club.presidentName);
  const noSecretary = rows.filter((r) => !r.club.secretaryName);
  const notSynced = rows.filter((r) => !r.club.isSyncedFromRotaryOrg);
  const behind = rows.filter((r) => r.reportsBehind > 0);
  const shrinking = rows.filter((r) => (r.mem?.netGrowth ?? 0) < 0);
  const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const followUps: { title: string; detail: string }[] = [
    ...(behind.length ? [{ title: `${plural(behind.length, "club is", "clubs are")} behind on monthly reports`, detail: behind.map((r) => `${r.club.clubName} (${r.reportsBehind} missing)`).join(", ") }] : []),
    ...(noPresident.length ? [{ title: `${plural(noPresident.length, "club has", "clubs have")} no president`, detail: names(noPresident) }] : []),
    ...(noSecretary.length ? [{ title: `${plural(noSecretary.length, "club has", "clubs have")} no secretary`, detail: names(noSecretary) }] : []),
    ...(shrinking.length ? [{ title: `${plural(shrinking.length, "club has", "clubs have")} fewer members than in July`, detail: names(shrinking) }] : []),
    ...rows.filter((r) => r.club.clubWebsiteStatus === "expired").map((r) => ({ title: `${r.club.clubName}: website expired`, detail: "Renewal due" })),
    ...(notSynced.length ? [{ title: `${plural(notSynced.length, "club is", "clubs are")} not synced with Rotary.org`, detail: names(notSynced) }] : []),
  ];

  const exportClubs = () => exportToCSV(
    filtered.map((r) => ({
      clubName: r.club.clubName, president: r.club.presidentName || "Not assigned", secretary: r.club.secretaryName || "Not assigned",
      members: r.mem?.members ?? r.club.members, joined: r.mem?.joined ?? "", left: r.mem?.left ?? "", net: r.mem?.netGrowth ?? "",
      attendance: r.mem?.attendancePercent == null ? "" : `${r.mem.attendancePercent}%`,
      reports: r.cmr ? `${r.cmr.submitted} of ${due}` : "", projects: r.projects, beneficiaries: r.beneficiaries,
      website: r.club.clubWebsiteStatus === "active" ? clubWebsiteUrl(r.club.clubWebsiteSubdomain) || "Active" : r.club.clubWebsiteStatus === "expired" ? "Expired" : "None",
      synced: r.club.isSyncedFromRotaryOrg ? "Synced" : "Not synced", open: r.gaps,
    })),
    `my_clubs_${yearLabel || "ry"}`,
    [
      { key: "clubName", label: "Club" }, { key: "president", label: "President" }, { key: "secretary", label: "Secretary" },
      { key: "members", label: "Members" }, { key: "joined", label: "Joined" }, { key: "left", label: "Left" }, { key: "net", label: "Net growth" },
      { key: "attendance", label: "Attendance" }, { key: "reports", label: "Monthly reports sent" }, { key: "projects", label: "Projects" },
      { key: "beneficiaries", label: "Beneficiaries" }, { key: "website", label: "Website" }, { key: "synced", label: "Rotary.org" },
      { key: "open", label: "Open gaps" },
    ],
    { title: "My Clubs", subtitle: `AG ${data.ag?.name || "-"}, District ${district || "-"}, RY ${yearLabel || "-"}` },
  );

  return (
    <AgPage>
      <AgHero
        chips={<>
          {yearLabel && <HeroChip dot="#F7A81B">RY {yearLabel}</HeroChip>}
          {district && <HeroChip>District {district}</HeroChip>}
          <HeroChip>{plural(n, "club", "clubs")}</HeroChip>
        </>}
        title="My Clubs"
        lead="Your clubs at a glance: people, monthly reports and service this Rotary year."
        action={<Button variant="secondary" leadingIcon={RiDownloadLine} onClick={exportClubs} disabled={n === 0}>Export</Button>}
      >
        {mem && <HeroTile label="Members" value={fmtInt(mem.totalMembers)} />}
        {mem && <HeroTile label="Attendance" value={mem.attendancePercent == null ? "-" : `${mem.attendancePercent}%`} />}
        {egov && <HeroTile label="Monthly reports" value={`${fmtInt(sent)} of ${fmtInt(n * due)}`} />}
        {proj && <HeroTile label="Service projects" value={fmtInt(proj.totalProjects)} />}
        <HeroTile label="Officers in place" value={`${fmtInt(n * 2 - noPresident.length - noSecretary.length)} of ${fmtInt(n * 2)}`} />
      </AgHero>

      {/* Follow-ups: only facts the club data shows. */}
      <AgCard>
        <AgSectionHead
          title="Follow-ups"
          hint="Gaps to raise with your clubs"
          action={<AgPill tone={followUps.length ? "warn" : "good"}>{followUps.length ? `${followUps.length} open` : "None open"}</AgPill>}
        />
        {followUps.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">Every club has its officers, its reports, a working website and a Rotary.org sync.</p>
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

      {/* One row per club: everything the four old tabs showed about it. */}
      <section aria-labelledby="ag-your-clubs" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="ag-your-clubs" className="m-0 text-title-2-semibold text-text-primary">Your clubs</h2>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">{SORT_OPTIONS.find((o) => o.key === sort)?.caption}</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <SearchField aria-label="Search clubs" placeholder="Search clubs or presidents" value={search}
              onChange={(v) => { setSearch(v); setPage(1); }} className="min-w-0 flex-1 sm:w-[280px] sm:flex-none" />
            <Select aria-label="Sort clubs" className="w-[180px]" selectedKey={sort}
              onSelectionChange={(k) => { if (k != null) { setSort(k as SortKey); setPage(1); } }}>
              {SORT_OPTIONS.filter((o) => (showMembers || (o.key !== "members" && o.key !== "growth")) && (showProjects || o.key !== "projects"))
                .map((o) => <SelectItem key={o.key} id={o.key}>{o.label}</SelectItem>)}
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <p className="m-0 text-body-medium text-text-secondary">{search ? "No clubs match your search." : "No clubs assigned to you yet."}</p>
          </AgCard>
        ) : (
          <>
            <AgTable label="Your clubs">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Club</th>
                  <th scope="col" className={agTh}>Officers</th>
                  {showMembers && <th scope="col" className={agTh}>Members</th>}
                  {showMembers && <th scope="col" className={agTh}>Attendance</th>}
                  <th scope="col" className={agTh}>Monthly reports</th>
                  {showProjects && <th scope="col" className={agTh}>Projects</th>}
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={agTh}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.map((row) => (
                  <ScoreRow key={row.club.clubId} row={row} due={due} showMembers={showMembers && !!mem} showProjects={showProjects && !!proj}
                    navigating={navigatingClubId === row.club.clubId}
                    otherNavigating={navigatingClubId !== null && navigatingClubId !== row.club.clubId}
                    onNavigate={() => setNavigatingClubId(row.club.clubId)} />
                ))}
              </tbody>
            </AgTable>
            {totalPages > 1 && <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />}
          </>
        )}
      </section>

      {showProjects && proj && proj.totalProjects > 0 && (
        <AgBento>
          {monthly.length > 0 && (
            <OrdersChartCard className="lg:col-span-7" title={`Projects logged, RY ${yearLabel}`} followHover={false}
              data={monthly.map((d) => ({ label: d.label, current: d.v, previous: 0 }))} />
          )}
          <AgCard className={monthly.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}>
            <AgSectionHead title="Projects by avenue" hint="Avenue of Service, this year" />
            <AgShareBar metric="Projects" total={fmtInt(proj.totalProjects)}
              items={avenues.map(([name, v]) => ({ id: name, name, value: v, display: fmtInt(v) }))} />
          </AgCard>
        </AgBento>
      )}

    </AgPage>
  );
}
