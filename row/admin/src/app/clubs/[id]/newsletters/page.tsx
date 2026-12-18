"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { NewsletterListItem } from "@/types/newsletter";
import { getClub, getNewsletters, deleteNewsletter, getNewsletterYears } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/base/buttons/button";
import { IconLinkButton } from "@/components/base/buttons/icon-button";
import { RiAddLine, RiDownloadLine, RiExternalLinkLine } from "@remixicon/react";
import { AG, AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import SearchBox from "@/components/SearchBox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import SendStatusBadges from "@/components/SendStatusBadges";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Published", label: "Published" },
  { value: "Expired", label: "Expired" },
  { value: "Unpublished", label: "Unpublished" },
];

export default function NewslettersPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const from = searchParams.get("from");
  const urlYearId = searchParams.get("yearId");
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [clubName, setClubName] = useState("");
  const [newsletters, setNewsletters] = useState<NewsletterListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const pageSize = 20;

  const [years, setYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NewsletterListItem | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  // ⚠️ View must NOT depend on canManage — hiding Edit would otherwise hide the
  // only way into a record and leave a list you cannot open.
  const canView = isClubAdmin;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;

  // Build back URL and from param, passing yearId back to OCV
  const backUrl = from === "ocv-gov"
    ? `/clubs/${clubId}/ocv-gov${selectedYearId ? `?yearId=${selectedYearId}` : ""}`
    : `/clubs/${clubId}/dashboard`;
  const fromParam = from
    ? `?from=${from}${selectedYearId ? `&yearId=${selectedYearId}` : ""}`
    : "";

  useEffect(() => {
    async function init() {
      try {
        const [club, nlYears] = await Promise.all([
          getClub(clubId),
          getNewsletterYears(clubId),
        ]);
        setClubName(club.clubName);
        setYears(nlYears);
        // Use yearId from URL if present (e.g., from OCV/GOV)
        if (urlYearId && nlYears.some(y => y.id === Number(urlYearId))) {
          setSelectedYearId(Number(urlYearId));
        } else {
          const currentYear = nlYears.find(y => y.isCurrent);
          setSelectedYearId(currentYear ? currentYear.id : nlYears.length > 0 ? nlYears[0].id : null);
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to initialize.");
        setLoading(false);
      }
    }
    init();
  }, [clubId]);

  const fetchNewsletters = useCallback(async () => {
    if (!selectedYearId) { setLoading(false); return; }
    setLoading(true);
    try {
      const result = await getNewsletters(
        clubId, selectedYearId, page, pageSize,
        statusFilter !== "all" ? statusFilter : undefined,
        search || undefined
      );
      setNewsletters(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setNewsletters([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, selectedYearId, page, search, statusFilter]);

  useEffect(() => {
    fetchNewsletters();
  }, [fetchNewsletters]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const handleAddClick = () => {
    router.push(`/clubs/${clubId}/newsletters/add${fromParam}`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteNewsletter(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Newsletter deleted successfully.");
      fetchNewsletters();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete newsletter.");
    }
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const filteredNewsletters = newsletters.filter((nl) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (nl.title || "").toLowerCase().includes(q) ||
      (nl.publishDateTime ? formatDateTime(nl.publishDateTime).toLowerCase().includes(q) : false) ||
      (nl.status || "").toLowerCase().includes(q)
    );
  });

  const countBy = (st: string) => newsletters.filter((n) => n.status === st).length;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={backUrl} label={from === "ocv-gov" ? "Back to OCV / GOV" : "Back to club"} />
        <AgHero
          chips={<>{viewingYearLabel && <HeroChip dot={AG.gold}>RY {viewingYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isClubAdmin && !canManage && selectedYearId ? <HeroChip>View only</HeroChip> : null}</>}
          title="Newsletters"
          lead="Club newsletters, as a file or a link, with their publish date and delivery status."
          action={canManage ? <Button variant="secondary" leadingIcon={RiAddLine} onClick={handleAddClick}>Add newsletter</Button> : undefined}
        >
          <HeroTile label="Newsletters this year" value={loading ? "-" : totalCount} sub={viewingYearLabel ? `Rotary year ${viewingYearLabel}` : undefined} />
          <HeroTile label="Published" value={loading ? "-" : countBy("Published")} sub="On this page" />
          <HeroTile label="Unpublished or expired" value={loading ? "-" : countBy("Unpublished") + countBy("Expired")} sub="On this page" />
        </AgHero>

        {isClubAdmin && !canManage && selectedYearId && (
          <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
        )}

        <SaToolbar end={search ? <Button variant="ghost" size="small" onClick={clearSearch}>Clear search</Button> : undefined}>
          <SaYearSelect years={years} value={selectedYearId} onChange={(id) => { setSelectedYearId(id); setPage(1); }} />
          <SaSelect label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={STATUS_OPTIONS.map((o) => ({ id: o.value, label: o.label }))} />
          <SaSearch value={searchInput} onChange={setSearchInput} onSubmit={handleSearch} onClear={clearSearch} placeholder="Title, then Enter" />
        </SaToolbar>

        {loading && <ListPageSkeleton />}

        {!loading && newsletters.length === 0 && (
          <SaEmpty
            title={search ? "No newsletters match your search" : "No newsletters yet"}
            body={search ? `Nothing matches "${search}". Try another word or clear the search.` : `Newsletters the club publishes in ${viewingYearLabel ?? "this year"} will be listed here, with a download or link for each.`}
            action={search ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : canManage ? <Button leadingIcon={RiAddLine} onClick={handleAddClick}>Add the first newsletter</Button> : undefined}
          />
        )}

        {!loading && newsletters.length > 0 && (
          <SaTableCard
            title="Newsletters"
            hint={`${totalCount} in ${viewingYearLabel ?? "the selected year"}`}
            label="Newsletters"
            action={<div className="w-full sm:w-[260px]"><SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Filter this page" /></div>}
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Newsletter</th>
                <th scope="col" className={agTh}>Publish date</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredNewsletters.length === 0 && (
                <tr><td colSpan={5} className={cx(agTd, "py-8 text-center text-text-secondary")}>No newsletters on this page match &quot;{searchQuery}&quot;.</td></tr>
              )}
              {filteredNewsletters.map((nl, index) => (
                <tr key={nl.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{(page - 1) * pageSize + index + 1}</td>
                  <td className={agTd}>
                    <div className="min-w-[200px]">
                      <Link href={`/clubs/${clubId}/newsletters/${nl.id}${fromParam}`} className="text-body-semibold text-text-primary hover:underline">{nl.title}</Link>
                      <div className="text-caption-1-medium text-text-secondary">{nl.attachmentType === "link" ? "Link" : "File"}</div>
                    </div>
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{formatDateTime(nl.publishDateTime)}</td>
                  <td className={agTd}>
                    <div className="flex flex-col items-start gap-1">
                      <AgPill tone={nl.status === "Published" ? "good" : nl.status === "Expired" ? "bad" : nl.status === "Unpublished" ? "warn" : "neutral"}>{nl.status}</AgPill>
                      <SendStatusBadges item={nl} />
                    </div>
                  </td>
                  <td className={agTd}>
                    <SaRowActions
                      name={nl.title}
                      onView={canView ? () => router.push(`/clubs/${clubId}/newsletters/${nl.id}${fromParam}`) : undefined}
                      onEdit={canView && nl.status !== "Expired" && canManage ? () => router.push(`/clubs/${clubId}/newsletters/${nl.id}/edit${fromParam}`) : undefined}
                      onDelete={canView && canManage ? () => setDeleteTarget(nl) : undefined}
                    >
                      {nl.attachmentType === "file" && nl.filePath ? (
                        <IconLinkButton size="small" icon={RiDownloadLine} href={`${API_URL}${nl.filePath}`} download target="_blank" rel="noopener noreferrer" aria-label={`Download ${nl.title}`} />
                      ) : nl.attachmentType === "link" && nl.linkUrl ? (
                        <IconLinkButton size="small" icon={RiExternalLinkLine} href={nl.linkUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${nl.title}`} />
                      ) : null}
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
          title="Delete Newsletter"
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
