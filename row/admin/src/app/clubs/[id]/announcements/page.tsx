"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { AnnouncementListItem } from "@/types/announcement";
import {
  getClub,
  getAnnouncements,
  deleteAnnouncement,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { useCurrentRotaryYear } from "@/hooks/useCurrentRotaryYear";
import { Button } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
import { AG, AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaThumb, SaToolbar, saApi } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import SendStatusBadges from "@/components/SendStatusBadges";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
const STATUS_OPTIONS = [
  { value: "Published", label: "Published" },
  { value: "Unpublished", label: "Unpublished" },
  { value: "Expired", label: "Expired" },
  { value: "all", label: "All" },
];

export default function AnnouncementsPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("Published");
  const pageSize = 20;

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementListItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [now] = useState(() => Date.now());

  // This module carries no Rotary year, so editing it needs CURRENT-year rights —
  // the same rule AdminYearGuard.ClubYearlessAsync applies on the server.
  const currentYearId = useCurrentRotaryYear();
  const { years: ywarYears } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYearless(yearRights, currentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    ywarYears.find((y) => y.id === currentYearId)?.yearLabel ?? "";

  // ⚠️ View must NOT depend on canManage — see the comment in projects/page.tsx.
  const canView = isClubAdmin;
  useEffect(() => {
    async function init() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to initialize.");
        setLoading(false);
      }
    }
    init();
  }, [clubId]);

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getAnnouncements(
        clubId, page, pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined
      );
      setAnnouncements(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setAnnouncements([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, search, statusFilter]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    router.push(`/clubs/${clubId}/announcements/add`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAnnouncement(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Announcement deleted successfully.");
      fetchAnnouncements();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete announcement.");
    }
  };

  const filteredAnnouncements = announcements.filter((ann) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      ann.title?.toLowerCase().includes(q) ||
      ann.status?.toLowerCase().includes(q) ||
      String(ann.id).includes(q)
    );
  });

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const onBanner = announcements.filter((a) => a.isDisplayOnBanner).length;
  const weekAhead = now + 7 * 864e5;
  const expiringSoon = announcements.filter((a) => a.expiryDateTime && new Date(a.expiryDateTime).getTime() > now && new Date(a.expiryDateTime).getTime() < weekAhead).length;
  const statusLabel = STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? "All";

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{ywarCurrentYearLabel && <HeroChip dot={AG.gold}>RY {ywarCurrentYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage ? <HeroChip>View only</HeroChip> : null}</>}
          title="Announcements"
          lead="Notices the club publishes to members. Banner announcements also show at the top of the club website."
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add announcement</Button> : undefined}
        >
          <HeroTile label={statusFilter === "all" ? "Announcements" : statusLabel} value={loading ? "-" : totalCount} sub={search ? `Matching "${search}"` : "Matching the status filter"} />
          <HeroTile label="On the banner" value={loading ? "-" : onBanner} sub="On this page" />
          <HeroTile label="Expiring in 7 days" value={loading ? "-" : expiringSoon} sub="On this page" />
        </AgHero>

        {isClubAdmin && !canManage && (
          <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={STATUS_OPTIONS.map((o) => ({ id: o.value, label: o.label }))} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title, then Enter" />
          {announcements.length > 0 && (
            <SaSearch label="Filter this page" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Title, status or id" />
          )}
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && announcements.length === 0 && (
          <SaEmpty
            title={search ? "No announcements match your search" : "No announcements yet"}
            body={search ? `Nothing matches "${search}". Try another word or clear the search.` : `${statusLabel === "All" ? "Announcements" : `${statusLabel} announcements`} the club posts will be listed here with their publish and expiry times.`}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first announcement</Button> : undefined}
          />
        )}

        {!loading && filteredAnnouncements.length === 0 && searchQuery && announcements.length > 0 && (
          <SaEmpty
            title="No results on this page"
            body={`No announcements on this page match "${searchQuery}". Try a different term.`}
            action={<Button variant="secondary" onClick={() => setSearchQuery("")}>Clear filter</Button>}
          />
        )}

        {!loading && filteredAnnouncements.length > 0 && (
          <SaTableCard
            title="Announcements"
            hint={`${totalCount} ${statusFilter === "all" ? "in total" : statusLabel.toLowerCase()}${search ? `, matching "${search}"` : ""}`}
            label="Announcements"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Title</th>
                <th scope="col" className={agTh}>Publish</th>
                <th scope="col" className={agTh}>Expiry</th>
                <th scope="col" className={agTh}>Banner</th>
                <th scope="col" className={agTh}>Status</th>
                {canView && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {filteredAnnouncements.map((ann, index) => (
                <tr key={ann.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}>
                    <div className="flex min-w-[220px] items-center gap-3">
                      <SaThumb src={saApi(ann.imagePath)} name={ann.title} />
                      <span className="text-body-semibold text-text-primary">{ann.title}</span>
                    </div>
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{formatDateTime(ann.publishDateTime)}</td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{formatDateTime(ann.expiryDateTime)}</td>
                  <td className={agTd}><AgPill tone={ann.isDisplayOnBanner ? "info" : "neutral"}>{ann.isDisplayOnBanner ? "Yes" : "No"}</AgPill></td>
                  <td className={agTd}>
                    <div className="flex flex-col items-start gap-1">
                      <AgPill tone={ann.status === "Published" ? "good" : ann.status === "Expired" ? "bad" : ann.status === "Unpublished" ? "warn" : "neutral"}>{ann.status}</AgPill>
                      <SendStatusBadges item={ann} />
                    </div>
                  </td>
                  {canView && (
                    <td className={agTd}>
                      <SaRowActions
                        name={ann.title}
                        onView={() => router.push(`/clubs/${clubId}/announcements/${ann.id}`)}
                        onEdit={ann.status !== "Expired" && canManage ? () => router.push(`/clubs/${clubId}/announcements/${ann.id}/edit`) : undefined}
                        onDelete={canManage ? () => setDeleteTarget(ann) : undefined}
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
          title="Delete Announcement"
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
