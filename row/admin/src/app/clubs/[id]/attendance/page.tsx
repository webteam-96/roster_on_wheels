"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { AttendanceListItem } from "@/types/attendance";
import {
  getClub,
  getAttendanceList,
  deleteAttendance,
  getAttendanceYears,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
import { AG, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaTableCard, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

import { useFormat } from "@/hooks/useFormat";
import { useEventZone } from "@/hooks/useEventZone";
import { ListPageSkeleton } from "@/components/row/AppKit";
export default function AttendancePage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [attendanceList, setAttendanceList] = useState<AttendanceListItem[]>([]);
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
  const [deleteTarget, setDeleteTarget] = useState<AttendanceListItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  // ⚠️ View must NOT depend on canManage — hiding Edit would otherwise hide the
  // only way into a record and leave a list you cannot open.
  const canView = isClubAdmin;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;
  const fmt = useFormat();
  const zone = useEventZone({ clubId });

  useEffect(() => {
    async function init() {
      try {
        const [club, attYears] = await Promise.all([
          getClub(clubId),
          getAttendanceYears(clubId),
        ]);
        setClubName(club.clubName);
        setYears(attYears);
        const currentYear = attYears.find((y: { isCurrent: boolean }) => y.isCurrent);
        setSelectedYearId(currentYear ? currentYear.id : attYears.length > 0 ? attYears[0].id : null);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to initialize.");
        setLoading(false);
      }
    }
    init();
  }, [clubId]);

  const fetchAttendance = useCallback(async () => {
    if (!selectedYearId) { setLoading(false); return; }
    setLoading(true);
    try {
      const result = await getAttendanceList(
        clubId, selectedYearId, page, pageSize,
        search || undefined
      );
      setAttendanceList(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setAttendanceList([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, selectedYearId, page, search]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    router.push(`/clubs/${clubId}/attendance/add`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAttendance(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Attendance deleted successfully.");
      fetchAttendance();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete attendance.");
    }
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return fmt.eventDateTime(dateStr, zone);
  };

  const filteredAttendance = attendanceList.filter((item) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (item.eventName || "").toLowerCase().includes(q) ||
      (item.eventDateTime ? formatDateTime(item.eventDateTime).toLowerCase().includes(q) : false)
    );
  });

  const memberMarks = attendanceList.reduce((n, a) => n + (a.membersCount || 0), 0);
  const guestMarks = attendanceList.reduce((n, a) => n + (a.annsCount || 0) + (a.annetsCount || 0) + (a.visitorsCount || 0) + (a.rotariansCount || 0) + (a.delegatesCount || 0), 0);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{viewingYearLabel && <HeroChip dot={AG.gold}>RY {viewingYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage && selectedYearId ? <HeroChip>View only</HeroChip> : null}</>}
          title="Attendance"
          lead="Meeting and event attendance the club has recorded, with members, family and guests counted for each."
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink variant="secondary" href={`/clubs/${clubId}/attendance/standing`}>Makeups and standing</ButtonLink>
              {canManage && <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add attendance</Button>}
            </div>
          }
        >
          <HeroTile label="Records this year" value={loading ? "-" : totalCount} sub={viewingYearLabel ? `Rotary year ${viewingYearLabel}` : undefined} />
          <HeroTile label="Member attendances" value={loading ? "-" : memberMarks} sub={`Across ${attendanceList.length} record${attendanceList.length === 1 ? "" : "s"} on this page`} />
          <HeroTile label="Family and guests" value={loading ? "-" : guestMarks} sub="Anns, annets, visitors, Rotarians, delegates" />
        </AgHero>

        {isClubAdmin && !canManage && selectedYearId && (
          <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaYearSelect years={years} value={selectedYearId} onChange={(id) => { setSelectedYearId(id); setPage(1); }} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Event name, then Enter" />
          {attendanceList.length > 0 && (
            <SaSearch label="Filter this page" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Event name or date" />
          )}
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && attendanceList.length === 0 && (
          <SaEmpty
            title={search ? "No records match your search" : "No attendance recorded yet"}
            body={search ? `Nothing matches "${search}" in ${viewingYearLabel ?? "this year"}. Try another word or clear the search.` : `Attendance taken at meetings and events in ${viewingYearLabel ?? "this year"} will be listed here with the head count for each.`}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Record attendance</Button> : undefined}
          />
        )}

        {!loading && filteredAttendance.length === 0 && attendanceList.length > 0 && searchQuery && (
          <SaEmpty
            title="No results on this page"
            body={`No attendance records on this page match "${searchQuery}".`}
            action={<Button variant="secondary" onClick={() => setSearchQuery("")}>Clear filter</Button>}
          />
        )}

        {!loading && filteredAttendance.length > 0 && (
          <SaTableCard
            title="Attendance records"
            hint={`${totalCount} in ${viewingYearLabel ?? "the selected year"}${search ? `, matching "${search}"` : ""}`}
            label="Attendance records"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Event</th>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Members</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Anns</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Annets</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Visitors</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Rotarians</th>
                <th scope="col" className={cx(agTh, "px-3 text-end")}>Delegates</th>
                {canView && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {filteredAttendance.map((item, index) => (
                <tr key={item.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}><div className="min-w-[160px] text-body-semibold text-text-primary">{item.eventName}</div></td>
                  <td className={cx(agTd, "min-w-[150px] tabular-nums")}>{formatDateTime(item.eventDateTime)}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.membersCount}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.annsCount}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.annetsCount}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.visitorsCount}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.rotariansCount}</td>
                  <td className={cx(agTd, "px-3 text-end tabular-nums")}>{item.delegatesCount}</td>
                  {canView && (
                    <td className={agTd}>
                      <SaRowActions
                        name={item.eventName}
                        onView={() => router.push(`/clubs/${clubId}/attendance/${item.id}`)}
                        onEdit={canManage ? () => router.push(`/clubs/${clubId}/attendance/${item.id}/edit`) : undefined}
                        onDelete={canManage ? () => setDeleteTarget(item) : undefined}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </SaTableCard>
        )}

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Attendance"
          description={
            <>Are you sure you want to delete <span className="font-semibold text-text-primary">{deleteTarget?.eventName}</span>? This action cannot be undone.</>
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
