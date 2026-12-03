"use client";

/**
 * Social Media Links v2 listing — frontend overhaul module.
 *
 * Visual pattern mirrors the Club Admin Dashboard listing modules
 * (KPI tiles, colored platform chips, dense table). All data still comes
 * from the existing v1 endpoints (getClubSocialLinks + getClub +
 * deleteClubSocialLink + reorderClubSocialLinksAll).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, AlertTriangle, Download, GripVertical, ExternalLink,
} from "@/components/icons";
import {
  getClub,
  getClubSocialLinks,
  deleteClubSocialLink,
  reorderClubSocialLinksAll,
} from "@/services/api";
import { ClubSocialLink, SOCIAL_PLATFORMS } from "@/types/socialLink";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { fileTimestamp } from "@/lib/dateUtils";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { SkeletonRows } from "@/components/row/AppKit";

import { V2Hero, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
function getPlatformLabel(value: string): string {
  return SOCIAL_PLATFORMS.find((p) => p.value === value)?.label || value;
}

function platformChipStyle(platform: string): string {
  switch (platform) {
    case "facebook":   return "bg-status-blue-background text-status-blue-text border-transparent";
    case "instagram":  return "bg-pink-50 text-pink-700 border-pink-200";
    case "twitter":    return "bg-background-tertiary-default text-text-primary border-separator-border";
    case "linkedin":   return "bg-status-blue-background text-status-blue-text border-transparent";
    case "youtube":    return "bg-status-rose-background text-status-rose-text border-transparent";
    case "telegram":   return "bg-cyan-50 text-cyan-700 border-cyan-200";
    case "pinterest":  return "bg-status-rose-background text-status-rose-text border-transparent";
    case "threads":    return "bg-zinc-100 text-zinc-800 border-zinc-200";
    case "googleplus": return "bg-status-orange-background text-status-orange-text border-transparent";
    case "website":    return "bg-background-secondary-default text-text-primary border-separator-border";
    default:           return "bg-background-secondary-default text-text-primary border-separator-border";
  }
}

function platformIconBg(platform: string): string {
  const map: Record<string, string> = {
    facebook: "bg-accent-700",
    instagram: "bg-[#A9C6EA]",
    twitter: "bg-black",
    linkedin: "bg-accent-700",
    youtube: "bg-red-600",
    telegram: "bg-status-blue-background0",
    pinterest: "bg-red-700",
    threads: "bg-black",
    googleplus: "bg-status-rose-background0",
    website: "bg-slate-600",
  };
  return map[platform] || "bg-background-secondary-default0";
}

function exportToCsv(rows: ClubSocialLink[], clubName: string) {
  const header = ["Sr", "Platform", "Link URL", "Status"];
  const lines = rows.map((r, i) => [
    i + 1,
    `"${getPlatformLabel(r.platform).replace(/"/g, '""')}"`,
    `"${(r.linkUrl || "").replace(/"/g, '""')}"`,
    r.isActive ? "Active" : "Inactive",
  ].join(","));
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }) /* BOM: Excel reads UTF-8 */;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `social-media-links-${clubName.replace(/\s+/g, "-").toLowerCase()}-${fileTimestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function ensureHttp(url: string): string {
  if (!url) return url;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default function SocialMediaLinksV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // This part of the club website carries NO Rotary year — one menu, one set of
  // social links, one About page, one theme. Changing it is a change to the LIVE
  // site, so it needs CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const siteRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(siteRights, currentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    years.find((y) => y.id === currentYearId)?.yearLabel ?? "";

  const [clubName, setClubName] = useState("");
  const [records, setRecords] = useState<ClubSocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [search, setSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ClubSocialLink | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/website-data/social_media_links/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  // Back arrow honors parent returnTo (e.g. /club-admin-dashboard/my-club-website).
  const backHref = parentReturnTo || `/clubs/${clubId}/website-data`;

  const addUrl = `/clubs/${clubId}/website-data/social_media_links/v2/add?returnTo=${returnTo}`;

  // Drag-and-drop reorder — disabled while a search filter is active.
  const { dragProps } = useDragSort(records, setRecords, async (ids) => {
    try { await reorderClubSocialLinksAll(clubId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchRecords(); }
  });

  const fetchRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const data = await getClubSocialLinks(clubId);
      setRecords(data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setErrorMessage(e?.response?.data?.message || "Failed to load social links.");
    } finally {
      setLoadingRecords(false);
    }
  }, [clubId]);

  useEffect(() => {
    // Guard: useParams() can briefly yield an empty object during client-side
    // navigation/hydration, making clubId = NaN. Skip the fetch in that case;
    // the effect will re-run once params.id is populated.
    if (!Number.isFinite(clubId)) return;
    let cancelled = false;
    async function init() {
      // Fetch club name and records independently — a transient failure on
      // getClub (e.g. a 403 from the kill-switch check) must NOT prevent the
      // records from loading, or the listing would stay empty even though
      // the data exists.
      try {
        const club = await getClub(clubId);
        if (!cancelled) setClubName(club.clubName);
      } catch {
        // ignore — clubName falls back to "—" in the header
      }
      if (cancelled) return;
      await fetchRecords();
      if (!cancelled) setLoading(false);
    }
    init();
    return () => { cancelled = true; };
  }, [clubId, fetchRecords]);

  const filtered = useMemo<ClubSocialLink[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) =>
      getPlatformLabel(r.platform).toLowerCase().includes(q) ||
      (r.linkUrl || "").toLowerCase().includes(q) ||
      (r.isActive ? "active" : "inactive").includes(q)
    );
  }, [records, search]);

  // KPI aggregates
  const totalLinks = records.length;
  const activeLinks = records.filter((r) => r.isActive).length;
  const inactiveLinks = records.filter((r) => !r.isActive).length;
  const uniquePlatforms = new Set(records.map((r) => r.platform)).size;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubSocialLink(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Social link deleted successfully.");
      await fetchRecords();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete social link.");
    }
  };

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
      )}

      <ClubAdminShell
        pageTitle="Social Media Links"
        pageSubtitle="Public website social links"
        activeNavHref="/club-admin-dashboard/my-club-website"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Social Media Links" lead={<>{clubName || "–"} · public social-handle directory</>} backHref={backHref}>
<HeroTile label="Total Links" value={fmtInt(totalLinks)} sub="All platforms" />
<HeroTile label="Active" value={fmtInt(activeLinks)} sub="Visible on website" />
<HeroTile label="Inactive" value={fmtInt(inactiveLinks)} sub="Hidden" />
<HeroTile label="Unique Platforms" value={fmtInt(uniquePlatforms)} sub="Distinct channels" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Social Media Links</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {clubName || "–"} · shown on the public club website
              </p>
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
              <button
                type="button"
                onClick={() => exportToCsv(filtered, clubName || "club")}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                <Download size={13} /> Export CSV
              </button>
              {canManage && (
                <ButtonLink
                  href={addUrl}
                 leadingIcon={RiAddLine}>Add Social Link</ButtonLink>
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
                    <th className={cx(agTh, "w-12")}></th>
                    <th className={agTh}>Platform</th>
                    <th className={agTh}>Link URL</th>
                    <th className={cx(agTh, "w-24")}>Status</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                    {canManage && <th className={cx(agTh, "text-center! w-16")}>Sort</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => {
                    const recordsIdx = records.findIndex((rec) => rec.id === r.id);
                    const dragEnabled = canManage && !search;
                    const label = getPlatformLabel(r.platform);
                    return (
                      <tr key={r.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{i + 1}</td>
                        <td className={agTd}>
                          <div className={`h-8 w-8 rounded-full ${platformIconBg(r.platform)} flex items-center justify-center text-white text-xs font-bold`}>
                            {label.charAt(0).toUpperCase()}
                          </div>
                        </td>
                        <td className={agTd}>
                          <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${platformChipStyle(r.platform)}`}>
                            {label}
                          </span>
                        </td>
                        <td className={cx(agTd, "max-w-xs")}>
                          <a
                            href={ensureHttp(r.linkUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline text-xs truncate"
                            title={r.linkUrl}
                          >
                            <span className="truncate">{r.linkUrl}</span>
                            <ExternalLink size={11} className="shrink-0" />
                          </a>
                        </td>
                        <td className={agTd}>
                          {r.isActive ? (
                            <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap bg-status-lime-background text-status-lime-text border border-transparent">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap bg-background-tertiary-default text-text-secondary border border-separator-border">
                              Inactive
                            </span>
                          )}
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <Link
                              href={`/clubs/${clubId}/website-data/social_media_links/v2/${r.id}/edit?returnTo=${returnTo}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit social link"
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
                              aria-label="Delete social link"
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
                      <td colSpan={canManage ? 8 : 5} className="border-t border-separator-border">
<V2Empty title={<>{search
                          ? "No social links match your search."
                          : "No social media links added yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {filtered.length} link{filtered.length === 1 ? "" : "s"}
            {records.length !== filtered.length && ` · filtered from ${records.length}`}
          </div>
        </div>

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Social Link"
          description={
            <>Are you sure you want to delete the{" "}
              <span className="font-semibold text-foreground">{deleteTarget ? getPlatformLabel(deleteTarget.platform) : ""}</span>{" "}
              link? This action cannot be undone.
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
