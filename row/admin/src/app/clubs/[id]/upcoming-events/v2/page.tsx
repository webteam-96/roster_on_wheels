"use client";

/**
 * Upcoming Events v2 listing — frontend overhaul module.
 *
 * Visual pattern mirrors the Announcements v2 listing (KPI tiles, colored
 * status chips, dense table) but the data still comes from the existing v1
 * endpoints (getUpcomingEvents + deleteUpcomingEvent + getClub).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Search, Trash2, AlertTriangle, X, Eye, Pencil,
} from "@/components/icons";
import {
  getClub,
  getUpcomingEvents,
  deleteClubEvent,
} from "@/services/api";
import EventSetupPanel from "@/components/club-events/EventSetupPanel";
import { UpcomingEventListItem } from "@/types/upcomingEvent";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty, V2Action, V2Actions } from "@/app/clubs/[id]/v2/ClubV2Kit";
import SendStatusBadges from "@/components/SendStatusBadges";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { appLocale } from "@/lib/appFormat";
import { useFormat } from "@/hooks/useFormat";
import { useEventZone } from "@/hooks/useEventZone";
import { SkeletonRows } from "@/components/row/AppKit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
const STATUS_OPTIONS = [
  { value: "all",         label: "All" },
  { value: "Published",   label: "Published" },
  { value: "Unpublished", label: "Unpublished" },
  { value: "Expired",     label: "Expired" },
];

function statusChipStyle(status: string): string {
  switch ((status || "").toLowerCase()) {
    case "published":   return "bg-status-lime-background text-status-lime-text border-transparent";
    case "unpublished": return "bg-status-orange-background text-status-orange-text border-transparent";
    case "expired":     return "bg-status-rose-background text-status-rose-text border-transparent";
    default:            return "bg-background-secondary-default text-text-primary border-separator-border";
  }
}

function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "–";
  try {
    return new Date(dateStr).toLocaleString(appLocale(), {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export default function UpcomingEventsV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;
  const fmt = useFormat();
  const zone = useEventZone({ clubId });

  const [clubName, setClubName] = useState("");
  const [events, setEvents] = useState<UpcomingEventListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  // searchInput = what the user is typing; search = committed query that fires the API.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  // "All" like Announcements, so an event saved unpublished is not hidden after saving (#15).
  const [statusFilter, setStatusFilter] = useState("all");
  const pageSize = 20;

  // Debounce search input → committed search (400ms after last keystroke).
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  const commitSearch = () => {
    if (searchInput !== search) {
      setSearch(searchInput);
      setPage(1);
    }
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  // KPI aggregates — fetched once across all statuses (separate light query)
  const [kpiTotal, setKpiTotal] = useState(0);
  const [kpiPublished, setKpiPublished] = useState(0);
  const [kpiExpired, setKpiExpired] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<UpcomingEventListItem | null>(null);
  const [deleteLater, setDeleteLater] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/upcoming-events/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/upcoming-events/v2/add?returnTo=${returnTo}`;

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const club = await getClub(clubId);
        if (cancelled) return;
        setClubName(club.clubName);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to initialize.");
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getUpcomingEvents(
        clubId, page, pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined,
      );
      setEvents(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setEvents([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, pageSize, statusFilter, search]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Refresh KPI tiles whenever data may have changed (mount + after delete).
  const refreshKpis = useCallback(async () => {
    try {
      const [totalRes, publishedRes, expiredRes] = await Promise.all([
        getUpcomingEvents(clubId, 1, 1, undefined, undefined),
        getUpcomingEvents(clubId, 1, 1, "Published", undefined),
        getUpcomingEvents(clubId, 1, 1, "Expired", undefined),
      ]);
      setKpiTotal(totalRes.totalCount);
      setKpiPublished(publishedRes.totalCount);
      setKpiExpired(expiredRes.totalCount);
    } catch {
      // leave previous KPI values in place on transient errors
    }
  }, [clubId]);

  useEffect(() => {
    refreshKpis();
  }, [refreshKpis]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(totalCount / pageSize)),
    [totalCount, pageSize],
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubEvent(clubId, deleteTarget.id, deleteLater);
      setDeleteTarget(null);
      setSuccessMessage(deleteLater ? "This event and the later ones of its repeat were deleted." : "Event deleted successfully.");
      fetchEvents();
      refreshKpis();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete event.");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Upcoming Events"
        pageSubtitle="Manage upcoming events"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Upcoming Events" lead={<>{clubName || "–"} · Manage upcoming events</>} backHref={parentReturnTo ? decodeURIComponent(parentReturnTo) : `/clubs/${clubId}/dashboard`}>
<HeroTile label="Total Events" value={fmtInt(kpiTotal)} sub="All-time" />
<HeroTile label="Published" value={fmtInt(kpiPublished)} sub="Active in window" />
<HeroTile label="Expired" value={fmtInt(kpiExpired)} sub="Past expiry" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Event Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Manage upcoming events · {totalCount} total
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <V2Select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </V2Select>
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search title…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitSearch(); } }}
                  className="pl-7 pr-7 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {canManage && (
                <ButtonLink
                  href={addUrl}
                 leadingIcon={RiAddLine}>Add Event</ButtonLink>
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
                    <th className={agTh}>Title</th>
                    <th className={agTh}>Status</th>
                    <th className={agTh}>Event Date</th>
                    <th className={agTh}>Publish Date</th>
                    <th className={agTh}>Expiry Date</th>
                    {canManage && <th className={cx(agTh, "text-end! w-12")}></th>}
                  </tr>
                </thead>
                <tbody>
                  {events.map((e, i) => {
                    const detailHref = `/clubs/${clubId}/upcoming-events/${e.id}`;
                    const imgSrc = e.imagePath
                      ? `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}${e.imagePath}`
                      : null;
                    return (
                      <tr key={e.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * pageSize + i + 1}</td>
                        <td className={cx(agTd, "text-text-primary")}>
                          <div
                            role="link"
                            tabIndex={0}
                            onClick={() => router.push(detailHref)}
                            onKeyDown={(ev) => { if (ev.key === "Enter") router.push(detailHref); }}
                            className="flex items-center gap-2 cursor-pointer hover:text-status-blue-text"
                          >
                            {imgSrc && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={imgSrc}
                                alt=""
                                className="h-10 w-10 rounded object-cover border border-separator-border"
                              />
                            )}
                            <span>
                              {e.title || "–"}
                              {(e.eventTypeName || e.seriesId) && (
                                <span className="block text-xs font-normal text-text-tertiary">
                                  {[e.eventTypeName, e.seriesId ? "Repeats" : null].filter(Boolean).join(" · ")}
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${statusChipStyle(e.status)}`}>
                            {e.status || "–"}
                          </span>
                          <SendStatusBadges item={e} />
                        </td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{e.eventDate ? fmt.eventDateTime(e.eventDate, zone) : "-"}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{formatDateTime(e.publishDate)}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{formatDateTime(e.expiryDate)}</td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <V2Actions>
                                <V2Action icon={Eye} label="View" onClick={() => router.push(detailHref)} />
                                {e.status !== "Expired" && (
                                  <V2Action icon={Pencil} label="Edit" onClick={() =>
                                      router.push(`/clubs/${clubId}/upcoming-events/v2/${e.id}/edit?returnTo=${returnTo}`)
                                    } />
                                )}
                                <V2Action icon={Trash2} label="Delete" onClick={() => { setDeleteLater(false); setDeleteTarget(e); }} danger />
                              </V2Actions>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {events.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 7} className="border-t border-separator-border">
<V2Empty title={<>{search || statusFilter !== "all"
                          ? "No events match your filters."
                          : "No events yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {totalCount} event{totalCount === 1 ? "" : "s"}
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

        {canManage && <EventSetupPanel clubId={clubId} />}

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Event"
          description={
            <>
              Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This action cannot be undone.
              {deleteTarget?.seriesId && (
                <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" checked={deleteLater} onChange={(ev) => setDeleteLater(ev.target.checked)} className="h-4 w-4" />
                  Also delete the later events of this repeat
                </label>
              )}
            </>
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
