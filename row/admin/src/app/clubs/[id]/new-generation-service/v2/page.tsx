"use client";
import { Button } from "@/components/base/buttons/button";

/**
 * New Generation Service v2 listing — frontend overhaul, additive only.
 *
 * Visuals mimic NonClubAvenueSection from the Club Admin Dashboard's Service
 * Projects & Public Image page (KPI tiles, colored type chips, dense table)
 * but the data still comes from the existing v1 API endpoints
 * (getProjects + getProjectYears + getClub).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, Download, AlertTriangle, Info, Eye, Puzzle,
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
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import AgreeText from "@/components/AgreeText";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { RiAddLine } from "@remixicon/react";
const SYNC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const AGREE_MESSAGE = `The data I will enter is for a New generation Service Project conducted by my club that has benefitted my community. E.g., Formation of an Interact Club, Formation of a Rotaract Club, etc.

Please Note: The content posted here will be displayed on the ROW Website, District Website, Club Monthly Report & ROW Integrated Club Website`;

function projectTypeChipStyle(t: string): string {
  const lo = (t || "").toLowerCase();
  if (lo.includes("one"))    return "bg-status-blue-background text-status-blue-text border-transparent";
  if (lo.includes("recur"))  return "bg-background-secondary-default text-text-primary border-separator-border";
  if (lo.includes("annual")) return "bg-status-orange-background text-status-orange-text border-transparent";
  if (lo.includes("ongoing")) return "bg-background-secondary-default text-text-primary border-separator-border";
  return "bg-background-secondary-default text-text-primary border-separator-border";
}

function shortCurrency(value: number, currency?: string | null): string {
  const symbol = getCurrencySymbol(currency);
  if (!value || value < 1000) return `${symbol}${value || 0}`;
  if (value >= 10000000) return `${symbol}${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000)   return `${symbol}${(value / 100000).toFixed(1)}L`;
  if (value >= 1000)     return `${symbol}${(value / 1000).toFixed(1)}K`;
  return `${symbol}${value}`;
}

function shortInr(value: number): string {
  if (!value || value < 1000) return `${currencySymbol()}${value || 0}`;
  if (value >= 10000000) return `${currencySymbol()}${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000)   return `${currencySymbol()}${(value / 100000).toFixed(1)}L`;
  if (value >= 1000)     return `${currencySymbol()}${(value / 1000).toFixed(1)}K`;
  return `${currencySymbol()}${value}`;
}

function exportToCsv(rows: ProjectListItem[], yearLabel: string, clubName: string) {
  const header = ["Sr", "Date", "Title", "Type", "Category", "Location", "Cost"];
  const lines = rows.map((r, i) => {
    const dateStr = r.projectDate ? fmtDate(r.projectDate) : "";
    return [
      i + 1,
      `"${dateStr}"`,
      `"${(r.title || "").replace(/"/g, '""')}"`,
      `"${(r.projectType || "").replace(/"/g, '""')}"`,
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
  a.download = `new-generation-service-${clubName.replace(/\s+/g, "-").toLowerCase()}-${yearLabel || "all"}-${fileTimestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function NewGenerationServiceV2Page() {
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
  // Server-side search: searchInput is what the user is typing; search is the
  // applied term submitted on Enter / Search-button click. Listing requeries
  // when `search` or `page` changes.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 20;
  const [subTab, setSubTab] = useState<"one_time" | "ongoing">("one_time");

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
  const myListingUrl = `/clubs/${clubId}/new-generation-service/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  // Carry the selected listing year through to the add page: the photo upload needs
  // it, or a past-year admin is refused the picture (see uploadProjectImage).
  const addUrl = `/clubs/${clubId}/new-generation-service/v2/add?returnTo=${returnTo}${selectedYearId ? `&yearId=${selectedYearId}` : ""}`;

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, modules] = await Promise.all([getClub(clubId), getModules()]);
        if (cancelled) return;
        setClubName(club.clubName);
        const mod = modules.find((m) => m.moduleKey === "new_generation_service");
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
      // Server-side pagination + search — restored from v1 so clubs with >200
      // projects in a year are not silently truncated and the search term is
      // forwarded to the API (full-table match, not just the current page).
      const result = await getProjects(
        clubId, moduleId, selectedYearId, page, pageSize, search || undefined
      );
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

  // Sub-tab filter is client-side only — applied to the current page of rows.
  const activeRows = useMemo<ProjectListItem[]>(() => {
    if (subTab === "one_time") {
      return projects.filter((p) => (p.projectType || "").toLowerCase().includes("one"));
    }
    return projects.filter((p) => !((p.projectType || "").toLowerCase().includes("one")));
  }, [projects, subTab]);

  const filtered = activeRows;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handleSearch = () => { setPage(1); setSearch(searchInput.trim()); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const yearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel ?? "–";

  // KPIs computed from the current page only (server pagination means we don't
  // hold the full year in memory). `totalProjects` uses totalCount from the API
  // so it remains accurate across pages; the other KPIs are scoped to this page.
  const totalProjects     = totalCount;
  const totalBeneficiaries = projects.reduce((s, p) => s + (p.directBeneficiaries ?? 0), 0);
  const totalCost          = moneyTotals(projects.map((p) => ({ amount: p.projectCost, currency: p.currency })));
  // ProjectListItem doesn't carry manHours — KPI uses 0 unless backend later adds it.
  const totalManHours      = 0;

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
      const payload = buildOrgExportFromDetail(detail, AVENUE_LABELS["new_generation_service"], SYNC_API_URL);
      setTimeout(() => triggerAddToOrg(target.id, payload, clubId), 0);
    } catch {
      setErrorMessage("Failed to load project details for Rotary.org sync.");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="New Generation Service"
        pageSubtitle="New Generation service projects"
        activeNavHref="/club-admin-dashboard/service-projects-and-public-image"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="New Generation Service" lead={<>RY {yearLabel} · {clubName || "–"}</>} backHref={`/clubs/${clubId}/dashboard`}>
<HeroTile label="Projects" value={fmtInt(totalProjects)} sub="New Generation Service" />
<HeroTile label="Beneficiaries" value={fmtInt(totalBeneficiaries)} sub="Lives impacted" />
<HeroTile label="Amount Spent" value={totalCost} sub="Project investment" />
<HeroTile label="Man Hours" value={fmtInt(totalManHours)} sub="Volunteer time" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">New Generation Service</h3>
              <p className="text-xs text-text-secondary mt-0.5">Project records · {yearLabel}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Project type" className="inline-flex rounded-lg border border-separator-border overflow-hidden text-xs">
                <button
                  type="button"
                  aria-pressed={subTab === "one_time"}
                  onClick={() => setSubTab("one_time")}
                  className={`px-3 py-1.5 ${subTab === "one_time" ? "bg-accent-700 text-white" : "text-text-secondary hover:bg-background-secondary-default"}`}
                >One time Project</button>
                <button
                  type="button"
                  aria-pressed={subTab === "ongoing"}
                  onClick={() => setSubTab("ongoing")}
                  className={`px-3 py-1.5 border-l border-separator-border ${subTab === "ongoing" ? "bg-accent-700 text-white" : "text-text-secondary hover:bg-background-secondary-default"}`}
                >Ongoing/Repeat Projects</button>
              </div>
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
                  placeholder="Search title or location…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-56 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              <button
                type="button"
                onClick={handleSearch}
                className="text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                Search
              </button>
              {search && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => exportToCsv(filtered, yearLabel, clubName || "club")}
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
                    <th className={cx(agTh, "whitespace-nowrap")}>Date</th>
                    <th className={agTh}>Title</th>
                    <th className={agTh}>Category</th>
                    <th className={agTh}>Type</th>
                    <th className={agTh}>Location</th>
                    <th className={cx(agTh, "text-end!")}>Cost</th>
                    <th className={cx(agTh, "text-end!")}>Direct Benf</th>
                    <th className={cx(agTh, "text-end! w-16")}>View</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                    {isBotEnabled && installed === true && <th className={cx(agTh, "text-end! w-16")}>Rotary.org</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m, i) => {
                    const typeLabel = m.projectType || "–";
                    return (
                      <tr key={m.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{i + 1}</td>
                        <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{fmtDate(m.projectDate)}</td>
                        <td className={cx(agTd, "text-text-primary")}>{m.title || "–"}</td>
                        <td className={cx(agTd, "text-text-secondary")}>{m.areaOfFocusName || m.otherAreaOfFocus || "–"}</td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${projectTypeChipStyle(typeLabel)}`}>
                            {typeLabel}
                          </span>
                        </td>
                        <td className={cx(agTd, "text-text-secondary")}>{m.location || "–"}</td>
                        <td className={cx(agTd, "text-end text-text-secondary whitespace-nowrap")}>
                          {m.projectCost && m.projectCost > 0 ? shortCurrency(Number(m.projectCost), m.currency) : "–"}
                        </td>
                        <td className={cx(agTd, "text-end text-text-secondary")}>
                          {m.directBeneficiaries && m.directBeneficiaries > 0 ? fmtInt(m.directBeneficiaries) : "–"}
                        </td>
                        <td className={cx(agTd, "text-end")}>
                          <Link
                            href={`/clubs/${clubId}/new-generation-service/${m.id}?yearId=${selectedYearId}`}
                            className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-lime-text hover:bg-status-lime-background"
                            aria-label="View project"
                          >
                            <Eye size={16} />
                          </Link>
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <Link
                              href={`/clubs/${clubId}/new-generation-service/v2/${m.id}/edit?returnTo=${returnTo}&yearId=${selectedYearId}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit project"
                            >
                              <Edit3 size={16} />
                            </Link>
                          </td>
                        )}
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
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
                                onClick={() => setSyncTarget(m)}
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
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td
                        colSpan={8 /* Sr, Date, Title, Category, Type, Location, Cost, Direct Benf */
                          + 1 /* View: always visible */
                          + (canManage ? 2 /* Edit, Delete */ : 0)
                          + (isBotEnabled && installed === true ? 1 : 0)}
                        className="border-t border-separator-border">
<V2Empty title={<>{search ? "No projects match your search." : "No projects in this section."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-text-secondary">
            <span>
              {totalCount} total project{totalCount === 1 ? "" : "s"} · {yearLabel}
              {search && ` · matching "${search}"`}
            </span>
          </div>
          {totalPages > 1 && <div className="px-5 py-3 border-t border-separator-border"><Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setPage} /></div>}
        </div>

        {/* Agree dialog (kept from v1 — required disclaimer before creating a project) */}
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
