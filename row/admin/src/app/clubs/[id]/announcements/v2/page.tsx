"use client";

/**
 * Announcements v2 listing — frontend overhaul module.
 *
 * Visual pattern mirrors the Club Admin Dashboard listings (KPI tiles, colored
 * status chips, dense table) but the data still comes from the existing v1
 * endpoints (getAnnouncements + deleteAnnouncement + getClub).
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
  getAnnouncements,
  deleteAnnouncement,
} from "@/services/api";
import { AnnouncementListItem } from "@/types/announcement";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty, V2Action, V2Actions } from "@/app/clubs/[id]/v2/ClubV2Kit";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import SendStatusBadges from "@/components/SendStatusBadges";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { appLocale } from "@/lib/appFormat";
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

function yesNoChip(value: boolean): string {
  return value
    ? "bg-status-blue-background text-status-blue-text border-transparent"
    : "bg-background-secondary-default text-text-secondary border-separator-border";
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

export default function AnnouncementsV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  // searchInput = what the user is typing; search = committed query that fires the API.
  // Committed via Enter, the explicit search submit, or a 400ms debounce — never per keystroke.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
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
  const [kpiBanners, setKpiBanners] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<AnnouncementListItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/announcements/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/announcements/v2/add?returnTo=${returnTo}`;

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

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getAnnouncements(
        clubId, page, pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined,
      );
      setAnnouncements(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setAnnouncements([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, pageSize, statusFilter, search]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  // Refresh KPI tiles whenever data may have changed (mount + after delete).
  // Backend has no aggregate endpoint, so:
  //  • Total/Published/Expired come from server-side totalCount (cheap: pageSize=1).
  //  • Banners has no dedicated filter, so we page through using a large page size
  //    until we've seen every row. This keeps the count accurate even when clubs
  //    have >500 announcements.
  const refreshKpis = useCallback(async () => {
    try {
      const [totalRes, publishedRes, expiredRes] = await Promise.all([
        getAnnouncements(clubId, 1, 1, undefined, undefined),
        getAnnouncements(clubId, 1, 1, "Published", undefined),
        getAnnouncements(clubId, 1, 1, "Expired", undefined),
      ]);
      setKpiTotal(totalRes.totalCount);
      setKpiPublished(publishedRes.totalCount);
      setKpiExpired(expiredRes.totalCount);

      // Banner aggregate — page through to avoid the 500-row cap.
      const BANNER_PAGE = 500;
      let bannerCount = 0;
      let pageNo = 1;
      let seen = 0;
      const total = totalRes.totalCount;
      while (seen < total) {
        const chunk = await getAnnouncements(clubId, pageNo, BANNER_PAGE, undefined, undefined);
        if (!chunk.items.length) break;
        bannerCount += chunk.items.filter((a) => a.isDisplayOnBanner).length;
        seen += chunk.items.length;
        pageNo += 1;
        // Safety guard against runaway loops if backend totalCount disagrees with items length.
        if (pageNo > 50) break;
      }
      setKpiBanners(bannerCount);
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
      await deleteAnnouncement(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Announcement deleted successfully.");
      fetchAnnouncements();
      refreshKpis();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete announcement.");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Announcements"
        pageSubtitle="Broadcast messages to members"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Announcements" lead={<>{clubName || "–"} · Broadcast messages to members</>} backHref={parentReturnTo ? decodeURIComponent(parentReturnTo) : `/clubs/${clubId}/dashboard`}>
<HeroTile label="Total Announcements" value={fmtInt(kpiTotal)} sub="All-time" />
<HeroTile label="Published" value={fmtInt(kpiPublished)} sub="Active in window" />
<HeroTile label="Expired" value={fmtInt(kpiExpired)} sub="Past expiry" />
<HeroTile label="Banners" value={fmtInt(kpiBanners)} sub="Display on banner" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Announcement Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Manage announcements · {totalCount} total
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
                 leadingIcon={RiAddLine}>Add Announcement</ButtonLink>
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
                    <th className={agTh}>Publish Date</th>
                    <th className={agTh}>Expiry Date</th>
                    <th className={cx(agTh, "text-center!")}>Banner</th>
                    {canManage && <th className={cx(agTh, "text-end! w-12")}></th>}
                  </tr>
                </thead>
                <tbody>
                  {announcements.map((a, i) => {
                    const detailHref = `/clubs/${clubId}/announcements/${a.id}`;
                    const imgSrc = a.imagePath
                      ? `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}${a.imagePath}`
                      : null;
                    return (
                      <tr key={a.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * pageSize + i + 1}</td>
                        <td className={cx(agTd, "text-text-primary")}>
                          <div
                            role="link"
                            tabIndex={0}
                            onClick={() => router.push(detailHref)}
                            onKeyDown={(e) => { if (e.key === "Enter") router.push(detailHref); }}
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
                            <span>{a.title || "–"}</span>
                          </div>
                        </td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${statusChipStyle(a.status)}`}>
                            {a.status || "–"}
                          </span>
                          <SendStatusBadges item={a} />
                        </td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{formatDateTime(a.publishDateTime)}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{formatDateTime(a.expiryDateTime)}</td>
                        <td className={cx(agTd, "text-center")}>
                          <span className={`inline-flex items-center text-[14px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${yesNoChip(a.isDisplayOnBanner)}`}>
                            {a.isDisplayOnBanner ? "Yes" : "No"}
                          </span>
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <V2Actions>
                                <V2Action icon={Eye} label="View" onClick={() => router.push(detailHref)} />
                                {a.status !== "Expired" && (
                                  <V2Action icon={Pencil} label="Edit" onClick={() =>
                                      router.push(`/clubs/${clubId}/announcements/v2/${a.id}/edit?returnTo=${returnTo}`)
                                    } />
                                )}
                                <V2Action icon={Trash2} label="Delete" onClick={() => setDeleteTarget(a)} danger />
                              </V2Actions>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {announcements.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 7} className="border-t border-separator-border">
<V2Empty title={<>{search || statusFilter !== "all"
                          ? "No announcements match your filters."
                          : "No announcements yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {totalCount} announcement{totalCount === 1 ? "" : "s"}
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

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Announcement"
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
