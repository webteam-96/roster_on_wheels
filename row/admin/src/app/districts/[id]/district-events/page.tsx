"use client";
import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict, getDistrictEventsList, deleteDistrictEventItem, getDistrictEventAvailableYears, getRotaryYears } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, Plus, MoreHorizontal, Pencil, Trash2, Search } from "@/components/icons";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import Pagination from "@/components/Pagination";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink, Button as AgButton } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

export default function DistrictEventsPage() {
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const [districtName, setDistrictName] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [years, setYears] = useState<any[]>([]);
  const [yearId, setYearId] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => { getDistrict(districtId).then(d => setDistrictName(`District ${d.districtNumber}`)).catch(() => {}); }, [districtId]);
  useEffect(() => {
    async function loadYears() {
      try {
        const available = await getDistrictEventAvailableYears(districtId);
        if (available.length > 0) {
          setYears(available);
          const c = available.find((y: any) => y.isCurrent) || available[0];
          setYearId(String(c.id));
        } else {
          const all = await getRotaryYears();
          const c = all.find((y: any) => y.isCurrent);
          if (c) { setYears([c]); setYearId(String(c.id)); }
        }
      } catch {}
    }
    loadYears();
  }, [districtId]);

  const fetchData = useCallback(async () => {
    if (!yearId) return;
    setLoading(true);
    try {
      const res = await getDistrictEventsList(districtId, { yearId: Number(yearId), search: search || undefined, page, pageSize: 20 });
      setItems(res.items || []);
      setTotalCount(res.totalCount || 0);
    } catch {} finally { setLoading(false); }
  }, [districtId, yearId, search, page]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteId) return;
    try { await deleteDistrictEventItem(districtId, Number(yearId) || 0, deleteId); setDeleteId(null); setSuccessMessage("Event deleted."); fetchData(); }
    catch { setDeleteId(null); setErrorMessage("Failed to delete."); }
  };

  const totalPages = Math.ceil(totalCount / 20);

  return (
    <ProtectedRoute>
      <AgPage>
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        <AlertModal open={!!deleteId} icon={Trash2} iconClassName="text-destructive" title="Delete Event" description="Are you sure?" confirmLabel="Delete" cancelLabel="Cancel" onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />

        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip>{years.find((y) => String(y.id) === yearId) && <HeroChip>RY {years.find((y) => String(y.id) === yearId)?.yearLabel}</HeroChip>}</>}
          title="District events"
          lead="Post every event the district ran in the Rotary year."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</AgButtonLink><AgButtonLink href={`/districts/${districtId}/district-events/add`} size="small">Add event</AgButtonLink></div>}
        >
          <HeroTile label="Events" value={loading ? "..." : totalCount.toLocaleString()} sub="this Rotary year" />
          <HeroTile label="Rotary years" value={String(years.length)} sub="with event records" />
        </AgHero>

        <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
          <Select value={yearId} onValueChange={v => { setYearId(v); setPage(1); }}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Select Year" /></SelectTrigger>
            <SelectContent>{years.map(y => <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex gap-2 flex-1">
            <Input placeholder="Search by title..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && fetchData()} className="max-w-xs" />
            <Button aria-label="Search" size="sm" onClick={() => { setPage(1); fetchData(); }}><Search className="h-4 w-4" /></Button>
          </div>
        </div>

        {loading ? <ListSkeleton /> : items.length === 0 ? (
          <EmptyCard title="No events for this Rotary year" text={search ? "Nothing matches that title. Clear the search or pick another year." : "Events the district ran show here once they are posted."} action={<AgButtonLink href={`/districts/${districtId}/district-events/add`} size="small">Add event</AgButtonLink>} />
        ) : (
          <>
            <div className="overflow-x-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow className="bg-background-secondary-default hover:bg-background-secondary-default">
                    <TableHead>Sr.</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, idx) => (
                    <TableRow key={item.id}>
                      <TableCell>{(page - 1) * 20 + idx + 1}</TableCell>
                      <TableCell className="font-medium">{item.title}</TableCell>
                      <TableCell>{item.eventDate ? new Date(item.eventDate).toLocaleDateString(appLocale()) : "–"}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/district-events/${item.id}/edit?yearId=${yearId}`)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setDeleteId(item.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {totalPages > 1 && (
              <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={20} onPageChange={setPage} />
            )}
          </>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
