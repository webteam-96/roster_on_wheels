"use client";

/**
 * District Admin — "View Club Goals" (read-only).
 *
 * A category tab (Membership / Youth Service / TRF / Public Image) drives a matrix: every club of
 * the district is a row, every field of the selected category is a column, showing that club's
 * live/saved value. The Membership tab also shows a per-club RAG badge (Red/Amber/Green by active
 * synced member count). Nothing is editable and rows are NOT clickable — this is a comparison view.
 */

import { startTransition, useEffect, useState, useCallback, useMemo } from "react";
import { isAnnualOnlyCategory } from "@/lib/goalCategories";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { ArrowLeft, Download, Loader2 } from "@/components/icons";
import { saveAs } from "file-saver";
import ProtectedRoute from "@/components/ProtectedRoute";
import ClubGoalComingSoon from "@/components/ClubGoalComingSoon";
import { CLUB_GOAL_SETTING_COMING_SOON } from "@/lib/clubGoalSetting";
import { useAuth } from "@/contexts/AuthContext";
import { getGoalCategories, getDistrictClubsGoalMatrix, getDistrictClubsMonthlyMatrix, downloadAllClubsGoalExcel } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import type { GoalCategoryDto, GoalClubMatrixDto, GoalMatrixColumnDto, GoalClubMonthlyMatrixDto } from "@/types/goalSetting";
import { Tab, TabList, Tabs } from "@/components/base/tabs/tabs";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgError, AgPage, AgPill, AgProgress, AgSectionHead, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, ClubAvatar, FilterInput, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";

// RAG band of each club (read-only oversight view), as a status chip.
const RAG_STYLE: Record<string, { label: string; tone: AgTone }> = {
  Red: { label: "Red", tone: "bad" },
  Amber: { label: "Amber", tone: "warn" },
  Green: { label: "Green", tone: "good" },
  SuperGreen: { label: "Super Green", tone: "good" },
  None: { label: "None", tone: "neutral" },
};

// A metric label alone is ambiguous — "Achieved" exists 3x in Membership and 11x in TRF. Show the
// group in front whenever the same label appears more than once in the list (user 2026-09-21).
function metricLabel(f: { groupName?: string; fieldLabel: string; unit: string | null }, all: { fieldLabel: string }[]) {
  const repeated = all.filter((x) => x.fieldLabel === f.fieldLabel).length > 1;
  const name = repeated && f.groupName ? `${f.groupName}: ${f.fieldLabel}` : f.fieldLabel;
  return `${name}${f.unit ? ` (${f.unit})` : ""}`;
}

export default function DistrictAdminGoalClubsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedDistrictId } = useAuth();
  const globalYearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;

  const [categories, setCategories] = useState<GoalCategoryDto[] | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [matrix, setMatrix] = useState<GoalClubMatrixDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clubQuery, setClubQuery] = useState("");
  // View toggle: "goals" = the goal (target/achieved) matrix; "monthly" = clubs × months for one metric.
  const [view, setView] = useState<"goals" | "monthly">("goals");
  // Youth Service / Public Image are annual only (user 2026-09-25): no Month-wise toggle, and if
  // the reader was already on Month-wise when they switch to one of them, drop back to Goals.
  const annualOnly = isAnnualOnlyCategory((categories ?? []).find((c) => c.id === activeCategoryId)?.name);
  useEffect(() => { if (annualOnly) setView("goals"); }, [annualOnly]);
  const [monthly, setMonthly] = useState<GoalClubMonthlyMatrixDto | null>(null);
  const [metricKey, setMetricKey] = useState<string | null>(null); // selected monthly metric column
  // "Download report" — the all-clubs Club Goal Setting Excel for this district + year (same report as
  // the district Goal Reports "All clubs" download). Own busy/error state so a failed download never
  // replaces the matrix with the page-level error panel.
  const [dlBusy, setDlBusy] = useState(false);
  const [dlError, setDlError] = useState<string | null>(null);

  async function downloadReport() {
    if (dlBusy) return;
    setDlBusy(true); setDlError(null);
    try {
      const blob = await downloadAllClubsGoalExcel(globalYearId, selectedDistrictId);
      saveAs(blob, `Club_Goal_Setting_All-Clubs_${fileTimestamp()}.xlsx`);
    } catch (e: any) {
      setDlError(e?.response?.data?.message || "Could not download the report.");
    } finally {
      setDlBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    getGoalCategories()
      .then((cats) => {
        if (cancelled) return;
        setCategories(cats);
        if (cats.length > 0) setActiveCategoryId(cats[0].id);
      })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || "Failed to load categories."); });
    return () => { cancelled = true; };
  }, []);

  const fetchMatrix = useCallback(() => {
    if (activeCategoryId == null) return;
    setLoading(true); setError(null);
    getDistrictClubsGoalMatrix(activeCategoryId, globalYearId, selectedDistrictId)
      .then((m) => setMatrix(m))
      .catch((e) => setError(e?.response?.data?.message || "Failed to load club goals."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategoryId, globalYearId, selectedDistrictId]);

  useEffect(() => { fetchMatrix(); }, [fetchMatrix]);

  // Month-wise matrix — loaded only when the "Month-wise" view is active (clubs × months per metric).
  const fetchMonthly = useCallback(() => {
    if (activeCategoryId == null || view !== "monthly") return;
    setLoading(true); setError(null);
    getDistrictClubsMonthlyMatrix(activeCategoryId, globalYearId, selectedDistrictId)
      .then((m) => {
        setMonthly(m);
        setMetricKey((prev) => (prev && m.fields.some((f) => f.fieldKey === prev)) ? prev : (m.fields[0]?.fieldKey ?? null));
      })
      .catch((e) => setError(e?.response?.data?.message || "Failed to load month-wise data."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategoryId, globalYearId, selectedDistrictId, view]);

  useEffect(() => { fetchMonthly(); }, [fetchMonthly]);

  const isMembership = (matrix?.categoryName || "").toLowerCase().includes("membership");

  // Month-wise: available months + the club rows (name-filtered) + the selected metric.
  const monthlyClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    const all = monthly?.clubs || [];
    return q ? all.filter((c) => (c.clubName || "").toLowerCase().includes(q)) : all;
  }, [monthly, clubQuery]);
  const selectedMetric = monthly?.fields.find((f) => f.fieldKey === metricKey) || null;

  // Drop the district-only "RAG Analysis" aggregate group — per club it's meaningless, and the
  // per-club RAG is shown as its own badge column instead.
  const columns = useMemo(
    () => (matrix?.columns || []).filter((c) => c.groupName !== "RAG Analysis"),
    [matrix],
  );

  // Client-side club filter — with 100+ clubs the matrix is long, so a name search narrows the rows.
  const visibleClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    const all = matrix?.clubs || [];
    return q ? all.filter((c) => (c.clubName || "").toLowerCase().includes(q)) : all;
  }, [matrix, clubQuery]);

  // Group consecutive columns by GroupName for a two-row header (group label spans its fields).
  const groups = useMemo(() => {
    const out: { name: string; cols: GoalMatrixColumnDto[] }[] = [];
    for (const col of columns) {
      const last = out[out.length - 1];
      if (last && last.name === col.groupName) last.cols.push(col);
      else out.push({ name: col.groupName, cols: [col] });
    }
    return out;
  }, [columns]);

  const backHref = `/district-admin-dashboard/goal-setting${globalYearId ? `?yearId=${globalYearId}` : ""}`;
  const backBtn = (
    <button type="button" onClick={() => router.push(backHref)} title="Back to District Goal Setting"
      className="inline-flex h-9 items-center gap-1.5 rounded-2lg border border-white/20 px-3 text-body-medium text-white hover:bg-white/10">
      <ArrowLeft size={16} aria-hidden /> Back
    </button>
  );

  // Parked (user 2026-10-01). This is a drill-down, so the header with the back button stays -
  // without it there is no way back to District Goal Setting (user 2026-10-01).
  if (CLUB_GOAL_SETTING_COMING_SOON) {
    return (
      <ProtectedRoute>
        <AgPage>
          <AgHero chips={<HeroChip>Read only</HeroChip>} title="View Club Goals" lead="Back to District Goal Setting" action={backBtn}>{null}</AgHero>
          <AgCard><ClubGoalComingSoon /></AgCard>
        </AgPage>
      </ProtectedRoute>
    );
  }

  // RAG bands for the Membership category, from the rows already loaded.
  const ragCount = (k: string) => (matrix?.clubs || []).filter((c) => c.rag === k).length;
  const ragRows = [
    { k: "SuperGreen", label: "Super Green, 51+", tone: "good" as AgTone },
    { k: "Green", label: "Green, 41 to 50", tone: "good" as AgTone },
    { k: "Amber", label: "Amber, 26 to 40", tone: "warn" as AgTone },
    { k: "Red", label: "Red, 10 to 25", tone: "bad" as AgTone },
    { k: "None", label: "No band", tone: "neutral" as AgTone },
  ].map((r) => ({ ...r, n: ragCount(r.k) }));
  const clubTotal = matrix?.clubs.length ?? 0;
  const firstLoad = loading && (view === "goals" ? !matrix : !monthly);
  const tableCls = "sticky left-0 z-10 bg-background-primary-default";

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>
            {matrix?.yearLabel && <HeroChip dot="#5EEAD4">RY {matrix.yearLabel}</HeroChip>}
            <HeroChip>Read only</HeroChip>
            {matrix?.categoryName && <HeroChip>{matrix.categoryName}</HeroChip>}
          </>}
          title="Club Goals"
          lead="Every club's goals side by side. Pick a category to compare its values per club."
          action={
            <div className="flex flex-col items-end gap-1">
              <div className="flex flex-wrap gap-2">
                {backBtn}
                <button type="button" onClick={downloadReport} disabled={dlBusy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-2lg bg-white px-3 text-body-medium text-text-primary hover:bg-accent-50 disabled:opacity-50"
                  title="Download the Club Goal Setting report (all clubs of this district)">
                  {dlBusy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} Download report
                </button>
              </div>
              {dlError && <p role="alert" className="m-0 text-caption-1-medium text-accent-200">{dlError}</p>}
            </div>
          }
        >
          <HeroTile label="Clubs" value={clubTotal} sub="In this district" />
          <HeroTile label="Metrics" value={columns.length} sub={`${groups.length} group${groups.length === 1 ? "" : "s"} in this category`} />
          {isMembership ? <>
            <HeroTile label="Green or better" value={ragCount("Green") + ragCount("SuperGreen")} sub="41 or more active members" />
            <HeroTile label="Red band" value={ragCount("Red")} sub="10 to 25 active members" />
          </> : <HeroTile label="Categories" value={categories?.length ?? 0} sub="Membership, Youth, TRF, Public Image" />}
        </AgHero>

        {categories && categories.length > 0 && (
          <Tabs selectedKey={activeCategoryId != null ? String(activeCategoryId) : undefined}
            onSelectionChange={(k) => startTransition(() => setActiveCategoryId(Number(k)))}>
            <div className="overflow-x-auto">
              <TabList aria-label="Goal category" className="w-max min-w-full">
                {categories.map((c) => <Tab key={c.id} id={String(c.id)}>{c.name}</Tab>)}
              </TabList>
            </div>
          </Tabs>
        )}

        {/* Content under the tab bar crossfades on a category/view switch; last data stays until the new one lands. */}
        <AgTabSwap className="flex flex-col gap-6">
          {isMembership && view === "goals" && clubTotal > 0 && (
            <AgCard>
              <AgSectionHead title="Clubs by RAG band" hint="Bands by active members synced from Rotary.org" />
              <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-4 p-0 sm:grid-cols-2 xl:grid-cols-5">
                {ragRows.map((r) => (
                  <li key={r.k} className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <AgPill tone={r.tone}>{r.label}</AgPill>
                      <span className="text-body-semibold tabular-nums text-text-primary">{r.n}</span>
                    </div>
                    <AgProgress value={(r.n / clubTotal) * 100} tone={r.tone === "warn" ? "gold" : r.tone === "good" ? "navy" : "blue"} label={`${r.label}: ${r.n} of ${clubTotal} clubs`} />
                  </li>
                ))}
              </ul>
            </AgCard>
          )}

          <AgCard padded={false}>
            {/* One toolbar row: view toggle, metric (month-wise), club search, count. */}
            <div className="flex flex-wrap items-center gap-3 px-6 py-4">
              <SegmentedControl aria-label="View" selectedKeys={[view]}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setView(k as "goals" | "monthly")); }}>
                <SegmentedControlItem id="goals">Goals</SegmentedControlItem>
                {/* Youth Service / Public Image are annual only - no Month-wise at all (user 2026-09-25). */}
                {!annualOnly ? <SegmentedControlItem id="monthly">Month-wise</SegmentedControlItem> : null}
              </SegmentedControl>
              {view === "monthly" && monthly && monthly.fields.length > 0 && (
                <FilterSelect label="Metric" value={metricKey ?? ""} onChange={(v) => setMetricKey(v || null)}
                  options={monthly.fields.map((f) => ({ value: f.fieldKey, label: metricLabel(f, monthly?.fields || []) }))} />
              )}
              <FilterInput label="Filter clubs by name" value={clubQuery} onChange={setClubQuery} />
              {(() => {
                const total = view === "goals" ? clubTotal : (monthly?.clubs.length ?? 0);
                const shown = view === "goals" ? visibleClubs.length : monthlyClubs.length;
                return total > 0 ? <span className="ms-auto text-body-2-medium tabular-nums text-text-secondary">{shown} of {total} club{total === 1 ? "" : "s"}</span> : null;
              })()}
            </div>

            {firstLoad && (
              <div className="flex flex-col gap-2 px-6 pb-6">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
            )}

            {!loading && error && (
              <div className="px-6 pb-6"><AgError message={error} /></div>
            )}

            {!loading && !error && (view === "goals" ? matrix?.clubs.length === 0 : monthly?.clubs.length === 0) && (
              <div className="mx-6 mb-6 rounded-2lg border border-dashed border-border-button-default px-5 py-10 text-center">
                <p className="m-0 text-body-semibold text-text-primary">No clubs in this district</p>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">Clubs appear here once they are added to the district.</p>
              </div>
            )}

            {view === "goals" && !firstLoad && !error && matrix && matrix.clubs.length > 0 && (
              <div className="border-t border-separator-border">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-body-medium text-text-primary">
                    <thead>
                      <tr>
                        <th rowSpan={2} className={cx(agTh, tableCls, "z-20 bg-background-secondary-default")}>Club</th>
                        {isMembership && <th rowSpan={2} className={agTh}>RAG</th>}
                        {groups.map((g, gi) => (
                          <th key={gi} colSpan={g.cols.length} className={cx(agTh, "border-s border-separator-border text-center text-text-secondary")}>{g.name}</th>
                        ))}
                      </tr>
                      <tr>
                        {columns.map((col) => (
                          <th key={col.fieldKey} className={cx(agTh, "border-s border-t border-separator-border text-end")}>
                            {col.fieldLabel}{col.unit ? ` (${col.unit})` : ""}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleClubs.length === 0 && (
                        <tr>
                          <td colSpan={columns.length + (isMembership ? 2 : 1)} className={cx(agTd, "text-center text-text-secondary")}>
                            No clubs match &ldquo;{clubQuery}&rdquo;.
                          </td>
                        </tr>
                      )}
                      {visibleClubs.map((row, i) => {
                        const rag = RAG_STYLE[row.rag] || RAG_STYLE.None;
                        return (
                          <tr key={row.clubId}>
                            <td className={cx(agTd, tableCls, "whitespace-nowrap")}>
                              <span className="flex items-center gap-2.5"><ClubAvatar name={row.clubName} index={i} size={28} /><span className="text-body-semibold">{row.clubName}</span></span>
                            </td>
                            {isMembership && (
                              <td className={cx(agTd, "whitespace-nowrap")} title={`${row.memberCount} active member(s)`}>
                                <AgPill tone={rag.tone}>{rag.label}</AgPill>
                              </td>
                            )}
                            {columns.map((col) => (
                              <td key={col.fieldKey} className={cx(agTd, "whitespace-nowrap border-s text-end tabular-nums")}>
                                {row.values[col.fieldKey] ?? <span className="text-text-tertiary">-</span>}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── Month-wise matrix: clubs = rows, months = columns for the selected metric ── */}
            {view === "monthly" && !firstLoad && !error && monthly && monthly.clubs.length > 0 && selectedMetric && (
              <div className="border-t border-separator-border">
                <p className="m-0 px-6 py-3 text-body-2-medium text-text-secondary">
                  <span className="text-text-primary">{selectedMetric.groupName ? `${selectedMetric.groupName}: ${selectedMetric.fieldLabel}` : selectedMetric.fieldLabel}</span> collected per month{monthly.yearLabel ? `, RY ${monthly.yearLabel}` : ""}. Future months of the current year are blank.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-body-medium text-text-primary">
                    <thead>
                      <tr>
                        <th className={cx(agTh, tableCls, "z-20 bg-background-secondary-default")}>Club</th>
                        {monthly.months.map((m) => (
                          <th key={m.month} className={cx(agTh, "text-end", !m.isAvailable && "opacity-50")}>{m.label}</th>
                        ))}
                        <th className={cx(agTh, "text-end")}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthlyClubs.length === 0 && (
                        <tr>
                          <td colSpan={monthly.months.length + 2} className={cx(agTd, "text-center text-text-secondary")}>
                            No clubs match &ldquo;{clubQuery}&rdquo;.
                          </td>
                        </tr>
                      )}
                      {monthlyClubs.map((row, i) => {
                        const byMonth = row.values[selectedMetric.fieldKey] || {};
                        return (
                          <tr key={row.clubId}>
                            <td className={cx(agTd, tableCls, "whitespace-nowrap")}>
                              <span className="flex items-center gap-2.5"><ClubAvatar name={row.clubName} index={i} size={28} /><span className="text-body-semibold">{row.clubName}</span></span>
                            </td>
                            {monthly.months.map((m) => (
                              <td key={m.month} className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>
                                {byMonth[m.month] ?? <span className="text-text-tertiary">-</span>}
                              </td>
                            ))}
                            <td className={cx(agTd, "whitespace-nowrap text-end text-body-semibold tabular-nums")}>
                              {row.totals[selectedMetric.fieldKey] ?? "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {view === "monthly" && !loading && !error && monthly && monthly.fields.length === 0 && monthly.clubs.length > 0 && (
              <p className="m-0 border-t border-separator-border px-6 py-10 text-center text-body-regular text-text-secondary">
                This category has no month-wise metrics.
              </p>
            )}
          </AgCard>
        </AgTabSwap>
      </AgPage>
    </ProtectedRoute>
  );
}
