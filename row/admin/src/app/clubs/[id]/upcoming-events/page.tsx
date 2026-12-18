"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { UpcomingEventListItem } from "@/types/upcomingEvent";
import {
  getClub,
  getUpcomingEvents,
  deleteUpcomingEvent,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { useCurrentRotaryYear } from "@/hooks/useCurrentRotaryYear";
import { Button } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
import { AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaThumb, SaToolbar, saApi } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import SendStatusBadges from "@/components/SendStatusBadges";
import SearchBox from "@/components/SearchBox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Published", label: "Published" },
  { value: "Expired", label: "Expired" },
  { value: "Unpublished", label: "Unpublished" },
];

export default function UpcomingEventsPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [events, setEvents] = useState<UpcomingEventListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const pageSize = 20;

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UpcomingEventListItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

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

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getUpcomingEvents(
        clubId, page, pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined
      );
      setEvents(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setEvents([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, search, statusFilter]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    router.push(`/clubs/${clubId}/upcoming-events/add`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteUpcomingEvent(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Event deleted successfully.");
      fetchEvents();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete event.");
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const filteredEvents = events.filter((event) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (event.title || "").toLowerCase().includes(q) ||
      (event.eventDate ? formatDate(event.eventDate).toLowerCase().includes(q) : false) ||
      (event.status || "").toLowerCase().includes(q)
    );
  });

  const [openedAt] = useState(() => Date.now());
  const countBy = (st: string) => events.filter((e) => e.status === st).length;
  const nextEvent = events
    .filter((e) => e.eventDate && new Date(e.eventDate).getTime() >= openedAt)
    .sort((a, b) => new Date(a.eventDate!).getTime() - new Date(b.eventDate!).getTime())[0];

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<><HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage ? <HeroChip>View only</HeroChip> : null}</>}
          title="Upcoming Events"
          lead="Events the club announces to members and on its website, with publish and expiry dates."
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add event</Button> : undefined}
        >
          <HeroTile label="Events" value={loading ? "-" : totalCount} sub={statusFilter === "all" ? "All statuses" : statusFilter} />
          <HeroTile label="Published" value={loading ? "-" : countBy("Published")} sub="On this page" />
          <HeroTile label="Next event" value={loading ? "-" : nextEvent ? new Date(nextEvent.eventDate!).toLocaleDateString(appLocale(), { day: "2-digit", month: "short" }) : "None"} sub={nextEvent?.title ?? "No future event on this page"} />
        </AgHero>

        {isClubAdmin && !canManage && (
          <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={STATUS_OPTIONS.map((o) => ({ id: o.value, label: o.label }))} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title, then Enter" />
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && events.length === 0 && (
          <SaEmpty
            title={search ? "No events match your search" : "No upcoming events yet"}
            body={search ? `Nothing matches "${search}". Try another word or clear the search.` : "Events the club announces will be listed here with their event, publish and expiry dates."}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first event</Button> : undefined}
          />
        )}

        {!loading && events.length > 0 && (
          <SaTableCard
            title="Events"
            hint={`${totalCount} event${totalCount === 1 ? "" : "s"}`}
            label="Upcoming events"
            action={<div className="w-full sm:w-[260px]"><SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Filter this page" /></div>}
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Event</th>
                <th scope="col" className={agTh}>Event date</th>
                <th scope="col" className={agTh}>Publish</th>
                <th scope="col" className={agTh}>Expiry</th>
                <th scope="col" className={agTh}>Status</th>
                {canView && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {filteredEvents.length === 0 && (
                <tr><td colSpan={7} className={cx(agTd, "py-8 text-center text-text-secondary")}>No events on this page match &quot;{searchQuery}&quot;.</td></tr>
              )}
              {filteredEvents.map((event, index) => (
                <tr key={event.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}>
                    <div className="flex min-w-[220px] items-center gap-3">
                      <SaThumb src={saApi(event.imagePath)} name={event.title} />
                      <Link href={`/clubs/${clubId}/upcoming-events/${event.id}`} className="text-body-semibold text-text-primary hover:underline">{event.title}</Link>
                    </div>
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{formatDate(event.eventDate)}</td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{formatDate(event.publishDate)}</td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{formatDate(event.expiryDate)}</td>
                  <td className={agTd}>
                    <div className="flex flex-col items-start gap-1">
                      <AgPill tone={event.status === "Published" ? "good" : event.status === "Expired" ? "bad" : event.status === "Unpublished" ? "warn" : "neutral"}>{event.status}</AgPill>
                      <SendStatusBadges item={event} />
                    </div>
                  </td>
                  {canView && (
                    <td className={agTd}>
                      <SaRowActions
                        name={event.title}
                        onView={() => router.push(`/clubs/${clubId}/upcoming-events/${event.id}`)}
                        onEdit={event.status !== "Expired" && canManage ? () => router.push(`/clubs/${clubId}/upcoming-events/${event.id}/edit`) : undefined}
                        onDelete={canManage ? () => setDeleteTarget(event) : undefined}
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
          title="Delete Event"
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
