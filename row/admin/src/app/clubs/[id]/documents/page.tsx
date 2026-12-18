"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { DocumentListItem } from "@/types/document";
import {
  getClub,
  getDocuments,
  deleteDocument,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { useCurrentRotaryYear } from "@/hooks/useCurrentRotaryYear";
import { Button } from "@/components/base/buttons/button";
import { IconButton, IconLinkButton } from "@/components/base/buttons/icon-button";
import { RiAddLine, RiDownloadLine, RiExternalLinkLine } from "@remixicon/react";
import { AG, AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaToolbar } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Published", label: "Published" },
  { value: "Expired", label: "Expired" },
  { value: "Unpublished", label: "Unpublished" },
];

export default function DocumentsPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const pageSize = 20;

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(null);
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

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getDocuments(
        clubId, page, pageSize,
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
  }, [clubId, page, search, statusFilter]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    router.push(`/clubs/${clubId}/documents/add`);
  };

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

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const filteredDocuments = documents.filter((doc) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (doc.title || "").toLowerCase().includes(q) ||
      (doc.filePath || "").toLowerCase().includes(q) ||
      (doc.status || "").toLowerCase().includes(q)
    );
  });

  const downloadDoc = async (doc: DocumentListItem) => {
    try {
      const res = await fetch(`${API_URL}${doc.filePath}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.originalFileName || "document";
      a.click();
      window.URL.revokeObjectURL(url);
    } catch { window.open(`${API_URL}${doc.filePath}`, "_blank"); }
  };
  const statusLabel = STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? "All";
  const downloadable = documents.filter((d) => d.accessType === "downloadable").length;
  const published = documents.filter((d) => d.status === "Published").length;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{ywarCurrentYearLabel && <HeroChip dot={AG.gold}>RY {ywarCurrentYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage ? <HeroChip>View only</HeroChip> : null}</>}
          title="Documents"
          lead="Files the club shares with members, either to download or to view only, each with a publish and expiry time."
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add document</Button> : undefined}
        >
          <HeroTile label={statusFilter === "all" ? "Documents" : statusLabel} value={loading ? "-" : totalCount} sub={search ? `Matching "${search}"` : "Matching the status filter"} />
          <HeroTile label="Published" value={loading ? "-" : published} sub="On this page" />
          <HeroTile label="Downloadable" value={loading ? "-" : downloadable} sub={`${documents.length - downloadable} view only on this page`} />
        </AgHero>

        {isClubAdmin && !canManage && (
          <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={STATUS_OPTIONS.map((o) => ({ id: o.value, label: o.label }))} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title, then Enter" />
          {documents.length > 0 && (
            <SaSearch label="Filter this page" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Title, access or status" />
          )}
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && documents.length === 0 && (
          <SaEmpty
            title={search ? "No documents match your search" : "No documents yet"}
            body={search ? `Nothing matches "${search}". Try another word or clear the search.` : "Files the club shares with members will be listed here, with how they can be opened and when they expire."}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first document</Button> : undefined}
          />
        )}

        {!loading && filteredDocuments.length === 0 && searchQuery && documents.length > 0 && (
          <SaEmpty title="No results on this page" body={`No documents on this page match "${searchQuery}".`} action={<Button variant="secondary" onClick={() => setSearchQuery("")}>Clear filter</Button>} />
        )}

        {!loading && filteredDocuments.length > 0 && (
          <SaTableCard
            title="Documents"
            hint={`${totalCount} ${statusFilter === "all" ? "in total" : statusLabel.toLowerCase()}${search ? `, matching "${search}"` : ""}`}
            label="Documents"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Title</th>
                <th scope="col" className={agTh}>Access</th>
                <th scope="col" className={agTh}>Publish</th>
                <th scope="col" className={agTh}>Expiry</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredDocuments.map((doc, index) => (
                <tr key={doc.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}>
                    <div className="min-w-[200px] max-w-[260px]">
                      <div className="text-body-semibold text-text-primary">{doc.title}</div>
                      {doc.originalFileName && <div className="truncate text-caption-1-medium text-text-secondary" title={doc.originalFileName}>{doc.originalFileName}</div>}
                    </div>
                  </td>
                  <td className={agTd}><AgPill tone={doc.accessType === "view_only" ? "warn" : "good"}>{doc.accessType === "view_only" ? "View only" : "Downloadable"}</AgPill></td>
                  <td className={cx(agTd, "min-w-[110px] tabular-nums")}>{formatDateTime(doc.publishDateTime)}</td>
                  <td className={cx(agTd, "min-w-[110px] tabular-nums")}>{formatDateTime(doc.expiryDateTime)}</td>
                  <td className={agTd}><AgPill tone={doc.status === "Published" ? "good" : doc.status === "Expired" ? "bad" : doc.status === "Unpublished" ? "warn" : "neutral"}>{doc.status}</AgPill></td>
                  <td className={agTd}>
                    <SaRowActions
                      name={doc.title}
                      onView={canView ? () => router.push(`/clubs/${clubId}/documents/${doc.id}`) : undefined}
                      onEdit={canView && doc.status !== "Expired" && canManage ? () => router.push(`/clubs/${clubId}/documents/${doc.id}/edit`) : undefined}
                      onDelete={canView && canManage ? () => setDeleteTarget(doc) : undefined}
                    >
                      {doc.filePath && (doc.accessType === "downloadable"
                        ? <IconButton size="small" icon={RiDownloadLine} aria-label={`Download ${doc.originalFileName || doc.title}`} onClick={() => downloadDoc(doc)} />
                        : <IconLinkButton size="small" icon={RiExternalLinkLine} href={`${API_URL}${doc.filePath}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${doc.originalFileName || doc.title}`} />)}
                    </SaRowActions>
                  </td>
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
          title="Delete Document"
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
