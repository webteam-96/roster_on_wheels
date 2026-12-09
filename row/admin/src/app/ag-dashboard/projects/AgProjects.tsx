"use client";

import { useEffect, useMemo, useState } from "react";
import { RiCloseLine } from "@remixicon/react";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { getAgDashboardProjects, getAgProjectDetail, getPhotoUrl } from "@/services/api";
import type { AgProjectsResponse, AgProjectRow, AgProjectDetail } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import { formatMoney, moneyTotals } from "@/lib/currency";
import { useAgData } from "@/components/ag/useAgData";
import agMotion from "@/components/ag/agMotion.module.css";
import { Pagination } from "@/components/base/pagination/pagination";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { ChevronSortDown } from "@/components/foundations/icons/chevrons";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { cx } from "@/utils/cx";
import { AgShareBar } from "@/components/ag/AgCharts";
import { OrdersChartCard } from "@/components/application/dashboard/orders-chart-card";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgSectionHead, type AgTone } from "@/components/ag/AgUi";
import {
  AgHero, FilterInput, FilterSelect, HeroChip, HeroTile,
} from "../membership/agPageParts";

// Wave 13A2: backend DTO carries a per-row `manHoursIsPending` flag that
// `AgProjectRow` (typings file) doesn't yet expose. We read it via a local
// extension type so this page stays self-contained.
type ProjectRowExt = AgProjectRow & { manHoursIsPending?: boolean };
const isManHoursPending = (r: AgProjectRow): boolean =>
  (r as ProjectRowExt).manHoursIsPending === true;

type SortKey = "date" | "cost" | "beneficiaries" | "manHours";

const PAGE_SIZE = 20;

// Backend emits monthly keys as "Jul 2025" already; we keep a fallback parser
// for the documented "MM-YYYY" alternate so the chart survives either contract.
const MONTH_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export function parseMonthKey(key: string): { label: string; sort: string } {
  // "Jul 2025"  → { label: "Jul 25", sort: "2025-07" }
  // "07-2025"   → same
  const m1 = /^([A-Za-z]{3})\s+(\d{4})$/.exec(key);
  if (m1) {
    const mIdx = MONTH_SHORT.findIndex((x) => x.toLowerCase() === m1[1].toLowerCase());
    const mm = (mIdx + 1).toString().padStart(2, "0");
    return { label: `${m1[1]} ${m1[2].slice(2)}`, sort: `${m1[2]}-${mm}` };
  }
  const m2 = /^(\d{1,2})[-\/](\d{4})$/.exec(key);
  if (m2) {
    const mIdx = Math.max(0, Math.min(11, parseInt(m2[1], 10) - 1));
    return { label: `${MONTH_SHORT[mIdx]} ${m2[2].slice(2)}`, sort: `${m2[2]}-${(mIdx+1).toString().padStart(2,"0")}` };
  }
  return { label: key, sort: key };
}

/** "2026-07" from a row date, for the Month filter; "" when the date is missing or unreadable. */
function monthOf(date?: string | null): string {
  if (!date) return "";
  const m = /^(\d{4})-(\d{2})/.exec(date);
  return m ? `${m[1]}-${m[2]}` : "";
}
const monthLabel = (ym: string) => `${MONTH_SHORT[parseInt(ym.slice(5), 10) - 1]} ${ym.slice(0, 4)}`;

function fundingTone(funding: string): AgTone {
  const f = (funding || "").toLowerCase();
  if (f.includes("self")) return "good";
  if (f.includes("global")) return "warn";
  if (f.includes("district")) return "info";
  return "neutral";
}

function avenueTone(avenue: string): AgTone {
  const a = (avenue || "").toLowerCase();
  if (a.includes("community")) return "info";
  if (a.includes("international")) return "good";
  if (a.includes("generation") || a.includes("youth")) return "warn";
  return "neutral";
}

function FundingPill({ funding }: { funding: string }) {
  return <AgPill tone={fundingTone(funding)}>{funding || "–"}</AgPill>;
}

const dashEl = <span className="text-text-tertiary">–</span>;
const PendingPill = () => <AgPill tone="warn">Pending</AgPill>;

/** BoardUI sortable header label: the data-table's chevron, pointing up when ascending. */
function SortLabel({ label, dir, end = false }: { label: string; dir?: "ascending" | "descending"; end?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-0.5", end && "w-full justify-end")}>
      {label}
      <ChevronSortDown
        aria-hidden
        className={cx("size-6 shrink-0 transition-[transform,color] duration-150", dir === "ascending" && "rotate-180", dir ? "text-text-secondary" : "text-text-tertiary")}
      />
    </span>
  );
}

/* ── Project detail popup ─────────────────────────────────────────── */
function DetailField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-caption-1-medium text-text-secondary">{label}</div>
      <div className="mt-0.5 wrap-break-word text-body-medium text-text-primary">{children}</div>
    </div>
  );
}

function ProjectDetailModal({
  row, yearId, districtId, onClose,
}: {
  row: AgProjectRow;
  yearId: number | null;
  districtId: number | null;
  onClose: () => void;
}) {
  const detailYear = row.yearId || yearId;
  const res = useAgData<AgProjectDetail>(
    `ag-project:${row.projectId}:${detailYear}:${districtId}`,
    () => getAgProjectDetail(row.projectId, detailYear, districtId),
  );
  const detail = res.data;
  const loading = res.loading;
  const errObj = res.error as { response?: { data?: { message?: string } } } | null;
  const err = errObj ? errObj.response?.data?.message || "Failed to load project details." : null;
  const [lightbox, setLightbox] = useState<string | null>(null);

  // Esc closes the lightbox first, then the modal — a click-anywhere overlay alone
  // strands keyboard users.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (lightbox) setLightbox(null); else onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, lightbox]);

  // Fall back to the list row while the detail loads, so the popup is never empty.
  const d = detail;

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ag-project-detail-title"
    >
      <div
        className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2lg bg-background-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-separator-border bg-background-full px-6 py-4">
          <div className="min-w-0">
            <h2 id="ag-project-detail-title" className="m-0 text-title-3-semibold text-text-primary">{d?.title || row.title}</h2>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">
              {d?.clubName || row.clubName}
              {d?.yearLabel ? ` · RY ${d.yearLabel}` : ""}
            </p>
          </div>
          <IconButton icon={RiCloseLine} aria-label="Close" onClick={onClose} />
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2" aria-busy="true" aria-label="Loading">
            {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
          </div>
        ) : err ? (
          <div className="p-6"><AgError message={err} /></div>
        ) : (
          <div className={agMotion.fadeIn}>
            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
              <DetailField label="Club">{d?.clubName || row.clubName || dashEl}</DetailField>
              <DetailField label="Date">{d?.date ? fmtDate(d.date) : row.date ? fmtDate(row.date) : dashEl}</DetailField>
              <DetailField label="Avenue of Service">{d?.avenue || row.avenue || dashEl}</DetailField>
              <DetailField label="Area of Focus">{d?.areaOfFocus || row.areaOfFocus || dashEl}</DetailField>
              <DetailField label="Location">{d?.location || dashEl}</DetailField>
              <DetailField label="Funding"><FundingPill funding={d?.funding || row.funding} /></DetailField>
              <DetailField label="Cost">
                {(d?.cost ?? row.cost) > 0 ? formatMoney(d?.cost ?? row.cost, d?.currency ?? row.currency) : dashEl}
              </DetailField>
              <DetailField label="Beneficiaries">
                {(d?.beneficiaries ?? row.beneficiaries) > 0 ? fmtInt(d?.beneficiaries ?? row.beneficiaries) : dashEl}
              </DetailField>
              <DetailField label="Man Hours">
                {d?.manHoursIsPending ?? isManHoursPending(row)
                  ? <PendingPill />
                  : (d?.manHours ?? row.manHours) > 0 ? fmtInt(d?.manHours ?? row.manHours) : dashEl}
              </DetailField>
              <DetailField label="Rotarians">{(d?.rotariansInvolved ?? 0) > 0 ? fmtInt(d!.rotariansInvolved) : dashEl}</DetailField>
              <DetailField label="Rotaractors">{(d?.rotaractorsInvolved ?? 0) > 0 ? fmtInt(d!.rotaractorsInvolved) : dashEl}</DetailField>
              <DetailField label="RCC">{(d?.rccInvolved ?? 0) > 0 ? fmtInt(d!.rccInvolved) : dashEl}</DetailField>
              <DetailField label="Project Type">{d?.projectType ? (d.projectType === "one_time" ? "One Time Project" : "Ongoing / Repeat Project") : dashEl}</DetailField>
              <DetailField label="Joint Project">
                {d?.isJointProject
                  ? `Yes${d.coHostName ? `: with ${d.coHostName}` : ""}${d.clubRole ? ` (${d.clubRole})` : ""}`
                  : "No"}
              </DetailField>
            </div>

            {d?.description && (
              <div className="px-6 pb-6">
                <DetailField label="Description">
                  <p className="m-0 whitespace-pre-wrap">{d.description}</p>
                </DetailField>
              </div>
            )}

            <div className="px-6 pb-6">
              <div className="mb-2 text-caption-1-medium text-text-secondary">
                Photos {d?.photos?.length ? `(${d.photos.length})` : ""}
              </div>
              {!d?.photos || d.photos.length === 0 ? (
                <p className="m-0 text-body-regular text-text-secondary">No photos uploaded for this project.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {d.photos.map((ph, i) => (
                    <button aria-label={ph.description || "View photo"}
                      key={i}
                      type="button"
                      onClick={() => setLightbox(getPhotoUrl(ph.url))}
                      className="group relative block aspect-4/3 cursor-pointer overflow-hidden rounded-2lg border border-separator-border bg-background-secondary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                      title={ph.description || "View photo"}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getPhotoUrl(ph.url)}
                        alt={ph.description || "Project photo"}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                      {ph.isPrimary && (
                        <span className="absolute left-1.5 top-1.5"><AgPill tone="info">Primary</AgPill></span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Full-size photo view */}
      {lightbox && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => { e.stopPropagation(); setLightbox(null); }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="Project photo" className="max-h-full max-w-full rounded-2lg object-contain" />
          <div className="absolute end-4 top-4" onClick={(e) => e.stopPropagation()}>
            <IconButton icon={RiCloseLine} aria-label="Close photo" onClick={() => setLightbox(null)} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AgProjectsPage() {
  const { selectedDistrictId } = useAuth();
  const { yearId, ready } = useAgYearId();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [avenue, setAvenue] = useState<string>("all");
  const [club, setClub] = useState<string>("all");
  const [funding, setFunding] = useState<string>("all");
  const [month, setMonth] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [detailRow, setDetailRow] = useState<AgProjectRow | null>(null);

  const { data, error, loading } = useAgData<AgProjectsResponse>(
    ready ? `ag-projects:${yearId}:${selectedDistrictId}` : null,
    () => getAgDashboardProjects(yearId, null, selectedDistrictId),
  );

  // Wave 13A2 root-level Pending flag: backend supplies it per-row only, so we
  // derive a root flag as "every row reports manHoursIsPending" (and at least
  // one row exists). When that holds, the Man Hours KPI shows "Pending".
  const rootManHoursPending = useMemo(() => {
    if (!data || data.projects.length === 0) return false;
    return data.projects.every(isManHoursPending) || (data.totalManHours ?? 0) === 0;
  }, [data]);

  const clubsList = useMemo(() => (data ? Array.from(new Set(data.projects.map((p) => p.clubName))) : []), [data]);

  const clubBarData = useMemo(() => {
    if (!data) return [];
    return Object.entries(data.clubProjectCounts)
      .map(([name, count]) => ({ name, projects: count }))
      .sort((a, b) => b.projects - a.projects);
  }, [data]);

  const monthlyData = useMemo(() => {
    if (!data) return [];
    return Object.entries(data.monthlyProjectCounts)
      .map(([key, val]) => {
        const { label, sort } = parseMonthKey(key);
        return { month: label, sortKey: sort, projects: val };
      })
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [data]);

  // Filter options come from the data itself, so only values these clubs actually
  // have are offered — no dead options.
  const { avenueCounts, fundingOptions, monthOptions } = useMemo(() => {
    const av = new Map<string, number>();
    const fu = new Set<string>();
    const mo = new Set<string>();
    data?.projects.forEach((p) => {
      const a = (p.avenue ?? "").trim();
      if (a) av.set(a, (av.get(a) ?? 0) + 1);
      const f = (p.funding ?? "").trim();
      if (f) fu.add(f);
      const m = monthOf(p.date);
      if (m) mo.add(m);
    });
    return {
      avenueCounts: Array.from(av.entries()).sort(([a], [b]) => a.localeCompare(b)),
      fundingOptions: Array.from(fu).sort(),
      monthOptions: Array.from(mo).sort(),
    };
  }, [data]);
  const noAvenueCount = data ? data.projects.filter((p) => !(p.avenue ?? "").trim()).length : 0;

  const filteredRows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.projects.filter((r) => {
      if (avenue !== "all") {
        if (avenue === "(none)") { if ((r.avenue ?? "").trim()) return false; }
        else if ((r.avenue ?? "").trim() !== avenue) return false;
      }
      if (club !== "all" && r.clubName !== club) return false;
      if (funding !== "all" && (r.funding ?? "").trim() !== funding) return false;
      if (month !== "all" && monthOf(r.date) !== month) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.clubName.toLowerCase().includes(q) ||
        (r.avenue ?? "").toLowerCase().includes(q) ||
        (r.funding ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, search, avenue, club, funding, month]);

  // Default sort: newest date first. Cost sorts by the raw amount, whatever its currency.
  const sortedRows = useMemo(() => {
    const val = (r: AgProjectRow): number =>
      sortKey === "date" ? (r.date ? new Date(r.date).getTime() : 0)
      : sortKey === "manHours" ? (isManHoursPending(r) ? -1 : r.manHours || 0)
      : (r[sortKey] || 0);
    return [...filteredRows].sort((a, b) => (sortDir === "asc" ? val(a) - val(b) : val(b) - val(a)));
  }, [filteredRows, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // A filter change goes back to page 1.
  const withPageReset = (set: (v: string) => void) => (v: string) => { set(v); setPage(1); };

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir("desc"); }
    setPage(1);
  };

  if (loading || !ready) return <AgPageSkeleton />;
  if (error) {
    return <AgPage><AgError message="Failed to load projects." /></AgPage>;
  }
  if (!data) return null;

  const yearLabel = data.ag?.yearLabel || "–";
  const clubWord = `club${clubsList.length === 1 ? "" : "s"}`;
  const perProject = (n: number) => (data.totalProjects > 0 ? fmtInt(Math.round(n / data.totalProjects)) : null);
  const benPer = perProject(data.totalBeneficiaries);
  const hoursPer = perProject(data.totalManHours ?? 0);
  const filtered = !!search || avenue !== "all" || club !== "all" || funding !== "all" || month !== "all";

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {yearLabel}</HeroChip>
          {data.ag?.districtNumber && <HeroChip>District {data.ag.districtNumber}</HeroChip>}
        </>}
        title="Service Projects"
        lead={`All projects logged by your ${clubsList.length} ${clubWord} this year.`}
      >
        <HeroTile label="Projects" value={fmtInt(data.totalProjects)} sub={`Across ${clubsList.length} ${clubWord}`} />
        <HeroTile label="Beneficiaries" value={fmtInt(data.totalBeneficiaries)} sub={benPer ? `About ${benPer} per project` : "People directly served"} />
        <HeroTile
          label="Volunteer hours"
          value={rootManHoursPending ? "Pending" : fmtInt(data.totalManHours)}
          sub={rootManHoursPending ? "Awaiting data column" : hoursPer ? `About ${hoursPer} per project` : "Volunteer time logged"}
        />
        <HeroTile label={`Project spend (${data.targetCurrency})`} value={formatMoney(data.totalCost, data.targetCurrency)} sub="Combined project spend" />
      </AgHero>

      <AgBento>
        <AgCard className="lg:col-span-6">
          <AgSectionHead title="Projects by club" hint="Total executed this year" />
          <AgShareBar
            metric="Projects"
            total={fmtInt(clubBarData.reduce((t, c) => t + c.projects, 0))}
            items={clubBarData.map((c) => ({ id: c.name, name: c.name, value: c.projects, display: fmtInt(c.projects) }))}
          />
        </AgCard>
        {monthlyData.length === 0 ? (
          <AgCard className="lg:col-span-6">
            <AgSectionHead title="Monthly trend" hint={`Projects logged per month (RY ${yearLabel})`} />
            <p className="m-0 text-body-regular text-text-secondary">No monthly data.</p>
          </AgCard>
        ) : (
          // BoardUI chart card; headline stays on the year total, a hovered month shows in its tooltip.
          <OrdersChartCard
            className="lg:col-span-6"
            title={`Projects logged, RY ${yearLabel}`}
            followHover={false}
            data={monthlyData.map((d) => ({ label: d.month, current: d.projects, previous: 0 }))}
          />
        )}
      </AgBento>

      <AgCard>
        <AgSectionHead
          title="All projects"
          hint={`Showing ${sortedRows.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1} to ${Math.min(safePage * PAGE_SIZE, sortedRows.length)} of ${sortedRows.length} project${sortedRows.length === 1 ? "" : "s"}${filtered ? ` · filtered from ${data.projects.length}` : ""}. Select a project for funding, man hours and full details.`}
        />
        {/* BoardUI segmented control: one avenue at a time, counts beside each */}
        <div className="mb-3 overflow-x-auto">
          <SegmentedControl
            aria-label="Avenue of service"
            selectedKeys={[avenue]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) withPageReset(setAvenue)(String(k)); }}
          >
            <SegmentedControlItem id="all">All · {fmtInt(data.projects.length)}</SegmentedControlItem>
            {avenueCounts.map(([a, n]) => <SegmentedControlItem key={a} id={a}>{a} · {fmtInt(n)}</SegmentedControlItem>)}
            {noAvenueCount > 0 && <SegmentedControlItem id="(none)">No avenue set · {fmtInt(noAvenueCount)}</SegmentedControlItem>}
          </SegmentedControl>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          <FilterInput label="Search projects, clubs" value={search} onChange={withPageReset(setSearch)} />
          <FilterSelect label="Club" value={club} onChange={withPageReset(setClub)}
            options={[{ value: "all", label: "All clubs" }, ...clubsList.map((c) => ({ value: c, label: c }))]} />
          <FilterSelect label="Funding" value={funding} onChange={withPageReset(setFunding)}
            options={[{ value: "all", label: "All funding" }, ...fundingOptions.map((f) => ({ value: f, label: f }))]} />
          <FilterSelect label="Month" value={month} onChange={withPageReset(setMonth)}
            options={[{ value: "all", label: "All months" }, ...monthOptions.map((m) => ({ value: m, label: monthLabel(m) }))]} />
        </div>

        {/* BoardUI table (React Aria): sortable headers, the whole row opens the project (click, Enter or Space).
            Funding and man hours live in the project details. */}
        <div className="overflow-hidden rounded-2lg border border-separator-border">
          <Table
            aria-label="All projects"
            selectionMode="none"
            className="min-w-[720px]"
            sortDescriptor={{ column: sortKey, direction: sortDir === "asc" ? "ascending" : "descending" }}
            onSortChange={(d) => toggleSort(d.column as SortKey)}
          >
            <TableHeader>
              <TableColumn id="project" isRowHeader className="w-full">Project</TableColumn>
              <TableColumn id="date" allowsSorting className="w-[120px]">
                {({ sortDirection }) => <SortLabel label="Date" dir={sortKey === "date" ? sortDirection : undefined} />}
              </TableColumn>
              <TableColumn id="avenue" className="w-[160px]">Avenue</TableColumn>
              <TableColumn id="cost" allowsSorting className="w-[140px] text-end!">
                {({ sortDirection }) => <SortLabel label="Cost" end dir={sortKey === "cost" ? sortDirection : undefined} />}
              </TableColumn>
              <TableColumn id="beneficiaries" allowsSorting className="w-[110px] text-end!">
                {({ sortDirection }) => <SortLabel label="People" end dir={sortKey === "beneficiaries" ? sortDirection : undefined} />}
              </TableColumn>
            </TableHeader>
            <TableBody
              items={pageRows.map((row, idx) => ({ ...row, key: `${row.projectId}-${idx}-${safePage}` }))}
              renderEmptyState={() => (
                <div className="px-6 py-10 text-center text-body-medium text-text-secondary">
                  {filtered ? "No projects match these filters." : "No projects yet."}
                </div>
              )}
            >
              {(row) => (
                <TableRow id={row.key} onAction={() => setDetailRow(row)} className="cursor-pointer hover:bg-background-secondary-hover">
                  <TableCell>
                    <div className="flex min-w-0 max-w-[460px] flex-col gap-1">
                      <span className="truncate text-body-semibold text-text-primary" title={row.title}>{row.title}</span>
                      <span className="flex min-w-0 items-center gap-1.5 text-caption-1-medium text-text-secondary">
                        <AgClubMark name={row.clubName} size={20} />
                        <span className="truncate" title={row.clubName}>{row.clubName}</span>
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-text-secondary!">{fmtDate(row.date)}</TableCell>
                  <TableCell>{row.avenue ? <AgPill tone={avenueTone(row.avenue)}>{row.avenue}</AgPill> : dashEl}</TableCell>
                  <TableCell className="text-end tabular-nums">{row.cost > 0 ? formatMoney(row.cost, row.currency) : dashEl}</TableCell>
                  <TableCell className="text-end tabular-nums">{row.beneficiaries > 0 ? fmtInt(row.beneficiaries) : dashEl}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {pageRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border bg-background-secondary-default px-3 py-2.5 text-body-medium">
              <span className="text-text-secondary">Page totals ({pageRows.length} project{pageRows.length === 1 ? "" : "s"})</span>
              <span className="flex flex-wrap gap-5 tabular-nums text-text-primary">
                <span><span className="text-text-secondary">Cost </span>{moneyTotals(pageRows.map((r) => ({ amount: r.cost, currency: r.currency })), formatMoney)}</span>
                <span><span className="text-text-secondary">People </span>{fmtInt(pageRows.reduce((s, r) => s + (r.beneficiaries || 0), 0))}</span>
              </span>
            </div>
          )}
        </div>

        {sortedRows.length > 0 && totalPages > 1 && (
          <div className="mt-4">
            <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
          </div>
        )}
      </AgCard>

      {detailRow && (
        <ProjectDetailModal
          row={detailRow}
          yearId={yearId}
          districtId={selectedDistrictId}
          onClose={() => setDetailRow(null)}
        />
      )}
    </AgPage>
  );
}
