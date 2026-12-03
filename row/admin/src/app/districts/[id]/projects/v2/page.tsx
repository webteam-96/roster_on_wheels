"use client";

/**
 * District Projects V2 — listing.
 *
 * Same data semantics as v1 (src/app/districts/[id]/projects/page.tsx):
 * every API call, every filter, every pagination behaviour preserved.
 * Only the chrome changes — wrapped in DistrictAdminShell so the DA sidebar
 * is present, and the table + delete flow reuse the club-documents v2
 * pattern (dense table, chip actions, AlertModal confirm).
 *
 * v2 reads / writes `?returnTo=` per the shell contract. Default fallback for
 * add + edit links is `/districts/{districtId}/projects/v2` (self URL).
 *
 * districtId comes from URL params (source of truth) and is pushed into
 * AuthContext.selectedDistrictId on mount so the shell scope-picker stays
 * in sync — mirrors useSyncClubIdFromUrl's pattern.
 */

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Search, Edit3, Eye, Trash2, AlertTriangle } from "@/components/icons";
import { getDistrict, getDistrictProjects, deleteDistrictProject, getDistrictProjectAvailableYears, getRotaryYears } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictAdminShell from "@/components/v2/DistrictAdminShell";
import AlertModal from "@/components/AlertModal";
import ProjectDetailModal from "@/components/ProjectDetailModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Pagination } from "@/components/base/pagination/pagination";
import { AgBento, AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
import { formatMoney } from "@/lib/currency";

import { appLocale, currencySymbol } from "@/lib/appFormat";
// Inline mirror of useSyncClubIdFromUrl for district scope. Kept here (not a
// shared hook) until a second v2 district page needs it.
function useSyncDistrictIdFromUrl(): void {
  const params = useParams();
  const rawId = params?.id;
  const urlDistrictId = typeof rawId === "string" ? Number(rawId) : NaN;
  const { selectedDistrictId, selectScope } = useAuth();

  useEffect(() => {
    if (
      Number.isFinite(urlDistrictId) &&
      urlDistrictId > 0 &&
      urlDistrictId !== selectedDistrictId
    ) {
      selectScope({ districtId: urlDistrictId });
    }
  }, [urlDistrictId, selectedDistrictId, selectScope]);
}

interface ProjectItem {
  id: number;
  title?: string | null;
  projectDate?: string | null;
  projectCost?: number | null;
  currency?: string | null;
  directBeneficiaries?: number | null;
  areaOfFocusName?: string | null;
}

interface RotaryYear {
  id: number;
  yearLabel: string;
  isCurrent?: boolean;
}

const PAGE_SIZE = 20;

export default function DistrictProjectsV2Page() {
  useSyncDistrictIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const districtId = Number(params.id);

  const [districtName, setDistrictName] = useState("");
  const [items, setItems] = useState<ProjectItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [yearId, setYearId] = useState("");
  // View icon opens the read-only project detail (OMS ROW-67: "in the project listing, add view project icon").
  const [viewId, setViewId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/districts/${districtId}/projects/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const childReturnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/districts/${districtId}/projects/v2/add?returnTo=${childReturnTo}`;

  useEffect(() => {
    getDistrict(districtId)
      .then((d) => setDistrictName(`District ${d.districtNumber}`))
      .catch(() => {});
  }, [districtId]);

  useEffect(() => {
    async function loadYears() {
      try {
        const available = await getDistrictProjectAvailableYears(districtId);
        if (available.length > 0) {
          setYears(available);
          const c = available.find((y: RotaryYear) => y.isCurrent) || available[0];
          setYearId(String(c.id));
        } else {
          // No data yet — show current year so user can add.
          const all = await getRotaryYears();
          const c = all.find((y: RotaryYear) => y.isCurrent);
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
      const res = await getDistrictProjects(districtId, {
        yearId: Number(yearId),
        search: search || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setItems(res.items || []);
      setTotalCount(res.totalCount || 0);
    } catch {
      setItems([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [districtId, yearId, search, page]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDistrictProject(districtId, Number(yearId) || 0, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Project deleted.");
      fetchData();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete.");
    }
  };

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const currentYear = years.find((y) => String(y.id) === yearId);
  const beneficiaries = items.reduce((t, i) => t + (i.directBeneficiaries && i.directBeneficiaries > 0 ? i.directBeneficiaries : 0), 0);
  const costCurrencies = new Set(items.filter((i) => i.projectCost).map((i) => i.currency || ""));
  const costSum = items.reduce((t, i) => t + (i.projectCost && i.projectCost > 0 ? i.projectCost : 0), 0);
  const costLabel = costCurrencies.size > 1 ? `${costCurrencies.size} currencies` : formatMoney(costSum, [...costCurrencies][0] || null);
  const focusCounts = new Map<string, number>();
  for (const i of items) { const k = i.areaOfFocusName ? titleCase(i.areaOfFocusName) : "Not set"; focusCounts.set(k, (focusCounts.get(k) || 0) + 1); }
  const focusItems = [...focusCounts.entries()].sort((x, y) => y[1] - x[1]).map(([name, value]) => ({ id: name, name, value, display: fmtInt(value) }));

  return (
    <ProtectedRoute>
      <DistrictAdminShell
        pageTitle="District Projects"
        pageSubtitle={districtName || "–"}
        activeNavHref="/district-admin-dashboard/foundation"
      >
        <AgPage>
          <AgHero
            chips={<><HeroChip>{districtName || "District"}</HeroChip>{currentYear && <HeroChip>RY {currentYear.yearLabel}</HeroChip>}</>}
            title="District projects"
            lead="Every project the district ran this Rotary year: cost, people reached and area of focus."
            action={
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small" leadingIcon={ArrowLeft}>Back</ButtonLink>
                <ButtonLink href={addUrl} size="small" leadingIcon={Plus}>Add project</ButtonLink>
              </div>
            }
          >
            <HeroTile label="Projects" value={loading ? "..." : fmtInt(totalCount)} sub={totalPages > 1 ? `page ${page} of ${totalPages}` : "this Rotary year"} />
            <HeroTile label="Beneficiaries" value={loading ? "..." : fmtInt(beneficiaries)} sub={totalPages > 1 ? "on this page" : "people reached"} />
            <HeroTile label="Project cost" value={loading ? "..." : costLabel} sub={costCurrencies.size > 1 ? "mixed currencies, see table" : "recorded spend"} />
            <HeroTile label="Areas of focus" value={loading ? "..." : String(focusItems.length)} sub="covered by projects" />
          </AgHero>

          <div className="flex flex-wrap items-end gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
            <Select aria-label="Rotary year" className="w-full sm:w-52" selectedKey={yearId || null} onSelectionChange={(k) => { if (k != null) { setYearId(String(k)); setPage(1); } }}>
              {years.map((y) => <SelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (Current)" : ""}`}</SelectItem>)}
            </Select>
            <SearchField aria-label="Search projects by title" placeholder="Search by title" value={search} onChange={setSearch} onSubmit={() => { setPage(1); fetchData(); }} className="min-w-[200px] flex-1 sm:max-w-[360px]" />
            <Button variant="secondary" leadingIcon={Search} onClick={() => { setPage(1); fetchData(); }}>Search</Button>
          </div>

          {loading ? <ListSkeleton /> : items.length === 0 ? (
            <EmptyCard
              title={search ? "No projects match" : "No projects for this Rotary year"}
              text={search ? "Nothing matches that title. Clear the search or pick another Rotary year." : "District projects show here with their cost, beneficiaries and area of focus once they are added."}
              action={!search && <ButtonLink href={addUrl} size="small" leadingIcon={Plus}>Add project</ButtonLink>}
            />
          ) : (
            <AgBento>
              <AgCard className="lg:col-span-8">
                <AgSectionHead title="Project library" hint={`Showing ${items.length} of ${fmtInt(totalCount)}`} />
                <AgTable label="District projects">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Project</th>
                      <th scope="col" className={cx(agTh, "text-end")}>Cost ({currencySymbol()})</th>
                      <th scope="col" className={cx(agTh, "text-end")}>Beneficiaries</th>
                      <th scope="col" className={cx(agTh, "text-end")}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, i) => (
                      <tr key={`${item.id}-${i}`}>
                        <td className={agTd}>
                          <div className="font-medium text-text-primary">{item.title || "–"}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-caption-1-medium text-text-secondary">
                            <span className="tabular-nums">{item.projectDate ? new Date(item.projectDate).toLocaleDateString(appLocale()) : "No date"}</span>
                            {item.areaOfFocusName && <Chip variant="caption" color="blue">{titleCase(item.areaOfFocusName)}</Chip>}
                          </div>
                        </td>
                        <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{item.projectCost ? formatMoney(item.projectCost, item.currency) : "–"}</td>
                        <td className={cx(agTd, "text-end tabular-nums")}>{item.directBeneficiaries ?? "–"}</td>
                        <td className={cx(agTd, "whitespace-nowrap text-end")}>
                          <div className="inline-flex gap-1">
                            <Button variant="ghost" size="small" iconOnly leadingIcon={Eye} aria-label="View project" title="View" onClick={() => setViewId(item.id)} />
                            <ButtonLink variant="ghost" size="small" iconOnly leadingIcon={Edit3} aria-label="Edit project" title="Edit" href={`/districts/${districtId}/projects/v2/${item.id}/edit?yearId=${yearId}&returnTo=${childReturnTo}`} />
                            <Button variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label="Delete project" title="Delete" onClick={() => setDeleteTarget(item)} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
                {totalPages > 1 && <div className="mt-4"><Pagination page={page} totalPages={totalPages} onChange={setPage} /></div>}
              </AgCard>
              <AgCard className="lg:col-span-4">
                <AgSectionHead title="By area of focus" hint="Projects per area on this page" />
                <ul className="m-0 flex list-none flex-col gap-4 p-0">
                  {focusItems.map((f) => (
                    <li key={f.id} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-body-medium text-text-primary">{f.name}</span>
                        <span className="text-body-semibold tabular-nums text-text-primary">{f.display}</span>
                      </div>
                      <AgProgress value={(f.value / Math.max(1, focusItems[0].value)) * 100} label={`${f.name}: ${f.display} projects`} />
                    </li>
                  ))}
                </ul>
              </AgCard>
            </AgBento>
          )}

          {/* Delete confirm */}
          <AlertModal
            open={!!deleteTarget}
            onOpenChange={(o) => !o && setDeleteTarget(null)}
            icon={AlertTriangle}
            iconClassName="text-destructive"
            title="Delete Project"
            description={
              <>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title || "this project"}</span>? This action cannot be undone.</>
            }
            confirmLabel="Delete"
            confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onConfirm={handleDelete}
            cancelLabel="Cancel"
            onCancel={() => setDeleteTarget(null)}
          />

          <ProjectDetailModal clubId={0} districtId={districtId} yearId={Number(yearId) || 0} projectId={viewId} onClose={() => setViewId(null)} />
          <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
          <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        </AgPage>
      </DistrictAdminShell>
    </ProtectedRoute>
  );
}
