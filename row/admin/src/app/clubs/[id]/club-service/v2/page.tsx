"use client";
import { Button } from "@/components/base/buttons/button";

/**
 * Club Service v2 listing — pilot module for the frontend overhaul.
 *
 * Visuals mimic the Club Admin Dashboard's Club Service tab (KPI tiles,
 * colored attendance chips, dense table) but the data still comes from the
 * existing v1 API endpoints (getProjects + getProjectYears + getClub).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, Download, AlertTriangle, Info,
} from "@/components/icons";
import {
  getClub,
  getModules,
  getProjects,
  deleteProject,
  getProjectYears,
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
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { SkeletonRows } from "@/components/row/AppKit";

import AgreeText from "@/components/AgreeText";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { RiAddLine } from "@remixicon/react";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const MEETING_TYPE_LABELS: Record<string, string> = {
  regular:    "Regular",
  fellowship: "Fellowship",
  bod:        "BOD",
  assembly:   "Assembly",
  trust:      "Trust",
};

const AGREE_MESSAGE = `The data I will enter is for a Meeting / Event conducted by my club. E.g., Installation, Navratri Celebration, Weekly Meetings, Etc.

Please Note: The content posted here will be displayed on the ROW Website, District Website, Club Monthly Report & ROW Integrated Club Website`;

function meetingTypeChipStyle(t: string): string {
  switch ((t || "").toLowerCase()) {
    case "regular":    return "bg-status-blue-background text-status-blue-text border-transparent";
    case "fellowship": return "bg-status-lime-background text-status-lime-text border-transparent";
    case "bod":        return "bg-background-secondary-default text-text-primary border-separator-border";
    case "assembly":   return "bg-status-orange-background text-status-orange-text border-transparent";
    case "trust":      return "bg-status-rose-background text-status-rose-text border-transparent";
    default:           return "bg-background-secondary-default text-text-primary border-separator-border";
  }
}

function attendancePercentChip(pct: number): string {
  if (pct >= 75) return "bg-status-lime-background text-status-lime-text";
  if (pct >= 50) return "bg-status-orange-background text-status-orange-text";
  return "bg-status-rose-background text-status-rose-text";
}

function exportToCsv(rows: ProjectListItem[], yearLabel: string, clubName: string) {
  const header = ["Sr", "Date", "Meeting Type", "Title", "Attendance", "Attendance %"];
  const lines = rows.map((r, i) => {
    const meetingLabel = MEETING_TYPE_LABELS[r.meetingType || ""] || r.meetingType || "";
    const dateStr = r.projectDate ? fmtDate(r.projectDate) : "";
    return [
      i + 1,
      `"${dateStr}"`,
      `"${meetingLabel}"`,
      `"${(r.title || "").replace(/"/g, '""')}"`,
      r.attendance ?? "",
      r.attendancePercentage ?? "",
    ].join(",");
  });
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }) /* BOM: Excel reads UTF-8 */;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `club-service-${clubName.replace(/\s+/g, "-").toLowerCase()}-${yearLabel || "all"}-${fileTimestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ClubServiceV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [memberCount, setMemberCount] = useState(0);
  const [moduleId, setModuleId] = useState<number | null>(null);
  const [years, setYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  // Server-side pagination + search (parity with v1)
  const pageSize = 20;
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [showAgreeDialog, setShowAgreeDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // No RI Flow-Bot "Add to Rotary.org" on Club Service meetings (the other 5 avenues keep it).

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/club-service/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  // Carry the selected listing year through to the add page (parity with v1)
  const addUrl = `/clubs/${clubId}/club-service/v2/add?returnTo=${returnTo}${selectedYearId ? `&yearId=${selectedYearId}` : ""}`;

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, modules] = await Promise.all([getClub(clubId), getModules()]);
        if (cancelled) return;
        setClubName(club.clubName);
        setMemberCount(club.totalMembers || 0);
        const mod = modules.find((m) => m.moduleKey === "club_service");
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
      // Server-side pagination + search (parity with v1: pageSize 20).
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

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const totalPages = Math.ceil(totalCount / pageSize);

  const yearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel ?? "–";

  // Aggregate KPIs from the current page's meetings.
  const meetingsHeld = projects.length;
  const avgAttPct = meetingsHeld > 0
    ? Math.round(projects.reduce((sum, p) => sum + Math.min(100, p.attendancePercentage ?? 0), 0) / meetingsHeld)
    : 0;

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
      setSuccessMessage("Meeting deleted successfully.");
      fetchProjects();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete meeting.");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Club Service"
        pageSubtitle="Club service meetings and projects"
        activeNavHref="/club-admin-dashboard/service-projects-and-public-image"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Club Service Meetings" lead={<>RY {yearLabel} · {clubName || "–"}</>} backHref={`/clubs/${clubId}/dashboard`}>
<HeroTile label="Meetings Held" value={fmtInt(meetingsHeld)} sub={`RY ${yearLabel}`} />
<HeroTile label="Avg Attendance" value={`${avgAttPct}%`} sub="Across meetings" />
<HeroTile label="Members on Roll" value={fmtInt(memberCount)} sub="Active members" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Meeting Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">Weekly meetings, fellowship, BOD &amp; more · {yearLabel}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              <button
                type="button"
                onClick={handleSearch}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => exportToCsv(projects, yearLabel, clubName || "club")}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                <Download size={13} /> Export CSV
              </button>
              {canManage && (
                <Button
                  type="button"
                  onClick={handleAddClick}
                 leadingIcon={RiAddLine}>Add Meeting</Button>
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
                    <th className={agTh}>Meeting Type</th>
                    <th className={agTh}>Type</th>
                    <th className={agTh}>Attendance</th>
                    <th className={agTh}>Att %</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                  </tr>
                </thead>
                <tbody>
                  {projects.map((m, i) => {
                    const meetingLabel = MEETING_TYPE_LABELS[m.meetingType || ""] || m.meetingType || "–";
                    const pct = Math.min(100, Number(m.attendancePercentage ?? 0)); // rows saved before the roll check can be above 100
                    return (
                      <tr key={m.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * pageSize + i + 1}</td>
                        <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{fmtDate(m.projectDate)}</td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${meetingTypeChipStyle(m.meetingType || "")}`}>
                            {meetingLabel}
                          </span>
                        </td>
                        <td className={cx(agTd, "text-text-primary")}>
                          <div className="flex flex-wrap items-center gap-2">
                            {m.primaryPhotoPath && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`${API_URL}${m.primaryPhotoPath}`}
                                alt=""
                                className="h-10 w-10 rounded object-cover"
                              />
                            )}
                            <span>{m.title || "–"}</span>
                          </div>
                        </td>
                        <td className={cx(agTd, "text-text-secondary")}>
                          {/* No member-on-roll denominator: ProjectListItem has no
                              membersOnRoll field and the current club count is
                              misleading for past years / BOD meetings. v1 just
                              showed the raw attendance value. */}
                          {m.attendance ?? "–"}
                        </td>
                        <td className={agTd}>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${attendancePercentChip(pct)}`}>
                            {Math.round(pct)}%
                          </span>
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <Link
                              href={`/clubs/${clubId}/club-service/v2/${m.id}/edit?returnTo=${returnTo}&yearId=${selectedYearId}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit meeting"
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
                              aria-label="Delete meeting"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {projects.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 6} className="border-t border-separator-border">
<V2Empty title={<>{search ? "No meetings match your search." : "No meetings recorded for this year."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {totalCount} meeting{totalCount === 1 ? "" : "s"} · {yearLabel}
          </div>
        </div>

        {!loading && totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}

        {/* Agree dialog (kept from v1 — required disclaimer before creating a meeting) */}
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
          title="Delete Meeting"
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
      </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
