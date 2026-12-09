"use client";
import { Button } from "@/components/base/buttons/button";

/**
 * Public Image Initiative v2 listing.
 *
 * Visuals mirror the Club Admin Dashboard's NonClubAvenueSection (KPI tiles,
 * one-time/ongoing sub-tab strip, dense table with colored type chips). The
 * data still comes from the existing v1 API endpoints (getProjects +
 * getProjectYears + getClub).
 *
 * Preserved from v1:
 *   - Project type filter (all / one_time / ongoing_repeat).
 *   - Expandable-parent rows: ongoing parents collapse/expand to show child
 *     sub-projects (parent/child detected via parentProjectId).
 *   - I-Agree disclaimer dialog before opening Add.
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, Download, AlertTriangle, Info, ChevronDown, ChevronRight, Eye, X, Puzzle,
} from "@/components/icons";
import {
  getClub,
  getModules,
  getProjects,
  deleteProject,
  getProjectYears,
  getProject,
} from "@/services/api";
import { ProjectListItem } from "@/types/project";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { fileTimestamp } from "@/lib/dateUtils";
import { getCurrencySymbol, moneyTotals } from "@/lib/currency";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { useExtensionStatus } from "@/hooks/useExtensionStatus";
import { isFlowBotEnabled, AVENUE_LABELS, buildOrgExportFromDetail, triggerAddToOrg } from "@/lib/addToOrg";
import AddToOrgConfirmDialog from "@/components/AddToOrgConfirmDialog";

import { currencySymbol } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
import AgreeText from "@/components/AgreeText";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { RiAddLine } from "@remixicon/react";
const SYNC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const MODULE_KEY = "public_image_initiative";

const AGREE_MESSAGE = `The data I will enter is for a Public Image Initiative conducted by my club. E.g., Hoardings, Marathons, Rotary Stories on News Papers / Radio / TV ads, etc.

Please Note: The content posted here will be displayed on the ROW Website, District Website, Club Monthly Report & ROW Integrated Club Website`;

// Type chip colors mirror the Club Admin dashboard NonClubAvenueSection palette.
function projectTypeChipStyle(t: string): string {
  switch ((t || "").toLowerCase()) {
    case "one_time":       return "bg-status-blue-background text-status-blue-text border-transparent";
    case "ongoing_repeat": return "bg-background-secondary-default text-text-primary border-separator-border";
    case "child":          return "bg-status-orange-background text-status-orange-text border-transparent";
    default:               return "bg-background-secondary-default text-text-primary border-separator-border";
  }
}

function shortCurrency(value: number, currency?: string | null): string {
  const symbol = getCurrencySymbol(currency);
  if (!value || value < 1000) return `${symbol}${value || 0}`;
  if (value >= 10000000) return `${symbol}${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000)   return `${symbol}${(value / 100000).toFixed(1)}L`;
  if (value >= 1000)     return `${symbol}${(value / 1000).toFixed(1)}K`;
  return `${symbol}${value}`;
}

// Short amount in the brand's currency ($4.9M style; the original used lakh / crore)
function shortInr(value: number): string {
  if (!value || value < 1000) return `${currencySymbol()}${value || 0}`;
  if (value >= 1e9) return `${currencySymbol()}${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${currencySymbol()}${(value / 1e6).toFixed(1)}M`;
  return `${currencySymbol()}${(value / 1000).toFixed(1)}K`;
}

function exportToCsv(rows: ProjectListItem[], yearLabel: string, clubName: string) {
  const header = ["Sr", "Date", "Title", "Type", "Category", "Location", "Cost"];
  const lines = rows.map((r, i) => {
    const typeLabel = r.projectType === "one_time" ? "One Time"
      : (r.parentProjectId != null && r.parentProjectId > 0) ? "Child"
      : "Ongoing";
    const dateStr = r.projectDate ? fmtDate(r.projectDate) : "";
    return [
      i + 1,
      `"${dateStr}"`,
      `"${(r.title || "").replace(/"/g, '""')}"`,
      `"${typeLabel}"`,
      `"${(r.areaOfFocusName || r.otherAreaOfFocus || "").replace(/"/g, '""')}"`,
      `"${(r.location || "").replace(/"/g, '""')}"`,
      r.projectCost ?? "",
    ].join(",");
  });
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }) /* BOM: Excel reads UTF-8 */;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `public-image-initiative-${clubName.replace(/\s+/g, "-").toLowerCase()}-${yearLabel || "all"}-${fileTimestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PublicImageInitiativeV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [moduleId, setModuleId] = useState<number | null>(null);
  const [years, setYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  // Server-side search (parity with v1) — typed into searchInput, committed to
  // search on Enter / button click. Without this, projects beyond the first
  // page are invisible to client-side filtering.
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 20;

  // Type filter preserved from v1.
  const [projectTypeFilter, setProjectTypeFilter] = useState<"all" | "one_time" | "ongoing_repeat">("all");
  // Sub-tab matches the Club Admin Dashboard NonClubAvenueSection design.
  const [subTab, setSubTab] = useState<"one_time" | "ongoing">("one_time");
  // Expandable ongoing parents (preserved from v1).
  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());

  const [showAgreeDialog, setShowAgreeDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // RI Flow-Bot: push an EXISTING project to rotary.org (as opposed to the
  // add-page's auto-trigger right after a new project is saved).
  const installed = useExtensionStatus();
  const isBotEnabled = isFlowBotEnabled(clubId);
  const [syncTarget, setSyncTarget] = useState<ProjectListItem | null>(null);
  const canSync = isBotEnabled && installed === true && canManage;

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/public-image-initiative/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  // Carry the selected listing year through to the add page: the photo upload needs
  // it, or a past-year admin is refused the picture (see uploadProjectImage).
  const addUrl = `/clubs/${clubId}/public-image-initiative/v2/add?returnTo=${returnTo}${selectedYearId ? `&yearId=${selectedYearId}` : ""}`;

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, modules] = await Promise.all([getClub(clubId), getModules()]);
        if (cancelled) return;
        setClubName(club.clubName);
        const mod = modules.find((m) => m.moduleKey === MODULE_KEY);
        if (mod) {
          setModuleId(mod.id);
          const projectYears = await getProjectYears(clubId, mod.id);
          if (cancelled) return;
          setYears(projectYears);
          const current = projectYears.find((y) => y.isCurrent);
          setSelectedYearId(current ? current.id : projectYears[0]?.id ?? null);
        }
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to initialize.");
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId]);

  const fetchProjects = useCallback(async () => {
    if (!moduleId || !selectedYearId) return;
    setLoading(true);
    try {
      // Parity with v1 — server-side pagination + SQL search across the
      // whole DB (anything beyond row 500 would otherwise be invisible).
      const result = await getProjects(clubId, moduleId, selectedYearId, page, pageSize, search || undefined);
      setProjects(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setProjects([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, moduleId, selectedYearId, page, search]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // Separate parent rows from child rows — child = parentProjectId set.
  const { parents, childrenByParent } = useMemo(() => {
    const parents: ProjectListItem[] = [];
    const map = new Map<number, ProjectListItem[]>();
    for (const p of projects) {
      const isChild = p.parentProjectId != null && p.parentProjectId > 0;
      if (isChild) {
        const arr = map.get(p.parentProjectId!) || [];
        arr.push(p);
        map.set(p.parentProjectId!, arr);
      } else {
        parents.push(p);
      }
    }
    return { parents, childrenByParent: map };
  }, [projects]);

  // Apply project-type filter on parents only (children always inherit their parent's visibility).
  const typeFilteredParents = useMemo(() => {
    if (projectTypeFilter === "all") return parents;
    return parents.filter((p) => p.projectType === projectTypeFilter);
  }, [parents, projectTypeFilter]);

  // Sub-tab partition (one-time vs ongoing_repeat parents).
  const subTabFilteredParents = useMemo(() => {
    return typeFilteredParents.filter((p) =>
      subTab === "one_time" ? p.projectType === "one_time" : p.projectType === "ongoing_repeat"
    );
  }, [typeFilteredParents, subTab]);

  // Search is server-side (passed to getProjects) — listing the sub-tab/type
  // filtered parents is the final visible set.
  const visible = subTabFilteredParents;

  const totalPages = Math.ceil(totalCount / pageSize);
  const handleSearchSubmit = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const yearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel ?? "–";

  // Aggregate KPIs from the current year's projects (parents + children — every row counts).
  const totalProjects = projects.length;
  const totalBeneficiaries = projects.reduce((s, p) => s + (p.directBeneficiaries ?? 0), 0);
  const totalAmountSpent = moneyTotals(projects.map((p) => ({ amount: p.projectCost, currency: p.currency })));
  // Man hours isn't on ProjectListItem; KPI tile preserved for visual parity but shows 0
  // unless backed by a future endpoint. (NonClubAvenueSection on the dashboard fetches
  // this from getServiceProjectsAvenue — but v2 reuses v1 list APIs only.)
  const totalManHours = 0;

  const toggleExpand = (projectId: number) => {
    setExpandedParents((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const router = useRouter();
  const handleAddClick = () => setShowAgreeDialog(true);

  const handleAgreeAndContinue = () => {
    setShowAgreeDialog(false);
    router.push(addUrl);
  };

  const handleDelete = async () => {
    if (!deleteTarget || !selectedYearId) return;
    try {
      await deleteProject(clubId, selectedYearId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Project deleted successfully.");
      fetchProjects();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete project.");
    }
  };

  const handleSyncConfirm = async () => {
    const target = syncTarget;
    setSyncTarget(null);
    if (!target || !selectedYearId) return;
    try {
      const detail = await getProject(clubId, selectedYearId, target.id);
      const payload = buildOrgExportFromDetail(detail, AVENUE_LABELS["public_image_initiative"], SYNC_API_URL);
      setTimeout(() => triggerAddToOrg(target.id, payload, clubId), 0);
    } catch {
      setErrorMessage("Failed to load project details for Rotary.org sync.");
    }
  };

  const renderRow = (project: ProjectListItem, index: number, isChild: boolean) => {
    const children = childrenByParent.get(project.id) || [];
    const childCount = children.length;
    const isOngoingParent = !isChild && project.projectType === "ongoing_repeat";
    const isExpanded = expandedParents.has(project.id);
    const typeChip = isChild
      ? <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${projectTypeChipStyle("child")}`}>Child</span>
      : project.projectType === "one_time"
        ? <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${projectTypeChipStyle("one_time")}`}>One Time</span>
        : (
          <button
            type="button"
            onClick={() => childCount > 0 && toggleExpand(project.id)}
            disabled={childCount === 0}
            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${projectTypeChipStyle("ongoing_repeat")} ${childCount > 0 ? "hover:brightness-95" : "cursor-default"}`}
          >
            Ongoing
            {childCount > 0 && (
              <>
                <span className="bg-accent-700 text-white rounded-full px-1.5 py-0 text-[14px] ml-0.5">{childCount}</span>
                {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </>
            )}
          </button>
        );

    return (
      <tr key={project.id} className={isChild ? "bg-background-secondary-default" : "hover:bg-background-secondary-default"}>
        <td className={cx(agTd, "text-text-secondary")}>{isChild ? "" : (page - 1) * pageSize + index + 1}</td>
        <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{fmtDate(project.projectDate)}</td>
        <td className={agTd}>
          <div className="flex flex-wrap items-center gap-2">
            {isChild && <span className="text-text-tertiary ml-2">&#8627;</span>}
            <span className="font-medium text-text-primary">{project.title || "–"}</span>
          </div>
        </td>
        <td className={agTd}>{typeChip}</td>
        <td className={cx(agTd, "text-text-secondary")}>{project.areaOfFocusName || project.otherAreaOfFocus || "–"}</td>
        <td className={cx(agTd, "text-text-secondary")}>{project.location || "–"}</td>
        <td className={cx(agTd, "text-end text-text-secondary whitespace-nowrap")}>{project.projectCost ? shortCurrency(Number(project.projectCost), project.currency) : "–"}</td>
        {canManage && (
          <td className={cx(agTd, "text-end")}>
            <Link
              href={`/clubs/${clubId}/public-image-initiative/${project.id}?yearId=${selectedYearId}`}
              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
              aria-label="View project"
              title="View"
            >
              <Eye size={16} />
            </Link>
          </td>
        )}
        {canManage && (
          <td className={cx(agTd, "text-end")}>
            <Link
              href={`/clubs/${clubId}/public-image-initiative/v2/${project.id}/edit?returnTo=${returnTo}&yearId=${selectedYearId}`}
              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
              aria-label="Edit project"
              title="Edit"
            >
              <Edit3 size={16} />
            </Link>
          </td>
        )}
        {canManage && (
          <td className={cx(agTd, "text-end")}>
            <button
              type="button"
              onClick={() => setDeleteTarget(project)}
              className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
              aria-label="Delete project"
            >
              <Trash2 size={16} />
            </button>
          </td>
        )}
        {isBotEnabled && installed === true && (
          <td className={cx(agTd, "text-end")}>
            {canSync && (
              <button
                type="button"
                onClick={() => setSyncTarget(project)}
                className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                aria-label="Add to Rotary Org"
                title="Add to Rotary Org"
              >
                <Puzzle size={16} />
              </button>
            )}
          </td>
        )}
      </tr>
    );
  };

  const colCount = 7 + (canManage ? 3 : 0) + (isBotEnabled && installed === true ? 1 : 0);

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Public Image Initiative"
        pageSubtitle="Public Image projects"
        activeNavHref="/club-admin-dashboard/service-projects-and-public-image"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Public Image Initiative" lead={<>RY {yearLabel} &middot; {clubName || "–"}</>} backHref={`/clubs/${clubId}/dashboard`}>
<HeroTile label="Projects" value={fmtInt(totalProjects)} sub={`RY ${yearLabel}`} />
<HeroTile label="Beneficiaries" value={fmtInt(totalBeneficiaries)} sub="Lives impacted" />
<HeroTile label="Amount Spent" value={totalAmountSpent} sub="Project investment" />
<HeroTile label="Man Hours" value={fmtInt(totalManHours)} sub="Volunteer time" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Project Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">Hoardings, marathons, press, social posts &amp; more &middot; {yearLabel}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Sub-tabs (one-time / ongoing-repeat) */}
              <div role="group" aria-label="Project type" className="inline-flex rounded-lg border border-separator-border overflow-hidden text-xs">
                <button
                  type="button"
                  aria-pressed={subTab === "one_time"}
                  onClick={() => { setSubTab("one_time"); setPage(1); }}
                  className={`px-3 py-1.5 ${subTab === "one_time" ? "bg-accent-700 text-white" : "text-text-secondary hover:bg-background-secondary-default"}`}
                >One-time</button>
                <button
                  type="button"
                  aria-pressed={subTab === "ongoing"}
                  onClick={() => { setSubTab("ongoing"); setPage(1); }}
                  className={`px-3 py-1.5 border-l border-separator-border ${subTab === "ongoing" ? "bg-accent-700 text-white" : "text-text-secondary hover:bg-background-secondary-default"}`}
                >Ongoing-Repeat</button>
              </div>
              {/* Project type filter (preserved from v1 — chip-style tab strip) */}
              <V2Select
                value={projectTypeFilter}
                onChange={(e) => { setProjectTypeFilter(e.target.value as "all" | "one_time" | "ongoing_repeat"); setPage(1); }}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <option value="all">All Types</option>
                <option value="one_time">One Time</option>
                <option value="ongoing_repeat">Ongoing / Repeat</option>
              </V2Select>
              <V2Select
                value={selectedYearId ?? ""}
                onChange={(e) => { setSelectedYearId(e.target.value ? Number(e.target.value) : null); setPage(1); }}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {years.length === 0 && <option value="">No years</option>}
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.yearLabel}{y.isCurrent ? " · current" : ""}
                  </option>
                ))}
              </V2Select>
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearchSubmit(); }}
                  className="pl-7 pr-7 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSearchSubmit}
                className="inline-flex items-center text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => exportToCsv(visible, yearLabel, clubName || "club")}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                <Download size={13} /> Export CSV
              </button>
              {canManage && (
                <Button
                  type="button"
                  onClick={handleAddClick}
                 leadingIcon={RiAddLine}>Add Project</Button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <SkeletonRows />
            ) : (
              <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-10")}>Sr</th>
                    <th className={agTh}>Date</th>
                    <th className={agTh}>Title</th>
                    <th className={agTh}>Type</th>
                    <th className={agTh}>Category</th>
                    <th className={agTh}>Location</th>
                    <th className={cx(agTh, "text-end!")}>Cost</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>View</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                    {isBotEnabled && installed === true && <th className={cx(agTh, "text-end! w-16")}>Rotary.org</th>}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((parent, i) => (
                    <Fragment key={parent.id}>
                      {renderRow(parent, i, false)}
                      {expandedParents.has(parent.id) && (childrenByParent.get(parent.id) || []).map((child) =>
                        renderRow(child, 0, true)
                      )}
                    </Fragment>
                  ))}
                  {visible.length === 0 && (
                    <tr>
                      <td colSpan={colCount} className="border-t border-separator-border">
<V2Empty title={<>{search ? "No projects match your search." : "No projects in this section."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {visible.length} {subTab === "one_time" ? "one-time" : "ongoing"} project{visible.length === 1 ? "" : "s"} &middot; {yearLabel}
          </div>
        </div>

        {/* Server-side pagination (parity with v1) */}
        {!loading && totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}

        {/* Agree dialog */}
        <AlertModal
          open={showAgreeDialog}
          onOpenChange={(o) => !o && setShowAgreeDialog(false)}
          icon={Info}
          iconClassName="text-blue-500"
          title="I Agree"
          description={
            <div className="whitespace-pre-line text-sm text-muted-foreground">
              <AgreeText text={AGREE_MESSAGE} />
            </div>
          }
          confirmLabel="I Agree & Continue"
          onConfirm={handleAgreeAndContinue}
          cancelLabel="Cancel"
          onCancel={() => setShowAgreeDialog(false)}
        />

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Project"
          description={
            <>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This action cannot be undone.</>
          }
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        {isBotEnabled && (
          <AddToOrgConfirmDialog
            open={!!syncTarget}
            onCancel={() => setSyncTarget(null)}
            onConfirm={handleSyncConfirm}
          />
        )}
      </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
