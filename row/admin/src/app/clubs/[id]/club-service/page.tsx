"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { ProjectListItem } from "@/types/project";
import {
  getClub,
  getModules,
  getProjects,
  deleteProject,
  getProjectYears,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/base/buttons/button";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, Info } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Chip } from "@/components/base/badges/chip";
import { RiAddLine } from "@remixicon/react";
import { AG, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaTableCard, SaThumb, SaToolbar, SaYearSelect, saApi } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import AgreeText from "@/components/AgreeText";
const MEETING_TYPE_LABELS: Record<string, string> = {
  regular: "Regular",
  fellowship: "Fellowship",
  bod: "BOD",
  assembly: "Assembly",
  trust: "Trust",
};

const AGREE_MESSAGE = `The data I will enter is for a Meeting / Event conducted by my club. E.g., Installation, Navratri Celebration, Weekly Meetings, Etc.

Please Note: The content posted here will be displayed on the ROW Website, District Website, Club Monthly Report & ROW Integrated Club Website`;

export default function ClubServicePage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [moduleId, setModuleId] = useState<number | null>(null);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const pageSize = 20;

  const [years, setYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAgreeDialog, setShowAgreeDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  // ⚠️ View must NOT depend on canManage — hiding Edit would otherwise hide the
  // only way into a record and leave a list you cannot open.
  const canView = isClubAdmin;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;

  useEffect(() => {
    async function init() {
      try {
        const [club, modules] = await Promise.all([
          getClub(clubId),
          getModules(),
        ]);
        setClubName(club.clubName);
        const mod = modules.find(m => m.moduleKey === "club_service");
        if (mod) {
          setModuleId(mod.id);
          const projectYears = await getProjectYears(clubId, mod.id);
          setYears(projectYears);
          const currentYear = projectYears.find(y => y.isCurrent);
          setSelectedYearId(currentYear ? currentYear.id : projectYears.length > 0 ? projectYears[0].id : null);
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to initialize.");
      }
    }
    init();
  }, [clubId]);

  const fetchProjects = useCallback(async () => {
    if (!moduleId || !selectedYearId) return;
    setLoading(true);
    try {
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
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    setShowAgreeDialog(true);
  };

  const handleAgreeAndContinue = () => {
    setShowAgreeDialog(false);
    router.push(`/clubs/${clubId}/club-service/add?yearId=${selectedYearId}`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProject(clubId, selectedYearId ?? 0, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Meeting deleted successfully.");
      fetchProjects();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete meeting.");
    }
  };

  const filteredProjects = projects.filter((project) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const meetingLabel = MEETING_TYPE_LABELS[project.meetingType || ""] || project.meetingType || "";
    return (
      project.title?.toLowerCase().includes(q) ||
      meetingLabel.toLowerCase().includes(q) ||
      (project.projectDate && new Date(project.projectDate).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }).toLowerCase().includes(q)) ||
      String(project.attendance ?? "").includes(q) ||
      String(project.attendancePercentage ?? "").includes(q)
    );
  });

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" });
  };

  const attended = projects.filter((p) => p.attendancePercentage != null);
  const avgPct = attended.length ? Math.round(attended.reduce((n, p) => n + Math.min(100, p.attendancePercentage ?? 0), 0) / attended.length) : null;
  const headCount = projects.reduce((n, p) => n + (p.attendance ?? 0), 0);
  const routeBase = `/clubs/${clubId}/club-service`;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{viewingYearLabel && <HeroChip dot={AG.gold}>RY {viewingYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage && selectedYearId ? <HeroChip>View only</HeroChip> : null}</>}
          title="Club Service"
          lead="Meetings and events the club has held, with attendance for each. They feed the club monthly report."
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add meeting</Button> : undefined}
        >
          <HeroTile label="Meetings this year" value={loading ? "-" : totalCount} sub={viewingYearLabel ? `Rotary year ${viewingYearLabel}` : undefined} />
          <HeroTile label="Average attendance" value={loading ? "-" : avgPct != null ? `${avgPct}%` : "-"} sub={`Across ${attended.length} meeting${attended.length === 1 ? "" : "s"} on this page`} />
          <HeroTile label="Members attended" value={loading ? "-" : headCount} sub="Total head count on this page" />
        </AgHero>

        {isClubAdmin && !canManage && selectedYearId && (
          <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaYearSelect years={years} value={selectedYearId} onChange={(id) => { setSelectedYearId(id); setPage(1); }} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title, then Enter" />
          {projects.length > 0 && (
            <SaSearch label="Filter this page" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Title, type, date or attendance" />
          )}
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && projects.length === 0 && (
          <SaEmpty
            title={search ? "Nothing matches your search" : "No club service entries yet"}
            body={search ? `Nothing matches "${search}" in ${viewingYearLabel ?? "this year"}. Try another word or clear the search.` : `What the club posts under Club Service for ${viewingYearLabel ?? "this year"} will be listed here.`}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first meeting</Button> : undefined}
          />
        )}

        {!loading && filteredProjects.length === 0 && searchQuery && projects.length > 0 && (
          <SaEmpty title="No results on this page" body={`Nothing on this page matches "${searchQuery}".`} action={<Button variant="secondary" onClick={() => setSearchQuery("")}>Clear filter</Button>} />
        )}

        {!loading && filteredProjects.length > 0 && (
          <SaTableCard
            title="Club Service"
            hint={`${totalCount} in ${viewingYearLabel ?? "the selected year"}${search ? `, matching "${search}"` : ""}`}
            label="Club Service"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Title</th>
                <th scope="col" className={agTh}>Meeting type</th>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={cx(agTh, "text-end")}>Attendance</th>
                <th scope="col" className={cx(agTh, "text-end")}>Attendance %</th>
                {canView && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((project, index) => (
                <tr key={project.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}>
                    <div className="flex min-w-[220px] items-center gap-3">
                      <SaThumb src={saApi(project.primaryPhotoPath)} name={project.title} />
                      <span className="text-body-semibold text-text-primary">{project.title}</span>
                    </div>
                  </td>
                  <td className={agTd}><Chip variant="subtle" color="neutral">{MEETING_TYPE_LABELS[project.meetingType || ""] || project.meetingType || "-"}</Chip></td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{formatDate(project.projectDate)}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{project.attendance ?? "-"}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{project.attendancePercentage != null ? `${Math.min(100, project.attendancePercentage)}%` : "-"}</td>
                  {canView && (
                    <td className={agTd}>
                      <SaRowActions
                        name={project.title}
                        onView={() => router.push(`${routeBase}/${project.id}?yearId=${selectedYearId}`)}
                        onEdit={canManage ? () => router.push(`${routeBase}/${project.id}/edit?yearId=${selectedYearId}`) : undefined}
                        onDelete={canManage ? () => setDeleteTarget(project) : undefined}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </SaTableCard>
        )}

        {/* I Agree Dialog */}
        <AlertModal
          open={showAgreeDialog}
          onOpenChange={(o) => !o && setShowAgreeDialog(false)}
          icon={Info}
          iconClassName="text-status-blue-text"
          title="I Agree"
          description={
            <div className="whitespace-pre-line text-sm text-text-tertiary">
              <AgreeText text={AGREE_MESSAGE} />
            </div>
          }
          confirmLabel="I Agree & Continue"
          onConfirm={handleAgreeAndContinue}
          cancelLabel="Cancel"
          onCancel={() => setShowAgreeDialog(false)}
        />

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Meeting"
          description={
            <>Are you sure you want to delete <span className="font-semibold text-text-primary">{deleteTarget?.title}</span>? This action cannot be undone.</>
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
    </ProtectedRoute>
  );
}
