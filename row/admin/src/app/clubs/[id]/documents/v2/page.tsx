"use client";

/**
 * Documents v2 listing — frontend overhaul.
 *
 * Visuals mimic the Club Admin Dashboard tabs (KPI tiles, access-type chip
 * styled like marketplace badges, dense table). The data still comes from the
 * existing v1 API endpoints (getDocuments, deleteDocument).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Eye, Download, Search, Edit3, Trash2, AlertTriangle,
} from "@/components/icons";
import {
  getClub,
  getDocuments,
  deleteDocument,
} from "@/services/api";
import { DocumentListItem } from "@/types/document";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { appLocale } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
function fmtDateTime(s?: string | null): string {
  if (!s) return "–";
  try {
    const d = new Date(s);
    return d.toLocaleString(appLocale(), {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return s;
  }
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const STATUS_OPTIONS = [
  { value: "all",         label: "All Status" },
  { value: "Published",   label: "Published" },
  { value: "Unpublished", label: "Unpublished" },
  { value: "Expired",     label: "Expired" },
];

const ACCESS_OPTIONS = [
  { value: "all",          label: "All Access" },
  { value: "view_only",    label: "View Only" },
  { value: "downloadable", label: "Downloadable" },
];

function accessChipStyle(accessType: string): string {
  return accessType === "view_only"
    ? "bg-status-orange-background text-status-orange-text border-transparent"
    : "bg-status-lime-background text-status-lime-text border-transparent";
}

function statusChipStyle(status: string): string {
  switch ((status || "").toLowerCase()) {
    case "published":   return "bg-status-lime-background text-status-lime-text border-transparent";
    case "unpublished": return "bg-status-orange-background text-status-orange-text border-transparent";
    case "expired":     return "bg-status-rose-background text-status-rose-text border-transparent";
    default:            return "bg-background-secondary-default text-text-primary border-separator-border";
  }
}

function isActiveNow(d: DocumentListItem): boolean {
  const now = Date.now();
  const pub = d.publishDateTime ? new Date(d.publishDateTime).getTime() : null;
  const exp = d.expiryDateTime ? new Date(d.expiryDateTime).getTime() : null;
  if (pub == null || exp == null) return false;
  return pub <= now && exp >= now;
}

export default function DocumentsV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/documents/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/documents/v2/add?returnTo=${returnTo}`;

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

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      // Server-side pagination + status/search filtering (v1 parity).
      // accessFilter remains client-side over the current page.
      const result = await getDocuments(
        clubId,
        page,
        pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined
      );
      setDocuments(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setDocuments([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, statusFilter, search]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // status + search are server-side; accessFilter is client-side over the current page.
  const filtered = useMemo<DocumentListItem[]>(() => {
    if (accessFilter === "all") return documents;
    return documents.filter((d) => d.accessType === accessFilter);
  }, [documents, accessFilter]);

  // KPIs: Total comes from server total; the breakdowns reflect the current page.
  const totalDocs = totalCount;
  const activeCount = documents.filter(isActiveNow).length;
  const viewOnlyCount = documents.filter((d) => d.accessType === "view_only").length;
  const downloadableCount = documents.filter((d) => d.accessType === "downloadable").length;

  const totalPages = Math.ceil(totalCount / pageSize);

  // Reset to page 1 whenever the server-side filters change.
  useEffect(() => {
    setPage(1);
  }, [statusFilter, search]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDocument(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Document deleted successfully.");
      fetchDocuments();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete document.");
    }
  };

  const triggerDownload = async (doc: DocumentListItem) => {
    if (!doc.filePath) return;
    try {
      const res = await fetch(`${API_URL}${doc.filePath}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.originalFileName || doc.title || "document";
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(`${API_URL}${doc.filePath}`, "_blank");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Documents"
        pageSubtitle="Club document repository"
        activeNavHref="/club-admin-dashboard/communication"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Documents" lead={<>Constitution, bylaws, forms &amp; attachments · {clubName || "–"}</>} backHref={`/clubs/${clubId}/dashboard`}>
<HeroTile label="Total Documents" value={fmtInt(totalDocs)} sub="All uploads" />
<HeroTile label="Active" value={fmtInt(activeCount)} sub="On this page" />
<HeroTile label="View Only" value={fmtInt(viewOnlyCount)} sub="On this page" />
<HeroTile label="Downloadable" value={fmtInt(downloadableCount)} sub="On this page" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Document Library</h3>
              <p className="text-xs text-text-secondary mt-0.5">Filter by status &amp; access type · search across titles &amp; filenames</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <V2Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </V2Select>
              <V2Select
                value={accessFilter}
                onChange={(e) => setAccessFilter(e.target.value)}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {ACCESS_OPTIONS.map((a) => (
                  <option key={a.value} value={a.value}>{a.label}</option>
                ))}
              </V2Select>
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
                 leadingIcon={RiAddLine}>Add Document</ButtonLink>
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
                    <th className={agTh}>Access Type</th>
                    <th className={agTh}>Status</th>
                    <th className={agTh}>Publish Date &amp; Time</th>
                    <th className={agTh}>Expiry Date &amp; Time</th>
                    <th className={cx(agTh, "text-center! w-16")}>Download</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d, i) => (
                    <tr key={d.id} className="hover:bg-background-secondary-default">
                      <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * pageSize + i + 1}</td>
                      <td className={cx(agTd, "text-text-primary")}>
                        <div className="flex flex-col">
                          <span>{d.title || "–"}</span>
                          {d.originalFileName && (
                            <span className="text-xs text-text-tertiary truncate max-w-[280px]">{d.originalFileName}</span>
                          )}
                        </div>
                      </td>
                      <td className={agTd}>
                        <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${accessChipStyle(d.accessType)}`}>
                          {d.accessType === "view_only" ? "View Only" : "Downloadable"}
                        </span>
                      </td>
                      <td className={agTd}>
                        <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${statusChipStyle(d.status)}`}>
                          {d.status || "–"}
                        </span>
                      </td>
                      <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDateTime(d.publishDateTime)}</td>
                      <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDateTime(d.expiryDateTime)}</td>
                      <td className={cx(agTd, "text-center")}>
                        {d.filePath ? (
                          d.accessType === "downloadable" ? (
                            <button
                              type="button"
                              onClick={() => triggerDownload(d)}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-lime-text hover:bg-status-lime-background"
                              aria-label="Download document"
                            >
                              <Download size={16} />
                            </button>
                          ) : (
                            <a
                              href={`${API_URL}${d.filePath}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center w-7 h-7 rounded text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="View document"
                            >
                              <Eye size={13} />
                            </a>
                          )
                        ) : (
                          <span className="text-text-tertiary">–</span>
                        )}
                      </td>
                      {canManage && (
                        <td className={cx(agTd, "text-end")}>
                          {d.status !== "Expired" ? (
                            <Link
                              href={`/clubs/${clubId}/documents/v2/${d.id}/edit?returnTo=${returnTo}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit document"
                            >
                              <Edit3 size={16} />
                            </Link>
                          ) : (
                            <span className="text-text-tertiary">–</span>
                          )}
                        </td>
                      )}
                      {canManage && (
                        <td className={cx(agTd, "text-end")}>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
                            className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
                            aria-label="Delete document"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 9 : 7} className="border-t border-separator-border">
<V2Empty title={<>{search || statusFilter !== "all" || accessFilter !== "all"
                          ? "No documents match your filters."
                          : "No documents uploaded yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {accessFilter !== "all"
              ? <>Showing {filtered.length} of {documents.length} on this page · {totalCount} total</>
              : <>Showing {documents.length} of {totalCount}</>}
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
          title="Delete Document"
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
