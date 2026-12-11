"use client";

/**
 * Banner Photos v2 listing — frontend overhaul module.
 *
 * Visual pattern mirrors the Club Admin Dashboard listings (KPI tiles, colored
 * chips, dense table) but the data still comes from the existing v1 endpoints
 * (getClubBanners + getClubBannerAvailableYears + updateClubBanner +
 *  deleteClubBanner + reorderClubBannersAll + getClub).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ImageIcon, EyeOff, Search, Edit3, Trash2, AlertTriangle, GripVertical, Eye,
} from "@/components/icons";
import {
  getClub,
  getClubBanners,
  getClubBannerAvailableYears,
  deleteClubBanner,
  updateClubBanner,
  reorderClubBannersAll,
  getPhotoUrl,
} from "@/services/api";
import { ClubBanner } from "@/types/banner";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { SkeletonRows } from "@/components/row/AppKit";

import { V2Hero, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
const MAX_ACTIVE = 6;

function statusChipStyle(isActive: boolean): string {
  return isActive
    ? "bg-status-lime-background text-status-lime-text border-transparent"
    : "bg-background-secondary-default text-text-secondary border-separator-border";
}

export default function BannerPhotosV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  // Year now comes from the global topbar (?yearId= URL param). We still fetch
  // the available-year list so we can render its label and fall back to the
  // current year when the URL param is absent — but there is no local dropdown.
  const [filterYears, setFilterYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const urlYearStr = searchParams.get("yearId");
  const urlYearId = urlYearStr ? parseInt(urlYearStr, 10) || null : null;
  const currentYearFromList = filterYears.find((y) => y.isCurrent)?.id ?? filterYears[0]?.id ?? null;
  const selectedYearId = urlYearId ?? currentYearFromList;

  // ⚠️ Club website content IS year-scoped: each Rotary year has its own banners,
  // adverts and contact details. So a member may only change the year they
  // administer — including the year the LIVE public site is showing.
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManageYear = (isSuperAdmin || isAdmin) && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  const canManage = canManageYear;
  const editableYears = heldYearLabels(yearRights, filterYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [records, setRecords] = useState<ClubBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [search, setSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ClubBanner | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  // Preserve yearId through the two-hop chain so Add/Edit save comes back to
  // THIS listing on the SAME year.
  const listingQs: string[] = [];
  if (parentReturnTo) listingQs.push(`returnTo=${encodeURIComponent(parentReturnTo)}`);
  if (urlYearId) listingQs.push(`yearId=${urlYearId}`);
  const myListingUrl = `/clubs/${clubId}/website-data/banners/v2${listingQs.length ? `?${listingQs.join("&")}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  // Back arrow honors parent returnTo (e.g. /club-admin-dashboard/my-club-website)
  // so users land back on the upstream dashboard tab instead of the legacy hub.
  const backHref = parentReturnTo || `/clubs/${clubId}/website-data`;

  const addUrl = `/clubs/${clubId}/website-data/banners/v2/add?returnTo=${returnTo}`;

  // Drag & drop reorder — disabled while a search filter is active (would reorder filtered subset only)
  const { dragProps } = useDragSort(records, setRecords, async (ids) => {
    try { await reorderClubBannersAll(clubId, ids); }
    catch { setErrorMessage("Failed to save order."); }
  });

  useEffect(() => {
    // Guard: useParams() can briefly yield an empty object during client-side
    // navigation/hydration, making clubId = NaN. Skip the fetch in that case;
    // the effect will re-run once params.id is populated.
    if (!Number.isFinite(clubId)) return;
    let cancelled = false;
    async function init() {
      // Run club + years independently — a transient failure on getClub (e.g.
      // a 403 from the kill-switch check) should NOT block the year list and
      // record fetch, otherwise the listing stays empty and KPIs show 0.
      const [clubRes, dyearsRes] = await Promise.allSettled([
        getClub(clubId),
        getClubBannerAvailableYears(clubId),
      ]);
      if (cancelled) return;

      if (clubRes.status === "fulfilled") {
        setClubName(clubRes.value.clubName);
      }

      if (dyearsRes.status === "fulfilled") {
        setFilterYears(dyearsRes.value);
      } else {
        const e = dyearsRes.reason as { response?: { data?: { message?: string } } };
        setErrorMessage(e?.response?.data?.message || "Failed to load year list.");
      }
      setLoading(false);
    }
    init();
    return () => { cancelled = true; };
  }, [clubId]);

  const fetchRecords = useCallback(async (yearId: number) => {
    setLoadingRecords(true);
    try {
      const data = await getClubBanners(clubId, yearId);
      setRecords(data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to load banners.");
    } finally {
      setLoadingRecords(false);
    }
  }, [clubId]);

  useEffect(() => {
    if (selectedYearId) {
      fetchRecords(selectedYearId);
    } else {
      setRecords([]);
    }
  }, [selectedYearId, fetchRecords]);

  const filtered = useMemo<ClubBanner[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) =>
      (r.description || "").toLowerCase().includes(q) ||
      (r.isActive ? "active" : "inactive").includes(q)
    );
  }, [records, search]);

  const yearLabel = filterYears.find((y) => y.id === selectedYearId)?.yearLabel ?? "–";

  // Aggregate KPIs from the current year's records.
  const totalBanners = records.length;
  const activeBanners = records.filter((r) => r.isActive).length;
  const inactiveBanners = totalBanners - activeBanners;

  const refreshAfterChange = async () => {
    try {
      const dyears = await getClubBannerAvailableYears(clubId);
      setFilterYears(dyears);
      if (selectedYearId) fetchRecords(selectedYearId);
      else setRecords([]);
    } catch {
      // ignore — listing will refresh on next year change
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubBanner(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Banner deleted successfully.");
      await refreshAfterChange();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete banner.");
    }
  };

  const handleToggleActive = async (banner: ClubBanner) => {
    if (!banner.isActive && activeBanners >= MAX_ACTIVE) {
      setErrorMessage(`Maximum ${MAX_ACTIVE} active banners allowed per year.`);
      return;
    }
    try {
      await updateClubBanner(clubId, banner.id, {
        bannerImagePath: banner.bannerImagePath,
        // Send the link and document back too: the API stores what it is sent, so leaving them out cleared them.
        documentPath: banner.documentPath || undefined,
        linkUrl: banner.linkUrl || undefined,
        description: banner.description,
        sortOrder: banner.sortOrder,
        isActive: !banner.isActive,
      });
      setSuccessMessage(banner.isActive ? "Banner deactivated." : "Banner activated.");
      if (selectedYearId) fetchRecords(selectedYearId);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to update banner status.");
    }
  };

  return (
    <ProtectedRoute>
      {!canManage && selectedYearId && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <ClubAdminShell
        pageTitle="Banners"
        pageSubtitle="Public website banners"
        activeNavHref="/club-admin-dashboard/my-club-website"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Banner Photos" lead={<>RY {yearLabel} · {clubName || "–"}</>} backHref={backHref}>
<HeroTile label="Total Banners" value={fmtInt(totalBanners)} sub={`RY ${yearLabel}`} />
<HeroTile label="Active" value={`${fmtInt(activeBanners)}/${MAX_ACTIVE}`} sub="Shown on website" />
<HeroTile label="Inactive" value={fmtInt(inactiveBanners)} sub="Hidden / draft" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Banner Records</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              {canManage && (
                <ButtonLink
                  href={addUrl}
                 leadingIcon={RiAddLine}>Add Banner</ButtonLink>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {loading || loadingRecords ? (
              <SkeletonRows />
            ) : (
              <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-10")}>Sr</th>
                    <th className={cx(agTh, "w-24")}>Thumbnail</th>
                    <th className={agTh}>Description</th>
                    <th className={cx(agTh, "w-24")}>Status</th>
                    {canManage && <th className={cx(agTh, "text-center! w-20")}>Toggle</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                    {canManage && <th className={cx(agTh, "text-center! w-16")}>Sort</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => {
                    const photoUrl = getPhotoUrl(r.bannerImagePath);
                    const recordsIdx = records.findIndex((rec) => rec.id === r.id);
                    const dragEnabled = canManage && !search;
                    return (
                      <tr key={r.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{i + 1}</td>
                        <td className={agTd}>
                          <div className="relative h-10 w-20 overflow-hidden rounded bg-background-tertiary-default border border-separator-border">
                            {photoUrl ? (
                              <Image src={photoUrl} alt={r.description || "Banner"} fill className="object-cover" unoptimized />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-status-blue-background text-blue-600">
                                <ImageIcon className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className={cx(agTd, "text-text-primary")}>
                          {r.description ? (
                            <span className="line-clamp-2 max-w-md">{r.description}</span>
                          ) : (
                            <span className="text-text-tertiary italic">No description</span>
                          )}
                        </td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${statusChipStyle(r.isActive)}`}>
                            {r.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-center")}>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(r)}
                              title={r.isActive ? "Deactivate" : "Activate"}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-lime-text hover:bg-status-lime-background"
                              aria-label={r.isActive ? "Deactivate banner" : "Activate banner"}
                            >
                              {r.isActive ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </td>
                        )}
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <Link
                              href={`/clubs/${clubId}/website-data/banners/v2/${r.id}/edit?returnTo=${returnTo}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit banner"
                            >
                              <Edit3 size={16} />
                            </Link>
                          </td>
                        )}
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
                              aria-label="Delete banner"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        )}
                        {canManage && (
                          <td
                            className={cx(agTd, "text-center")}
                            title={dragEnabled ? "Drag to reorder" : "Clear search to enable reorder"}
                            {...(dragEnabled ? dragProps(recordsIdx) : {})}
                          >
                            <GripVertical className={`h-4 w-4 inline-block ${dragEnabled ? "text-text-tertiary cursor-grab" : "text-text-tertiary cursor-not-allowed"}`} />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 8 : 4} className="border-t border-separator-border">
<V2Empty title={<>{search
                          ? "No banners match your search."
                          : filterYears.length === 0
                            ? "No banners recorded yet."
                            : "No banners for the selected year."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {filtered.length} banner{filtered.length === 1 ? "" : "s"} · {yearLabel}
          </div>
        </div>

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Banner"
          description={
            <>
              Are you sure you want to delete this banner
              {deleteTarget?.description ? (
                <> &mdash; <span className="font-semibold text-foreground">{deleteTarget.description}</span></>
              ) : null}
              ? This action cannot be undone.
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
