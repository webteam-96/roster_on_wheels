"use client";
import { AgCard, AgKpi, AgProgress, AgSectionHead, agTh, agTd } from "@/components/ag/AgUi";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

/**
 * TRF Contributions v2 — embeddable listing view.
 *
 * Named export used inline by the Club Admin Foundation page (embedded) AND by the
 * route page.tsx (standalone, wrapped in ClubAdminShell). Data flows through the v1
 * API surface (getTrfContributions / getTrfFunds / getTrfYears). Amounts are
 * USD (no currency conversion). Add / Edit route to the shared v2 add/edit form with a
 * returnTo = the current page URL, so after save the user comes back to wherever they
 * are (Foundation tab when embedded, the standalone TRF page otherwise). CMR round-trips
 * (?from=cmr&yearId=&month=) still work when this view is on the standalone route.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, AlertTriangle,
} from "@/components/icons";
import {
  getClub,
  getTrfYears,
  getTrfFunds,
  getTrfContributions,
  deleteTrfContribution,
} from "@/services/api";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { TrfContribution, TrfFund } from "@/types/trfContribution";
import { ReportYear } from "@/types/clubMonthlyReport";
import { fmtDate } from "@/components/dashboard/formatters";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { SkeletonRows } from "@/components/row/AppKit";
import { stripBase } from "@/lib/basePath";

import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
function fundChipStyle(name: string): string {
  const n = (name || "").toLowerCase();
  if (n.includes("annual"))    return "bg-status-blue-background text-status-blue-text border-transparent";
  if (n.includes("polio"))     return "bg-background-secondary-default text-text-primary border-separator-border";
  if (n.includes("endowment")) return "bg-status-orange-background text-status-orange-text border-transparent";
  if (n.includes("other"))     return "bg-background-secondary-default text-text-primary border-separator-border";
  return "bg-status-lime-background text-status-lime-text border-transparent";
}

function fmtUsd(n: number): string {
  return "$" + (n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function TrfV2View({ clubId: propClubId, embedded = false, yearId: globalYearId = null }: { clubId?: number; embedded?: boolean; yearId?: number | null } = {}) {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = propClubId ?? Number(params.id);

  // CMR round-trip context (standalone route only): ?from=cmr freezes the year and
  // (optionally) month so the entry maps back into the same monthly-report cell.
  const fromParam = searchParams.get("from");
  const yearIdParam = searchParams.get("yearId");
  const monthParam = searchParams.get("month");
  const isFromCmrMonth = fromParam === "cmr" && !!yearIdParam && !!monthParam;
  const isFrozenYear = fromParam === "cmr" && !!yearIdParam;

  const [clubName, setClubName] = useState("");
  const [years, setYears] = useState<ReportYear[]>([]);
  const cmrOn = useFeatureLoadedOn("club_monthly_report");
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);

  // A TRF contribution belongs to the Rotary year it was recorded under, and
  // this page has its own year selector — so the selected year decides.
  const { user, isSuperAdmin, isAdmin } = useAuth();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, selectedYearId, isSuperAdmin);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [funds, setFunds] = useState<TrfFund[]>([]);
  const [contributions, setContributions] = useState<TrfContribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<TrfContribution | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // returnTo for the add/edit links — the CURRENT page URL. Embedded on the Foundation
  // tab → returns to Foundation; on the standalone route → returns here (with ?from=cmr).
  const returnTo = typeof window !== "undefined"
    ? encodeURIComponent(stripBase(window.location.pathname) + window.location.search)
    : encodeURIComponent(`/clubs/${clubId}/trf/v2`);

  const cmrQuery = isFromCmrMonth
    ? `&from=cmr&yearId=${yearIdParam}&month=${monthParam}`
    : "";
  const addUrl = `/clubs/${clubId}/trf/v2/add?returnTo=${returnTo}${cmrQuery}`;

  // Back link (standalone only): CMR-with-month → wizard step, CMR-only → CMR landing,
  // otherwise → club dashboard.
  const backUrl = isFromCmrMonth
    ? `/clubs/${clubId}/club-monthly-report/${yearIdParam}/${monthParam}?step=trf`
    : fromParam === "cmr"
      ? `/clubs/${clubId}/club-monthly-report`
      : `/clubs/${clubId}/dashboard`;

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, yearsData, fundsData] = await Promise.all([
          getClub(clubId),
          getTrfYears(clubId, cmrOn),
          getTrfFunds(clubId),
        ]);
        if (cancelled) return;
        setClubName(club.clubName);
        setYears(yearsData);
        setFunds(fundsData.filter((f) => f.isActive));
        // Embedded (Foundation tab) → follow the GLOBAL dashboard year. Otherwise use the
        // CMR-pinned year, then the current rotary year.
        if (globalYearId != null && yearsData.some((y) => y.id === globalYearId)) {
          setSelectedYearId(globalYearId);
        } else if (yearIdParam && yearsData.some((y) => y.id === Number(yearIdParam))) {
          setSelectedYearId(Number(yearIdParam));
        } else {
          const current = yearsData.find((y) => y.isCurrent);
          setSelectedYearId(current ? current.id : yearsData[0]?.id ?? null);
        }
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to initialize.");
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId, yearIdParam, globalYearId, cmrOn]);

  // When embedded, follow the global dashboard year as it changes in the topbar.
  useEffect(() => {
    if (globalYearId != null) setSelectedYearId(globalYearId);
  }, [globalYearId]);

  const fetchContributions = useCallback(async () => {
    if (!selectedYearId) return;
    setLoading(true);
    try {
      const data = await getTrfContributions(clubId, selectedYearId);
      setContributions(data);
    } catch {
      setContributions([]);
    } finally {
      setLoading(false);
    }
  }, [clubId, selectedYearId]);

  useEffect(() => { fetchContributions(); }, [fetchContributions]);

  const filtered = useMemo<TrfContribution[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contributions;
    return contributions.filter((c) => {
      const fundLabel = c.fundType === "Others" ? (c.otherFundName || "Others") : c.fundType;
      const dateStr = c.trfDate ? fmtDate(c.trfDate).toLowerCase() : "";
      return (
        (c.donorName || "").toLowerCase().includes(q) ||
        (fundLabel || "").toLowerCase().includes(q) ||
        String(c.amountUSD ?? "").includes(q) ||
        dateStr.includes(q)
      );
    });
  }, [contributions, search]);

  const yearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel ?? "–";

  const totalContrib = contributions.reduce((sum, c) => sum + (c.amountUSD || 0), 0);
  const sumWhere = (pred: (t: string) => boolean) =>
    contributions.filter((c) => pred((c.fundType || "").toLowerCase())).reduce((s, c) => s + (c.amountUSD || 0), 0);
  const annualFundTotal   = sumWhere((t) => t.includes("annual"));
  const polioFundTotal    = sumWhere((t) => t.includes("polio"));
  const endowmentTotal    = sumWhere((t) => t.includes("endowment"));
  const globalGrantTotal  = sumWhere((t) => t.includes("global") || t.includes("grant"));
  // Others = everything not in the four named funds above.
  const othersTotal = Math.max(0, totalContrib - annualFundTotal - polioFundTotal - endowmentTotal - globalGrantTotal);

  useEffect(() => { setCurrentPage(1); }, [search, selectedYearId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const paginatedFiltered = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTrfContribution(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Contribution deleted successfully.");
      fetchContributions();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete contribution.");
    }
  };

  return (
    <div className="space-y-5">
      {!canManage && selectedYearId && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} className="mb-4" />
      )}

      {/* Standalone route: navy lead. Embedded on the Foundation page, that page draws the header. */}
      {!embedded && (
        <V2Hero title="TRF Contributions" lead={<>RY {yearLabel} · {clubName || "–"}</>} backHref={backUrl}>
          <HeroTile label="Total contributions" value={fmtUsd(totalContrib)} sub={`RY ${yearLabel}, all funds`} />
          <HeroTile label="Records" value={contributions.length.toLocaleString()} sub="contributions this year" />
          <HeroTile label="Annual Fund" value={fmtUsd(annualFundTotal)} sub="largest regular fund" />
        </V2Hero>
      )}

      {/* Fund split: total beside one bar per fund (share of the year's USD total). */}
      <AgCard ariaLabel="TRF fund split">
        <AgSectionHead title="Fund split" hint={`Where RY ${yearLabel} contributions went, in USD`} />
        {totalContrib > 0 ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4"><AgKpi big label="Total contributions" value={fmtUsd(totalContrib)} sub={`${contributions.length} records`} /></div>
            <ul className="m-0 flex list-none flex-col gap-3 p-0 lg:col-span-8">
              {([["Annual Fund", annualFundTotal], ["PolioPlus", polioFundTotal], ["Endowment", endowmentTotal], ["Global Grants", globalGrantTotal], ["Other funds", othersTotal]] as const).map(([label, v]) => (
                <li key={label} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 sm:grid-cols-[140px_1fr_90px]">
                  <span className="text-body-medium text-text-secondary">{label}</span>
                  <AgProgress value={(v / totalContrib) * 100} label={`${label} share`} tone={label === "Annual Fund" ? "navy" : "blue"} />
                  <span className="text-end text-body-medium tabular-nums text-text-primary">{fmtUsd(v)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <V2Empty title={`No TRF contributions for RY ${yearLabel}`}>
            Contributions recorded for this year show here, split by fund. Use Add Contribution below to record one.
          </V2Empty>
        )}
      </AgCard>

      {/* Table card */}
      <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
        <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h3 className="text-headline-semibold text-text-primary">Contribution Records</h3>
            <p className="text-xs text-text-secondary mt-0.5">Donor-wise contributions to The Rotary Foundation · {yearLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Year filter — hidden when embedded (the global dashboard year drives it). */}
            {!embedded && (
              <V2Select
                value={selectedYearId ?? ""}
                onChange={(e) => setSelectedYearId(e.target.value ? Number(e.target.value) : null)}
                disabled={isFrozenYear}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:bg-background-secondary-default disabled:text-text-secondary disabled:cursor-not-allowed"
              >
                {years.length === 0 && <option value="">No years</option>}
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.yearLabel}{y.isCurrent ? " · current" : ""}
                  </option>
                ))}
              </V2Select>
            )}
            <div className="relative w-full sm:w-auto">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
              <input
                type="text"
                placeholder="Search donor…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
            {canManage && (
              <ButtonLink
                href={addUrl}
               leadingIcon={RiAddLine}>Add Contribution</ButtonLink>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <SkeletonRows />
          ) : (
            <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
              <thead>
                <tr>
                  <th className={cx(agTh, "w-10")}>Sr</th>
                  <th className={agTh}>Member Name</th>
                  <th className={agTh}>Fund</th>
                  <th className={cx(agTh, "text-end!")}>Amount</th>
                  <th className={agTh}>Currency</th>
                  <th className={agTh}>Date</th>
                  {/* One column, and it hides with the body cells below.
                      Two separate Edit/Delete headers left empty columns
                      behind on a read-only year. */}
                  {canManage && <th className={cx(agTh, "text-end! w-20 whitespace-nowrap")}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {paginatedFiltered.map((c, i) => {
                  const fundLabel = c.fundType === "Others" ? (c.otherFundName || "Others") : (c.fundType || "–");
                  return (
                    <tr key={c.id} className="hover:bg-background-secondary-default">
                      <td className={cx(agTd, "text-text-secondary")}>{pageStart + i + 1}</td>
                      <td className={cx(agTd, "text-text-primary")}>{c.donorName || "–"}</td>
                      <td className={agTd}>
                        <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${fundChipStyle(fundLabel)}`}>
                          {fundLabel}
                        </span>
                      </td>
                      <td className={cx(agTd, "text-end font-semibold text-text-primary tabular-nums")}>
                        {(c.amountUSD || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className={cx(agTd, "text-text-secondary")}>USD</td>
                      <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{fmtDate(c.trfDate)}</td>
                      {canManage && (
                        <td className={agTd}>
                          <div className="flex items-center justify-end gap-0.5">
                            <Link
                              href={`/clubs/${clubId}/trf/v2/${c.id}/edit?returnTo=${returnTo}&yearId=${selectedYearId}${cmrQuery}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              title="Edit"
                              aria-label="Edit contribution"
                            >
                              <Edit3 size={16} />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
                              title="Delete"
                              aria-label="Delete contribution"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 7 : 6} className="border-t border-separator-border">
<V2Empty title={<>{search ? "No contributions match your search." : "No TRF contributions for this year."}</>} />
</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-separator-border flex items-center justify-between text-xs text-text-secondary">
          <span>{filtered.length} contribution{filtered.length === 1 ? "" : "s"} · {yearLabel}</span>
          <span className="font-semibold text-text-primary">Total: {fmtUsd(totalContrib)}</span>
        </div>
        {filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-separator-border">
            <Pagination
              page={safePage}
              totalPages={totalPages}
              totalCount={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* Delete confirm */}
      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Contribution"
        description={
          <>Are you sure you want to delete the contribution from <span className="font-semibold text-foreground">{deleteTarget?.donorName}</span>? This action cannot be undone.</>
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
  );
}
