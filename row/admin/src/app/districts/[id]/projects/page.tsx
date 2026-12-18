"use client";
import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrict, getDistrictProjects, deleteDistrictProject, getDistrictProjectAvailableYears, getRotaryYears } from "@/services/api";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { MoreHorizontal, Pencil, Trash2, Search } from "@/components/icons";
import { Input } from "@/components/ui/input";
import ProtectedRoute from "@/components/ProtectedRoute";
import { formatMoney } from "@/lib/currency";

import { appLocale } from "@/lib/appFormat";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import Pagination from "@/components/Pagination";
export default function DistrictProjectsPage() {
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
        const available = await getDistrictProjectAvailableYears(districtId);
        if (available.length > 0) {
          setYears(available);
          const c = available.find((y: any) => y.isCurrent) || available[0];
          setYearId(String(c.id));
        } else {
          // No data yet — show current year so user can add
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
      const res = await getDistrictProjects(districtId, { yearId: Number(yearId), search: search || undefined, page, pageSize: 20 });
      setItems(res.items || []);
      setTotalCount(res.totalCount || 0);
    } catch {} finally { setLoading(false); }
  }, [districtId, yearId, search, page]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteId) return;
    try { await deleteDistrictProject(districtId, Number(yearId) || 0, deleteId); setDeleteId(null); setSuccessMessage("Project deleted."); fetchData(); }
    catch { setDeleteId(null); setErrorMessage("Failed to delete."); }
  };

  const totalPages = Math.ceil(totalCount / 20);

  return (
    <ProtectedRoute>
      <AgPage>
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        <AlertModal open={!!deleteId} icon={Trash2} iconClassName="text-destructive" title="Delete Project" description="Are you sure?" confirmLabel="Delete" cancelLabel="Cancel" onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />

        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip>{years.find((y) => String(y.id) === yearId) && <HeroChip>RY {years.find((y) => String(y.id) === yearId)?.yearLabel}</HeroChip>}</>}
          title="District projects"
          lead="Every project the district itself carried out this Rotary year, with its cost, people served and area of focus."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</AgButtonLink><AgButtonLink href={`/districts/${districtId}/projects/v2/add`} size="small">Add project</AgButtonLink></div>}
        >
          <HeroTile label="Projects" value={loading ? "..." : totalCount.toLocaleString()} sub={search ? "match the search" : "in this year"} />
          <HeroTile label="Beneficiaries" value={loading ? "..." : items.reduce((t, i) => t + (Number(i.directBeneficiaries) || 0), 0).toLocaleString()} sub={totalPages > 1 ? "on this page" : "people served"} />
          <HeroTile label="Areas of focus" value={loading ? "..." : String(new Set(items.map((i) => i.areaOfFocusName).filter(Boolean)).size)} sub={totalPages > 1 ? "on this page" : "covered"} />
        </AgHero>

        <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Select value={yearId} onValueChange={v => { setYearId(v); setPage(1); }}>
            <SelectTrigger aria-label="Rotary year" className="w-full sm:w-48"><SelectValue placeholder="Select Year" /></SelectTrigger>
            <SelectContent>{years.map(y => <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex flex-1 gap-2">
            <Input aria-label="Search projects" placeholder="Search by title..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && fetchData()} className="sm:max-w-sm" />
            <Button size="sm" onClick={() => { setPage(1); fetchData(); }}><Search className="mr-1 h-4 w-4" />Search</Button>
          </div>
        </div>

        {loading ? <ListSkeleton /> : items.length === 0 ? (
          <EmptyCard title={search ? "No project matches the search" : "No district projects this year"} text={search ? "Clear the search to see every project in this year." : "Post each project the district carries out: its date, cost, beneficiaries and area of focus. Club projects are reported by the clubs themselves."} action={search ? undefined : <AgButtonLink href={`/districts/${districtId}/projects/v2/add`} size="small">Add project</AgButtonLink>} />
        ) : (
          <>
            <AgTable label="District projects">
              <thead><tr>
                <th className={`${agTh} w-12`}>Sr.</th>
                <th className={agTh}>Title</th>
                <th className={agTh}>Date</th>
                <th className={`${agTh} text-end`}>Cost</th>
                <th className={`${agTh} text-end`}>Beneficiaries</th>
                <th className={agTh}>Area of focus</th>
                <th className={`${agTh} w-12`}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className={`${agTd} tabular-nums text-text-tertiary`}>{(page - 1) * 20 + idx + 1}</td>
                    <td className={`${agTd} min-w-[220px] font-medium`}>{item.title}</td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{item.projectDate ? new Date(item.projectDate).toLocaleDateString(appLocale()) : "–"}</td>
                    <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{item.projectCost ? formatMoney(item.projectCost, item.currency) : "–"}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{item.directBeneficiaries || "–"}</td>
                    <td className={agTd}>{item.areaOfFocusName ? <Chip variant="caption" color="blue">{item.areaOfFocusName}</Chip> : "–"}</td>
                    <td className={agTd}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/projects/v2/${item.id}/edit?yearId=${yearId}`)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDeleteId(item.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
            {totalPages > 1 && (
              <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={20} onPageChange={setPage} />
            )}
          </>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
