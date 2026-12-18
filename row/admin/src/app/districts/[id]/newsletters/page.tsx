"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { safeReturnPath } from "@/lib/returnUrl";
import { NewsletterListItem } from "@/types/newsletter";
import { getDistrict, getDistrictNewsletters, deleteDistrictNewsletter, getDistrictNewsletterYears } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Pagination from "@/components/Pagination";
import SearchBox from "@/components/SearchBox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, Search, X, Plus, Pencil, Trash2, MoreHorizontal, AlertTriangle, Download, ExternalLink } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import SendStatusBadges from "@/components/SendStatusBadges";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink, Button as AgButton } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton, liveCounts } from "@/app/districts/agAdminParts";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const STATUS_OPTIONS = [{ value: "all", label: "All" }, { value: "Published", label: "Published" }, { value: "Expired", label: "Expired" }, { value: "Unpublished", label: "Unpublished" }];

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = { Published: "bg-status-lime-background text-status-lime-text", Expired: "bg-status-rose-background text-status-rose-text", Unpublished: "bg-status-yellow-background text-status-yellow-text" };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || "bg-background-secondary-default text-text-primary"}`}>{status}</span>;
}

function TypeBadge({ type }: { type: string }) {
  const isLink = type === "link";
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${isLink ? "bg-background-secondary-default text-accent-700" : "bg-[#CFE2F6] text-text-primary"}`}>{isLink ? "Link" : "File"}</span>;
}


export default function DistrictNewslettersPage() {
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  // Back returns to where the list was opened from (the Communication hub passes ?returnTo=), else the dashboard.
  const backHref = safeReturnPath(useSearchParams().get("returnTo")) ?? `/districts/${districtId}/dashboard`;
  const { isSuperAdmin, isAdmin } = useAuth();

  const [districtName, setDistrictName] = useState("");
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
  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [d, nlYears] = await Promise.all([getDistrict(districtId), getDistrictNewsletterYears(districtId)]);
        setDistrictName(`District ${d.districtNumber}`);
        setYears(nlYears);
        const currentYear = nlYears.find((y: any) => y.isCurrent);
        setSelectedYearId(currentYear ? currentYear.id : nlYears.length > 0 ? nlYears[0].id : null);
      } catch { setErrorMessage("Failed to initialize."); setLoading(false); }
    }
    init();
  }, [districtId]);

  const fetchNewsletters = useCallback(async () => {
    if (!selectedYearId) { setLoading(false); return; }
    setLoading(true);
    try {
      const result = await getDistrictNewsletters(districtId, selectedYearId, page, pageSize, statusFilter !== "all" ? statusFilter : undefined, search || undefined);
      setNewsletters(result.items); setTotalCount(result.totalCount);
    } catch { setNewsletters([]); setTotalCount(0); } finally { setLoading(false); }
  }, [districtId, selectedYearId, page, search, statusFilter]);

  useEffect(() => { fetchNewsletters(); }, [fetchNewsletters]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };
  const totalPages = Math.ceil(totalCount / pageSize);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteDistrictNewsletter(districtId, deleteTarget.id); setDeleteTarget(null); setSuccessMessage("Newsletter deleted successfully."); fetchNewsletters(); }
    catch { setDeleteTarget(null); setErrorMessage("Failed to delete newsletter."); }
  };

  const formatDateTime = (dateStr: string | null) => { if (!dateStr) return "-"; return new Date(dateStr).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };

  const filteredNewsletters = newsletters.filter((nl) => { if (!searchQuery) return true; const q = searchQuery.toLowerCase(); return (nl.title || "").toLowerCase().includes(q) || (nl.status || "").toLowerCase().includes(q); });

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip><HeroChip>{statusFilter === "all" ? "All statuses" : statusFilter}</HeroChip></>}
          title="Newsletters"
          lead="District newsletters by Rotary year, with when each goes live and expires."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={backHref} variant="secondary" size="small">Back</AgButtonLink>{canManage && <AgButtonLink href={`/districts/${districtId}/newsletters/add`} size="small">Add newsletter</AgButtonLink>}</div>}
        >
          <HeroTile label="Newsletters" value={loading ? "..." : totalCount.toLocaleString()} sub={statusFilter === "all" ? "in this district" : `with status ${statusFilter}`} />
          <HeroTile label="Live now" value={loading ? "..." : String(liveCounts(newsletters, (r) => r.publishDateTime, (r) => r.expiryDateTime).live)} sub="published, not expired" />
          <HeroTile label="Expiring soon" value={loading ? "..." : String(liveCounts(newsletters, (r) => r.publishDateTime, (r) => r.expiryDateTime).expiring)} sub="within the next 30 days" />
        </AgHero>

        <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-48">
            <Select value={selectedYearId ? String(selectedYearId) : ""} onValueChange={(v) => { setSelectedYearId(Number(v)); setPage(1); }}>
              <SelectTrigger aria-label="Rotary year"><SelectValue /></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="w-full sm:w-44">
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
              <SelectTrigger aria-label="Filter by status"><SelectValue placeholder="Filter by status" /></SelectTrigger>
              <SelectContent>{STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Search by title" placeholder="Search by title..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSearch()} className="pl-9" />
              {searchInput && <button aria-label="Clear search" onClick={clearSearch} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="h-4 w-4 text-muted-foreground hover:text-foreground" /></button>}
            </div>
            <Button onClick={handleSearch} size="sm">Search</Button>
          </div>
          {!loading && newsletters.length > 0 && <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Quick filter by title, date..." className="w-full sm:ml-auto sm:w-64" />}
        </div>

        {loading && <ListSkeleton />}
        {!loading && newsletters.length === 0 && <EmptyCard title="No newsletters yet" text={search || statusFilter !== "all" ? "Nothing matches the search or status. Clear them to see every newsletter." : "District newsletters appear here once they are added for this Rotary year."} action={canManage && !search && statusFilter === "all" ? <AgButtonLink href={`/districts/${districtId}/newsletters/add`} size="small">Add newsletter</AgButtonLink> : undefined} />}

        {!loading && filteredNewsletters.length > 0 && (
          <Card className="overflow-hidden rounded-2lg border-border-button-default shadow-none"><CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-background-secondary-default hover:bg-background-secondary-default">
                  <TableHead className="w-12 text-body-medium font-normal text-text-tertiary">S.No.</TableHead>
                  <TableHead className="text-body-medium font-normal text-text-tertiary">Title</TableHead>
                  <TableHead className="text-body-medium font-normal text-text-tertiary">Publish Date & Time</TableHead>
                  <TableHead className="text-body-medium font-normal text-text-tertiary text-center">Type</TableHead>
                  <TableHead className="text-body-medium font-normal text-text-tertiary text-center">Status</TableHead>
                  <TableHead className="w-12 text-body-medium font-normal text-text-tertiary text-center">Download</TableHead>
                  {canManage && <TableHead className="w-12"></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredNewsletters.map((nl, index) => (
                  <TableRow key={nl.id}>
                    <TableCell className="font-medium">{(page - 1) * pageSize + index + 1}</TableCell>
                    <TableCell><p className="font-medium">{nl.title}</p></TableCell>
                    <TableCell>{formatDateTime(nl.publishDateTime)}</TableCell>
                    <TableCell className="text-center"><TypeBadge type={nl.attachmentType} /></TableCell>
                    <TableCell className="text-center"><StatusBadge status={nl.status} /><div className="mt-1 flex justify-center"><SendStatusBadges item={nl} /></div></TableCell>
                    <TableCell className="text-center">
                      {nl.attachmentType === "file" && nl.filePath ? (
                        <a aria-label={`Download ${nl.title}`} href={`${API_URL}${nl.filePath}`} download target="_blank" rel="noopener noreferrer"><Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:text-primary"><Download className="h-4 w-4" /></Button></a>
                      ) : nl.attachmentType === "link" && nl.linkUrl ? (
                        <a aria-label={`Open ${nl.title}`} href={nl.linkUrl} target="_blank" rel="noopener noreferrer"><Button variant="ghost" size="icon" className="h-8 w-8 text-accent-700 hover:text-accent-700"><ExternalLink className="h-4 w-4" /></Button></a>
                      ) : "-"}
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">{nl.status !== "Expired" && (<DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/newsletters/${nl.id}/edit`)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>)}<DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(nl)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem></DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
        )}

        {!loading && totalPages > 1 && <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setPage} />}

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Newsletter"
          description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>?</>}
          confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
