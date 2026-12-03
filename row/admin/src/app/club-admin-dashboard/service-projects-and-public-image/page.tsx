"use client";

// BoardUI edition (2026-12-02): AgCard / AgKpi / AgTable / Chip / Tabs / SegmentedControl / Button. Data and behaviour as before.
import { startTransition, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  RiArrowDownSLine, RiArrowRightSLine, RiDeleteBinLine, RiEdit2Line, RiEyeLine, RiPuzzleLine, RiRestartLine,
} from "@remixicon/react";
import { AlertTriangle } from "@/components/icons";
import ProjectDetailModal from "@/components/ProjectDetailModal";
import AlertModal from "@/components/AlertModal";
import AddToOrgConfirmDialog from "@/components/AddToOrgConfirmDialog";
import SyncProjectsToRotaryOrgCard from "@/components/dashboard/SyncProjectsToRotaryOrgCard";
import AgreeAddButton from "@/components/AgreeAddButton";
import { AGREE_MESSAGES } from "@/lib/agreeMessages";
import { useExtensionStatus } from "@/hooks/useExtensionStatus";
import { isFlowBotEnabled, AVENUE_LABELS, buildOrgExportFromDetail, triggerAddToOrg } from "@/lib/addToOrg";
import {
  getServiceProjectsAvenue,
  deleteProject,
  getProject,
  resetRotaryOrgSync,
} from "@/services/api";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { shortMoney } from "@/lib/currency";
import type {
  ServiceProjectsOverviewResponse,
  ServiceProjectsAvenueDetailResponse,
  ServiceProjectsProjectRow,
  ServiceProjectsMeetingRow,
} from "@/types/clubAdminDashboard";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AG, AgCard, AgError, AgKpi, AgPageSkeleton, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Counter } from "@/components/base/badges/counter";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Spinner } from "@/components/base/spinner/spinner";
import { Tab, TabList, Tabs } from "@/components/base/tabs/tabs";
import { cx } from "@/utils/cx";
// Base URL the RI Flow-Bot export uses to build absolute photo URLs for the extension.
const SYNC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// Tab order matches the on-screen pill bar in the screenshots
type AvenueTab = "all" | "club_service" | "community_service" | "vocational_service"
               | "international_service" | "new_generation_service"
               | "public_image_initiative";

const AVENUE_TABS: { key: AvenueTab; label: string }[] = [
  { key: "all",                     label: "All" },
  { key: "club_service",            label: "Club Service" },
  { key: "community_service",       label: "Community Service" },
  { key: "vocational_service",      label: "Vocational Service" },
  { key: "international_service",   label: "International Service" },
  { key: "new_generation_service",  label: "New Generation" },
  { key: "public_image_initiative", label: "Public Image" },
];

// Slug map used to build links into existing module pages
const SLUG_MAP: Record<string, string> = {
  club_service:            "club-service/v2",
  community_service:       "community-service/v2",
  vocational_service:      "vocational-service/v2",
  international_service:   "international-service/v2",
  new_generation_service:  "new-generation-service/v2",
  public_image_initiative: "public-image-initiative/v2",
};

const AVENUE_CHIP: Record<string, ChipColor> = {
  club_service:            "blue",
  community_service:       "lime",
  vocational_service:      "yellow",
  international_service:   "neutral",
  new_generation_service:  "purple",
  public_image_initiative: "orange",
};

function projectTypeChipColor(t: string): ChipColor {
  const lo = t.toLowerCase();
  if (lo.includes("one"))     return "blue";
  if (lo.includes("annual"))  return "yellow";
  return "neutral";
}

function attendanceTone(pct: number): AgTone {
  if (pct >= 75) return "good";
  if (pct >= 50) return "warn";
  return "bad";
}

// Whitelist guard — keeps URL params safe when reading ?tab=
function isAvenueTab(v: string | null): v is AvenueTab {
  return !!v && AVENUE_TABS.some((t) => t.key === v);
}

const num = cx(agTd, "text-end tabular-nums");

export default function ServiceProjectsAndPublicImagePage() {
  const { serviceProjectsOverview, status } = useClubAdminCache();
  const { selectedClubId, isSuperAdmin, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Initial tab is read from ?tab= — falls back to "all" when absent or unknown.
  const initialTab: AvenueTab = (() => {
    const t = searchParams?.get("tab");
    return isAvenueTab(t) ? t : "all";
  })();

  const [activeTab, setActiveTab] = useState<AvenueTab>(initialTab);
  // Year now comes from the global topbar selector via URL ?yearId= — local
  // dropdown removed per user request (2026-06-12, items #11 & #12).
  const urlYearStr = searchParams?.get("yearId");
  const yearId = urlYearStr ? parseInt(urlYearStr, 10) || null : null;
  const [avenueData, setAvenueData] = useState<ServiceProjectsAvenueDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep ?tab= in sync with the active tab. Uses router.replace so each tab
  // click does not push a new history entry. Omits ?tab= for "all" (default)
  // so the URL stays clean on first paint.
  const handleTabChange = (next: AvenueTab) => {
    startTransition(() => setActiveTab(next)); // a transition, so AgTabSwap crossfades the section
    const params = new URLSearchParams(Array.from(searchParams?.entries() ?? []));
    if (next === "all") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Overview is served from the context cache (prefetched at layout mount).
  const overview = serviceProjectsOverview;

  // Per-avenue cache keyed on `${tab}|${yearId}` so re-clicking a tab + year
  // combo doesn't re-hit the API, AND switching year naturally misses the
  // cache (the previous design used a separate invalidation useEffect which
  // raced the fetch effect — stale data leaked through when topbar year
  // changed while a non-All tab was active).
  const [avenueCache, setAvenueCache] = useState<Map<string, ServiceProjectsAvenueDetailResponse>>(
    () => new Map(),
  );
  // Club is part of the cache key so a multi-club admin swapping clubs never sees
  // another club's cached avenue data.
  const cacheKey = `${activeTab}|${yearId ?? 0}|${selectedClubId ?? 0}`;

  // Every avenue tab loads in the background once the page is open, so opening a tab shows it at once (owner 3 Dec:
  // no loading on tab switches). Same call and cache key as the effect below; a tab opened first wins.
  useEffect(() => {
    let cancelled = false;
    for (const t of AVENUE_TABS) {
      if (t.key === "all") continue;
      const k = `${t.key}|${yearId ?? 0}|${selectedClubId ?? 0}`;
      getServiceProjectsAvenue(t.key, yearId, selectedClubId)
        .then((d) => { if (!cancelled) setAvenueCache((prev) => (prev.has(k) ? prev : new Map(prev).set(k, d))); })
        .catch(() => { /* the tab shows its own error when opened */ });
    }
    return () => { cancelled = true; };
  }, [yearId, selectedClubId]);

  // Avenue detail loads when a non-All tab is selected. Cached results render
  // instantly; only a cache miss triggers a fresh fetch.
  useEffect(() => {
    if (activeTab === "all") { setAvenueData(null); setLoading(false); return; }
    const cached = avenueCache.get(cacheKey);
    if (cached) { setAvenueData(cached); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setAvenueData(null);
    getServiceProjectsAvenue(activeTab, yearId, selectedClubId)
      .then((d) => {
        if (cancelled) return;
        setAvenueData(d);
        setAvenueCache((prev) => {
          const next = new Map(prev);
          next.set(cacheKey, d);
          return next;
        });
      })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || "Failed to load avenue."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // avenueCache intentionally excluded — cache writes from a successful fetch
    // would otherwise re-run this effect and re-render twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, yearId, cacheKey]);

  // Called by AvenueSection after a successful delete — drops the cached copy
  // for the current tab+year combo and re-fetches so KPIs and rows are fresh.
  const refreshCurrentAvenue = useCallback(async () => {
    if (activeTab === "all") return;
    setAvenueCache((prev) => {
      const next = new Map(prev);
      next.delete(cacheKey);
      return next;
    });
    setLoading(true);
    try {
      const d = await getServiceProjectsAvenue(activeTab, yearId, selectedClubId);
      setAvenueData(d);
      setAvenueCache((prev) => {
        const next = new Map(prev);
        next.set(cacheKey, d);
        return next;
      });
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err?.response?.data?.message || "Failed to refresh avenue.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, yearId, cacheKey]);

  if (status === "loading" && !overview) return <AgPageSkeleton />;

  if (error) return <AgError message={error} />;
  if (status === "error" && !overview) return <AgError message="Failed to load." />;
  if (!overview) return null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader overview={overview} />
      {/* "Sync Projects to Rotary.org" also here (user 2026-11-26; the Dashboard keeps its card): to the right of the tabs,
          only on the avenues the extension syncs. The space is kept on every tab so nothing moves (phones: no empty gap). */}
      <div className="flex flex-wrap items-center gap-3">
        <AvenueTabBar active={activeTab} onChange={handleTabChange} />
        <div className="ml-auto flex items-center sm:min-h-13 max-sm:empty:hidden">
          {(isSuperAdmin || isAdmin) && activeTab in AVENUE_LABELS && activeTab !== "club_service" && (selectedClubId ?? (overview.club as any)?.clubId) && (
            <SyncProjectsToRotaryOrgCard compact clubId={Number(selectedClubId ?? (overview.club as any)?.clubId)} />
          )}
        </div>
      </div>

      <AgTabSwap id={activeTab}>
        {activeTab === "all" ? (
          <OverviewSection overview={overview} />
        ) : (
          <AvenueSection
            tab={activeTab}
            data={avenueData}
            loading={loading}
            yearId={yearId}
            clubId={overview.club.clubId}
            onRefresh={refreshCurrentAvenue}
          />
        )}
      </AgTabSwap>
    </div>
  );
}

// ── Top header ─────────────────────────────────────────────────────────

// AG design (owner 3 Dec): navy lead card with the year's totals; the avenue tabs and tables follow.
function PageHeader({ overview }: { overview: ServiceProjectsOverviewResponse }) {
  const k = overview.kpis;
  return (
    <AgHero
      chips={<>
        <HeroChip dot="#5EEAD4">RY {overview.club.yearLabel}</HeroChip>
        <HeroChip>Meetings held {fmtInt(k.meetingsHeld)}</HeroChip>
      </>}
      title="Service Projects & Public Image"
      lead={<>Every project {overview.club.clubName} ran this Rotary year across the avenues of service, and the people it reached.</>}
    >
      <HeroTile label="Projects" value={fmtInt(k.totalProjects)} sub="Across all avenues" />
      <HeroTile label="Beneficiaries" value={fmtInt(k.totalBeneficiaries)} sub="Lives impacted" />
      <HeroTile label="Project Cost" value={shortMoney(Number(k.totalCost), overview.targetCurrency)} sub="Amount invested" />
      <HeroTile label="Man Hours" value={fmtInt(k.totalManHours)} sub="Volunteer time" />
    </AgHero>
  );
}

// ── Horizontal tab bar ─────────────────────────────────────────────────

function AvenueTabBar({ active, onChange }: { active: AvenueTab; onChange: (k: AvenueTab) => void }) {
  // BoardUI underline tabs; each tab only switches the section below (no panels), the URL keeps ?tab=.
  return (
    <div className="min-w-0 overflow-x-auto">
      <Tabs selectedKey={active} onSelectionChange={(k) => onChange(k as AvenueTab)}>
        <TabList aria-label="Avenues" className="w-max">
          {AVENUE_TABS.map((t) => <Tab key={t.key} id={t.key}>{t.label}</Tab>)}
        </TabList>
      </Tabs>
    </div>
  );
}

/** One card with the figures side by side, hairline dividers between them (not a row of separate boxes). */
function KpiGrid({ items, className }: { items: { label: string; value: string; sub: string }[]; className: string }) {
  return (
    <AgCard padded={false}>
      <div className={cx("grid", className)}>
        {items.map((i) => (
          <div key={i.label} className="border-separator-border p-5 [&:not(:first-child)]:border-s max-sm:[&:nth-child(odd)]:border-s-0 max-sm:[&:nth-child(n+3)]:border-t">
            <AgKpi label={i.label} value={i.value} sub={i.sub} />
          </div>
        ))}
      </div>
    </AgCard>
  );
}

function SectionBar({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="m-0 text-headline-semibold text-text-primary">{title}</h3>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">{hint}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// ── "All" — overview KPIs + per-avenue summary table ────────────────────

function OverviewSection({ overview }: { overview: ServiceProjectsOverviewResponse }) {
  const k = overview.kpis;
  const byProjects = [...overview.avenues].sort((a, b) => b.projects - a.projects);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-7">
          <AgSectionHead title="Projects by Avenue" hint={`Highest first · ${overview.selectedYearLabel}`} />
          {byProjects.every((a) => a.projects === 0) ? (
            <p className="m-0 py-12 text-center text-body-regular text-text-secondary">No projects entered for this year yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={byProjects.length * 40 + 16}>
              <BarChart data={byProjects} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
                <CartesianGrid horizontal={false} stroke={AG.line} />
                <XAxis type="number" allowDecimals={false} hide />
                <YAxis type="category" dataKey="avenueName" width={130} tick={{ fontSize: 12, fill: AG.muted }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${AG.line}`, boxShadow: "none" }} cursor={false} />
                <Bar dataKey="projects" name="Projects" fill={AG.blue} radius={[0, 4, 4, 0]} barSize={18} isAnimationActive={false}>
                  <LabelList dataKey="projects" position="right" style={{ fontSize: 12, fill: AG.ink }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </AgCard>
        <AgCard className="lg:col-span-5">
          <AgSectionHead title="Where the money went" hint="Project cost by avenue" />
          {Number(k.totalCost) > 0 ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline gap-2">
                <span className="text-display-4-medium tabular-nums text-text-primary">{shortMoney(Number(k.totalCost), overview.targetCurrency)}</span>
                <span className="text-body-medium text-text-secondary">in total</span>
              </div>
              {/* Ranked list, not a legend: avenue names are long and must not truncate. */}
              <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
                {[...overview.avenues].filter((a) => a.cost > 0).sort((x, y) => y.cost - x.cost).map((a) => {
                  const share = (Number(a.cost) / Number(k.totalCost)) * 100;
                  return (
                    <li key={a.avenueKey} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-body-medium text-text-primary">{a.avenueName}</span>
                        <span className="shrink-0 text-body-semibold tabular-nums text-text-primary">
                          {shortMoney(Number(a.cost), overview.targetCurrency)}
                          <span className="ms-2 inline-block w-10 text-end text-body-2-medium text-text-secondary">{share < 1 ? "<1" : Math.round(share)}%</span>
                        </span>
                      </div>
                      <AgProgress value={share} label={`${a.avenueName}: ${Math.round(share)}% of project cost`} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="m-0 py-12 text-center text-body-regular text-text-secondary">No project cost recorded this year.</p>
          )}
        </AgCard>
      </div>

      <AgCard padded={false}>
        <SectionBar title="All Avenues" hint={`Summary by avenue · ${overview.selectedYearLabel}`} />
        <div className="px-6 pb-6">
          <AgTable label="All Avenues">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Avenue</th>
                <th scope="col" className={cx(agTh, "text-end")}>Projects</th>
                <th scope="col" className={cx(agTh, "text-end")}>Beneficiaries</th>
                <th scope="col" className={cx(agTh, "text-end")}>Cost</th>
                <th scope="col" className={cx(agTh, "text-end")}>Man-Hours</th>
              </tr>
            </thead>
            <tbody>
              {overview.avenues.map((a) => (
                <tr key={a.avenueKey}>
                  <td className={agTd}><Chip variant="caption" color={AVENUE_CHIP[a.avenueKey] ?? "neutral"}>{a.avenueName}</Chip></td>
                  <td className={num}>{fmtInt(a.projects)}</td>
                  <td className={num}>{a.beneficiaries > 0 ? fmtInt(a.beneficiaries) : "–"}</td>
                  <td className={num}>{a.cost > 0 ? shortMoney(Number(a.cost), overview.targetCurrency) : "–"}</td>
                  <td className={num}>{a.manHours > 0 ? fmtInt(a.manHours) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </div>
      </AgCard>
    </div>
  );
}

// ── Per-avenue section ─────────────────────────────────────────────────

function AvenueSection({
  tab, data, loading, yearId, clubId, onRefresh,
}: {
  tab: AvenueTab;
  data: ServiceProjectsAvenueDetailResponse | null;
  loading: boolean;
  yearId: number | null;
  clubId: number;
  onRefresh: () => Promise<void> | void;
}) {
  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }
  if (!data) return null;

  if (tab === "club_service") {
    return <ClubServiceSection data={data} yearId={yearId} clubId={clubId} onRefresh={onRefresh} />;
  }
  return <NonClubAvenueSection data={data} yearId={yearId} clubId={clubId} onRefresh={onRefresh} />;
}

// ── Row bits shared by the meeting, project and child rows ─────────────

/** View is always offered — a year you cannot edit is still a year you can read. Opens in place so the year
 *  selector and filters stay as the context you are reading the row in. Edit and Delete need rights for the year. */
function RowActions({ canManage, editHref, onView, onDelete, deleteLabel }: {
  canManage: boolean;
  editHref: string;
  onView: () => void;
  onDelete: () => void;
  deleteLabel: string;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button variant="ghost" size="small" iconOnly leadingIcon={RiEyeLine} onClick={onView} title="View" aria-label="View" />
      {canManage && (
        <ButtonLink href={editHref} variant="ghost" size="small" iconOnly leadingIcon={RiEdit2Line} title="Edit" aria-label="Edit" />
      )}
      {canManage && (
        <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} onClick={onDelete} title="Delete" aria-label={deleteLabel} />
      )}
    </div>
  );
}

function SyncCell({ row, canSync, isSuperAdmin, onSync, onReset }: {
  row: ServiceProjectsProjectRow;
  canSync: boolean;
  isSuperAdmin: boolean;
  onSync: () => void;
  onReset: () => void;
}) {
  if (row.syncedToOrg) {
    return (
      <span className="inline-flex items-center gap-1">
        <span title="Marked as added to Rotary International's Service Project Center"><AgPill tone="good">Synced</AgPill></span>
        {/* SuperAdmin only: clear the flag so the club can sync again. A club
            admin who finds a project marked Synced that never reached
            Rotary.org calls support, and support resets it here. */}
        {isSuperAdmin && (
          <Button variant="ghost" size="small" iconOnly leadingIcon={RiRestartLine} onClick={onReset}
            aria-label="Reset sync status" title="Reset sync status (SuperAdmin)" />
        )}
      </span>
    );
  }
  if (canSync) {
    return (
      <Button variant="ghost" size="xs" leadingIcon={RiPuzzleLine} onClick={onSync} aria-label="Sync to Rotary Org" title="Sync to Rotary Org">
        Sync
      </Button>
    );
  }
  return <span className="text-text-tertiary">–</span>;
}

/** Fixed bottom-right error note with a Dismiss button. */
function ErrorNote({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div role="alert" className="fixed right-6 bottom-6 z-50 flex items-center gap-2 rounded-2lg border border-separator-border bg-status-rose-background px-3 py-2 text-body-medium text-status-rose-text">
      {message}
      <Button variant="ghost" size="xs" onClick={onDismiss}>Dismiss</Button>
    </div>
  );
}

/** Page-level overlay between "user confirms Delete" and "list refresh done". */
function DeletingOverlay() {
  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40">
      <div className="flex items-center gap-3 rounded-2lg border border-border-button-default bg-background-primary-default px-5 py-4">
        <Spinner size="sm" aria-hidden />
        <span className="text-body-semibold text-text-primary">Deleting…</span>
      </div>
    </div>
  );
}

// ── Club Service: meetings ─────────────────────────────────────────────

function ClubServiceSection({
  data, yearId, clubId, onRefresh,
}: {
  data: ServiceProjectsAvenueDetailResponse;
  yearId: number | null;
  clubId: number;
  onRefresh: () => Promise<void> | void;
}) {
  const { canManage, editableYears, viewingYearLabel } =
    useAvenuePermissions(clubId, data.selectedYearId ?? yearId, data.availableYears);
  const k = data.kpis;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [deleteTarget, setDeleteTarget] = useState<ServiceProjectsMeetingRow | null>(null);
  // Read-only popup: the whole meeting, its documents and its photos (user 2026-10-05).
  const [viewTarget, setViewTarget] = useState<ServiceProjectsMeetingRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Shown as a page-level overlay between "user confirms Delete" and "list refresh done"
  // so the user sees a spinner rather than a silent gap while the API call + refetch run.
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const effectiveYearId = data.selectedYearId ?? yearId ?? 0;
    if (!effectiveYearId) {
      setDeleteError("Could not resolve the Rotary year for this record.");
      return;
    }
    setIsDeleting(true);
    try {
      await deleteProject(clubId, effectiveYearId, deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setDeleteError(err?.response?.data?.message || "Failed to delete meeting.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filtered = useMemo<ServiceProjectsMeetingRow[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.meetings;
    return data.meetings.filter((m) =>
      m.title.toLowerCase().includes(q) ||
      m.meetingType.toLowerCase().includes(q) ||
      m.date.toLowerCase().includes(q)
    );
  }, [data.meetings, search]);

  // Reset to page 1 when filter inputs change
  useEffect(() => { setPage(1); }, [search, data.selectedYearId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  // Encode the active tab in returnTo so V2 form Save/Back returns to this tab.
  const returnTo = encodeURIComponent(
    "/club-admin-dashboard/service-projects-and-public-image?tab=club_service",
  );
  // The year goes with it: the photo upload needs it, or a past-year admin is
  // allowed to add the project but refused its picture (uploadProjectImage).
  const addUrl = `/clubs/${clubId}/club-service/v2/add?returnTo=${returnTo}${(data.selectedYearId ?? yearId) ? `&yearId=${data.selectedYearId ?? yearId}` : ""}`;

  return (
    <div className="flex flex-col gap-5">
      {!canManage && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
      )}
      {/* Club Service KPIs — "Avg Attendance Stayed" and "Members on Roll"
          removed per user request 2026-06-12 (item #10). */}
      <KpiGrid
        className="grid-cols-2"
        items={[
          { label: "Meetings Held",  value: fmtInt(k.meetingsHeld ?? 0),                           sub: `RY ${data.selectedYearLabel || "–"}` },
          { label: "Avg Attendance", value: `${Math.round(Number(k.avgAttendancePercent ?? 0))}%`, sub: "Across meetings" },
        ]}
      />

      <AgCard padded={false}>
        <SectionBar title="Club Service" hint={`Meeting record · ${data.selectedYearLabel}`}>
          {/* Local YearSelect removed — use global topbar year selector. */}
          <SearchBox value={search} onChange={setSearch} />
          {canManage && (
            <AgreeAddButton message={AGREE_MESSAGES.club_service} href={addUrl} label="Add Club Service" />
          )}
        </SectionBar>

        <div className="px-6 pb-6">
          <AgTable label="Club Service meetings">
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-10")}>Sr</th>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={agTh}>Meeting Type</th>
                <th scope="col" className={agTh}>Type</th>
                <th scope="col" className={agTh}>Attendance</th>
                <th scope="col" className={agTh}>Att %</th>
                {/* One actions column. Delete used to be its own <th>, which left a
                    header with nothing under it whenever the year was read-only. */}
                <th scope="col" className={cx(agTh, "w-24 text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((m, i) => (
                <tr key={m.id}>
                  <td className={cx(agTd, "text-text-secondary")}>{m.sr ?? (safePage - 1) * PAGE_SIZE + i + 1}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}>{fmtDate(m.date)}</td>
                  <td className={agTd}><Chip variant="caption" color="blue">{m.meetingType || "–"}</Chip></td>
                  <td className={agTd}>{m.title || "–"}</td>
                  <td className={cx(agTd, "tabular-nums")} title={`${m.attendance} of ${m.membersOnRoll || 0} ${m.attendanceBase || "Total Members"}`}>
                    {m.attendance}/{m.membersOnRoll || "–"}
                    {m.attendanceBase === "BOD Members" && (
                      <span className="ml-1 text-caption-2-medium text-text-tertiary">BOD</span>
                    )}
                  </td>
                  <td className={agTd}>
                    <AgPill tone={attendanceTone(Number(m.attendancePercent))}>{Number(m.attendancePercent).toFixed(2)}%</AgPill>
                  </td>
                  <td className={agTd}>
                    <RowActions
                      canManage={canManage}
                      editHref={`/clubs/${clubId}/club-service/v2/${m.id}/edit?returnTo=${returnTo}&yearId=${data.selectedYearId ?? yearId ?? ""}`}
                      onView={() => setViewTarget(m)}
                      onDelete={() => setDeleteTarget(m)}
                      deleteLabel="Delete meeting"
                    />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className={cx(agTd, "py-8 text-center text-text-tertiary")}>No meetings recorded.</td></tr>
              )}
            </tbody>
          </AgTable>

          {filtered.length > PAGE_SIZE && (
            <Pagination className="mt-4" page={safePage} totalPages={totalPages} onChange={setPage} />
          )}
        </div>
      </AgCard>

      {/* Read-only detail popup. The attendance figures are handed over so the popup prints exactly
          what the row shows - BOD meetings against the board, everything else against the roll. */}
      <ProjectDetailModal
        clubId={clubId}
        yearId={Number(data.selectedYearId ?? yearId ?? 0)}
        projectId={viewTarget?.id ?? null}
        onClose={() => setViewTarget(null)}
        attendance={viewTarget ? {
          attended: viewTarget.attendance,
          base: viewTarget.membersOnRoll,
          baseLabel: viewTarget.attendanceBase || "Total Members",
          percent: Number(viewTarget.attendancePercent),
        } : null}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Meeting"
        description={<>
          Are you sure you want to delete this meeting
          {deleteTarget?.title ? <>: <span className="font-semibold text-foreground">{deleteTarget.title}</span></> : null}?
          This action cannot be undone.
        </>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleConfirmDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />

      {deleteError && <ErrorNote message={deleteError} onDismiss={() => setDeleteError(null)} />}

      {isDeleting && <DeletingOverlay />}
    </div>
  );
}

// ── Non-Club avenues: one-time / ongoing projects ──────────────────────


/**
 * Whether this dashboard section is editable for the year on screen.
 *
 * Admin rights are per Rotary year, so being a Club Admin is not enough — the
 * selected year has to be one this member holds. `canView` stays true either
 * way: a year you cannot edit is still a year you can read, and without it the
 * row loses its only way into the record.
 */
function useAvenuePermissions(
  clubId: number,
  selectedYearId: number | null | undefined,
  availableYears: { id: number; yearLabel: string }[],
) {
  const { user, isSuperAdmin } = useAuth();
  const rights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = canEditYear(rights, selectedYearId, isSuperAdmin);
  return {
    canManage,
    canView: true,
    editableYears: heldYearLabels(rights, availableYears.map((y) => ({ id: y.id, label: y.yearLabel }))),
    viewingYearLabel: availableYears.find((y) => y.id === selectedYearId)?.yearLabel,
  };
}

function NonClubAvenueSection({
  data, yearId, clubId, onRefresh,
}: {
  data: ServiceProjectsAvenueDetailResponse;
  yearId: number | null;
  clubId: number;
  onRefresh: () => Promise<void> | void;
}) {
  const { canManage, editableYears, viewingYearLabel } =
    useAvenuePermissions(clubId, data.selectedYearId ?? yearId, data.availableYears);
  const k = data.kpis;
  const [subTab, setSubTab] = useState<"one_time" | "ongoing">("one_time");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());
  const PAGE_SIZE = 20;
  const [deleteTarget, setDeleteTarget] = useState<ServiceProjectsProjectRow | null>(null);
  // Read-only popup with every field and every photo of the project (user 2026-10-05).
  const [viewTarget, setViewTarget] = useState<ServiceProjectsProjectRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Shown as a page-level overlay between "user confirms Delete" and "list refresh done"
  // so the user sees a spinner rather than a silent gap while the API call + refetch run.
  const [isDeleting, setIsDeleting] = useState(false);

  // ── RI Flow-Bot: per-project "Add to Rotary.org" sync (Thane City View only) ──
  // Mirrors the /clubs/[id]/…/v2 listing's sync button so club admins can push a
  // project to Rotary.org straight from this dashboard listing.
  const installed = useExtensionStatus();
  const { isSuperAdmin } = useAuth();
  const avenueLabel = AVENUE_LABELS[data.avenueKey];
  // Column renders only when the extension is installed,
  // on avenues the extension understands.
  // Sync button: extension installed + an avenue the extension understands.
  // Reset: SuperAdmin only, and it must work WITHOUT the extension - support clears the flag from
  // their own machine after a club reports a project that reads "Synced" but never reached
  // Rotary.org (user 2026-10-05). So the column also opens for a SuperAdmin.
  const canSync = isFlowBotEnabled(clubId) && installed === true && !!avenueLabel;
  const syncColumnVisible = canSync || (isSuperAdmin && !!avenueLabel);
  const [syncTarget, setSyncTarget] = useState<ServiceProjectsProjectRow | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<ServiceProjectsProjectRow | null>(null);
  const [resetting, setResetting] = useState(false);

  const handleSyncConfirm = async () => {
    const target = syncTarget;
    setSyncTarget(null); // close dialog first — see AddToOrgConfirmDialog pointer-events note
    const effectiveYearId = data.selectedYearId ?? yearId ?? 0;
    if (!target || !effectiveYearId || !avenueLabel) return;
    try {
      const detail = await getProject(clubId, effectiveYearId, target.id);
      const payload = buildOrgExportFromDetail(detail, avenueLabel, SYNC_API_URL);
      setTimeout(() => triggerAddToOrg(target.id, payload, clubId), 0);
    } catch {
      setSyncError("Failed to load project details for Rotary.org sync.");
    }
  };

  // SuperAdmin clears the flag; the row goes back to "Sync" and the club can send it again. The
  // confirm box warns about the duplicate, because Rotary.org has no update - a second sync of a
  // project that WAS published creates a second initiative there.
  const handleResetConfirm = async () => {
    const target = resetTarget;
    if (!target) return;
    setResetting(true);
    try {
      await resetRotaryOrgSync(target.id, clubId);
      setResetTarget(null);
      await onRefresh();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setSyncError(e?.response?.data?.message || "Could not reset the sync status.");
    } finally { setResetting(false); }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const effectiveYearId = data.selectedYearId ?? yearId ?? 0;
    if (!effectiveYearId) {
      setDeleteError("Could not resolve the Rotary year for this record.");
      return;
    }
    setIsDeleting(true);
    try {
      await deleteProject(clubId, effectiveYearId, deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setDeleteError(err?.response?.data?.message || "Failed to delete project.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Per user spec (2026-06-10): only Community Service + Public Image have a
  // meaningful one-time-vs-ongoing distinction. Vocational, International,
  // New Generation are meeting-style avenues — hide the filter chip + the
  // "Type" column for them. DB values stay intact (cleanup deferred).
  const showTypeFilter =
    data.avenueKey === "community_service" ||
    data.avenueKey === "public_image_initiative";

  // Ongoing list now contains parents + children (from backend). Split them
  // here so the table renders parents with an expand-toggle and groups
  // children underneath their parent. Matches V1 /clubs/[id]/projects layout.
  const ongoingParents = data.ongoingProjects.filter(
    (r) => !(r.parentProjectId != null && r.parentProjectId > 0),
  );
  const ongoingChildMap = new Map<number, ServiceProjectsProjectRow[]>();
  for (const r of data.ongoingProjects) {
    if (r.parentProjectId != null && r.parentProjectId > 0) {
      const arr = ongoingChildMap.get(r.parentProjectId) ?? [];
      arr.push(r);
      ongoingChildMap.set(r.parentProjectId, arr);
    }
  }

  // Source rows for the current sub-tab (PARENTS only — children expand inline).
  const rows = showTypeFilter
    ? (subTab === "one_time" ? data.oneTimeProjects : ongoingParents)
    : [...data.oneTimeProjects, ...ongoingParents];
  const filtered = useMemo<ServiceProjectsProjectRow[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.title.toLowerCase().includes(q) ||
      r.type.toLowerCase().includes(q)
    );
  }, [rows, search]);

  // Reset to page 1 when filter inputs or sub-tab change
  useEffect(() => { setPage(1); }, [search, subTab, data.selectedYearId, data.avenueKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const toggleExpand = (parentId: number) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  };

  // Encode the avenue tab key in returnTo so V2 form Save/Back returns here.
  const returnTo = encodeURIComponent(
    `/club-admin-dashboard/service-projects-and-public-image?tab=${data.avenueKey}`,
  );
  const slug = SLUG_MAP[data.avenueKey] ?? "projects";
  // The year goes with it: the photo upload needs it, or a past-year admin is
  // allowed to add the project but refused its picture (uploadProjectImage).
  const addUrl = `/clubs/${clubId}/${slug}/add?returnTo=${returnTo}${(data.selectedYearId ?? yearId) ? `&yearId=${data.selectedYearId ?? yearId}` : ""}`;
  const editHref = (id: number) => `/clubs/${clubId}/${slug}/${id}/edit?returnTo=${returnTo}&yearId=${data.selectedYearId ?? yearId ?? ""}`;
  const syncCell = (r: ServiceProjectsProjectRow) => (
    <td className={cx(agTd, "text-end")}>
      <SyncCell row={r} canSync={canSync} isSuperAdmin={isSuperAdmin} onSync={() => setSyncTarget(r)} onReset={() => setResetTarget(r)} />
    </td>
  );

  return (
    <div className="flex flex-col gap-5">
      {!canManage && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
      )}
      <KpiGrid
        className="grid-cols-2 lg:grid-cols-4"
        items={[
          { label: "Projects",      value: fmtInt(k.projects ?? 0),      sub: data.avenueName },
          { label: "Beneficiaries", value: fmtInt(k.beneficiaries ?? 0), sub: "Lives impacted" },
          { label: "Amount Spent",  value: shortMoney(Number(k.amountSpent ?? 0), data.targetCurrency), sub: "Project investment" },
          { label: "Man Hours",     value: fmtInt(k.manHours ?? 0),      sub: "Volunteer time" },
        ]}
      />

      <AgCard padded={false}>
        <SectionBar title={data.avenueName} hint={`Project records · ${data.selectedYearLabel}`}>
          {showTypeFilter && (
            <SegmentedControl
              aria-label="Project type"
              selectedKeys={[subTab]}
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k) setSubTab(k as "one_time" | "ongoing"); }}
            >
              {/* Short labels on phones so the control fits a 375 card */}
              <SegmentedControlItem id="one_time">One time<span className="max-sm:hidden"> Project</span></SegmentedControlItem>
              <SegmentedControlItem id="ongoing">Ongoing<span className="max-sm:hidden">/Repeat Projects</span></SegmentedControlItem>
            </SegmentedControl>
          )}
          {/* Local YearSelect removed — use global topbar year selector. */}
          <SearchBox value={search} onChange={setSearch} />
          {canManage && (
            <AgreeAddButton message={AGREE_MESSAGES[data.avenueKey] ?? ""} href={addUrl} label="Add Project" />
          )}
        </SectionBar>

        <div className="px-6 pb-6">
          <AgTable label={`${data.avenueName} projects`}>
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-10")}>Sr</th>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={agTh}>Title</th>
                {showTypeFilter && <th scope="col" className={agTh}>Type</th>}
                <th scope="col" className={cx(agTh, "text-end")}>Cost</th>
                <th scope="col" className={cx(agTh, "text-end")}>Direct Benf</th>
                <th scope="col" className={cx(agTh, "text-end")}>Man Hours</th>
                {/* One actions column. Delete used to be its own <th>, which left a
                    header with nothing under it whenever the year was read-only. */}
                <th scope="col" className={cx(agTh, "w-24 text-end")}>Actions</th>
                {syncColumnVisible && <th scope="col" className={cx(agTh, "w-16 text-end")}>Rotary.org</th>}
              </tr>
            </thead>
            <tbody>
              {visibleRows.flatMap((r, i) => {
                const children = ongoingChildMap.get(r.id) ?? [];
                const isOngoingParent =
                  showTypeFilter &&
                  subTab === "ongoing" &&
                  (r.parentProjectId == null || r.parentProjectId === 0);
                const childCount = isOngoingParent ? children.length : 0;
                const isExpanded = expandedParents.has(r.id);

                const parentRow = (
                  <tr key={r.id}>
                    <td className={cx(agTd, "text-text-secondary")}>{r.sr ?? (safePage - 1) * PAGE_SIZE + i + 1}</td>
                    <td className={cx(agTd, "whitespace-nowrap")}>{fmtDate(r.date)}</td>
                    <td className={cx(agTd, "text-body-semibold")}>{r.title || "–"}</td>
                    {showTypeFilter && (
                      <td className={agTd}>
                        {isOngoingParent ? (
                          childCount > 0 ? (
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => toggleExpand(r.id)}
                              aria-expanded={isExpanded}
                              trailingIcon={isExpanded ? RiArrowDownSLine : RiArrowRightSLine}
                            >
                              Ongoing <Counter className="ml-0.5">{childCount}</Counter>
                            </Button>
                          ) : (
                            <AgPill tone="good">Ongoing</AgPill>
                          )
                        ) : (
                          <Chip variant="caption" color={projectTypeChipColor(r.type)}>{r.type}</Chip>
                        )}
                      </td>
                    )}
                    <td className={cx(num, "whitespace-nowrap")}>{r.cost > 0 ? shortMoney(Number(r.cost), r.currency) : "–"}</td>
                    <td className={num}>{r.directBeneficiaries > 0 ? fmtInt(r.directBeneficiaries) : "–"}</td>
                    <td className={num}>{r.manHours > 0 ? fmtInt(r.manHours) : "–"}</td>
                    <td className={agTd}>
                      <RowActions canManage={canManage} editHref={editHref(r.id)} onView={() => setViewTarget(r)}
                        onDelete={() => setDeleteTarget(r)} deleteLabel="Delete project" />
                    </td>
                    {syncColumnVisible && syncCell(r)}
                  </tr>
                );

                if (!isOngoingParent || !isExpanded || childCount === 0) return [parentRow];

                const childRows = children.map((c) => (
                  <tr key={`child-${c.id}`} className="bg-background-secondary-default">
                    <td className={agTd}></td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(c.date)}</td>
                    <td className={agTd}>
                      <span className="mr-1 text-text-tertiary">↳</span>{c.title || "–"}
                    </td>
                    {showTypeFilter && (
                      <td className={agTd}><Chip variant="caption" color="yellow">Child</Chip></td>
                    )}
                    <td className={cx(num, "whitespace-nowrap text-text-secondary")}>{c.cost > 0 ? shortMoney(Number(c.cost), c.currency) : "–"}</td>
                    <td className={cx(num, "text-text-secondary")}>{c.directBeneficiaries > 0 ? fmtInt(c.directBeneficiaries) : "–"}</td>
                    <td className={cx(num, "text-text-secondary")}>{c.manHours > 0 ? fmtInt(c.manHours) : "–"}</td>
                    <td className={agTd}>
                      <RowActions canManage={canManage} editHref={editHref(c.id)} onView={() => setViewTarget(c)}
                        onDelete={() => setDeleteTarget(c)} deleteLabel="Delete project" />
                    </td>
                    {syncColumnVisible && syncCell(c)}
                  </tr>
                ));
                return [parentRow, ...childRows];
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={syncColumnVisible ? 11 : 10} className={cx(agTd, "py-8 text-center text-text-tertiary")}>No projects in this section.</td></tr>
              )}
            </tbody>
          </AgTable>

          {filtered.length > PAGE_SIZE && (
            <Pagination className="mt-4" page={safePage} totalPages={totalPages} onChange={setPage} />
          )}
        </div>
      </AgCard>

      <ProjectDetailModal
        clubId={clubId}
        yearId={Number(data.selectedYearId ?? yearId ?? 0)}
        projectId={viewTarget?.id ?? null}
        onClose={() => setViewTarget(null)}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Project"
        description={<>
          Are you sure you want to delete this project
          {deleteTarget?.title ? <>: <span className="font-semibold text-foreground">{deleteTarget.title}</span></> : null}?
          This action cannot be undone.
        </>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleConfirmDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />

      {deleteError && <ErrorNote message={deleteError} onDismiss={() => setDeleteError(null)} />}

      {isDeleting && <DeletingOverlay />}

      {/* RI Flow-Bot: confirm before handing the project to the extension. */}
      {/* SuperAdmin reset confirm. Spelled out because a reset + re-sync puts a SECOND
          initiative on Rotary.org when the first one really was published - support has to
          check there before confirming. */}
      {resetTarget && (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/40 p-4">
          <AgCard className="w-full max-w-md p-5" ariaLabel="Reset the Rotary.org sync status">
            <h3 className="m-0 text-headline-semibold text-text-primary">Reset the Rotary.org sync status?</h3>
            <p className="m-0 mt-1 text-body-regular text-text-secondary wrap-break-word">
              <span className="text-body-medium text-text-primary">{resetTarget.title || "This project"}</span> is marked{" "}
              <span className="text-body-medium text-status-lime-text">Synced</span>. Resetting puts the{" "}
              <span className="text-body-medium text-text-primary">Sync</span> button back so the club can send it to
              Rotary.org again.
            </p>
            <p className="m-0 mt-2 text-body-medium text-status-rose-text">
              Check on Rotary.org first. If the project is already published there, syncing again
              creates a duplicate that the club has to delete on Rotary.org.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResetTarget(null)} disabled={resetting}>Cancel</Button>
              <Button variant="danger" onClick={handleResetConfirm} disabled={resetting}>
                {resetting ? "Resetting…" : "OK, reset"}
              </Button>
            </div>
          </AgCard>
        </div>
      )}

      <AddToOrgConfirmDialog
        open={!!syncTarget}
        onCancel={() => setSyncTarget(null)}
        onConfirm={handleSyncConfirm}
      />

      {syncError && <ErrorNote message={syncError} onDismiss={() => setSyncError(null)} />}
    </div>
  );
}

// ── Small shared bits ──────────────────────────────────────────────────

function SearchBox({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  return (
    <SearchField aria-label="Search" placeholder="Search…" value={value} onChange={onChange} className="w-44" />
  );
}
