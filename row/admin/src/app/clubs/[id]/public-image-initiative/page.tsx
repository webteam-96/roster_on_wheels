"use client";

import { useState, useEffect, useCallback, Fragment, useMemo } from "react";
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
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, Info } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Chip } from "@/components/base/badges/chip";
import { RiAddLine, RiArrowDownSLine, RiArrowRightSLine } from "@remixicon/react";
import { AG, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaThumb, SaToolbar, SaYearSelect, saApi } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import AgreeText from "@/components/AgreeText";
const AGREE_MESSAGE = `The data I will enter is for a Public Image Initiative conducted by my club. E.g., Hoardings, Marathons, Rotary Stories on News Papers / Radio / TV ads, etc.

Please Note: The content posted here will be displayed on the ROW Website, District Website, Club Monthly Report & ROW Integrated Club Website`;

export default function PublicImageInitiativePage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const moduleKey = "public_image_initiative";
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

  const [projectTypeFilter, setProjectTypeFilter] = useState<string>("all");

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // I Agree dialog
  const [showAgreeDialog, setShowAgreeDialog] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);

  // Expanded ongoing parents (show child projects)
  const [expandedParents, setExpandedParents] = useState<Set<number>>(new Set());

  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  // ⚠️ View must NOT depend on canManage — hiding Edit would otherwise hide the
  // only way into a record and leave a list you cannot open.
  const canView = isClubAdmin;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;

  // Fetch club, module, then years (needs moduleId)
  useEffect(() => {
    async function init() {
      try {
        const [club, modules] = await Promise.all([
          getClub(clubId),
          getModules(),
        ]);
        setClubName(club.clubName);
        const mod = modules.find(m => m.moduleKey === moduleKey);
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

  // Separate parent/one-time projects from child projects
  const parentProjects = projects.filter(p => !(p.parentProjectId != null && p.parentProjectId > 0));
  const childProjectsMap = new Map<number, ProjectListItem[]>();
  projects.forEach(p => {
    if (p.parentProjectId != null && p.parentProjectId > 0) {
      const existing = childProjectsMap.get(p.parentProjectId) || [];
      existing.push(p);
      childProjectsMap.set(p.parentProjectId, existing);
    }
  });

  // Apply type filter on parent projects only
  const typeFilteredProjects = projectTypeFilter === "all"
    ? parentProjects
    : parentProjects.filter(p => p.projectType === projectTypeFilter);

  const toggleExpand = (projectId: number) => {
    setExpandedParents(prev => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const handleAddClick = () => {
    if (AGREE_MESSAGE) {
      setShowAgreeDialog(true);
    } else {
      router.push(`/clubs/${clubId}/public-image-initiative/add?yearId=${selectedYearId}`);
    }
  };

  const handleAgreeAndContinue = () => {
    setShowAgreeDialog(false);
    router.push(`/clubs/${clubId}/public-image-initiative/add?yearId=${selectedYearId}`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProject(clubId, selectedYearId ?? 0, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Project deleted successfully.");
      fetchProjects();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete project.");
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" });
  };

  const pageCost = projects.reduce((sum, p) => sum + (p.projectCost || 0), 0);
  const ongoingCount = parentProjects.filter((p) => p.projectType === "ongoing_repeat").length;

  const renderProjectRow = (project: ProjectListItem, index: number, isChild = false) => {
    const childCount = childProjectsMap.get(project.id)?.length || 0;
    const isOngoingParent = project.projectType === "ongoing_repeat" && !(project.parentProjectId != null && project.parentProjectId > 0);
    const isExpanded = expandedParents.has(project.id);

    return (
      <tr key={project.id} className={isChild ? "bg-background-secondary-default" : undefined}>
        <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{isChild ? "" : (page - 1) * pageSize + index + 1}</td>
        <td className={agTd}>
          <div className={cx("flex min-w-[220px] items-center gap-3", isChild && "ps-6")}>
            <SaThumb src={saApi(project.primaryPhotoPath)} name={project.title} size={isChild ? 32 : 40} />
            <div className="min-w-0">
              <div className="text-body-semibold text-text-primary">{project.title}</div>
              <div className="text-caption-1-medium text-text-secondary">{project.location || "No location"}</div>
            </div>
          </div>
        </td>
        <td className={cx(agTd, "whitespace-nowrap")}>
          {project.projectType === "one_time" ? (
            <Chip variant="subtle" color="blue">One time</Chip>
          ) : isChild ? (
            <Chip variant="subtle" color="orange">Child entry</Chip>
          ) : childCount > 0 ? (
            <button type="button" onClick={() => toggleExpand(project.id)} aria-expanded={isExpanded} className="cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <Chip variant="subtle" color="lime">
                <span className="inline-flex items-center gap-1">Ongoing, {childCount} {isExpanded ? <RiArrowDownSLine className="size-3.5" aria-hidden /> : <RiArrowRightSLine className="size-3.5" aria-hidden />}</span>
              </Chip>
            </button>
          ) : (
            <Chip variant="subtle" color="lime">Ongoing</Chip>
          )}
        </td>
        <td className={cx(agTd, "min-w-[220px]")}>{project.areaOfFocusName || project.otherAreaOfFocus || "-"}</td>
        <td className={cx(agTd, "whitespace-nowrap")}>{formatDate(project.projectDate)}</td>
        <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{project.projectCost?.toLocaleString(appLocale()) || "-"}</td>
        {canView && (
          <td className={agTd}>
            <SaRowActions
              name={project.title}
              onView={() => router.push(`/clubs/${clubId}/public-image-initiative/${project.id}?yearId=${selectedYearId}`)}
              onEdit={canManage ? () => router.push(`/clubs/${clubId}/public-image-initiative/${project.id}/edit?yearId=${selectedYearId}`) : undefined}
              onDelete={canManage ? () => setDeleteTarget(project) : undefined}
            >
              {isOngoingParent && childCount > 0 && (
                <IconButton size="small" icon={isExpanded ? RiArrowDownSLine : RiArrowRightSLine} aria-label={`${isExpanded ? "Hide" : "Show"} child projects (${childCount})`} onClick={() => toggleExpand(project.id)} />
              )}
            </SaRowActions>
          </td>
        )}
      </tr>
    );
  };

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{viewingYearLabel && <HeroChip dot={AG.gold}>RY {viewingYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage && selectedYearId ? <HeroChip>View only</HeroChip> : null}</>}
          title={"Public Image Initiative"}
          lead={"Hoardings, marathons, media stories and other public image work this club has posted. They appear on the district website, the club monthly report and the club website."}
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add project</Button> : undefined}
        >
          <HeroTile label="Projects this year" value={loading ? "-" : totalCount} sub={viewingYearLabel ? `Rotary year ${viewingYearLabel}` : undefined} />
          <HeroTile label="Ongoing on this page" value={loading ? "-" : ongoingCount} sub={`${projects.length - ongoingCount} other entr${projects.length - ongoingCount === 1 ? "y" : "ies"} listed`} />
          <HeroTile label="Cost on this page" value={loading ? "-" : `${currencySymbol()}${pageCost.toLocaleString(appLocale())}`} sub="Sum of the projects listed" />
        </AgHero>

        {isClubAdmin && !canManage && selectedYearId && (
          <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaYearSelect years={years} value={selectedYearId} onChange={(id) => { setSelectedYearId(id); setPage(1); }} />
          <SaSelect
            label="Project type"
            value={projectTypeFilter}
            onChange={(v) => setProjectTypeFilter(v)}
            options={[{ id: "all", label: "All projects" }, { id: "one_time", label: "One time" }, { id: "ongoing_repeat", label: "Ongoing" }]}
          />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title or location, then Enter" />
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && typeFilteredProjects.length === 0 && (
          <SaEmpty
            title={search ? "No projects match your search" : "No projects for this year yet"}
            body={search ? `Nothing matches "${search}" in ${viewingYearLabel ?? "this year"}. Try another word or clear the search.` : `Projects the club posts for ${viewingYearLabel ?? "this year"} will be listed here with their type, date, place and cost.`}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first project</Button> : undefined}
          />
        )}

        {!loading && typeFilteredProjects.length > 0 && (
          <SaTableCard
            title="Projects"
            hint={`${totalCount} in ${viewingYearLabel ?? "the selected year"}${search ? `, matching "${search}"` : ""}. Open an ongoing project to see its child entries.`}
            label="Public image initiative projects"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Project</th>
                <th scope="col" className={agTh}>Type</th>
                <th scope="col" className={agTh}>Area of focus</th>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={cx(agTh, "text-end")}>Cost ({currencySymbol()})</th>
                {canView && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {typeFilteredProjects.map((project, index) => (
                <Fragment key={project.id}>
                  {renderProjectRow(project, index)}
                  {expandedParents.has(project.id) && childProjectsMap.get(project.id)?.map((child) => renderProjectRow(child, 0, true))}
                </Fragment>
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
          title="Delete Project"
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
