"use client";

// SuperAdmin Goal Overview: pick a Zone → every district of that zone shows as a ROW, with each
// category (Membership / TRF / Youth Service / Public Image) laid out horizontally in front of the
// district as Target · Achieved · %. A Total row sums the columns, and a District filter narrows the
// grid to one district. Clicking a district row opens that district's month-wise collection.

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Download, MessagesSquare, Calendar, Building2 } from "@/components/icons";
import { AgCard, AgSectionHead, AgTable, AgProgress, AgError, agTh, agTd } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { saveAs } from "file-saver";
import { getDistrictSummaryMatrix, downloadGoalDistrictReport, downloadGoalOversightDistrictReport, getGoalMessagesHasUnread, getDistrictMonthlyGoals, downloadGoalMessagesReport } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import DistrictMonthWiseReport from "@/components/DistrictMonthWiseReport";
import ClubGoalSettingPanel from "@/components/ClubGoalSettingPanel";
import DistrictMessagesInbox from "@/components/goal-messages/DistrictMessagesInbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { GoalDistrictSummaryMatrixDto, GoalSummaryCategoryDto } from "@/types/goalSetting";
import { isAnnualOnlyCategory } from "@/lib/goalCategories";

// Membership RAG bands show as a chip in the band's status colour (club count inside).
const RAG_CHIP: Record<string, ChipColor> = { Red: "rose", Amber: "yellow", Green: "lime", SuperGreen: "lime" };
// Single-value metrics (RAG bands, Summary figures) are 1 column; every other metric is the
// 4-column baseline / target / achieved / % block.
const isSingle = (mt: { ragBand?: string | null; singleValue?: boolean }) => !!mt.ragBand || !!mt.singleValue;
// 1 column for a single-value metric; otherwise 4, or 3 when the metric has no July-1 baseline (TRF).
const metricCols = (mt: { ragBand?: string | null; singleValue?: boolean; hasBaseline?: boolean }) =>
  isSingle(mt) ? 1 : (mt.hasBaseline === false ? 3 : 4);
const catColSpan = (c: GoalSummaryCategoryDto) => c.metrics.reduce((n, mt) => n + metricCols(mt), 0);
// Tier-2 header segments: consecutive single-value columns of the same group collapse into one
// heading ("RAG Analysis" / "Summary").
function groupSegments(c: GoalSummaryCategoryDto) {
  const segs: { label: string; span: number }[] = [];
  for (const mt of c.metrics) {
    const last = segs[segs.length - 1];
    if (isSingle(mt) && last && last.label === mt.groupName) { last.span += 1; continue; }
    segs.push({ label: mt.groupName, span: metricCols(mt) });
  }
  return segs;
}

export default function GoalOversightMatrix({
  zones, yearId, canFilterDistrict = true, showMessages = false, title = "Goal Overview",
}: {
  zones: { id: number; zoneName: string }[];
  yearId: number;                // driven by the top-right header Year picker
  canFilterDistrict?: boolean;   // false hides the District filter
  showMessages?: boolean;        // the read-only Messages popup + red new-message dot
  title?: string;                // card heading
}) {
  const [zoneId, setZoneId] = useState<number | null>(zones.length === 1 ? zones[0].id : null);
  const [matrix, setMatrix] = useState<GoalDistrictSummaryMatrixDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [districtFilter, setDistrictFilter] = useState<number | null>(null); // one district, or all
  const [dl, setDl] = useState<number | "scope" | null>(null);               // download-in-progress marker
  const [msgOpen, setMsgOpen] = useState(false);                             // messages popup
  const [hasUnread, setHasUnread] = useState(false);                        // red dot
  const [monthDistrict, setMonthDistrict] = useState<{ id: number; number: string } | null>(null); // row-click → month-wise popup
  const [clubDistrict, setClubDistrict] = useState<{ id: number; number: string } | null>(null);   // "Club Goal Setting" → clubs popup
  const [rptCat, setRptCat] = useState(0);       // Messages report filter: category (0 = all)
  const [rptDistrict, setRptDistrict] = useState(0); // Messages report filter: district (0 = all)
  const [rptBusy, setRptBusy] = useState(false);
  // All four categories side by side made the grid far too wide, so ONE category shows at a time
  // (Membership by default). The download + messages report still cover every category.
  const [catFilter, setCatFilter] = useState<number | null>(null);

  async function downloadMessagesReport() {
    if (!zoneId || !yearId || rptBusy) return;
    setRptBusy(true);
    try {
      const blob = await downloadGoalMessagesReport(zoneId, yearId, rptCat, rptDistrict);
      saveAs(blob, `Goal_Messages_${zoneName || "zone"}_${fileTimestamp()}.xlsx`);
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || "Could not download the messages report.");
    } finally { setRptBusy(false); }
  }

  // Poll the red "new message" dot when a zone is picked. Re-checks after closing the popup.
  useEffect(() => {
    if (!showMessages || !zoneId || !yearId) { setHasUnread(false); return; }
    let cancelled = false;
    // Re-check every minute and when the tab gets focus again (2026-10-09): a District Admin / DG
    // message sent while this page was open used to show its dot only after a reload.
    const check = () => getGoalMessagesHasUnread(zoneId, yearId).then((u) => { if (!cancelled) setHasUnread(u); }).catch(() => {});
    check();
    const timer = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [showMessages, zoneId, yearId, msgOpen]);

  function openMessages() {
    setMsgOpen(true);
  }

  // Download the YTD + Month-wise report. dId set → just that district; else current zone/district scope.
  async function downloadReport(dId: number | null) {
    if (!zoneId && !dId) return;
    setDl(dId ?? "scope");
    try {
      const blob = await downloadGoalDistrictReport(zoneId, dId, yearId);
      const label = dId ? `D${matrix?.districts.find((x) => x.districtId === dId)?.districtNumber ?? dId}` : (zoneId ? "zone" : "all");
      saveAs(blob, `goal-district-report-${label}-${fileTimestamp()}.xlsx`);
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || "Could not download the report.");
    } finally { setDl(null); }
  }

  // Row-wise (per-district) download: the EXACT district-admin "District Goal Setting" report
  // (goals-excel/districts → District_Goal_Setting_*.xlsx). Only the row icon uses this.
  async function downloadDistrictSetting(dId: number) {
    setDl(dId);
    try {
      const blob = await downloadGoalOversightDistrictReport(dId, yearId);
      const num = matrix?.districts.find((x) => x.districtId === dId)?.districtNumber ?? dId;
      saveAs(blob, `District_Goal_Setting_D${num}_${fileTimestamp()}.xlsx`);
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || "Could not download the report.");
    } finally { setDl(null); }
  }

  // Auto-select the only zone.
  useEffect(() => { if (zones.length === 1) setZoneId(zones[0].id); }, [zones]);
  useEffect(() => { setDistrictFilter(null); }, [zoneId]);

  const load = useCallback(() => {
    if (!zoneId || !yearId) { setMatrix(null); return; }
    setLoading(true); setError(null);
    getDistrictSummaryMatrix(zoneId, yearId)
      .then(setMatrix)
      .catch((e) => setError(e?.response?.data?.message || "Failed to load districts."))
      .finally(() => setLoading(false));
  }, [zoneId, yearId]);
  useEffect(() => { load(); }, [load]);

  const visibleDistricts = useMemo(() => {
    const all = matrix?.districts || [];
    return districtFilter ? all.filter((d) => d.districtId === districtFilter) : all;
  }, [matrix, districtFilter]);

  const cats = matrix?.categories || [];
  // The one category on screen (catFilter null = all of them, where the popup still makes sense).
  // Youth Service and Public Image are not collected month-wise, so their district rows must not
  // open the Month-wise popup (user 2026-09-29) - "View clubs" still works, it stops propagation.
  const selectedCatName = catFilter == null ? null : (cats.find((c) => c.categoryId === catFilter)?.name ?? null);
  const monthWiseOff = isAnnualOnlyCategory(selectedCatName);

  // Default the grid to Membership (fall back to the first overseen category), and keep the choice
  // valid when the zone/year changes to a scope that doesn't include it.
  useEffect(() => {
    if (cats.length === 0) { setCatFilter(null); return; }
    setCatFilter((prev) => {
      if (prev != null && cats.some((c) => c.categoryId === prev)) return prev;
      return (cats.find((c) => c.name.toLowerCase() === "membership") ?? cats[0]).categoryId;
    });
  }, [cats]);

  const shownCats = useMemo(
    () => (catFilter == null ? cats : cats.filter((c) => c.categoryId === catFilter)),
    [cats, catFilter],
  );
  const showRagLegend = shownCats.some((c) => c.metrics.some((mt) => mt.ragBand));
  const zoneName = zones.find((z) => z.id === zoneId)?.zoneName ?? "";

  // Percentage text ("45.5%") as a number for the progress bar; null when the API sent none.
  const pctNum = (v: string | null | undefined) => { const n = v == null ? NaN : parseFloat(v); return Number.isFinite(n) ? n : null; };
  const th = `${agTh} border-s border-separator-border`;
  const busyIcon = (on: boolean) => (on ? Loader2 : Download);

  return (
    <div className="flex flex-col gap-4">
      <AgCard>
        <AgSectionHead
          title={`${title}: districts`}
          hint="Pick a zone to see each district's goals. Open a district row for its month-wise collection."
        />
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
          <Select aria-label="Zone" label="Zone" placeholder="Select zone" className="w-full lg:w-56"
            selectedKey={zoneId != null ? String(zoneId) : null}
            onSelectionChange={(k) => setZoneId(k != null ? Number(k) : null)}>
            {zones.map((z) => <SelectItem key={z.id} id={String(z.id)}>{z.zoneName}</SelectItem>)}
          </Select>
          {canFilterDistrict && (
            <Select aria-label="District" label="District" className="w-full lg:w-44"
              isDisabled={!matrix || matrix.districts.length === 0}
              selectedKey={districtFilter != null ? String(districtFilter) : "all"}
              onSelectionChange={(k) => setDistrictFilter(k == null || k === "all" ? null : Number(k))}>
              {[<SelectItem key="all" id="all">All districts</SelectItem>,
                ...(matrix?.districts || []).map((d) => <SelectItem key={d.districtId} id={String(d.districtId)}>{`D ${d.districtNumber}`}</SelectItem>)]}
            </Select>
          )}
          <div className="flex flex-wrap items-center gap-2 lg:ms-auto">
            {(zoneId || (matrix && matrix.districts.length > 0)) && (
              <Button variant="secondary" size="small" leadingIcon={busyIcon(dl === "scope" || (districtFilter != null && dl === districtFilter))}
                onClick={() => districtFilter ? downloadDistrictSetting(districtFilter) : downloadReport(null)}
                disabled={dl !== null} title="Download the YTD and month-wise report for the current selection">
                {districtFilter ? "Download this district" : zoneId ? "Download zone report" : "Download report"}
              </Button>
            )}
            {showMessages && zoneId && (
              <span className="relative inline-flex">
                <Button variant="secondary" size="small" leadingIcon={MessagesSquare} onClick={openMessages}
                  title="Read messages from District Admins and Governors">Messages</Button>
                {hasUnread && <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-status-rose-text ring-2 ring-background-primary-default" role="status" aria-label="New message" />}
              </span>
            )}
          </div>
        </div>
        {cats.length > 0 && (
          <div className="mt-4 flex flex-col gap-2 border-t border-separator-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl aria-label="Goal category" selectedKeys={catFilter != null ? [String(catFilter)] : []}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) setCatFilter(Number(k)); }}>
                {cats.map((c) => <SegmentedControlItem key={c.categoryId} id={String(c.categoryId)}>{c.name}</SegmentedControlItem>)}
              </SegmentedControl>
            </div>
            {showRagLegend && (
              <div className="flex flex-wrap items-center gap-2 text-caption-1-medium text-text-secondary sm:ms-auto">
                <span>Clubs by active members:</span>
                <Chip color="rose">Red 10 to 25</Chip><Chip color="yellow">Amber 26 to 40</Chip><Chip color="lime">Green 41+</Chip>
              </div>
            )}
          </div>
        )}
      </AgCard>

      {loading && <ListSkeleton rows={5} />}
      {!loading && error && <AgError message={error} />}
      {!loading && !error && !zoneId && (
        <EmptyCard title="Choose a zone" text="The grid lists every district of the zone with its target, achieved figure and progress for the selected goal category. The report download also works for all your districts." />
      )}
      {!loading && !error && zoneId && matrix && matrix.districts.length === 0 && (
        <EmptyCard title="No districts for this zone and year" text="No district of this zone has goals in this Rotary year. Pick another zone or year." />
      )}

      {!loading && !error && matrix && matrix.districts.length > 0 && cats.length > 0 && (
        <AgTable label={`${title} matrix`}>
          <thead>
            <tr>
              <th rowSpan={3} className={`${agTh} sticky start-0 z-20`}>District</th>
              <th rowSpan={3} className={th}>Clubs</th>
              {shownCats.map((c) => (
                <th key={c.categoryId} colSpan={Math.max(1, catColSpan(c))} className={`${th} text-center text-text-primary`}>{c.name}</th>
              ))}
            </tr>
            <tr>
              {shownCats.map((c) => (
                <Fragment key={c.categoryId}>
                  {groupSegments(c).map((seg, si) => (
                    <th key={si} colSpan={seg.span} className={`${th} border-t text-center whitespace-normal`}>{seg.label}</th>
                  ))}
                </Fragment>
              ))}
            </tr>
            <tr>
              {shownCats.map((c) => (
                <Fragment key={c.categoryId}>
                  {c.metrics.map((mt, mi) => isSingle(mt) ? (
                    <th key={mi} className={`${th} border-t text-center whitespace-normal min-w-[88px]`}>{mt.baselineLabel}</th>
                  ) : (
                    <Fragment key={mi}>
                      {mt.hasBaseline !== false && <th className={`${th} border-t text-end whitespace-normal min-w-[96px]`}>{mt.baselineLabel}</th>}
                      <th className={`${agTh} border-t border-separator-border text-end ${mt.hasBaseline === false ? "border-s" : ""}`}>Target</th>
                      <th className={`${agTh} border-t border-separator-border text-end`}>Achieved</th>
                      <th className={`${agTh} border-t border-separator-border min-w-[132px]`}>Progress</th>
                    </Fragment>
                  ))}
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleDistricts.map((d) => (
              <tr key={d.districtId}
                onClick={monthWiseOff ? undefined : () => setMonthDistrict({ id: d.districtId, number: d.districtNumber })}
                className={`group ${monthWiseOff ? "" : "cursor-pointer"}`}
                title={monthWiseOff ? `${selectedCatName} is not collected month-wise` : "Open this district's month-wise collection"}>
                {/* Solid background, never inherit: the frozen District column must hide the cells scrolling under it. */}
                <td className={`${agTd} sticky start-0 z-10 bg-background-primary-default group-hover:bg-background-primary-hover whitespace-nowrap`}>
                  <span className="inline-flex items-center gap-2">
                    <Button variant="ghost" size="xs" iconOnly leadingIcon={dl === d.districtId ? Loader2 : Download}
                      aria-label={`Download report for D ${d.districtNumber}`} title={`Download report for D ${d.districtNumber}`}
                      disabled={dl !== null} onClick={(e) => { e.stopPropagation(); downloadDistrictSetting(d.districtId); }} />
                    <span className="text-body-semibold">D {d.districtNumber}</span>
                  </span>
                </td>
                <td className={`${agTd} border-s group-hover:bg-background-primary-hover`}>
                  <Button variant="secondary" size="xs" leadingIcon={Building2}
                    title={`Every club's goal setting for D ${d.districtNumber}`}
                    onClick={(e) => { e.stopPropagation(); setClubDistrict({ id: d.districtId, number: d.districtNumber }); }}>View clubs</Button>
                </td>
                {shownCats.map((c) => {
                  const cells = d.cells[c.categoryId] || [];
                  return (
                    <Fragment key={c.categoryId}>
                      {c.metrics.map((mt, mi) => {
                        const cell = cells[mi];
                        if (isSingle(mt)) return (
                          <td key={mi} className={`${agTd} border-s text-center whitespace-pre-line tabular-nums group-hover:bg-background-primary-hover`}>
                            {mt.ragBand && cell?.value ? <Chip color={RAG_CHIP[mt.ragBand] ?? "neutral"}>{cell.value}</Chip> : (cell?.value ?? "–")}
                          </td>
                        );
                        const p = pctNum(cell?.pct);
                        return (
                          <Fragment key={mi}>
                            {mt.hasBaseline !== false && <td className={`${agTd} border-s text-end tabular-nums text-text-secondary whitespace-nowrap group-hover:bg-background-primary-hover`}>{cell?.asOnJul1 ?? "–"}</td>}
                            <td className={`${agTd} text-end tabular-nums whitespace-nowrap group-hover:bg-background-primary-hover ${mt.hasBaseline === false ? "border-s" : ""}`}>{cell?.target ?? "–"}</td>
                            <td className={`${agTd} text-end tabular-nums whitespace-nowrap group-hover:bg-background-primary-hover`}>{cell?.achieved ?? "–"}</td>
                            <td className={`${agTd} group-hover:bg-background-primary-hover`}>
                              {p == null ? <span className="text-text-tertiary">{cell?.pct ?? "–"}</span> : (
                                <div className="flex items-center gap-2">
                                  <div className="min-w-[56px] flex-1"><AgProgress value={p} label={`${c.name} ${mt.groupName}: ${cell?.pct}`} tone={p >= 100 ? "navy" : "blue"} /></div>
                                  <span className="w-12 text-end text-body-semibold tabular-nums">{cell?.pct}</span>
                                </div>
                              )}
                            </td>
                          </Fragment>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tr>
            ))}
            {/* Total row, only meaningful when not filtered to one district. */}
            {!districtFilter && (
              <tr>
                <td className={`${agTd} sticky start-0 z-10 bg-background-secondary-default text-body-semibold`}>Total</td>
                <td className={`${agTd} border-s bg-background-secondary-default`} />
                {shownCats.map((c) => (
                  <Fragment key={c.categoryId}>
                    {c.metrics.map((mt, mi) => {
                      const t = c.totals[mi];
                      if (isSingle(mt)) return (
                        <td key={mi} className={`${agTd} border-s bg-background-secondary-default text-center text-body-semibold tabular-nums`}>
                          {/* Text and percentage columns carry no total: the API sends none. */}
                          {mt.notSummable ? "" : (mt.ragBand && t?.value ? <Chip color={RAG_CHIP[mt.ragBand] ?? "neutral"}>{t.value}</Chip> : (t?.value ?? "–"))}
                        </td>
                      );
                      const p = pctNum(t?.pct);
                      return (
                        <Fragment key={mi}>
                          {mt.hasBaseline !== false && <td className={`${agTd} border-s bg-background-secondary-default text-end tabular-nums`}>{t?.asOnJul1 ?? "–"}</td>}
                          <td className={`${agTd} bg-background-secondary-default text-end text-body-semibold tabular-nums ${mt.hasBaseline === false ? "border-s" : ""}`}>{t?.target ?? "–"}</td>
                          <td className={`${agTd} bg-background-secondary-default text-end text-body-semibold tabular-nums`}>{t?.achieved ?? "–"}</td>
                          <td className={`${agTd} bg-background-secondary-default`}>
                            {p == null ? (t?.pct ?? "–") : (
                              <div className="flex items-center gap-2">
                                <div className="min-w-[56px] flex-1"><AgProgress value={p} label={`${c.name} ${mt.groupName} total: ${t?.pct}`} tone="navy" /></div>
                                <span className="w-12 text-end text-body-semibold tabular-nums">{t?.pct}</span>
                              </div>
                            )}
                          </td>
                        </Fragment>
                      );
                    })}
                  </Fragment>
                ))}
              </tr>
            )}
          </tbody>
        </AgTable>
      )}

      {/* Row click → that district's month-wise collection (read-only), category tabs inside the panel. */}
      <Dialog open={!!monthDistrict} onOpenChange={(o) => { if (!o) setMonthDistrict(null); }}>
        <DialogContent className="max-w-[96vw] sm:max-w-[96vw] w-[96vw] h-[88vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <div className="flex items-center justify-between gap-3 pr-8">
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <Calendar size={18} className="text-blue-600" /> Month-wise Collection: District {monthDistrict?.number}
              </DialogTitle>
              {monthDistrict && (
                <button
                  type="button"
                  onClick={() => downloadDistrictSetting(monthDistrict.id)}
                  disabled={dl !== null}
                  className="inline-flex items-center gap-1.5 h-8 rounded-full border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-40 shrink-0"
                  title="Download this district's District Goal Setting report (YTD + Month-wise)"
                >
                  {dl === monthDistrict.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Download report
                </button>
              )}
            </div>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {monthDistrict && yearId > 0 && (
              <DistrictMonthWiseReport districtId={monthDistrict.id} yearId={yearId} categoryId={catFilter} />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* "Club Goal Setting" column → all clubs' goal setting for that district (read-only). */}
      <Dialog open={!!clubDistrict} onOpenChange={(o) => { if (!o) setClubDistrict(null); }}>
        <DialogContent className="max-w-6xl w-[97vw] h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <Building2 size={18} className="text-blue-600" /> Club Goal Setting: District {clubDistrict?.number}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-hidden">
            {clubDistrict && (
              <ClubGoalSettingPanel districtId={clubDistrict.id} yearId={yearId > 0 ? yearId : null} categoryId={catFilter} />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Messages popup: the zone's District Admin / Governor messages (read-only). */}
      <Dialog open={msgOpen} onOpenChange={setMsgOpen}>
        <DialogContent className="max-w-4xl w-[95vw] h-[85vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <MessagesSquare size={18} className="text-foreground-icon-secondary" /> Messages{zoneName ? `: ${zoneName}` : ""}
            </DialogTitle>
          </DialogHeader>
          {/* Report filter bar: pick category (all/one) + district (all/one) → download an Excel of all
              matching messages (category · district · role · from · message · date & time). */}
          <div className="shrink-0 flex flex-col gap-3 border-b border-separator-border pb-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Category" selectedKey={String(rptCat)} onSelectionChange={(k) => setRptCat(k != null ? Number(k) : 0)}>
                {[<SelectItem key="0" id="0">All categories</SelectItem>,
                  ...cats.map((c) => <SelectItem key={c.categoryId} id={String(c.categoryId)}>{c.name}</SelectItem>)]}
              </Select>
              <Select label="District" selectedKey={String(rptDistrict)} onSelectionChange={(k) => setRptDistrict(k != null ? Number(k) : 0)}>
                {[<SelectItem key="0" id="0">All districts</SelectItem>,
                  ...(matrix?.districts || []).map((d) => <SelectItem key={d.districtId} id={String(d.districtId)}>{`D ${d.districtNumber}`}</SelectItem>)]}
              </Select>
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" size="small" leadingIcon={rptBusy ? Loader2 : Download} onClick={downloadMessagesReport} disabled={rptBusy}
                title="Download the goal messages report for the selected filters">Download report</Button>
            </div>
          </div>
          {/* District Admins / Governors writing up the chain (user 2026-10-09). Honours the Category +
              District filter above. */}
          <div className="mt-3 flex-1 min-h-0 overflow-y-auto">
            {zoneId && yearId ? (
              <DistrictMessagesInbox zoneId={zoneId} yearId={yearId} categoryId={rptCat} districtId={rptDistrict} />
            ) : (
              <p className="py-6 text-center text-body-regular text-text-tertiary">Select a zone to see its messages.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
