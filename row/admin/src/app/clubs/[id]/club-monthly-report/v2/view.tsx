"use client";

/**
 * Club Monthly Report v2 — landing page (year + month picker table).
 *
 * Visual parity with /club-admin-dashboard/e-governance: dot-accented KPI
 * tiles, slate-toned status chips, soft progress bar, dense table. Data and
 * API surface are identical to v1 (same getMonthlyReportYears /
 * getMonthlyReportMonths / getMonthlyReportPreview / downloadPDF /
 * downloadWord) — only presentation changed.
 *
 * v2 reads ONLY `?returnTo=` — back/edit/create flows route to that target
 * (the e-Gov tab in the typical case) instead of the legacy club dashboard.
 */

import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft, Calendar, CheckCircle2, Clock, AlertCircle, Plus, Pencil, FileText, FileSpreadsheet, BarChart3,
} from "@/components/icons";
import {
  getMonthlyReportYears,
  getMonthlyReportMonths,
  getMonthlyReportPreview,
  getClub,
  downloadClubMonthlyReportWord,
} from "@/services/api";
import {
  MonthlyReportListItem,
  ReportYear,
} from "@/types/clubMonthlyReport";
import { downloadPDF } from "@/utils/reportDownload";
import { fmtDate, fmtInt } from "@/components/dashboard/formatters";
import { cmrUploadDate } from "@/components/cmr/cmrLabels";
import RotaryLoader from "@/components/RotaryLoader";
import ErrorAlert from "@/components/ErrorAlert";
import LoadingLink from "@/components/v2/LoadingLink";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Eye, Upload } from "@/components/icons";
import CmrDownloadProgress from "@/components/cmr/CmrDownloadProgress";

import { V2Stats, V2Stat, V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
// The old CMR wizard (v2) is hidden from the list since the new CMR saves + uploads (RIZones 2026-11-13). Kept, not removed.
const SHOW_OLD_CMR = false;

type RowStatus = "Submitted" | "In Progress" | "Not Started";

function rowStatus(m: MonthlyReportListItem): RowStatus {
  if (m.isUploadedToDistrict) return "Submitted";
  if (m.isCreated) return "In Progress";
  return "Not Started";
}

function statusChipClass(s: RowStatus): string {
  if (s === "Submitted")   return "bg-status-lime-background text-status-lime-text border-transparent";
  if (s === "In Progress") return "bg-status-orange-background text-status-orange-text border-transparent";
  return "bg-status-rose-background text-status-rose-text border-transparent";
}

function rowStatusIcon(s: RowStatus) {
  if (s === "Submitted")   return <CheckCircle2 size={12} />;
  if (s === "In Progress") return <Clock size={12} />;
  return <AlertCircle size={12} />;
}

// Named export — embeddable view. Rendered inline by the Club Admin E-Governance
// page's "Club Monthly Report" tab; the route's default export (page.tsx) wraps
// it in the dashboard shell.
export function ClubMonthlyReportV2View({ clubId: propClubId, embedded = false, yearId: globalYearId = null }: { clubId?: number; embedded?: boolean; yearId?: number | null } = {}) {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = propClubId ?? Number(params.id);

  // returnTo chain. When EMBEDDED in the dashboard's e-Gov tab, the month wizard /
  // preview must return straight back to that tab (carrying the active year), not to
  // the standalone CMR listing — the user opened Edit/Create from inside the tab.
  // When standalone, keep the classic two-hop (wizard → this listing → caller).
  const incomingReturnTo = searchParams.get("returnTo") || "";
  const backHref = incomingReturnTo || `/clubs/${clubId}/dashboard`;
  const myListingUrl = `/clubs/${clubId}/club-monthly-report/v2${incomingReturnTo ? `?returnTo=${encodeURIComponent(incomingReturnTo)}` : ""}`;
  const eGovReturnUrl = `/club-admin-dashboard/e-governance${globalYearId != null ? `?yearId=${globalYearId}` : ""}`;
  const monthReturnTarget = embedded ? eGovReturnUrl : myListingUrl;
  const returnToQuery = `?returnTo=${encodeURIComponent(monthReturnTarget)}`;

  // Design B PDF from the list (user 2026-11-13): the month being drawn in the hidden frame (null = none).
  const [pdfMonth, setPdfMonth] = useState<number | null>(null);
  // Which file the hidden frame makes: Design B PDF or the new Word (user 2026-11-13).
  const [pdfKind, setPdfKind] = useState<"pdf" | "word">("pdf");
  const [pdfError, setPdfError] = useState<string | null>(null);
  useEffect(() => {
    if (pdfMonth == null) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "cmr-pdf") return;
      if (!e.data.ok) setPdfError(e.data.message || "The PDF could not be made. Please try again.");
      setPdfMonth(null);
    };
    window.addEventListener("message", onMsg);
    const giveUp = setTimeout(() => { setPdfMonth(null); setPdfError("The download is taking too long. Please try again."); }, 300000);
    return () => { window.removeEventListener("message", onMsg); clearTimeout(giveUp); };
  }, [pdfMonth]);

  const [clubName, setClubName] = useState("");
  const [years, setYears] = useState<ReportYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [months, setMonths] = useState<MonthlyReportListItem[]>([]);
  const [loadingYears, setLoadingYears] = useState(true);
  const [loadingMonths, setLoadingMonths] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadingMonth, setDownloadingMonth] = useState<number | null>(null);
  const [downloadFormat, setDownloadFormat] = useState<"pdf" | "word" | null>(null);

  // Load years on mount — year filter is DATA-ONLY (only years with reports).
  useEffect(() => {
    async function fetchYears() {
      setLoadingYears(true);
      try {
        const [club, data] = await Promise.all([
          getClub(clubId),
          getMonthlyReportYears(clubId),
        ]);
        setClubName(club.clubName);
        setYears(data);
        // Embedded (dashboard) mode: the GLOBAL dashboard year drives the module — don't auto-select
        // the module's own current/first data-year (a separate effect syncs to globalYearId).
        if (globalYearId == null) {
          const currentYear = data.find((y) => y.isCurrent);
          if (currentYear) setSelectedYearId(currentYear.id);
          else if (data.length > 0) setSelectedYearId(data[0].id);
        }
      } catch (err: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const respData = (err as any)?.response?.data;
        setErrorMessage(respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to load report years."));
      } finally {
        setLoadingYears(false);
      }
    }
    fetchYears();
  }, [clubId]);

  // Embedded in the dashboard → follow the GLOBAL dashboard year, not the module's own dropdown.
  useEffect(() => {
    if (globalYearId != null) setSelectedYearId(globalYearId);
  }, [globalYearId]);

  useEffect(() => {
    if (selectedYearId === null) return;
    async function fetchMonths() {
      setLoadingMonths(true);
      try {
        const data = await getMonthlyReportMonths(clubId, selectedYearId!);
        setMonths(data);
      } catch (err: unknown) {
        setMonths([]);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const respData = (err as any)?.response?.data;
        setErrorMessage(respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to load report months."));
      } finally {
        setLoadingMonths(false);
      }
    }
    fetchMonths();
  }, [clubId, selectedYearId]);

  const counts = useMemo(() => {
    const submitted  = months.filter((m) => m.isUploadedToDistrict).length;
    const inProgress = months.filter((m) => m.isCreated && !m.isUploadedToDistrict).length;
    const notStarted = months.length - submitted - inProgress;
    return { submitted, inProgress, notStarted, total: Math.max(months.length, 0) };
  }, [months]);

  const submissionRate = counts.total > 0 ? (counts.submitted / counts.total) * 100 : 0;
  const cmrCardColor: "green" | "gold" = submissionRate >= 80 ? "green" : "gold";

  const selectedYear = years.find((y) => y.id === selectedYearId);

  // Old server PDF / Word - kept (not removed) but no longer used by the list (new Design B PDF + Word, 2026-11-13).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleDownload = async (month: number, format: "pdf" | "word") => {
    if (!selectedYearId) return;
    if (downloadingMonth != null || pdfMonth != null) return;   // one download at a time (user 2026-11-13)
    try {
      setDownloadingMonth(month);
      setDownloadFormat(format);
      const preview = await getMonthlyReportPreview(clubId, selectedYearId, month);
      if (format === "pdf") {
        downloadPDF(preview);
      } else {
        // Detailed server-side Word (summary + all avenues + photos).
        const base = `${preview.clubName}_Monthly_Report_${preview.monthName}_${preview.yearLabel}`;
        await downloadClubMonthlyReportWord(clubId, selectedYearId, month, base);
      }
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const respData = (err as any)?.response?.data;
      const msg = respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to download report.");
      setErrorMessage(msg);
    } finally {
      setDownloadingMonth(null);
      setDownloadFormat(null);
    }
  };

  // Admin rights are per Rotary year: creating or editing a month's report needs
  // rights for the year the report belongs to. Reading it never does.
  const { user, isSuperAdmin } = useAuth();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = canEditYear(yearRights, selectedYearId, isSuperAdmin);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;

  const isLoading = loadingYears || loadingMonths;
  const monthBase = (m: number) =>
    `/clubs/${clubId}/club-monthly-report/v2/${selectedYearId}/${m}${returnToQuery}`;

  return (
    <div className="space-y-5">
      {!canManage && selectedYearId && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
      )}

      {/* Header (embedded: the e-governance hero is the header, so nothing here) */}
      {!embedded && (
      <div className="flex items-start gap-3 flex-wrap justify-between">
        {!embedded && (
        <div className="flex items-start gap-2">
          <LoadingLink
            href={backHref}
            className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-separator-border text-text-secondary hover:bg-background-secondary-default"
            aria-label="Back"
          >
            <ArrowLeft size={15} />
          </LoadingLink>
          <div>
            <h1 className="text-title-3-medium text-text-primary">
              Club Monthly Reports
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              {clubName || "–"}
              {selectedYear ? ` · RY ${selectedYear.yearLabel}` : ""}
            </p>
          </div>
        </div>
        )}

        {/* Year filter — data-only. Hidden when embedded: the dashboard's global year drives it. */}
        {!embedded && !loadingYears && years.length > 0 && (
          <V2Select
            value={selectedYearId ?? ""}
            onChange={(e) => setSelectedYearId(e.target.value ? Number(e.target.value) : null)}
            className="px-3 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.yearLabel}{y.isCurrent ? " · current" : ""}
              </option>
            ))}
          </V2Select>
        )}
      </div>
      )}

      {/* KPI row + progress bar: hidden when embedded, the e-governance hero already shows these figures */}
      {!embedded && <>
      <V2Stats>
<V2Stat label="CMR Submission" value={`${counts.submitted}/${counts.total}`} sub={`${counts.submitted} submitted of ${counts.total} months`} />
<V2Stat label="Submitted" value={fmtInt(counts.submitted)} sub="Uploaded to district" />
<V2Stat label="In Progress" value={fmtInt(counts.inProgress)} sub="Created, not yet uploaded" />
<V2Stat label="Not Started" value={fmtInt(counts.notStarted)} sub="No data captured" />
</V2Stats>

      {/* Submission progress bar */}
      {counts.total > 0 && (
        <div className="bg-background-primary-default rounded-2lg border border-separator-border p-5">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-headline-semibold text-text-primary">Submission Progress</h3>
            <span className="text-xs text-text-secondary tabular-nums">
              {counts.submitted} of {counts.total} submitted ({Math.round(submissionRate)}%)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-background-tertiary-default overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                submissionRate >= 80 ? "bg-status-lime-background0" : submissionRate >= 50 ? "bg-status-orange-background0" : "bg-status-rose-background0"
              }`}
              style={{ width: `${Math.min(100, submissionRate)}%` }}
            />
          </div>
        </div>
      )}
      </>}

      <ErrorAlert
        open={!!errorMessage}
        title="Error"
        description={errorMessage || ""}
        onOk={() => setErrorMessage(null)}
      />
      <ErrorAlert
        open={!!pdfError}
        title="PDF"
        description={pdfError || ""}
        onOk={() => setPdfError(null)}
      />
      {/* Hidden frame that draws the Design B report and downloads its PDF (PDF button, user 2026-11-13).
          Off-screen, not display:none - the report must be laid out to be drawn. */}
      {pdfMonth != null && selectedYearId && (
        <iframe
          title="CMR PDF"
          aria-hidden
          tabIndex={-1}
          src={`/clubs/${clubId}/club-monthly-report/v3/${selectedYearId}/${pdfMonth}/preview?embed=1&${pdfKind === "word" ? "word" : "download"}=1`}
          style={{ position: "fixed", left: -10000, top: 0, width: 1100, height: 1400, border: 0 }}
        />
      )}

      {/* Month table */}
      <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
        <div className="px-5 py-3 border-b border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-headline-semibold text-text-primary">Monthly Reports</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              {selectedYear ? `RY ${selectedYear.yearLabel}` : "Select a year"}
              {embedded && counts.total > 0 && ` · ${counts.submitted} submitted · ${counts.inProgress} in progress · ${counts.notStarted} not started`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
            <BarChart3 size={13} className="text-text-tertiary" />
            <span>
              {canManage
                ? "Tap a month to create or edit its report"
                : "Tap a month to read its report"}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-text-secondary">
            <RotaryLoader size="lg" />
          </div>
        ) : months.length === 0 ? (
          <div className="px-5 py-12 text-center text-text-secondary">
            <Calendar size={28} className="mx-auto mb-3 text-text-tertiary" />
            <p className="text-sm font-medium text-text-primary">No months available</p>
            <p className="text-xs text-text-secondary mt-1">
              {years.length === 0
                ? "No rotary years have been configured yet."
                : "No report months found for the selected year."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full text-sm ${embedded ? "max-sm:block sm:min-w-[640px] md:min-w-full" : "min-w-[640px] md:min-w-full"}`}>
              {/* Embedded on a phone (below sm): rows stack as cards instead of a sideways-scrolling table. */}
              <thead className={`${embedded ? "max-sm:hidden" : ""}`}>
                <tr>
                  <th className={cx(agTh, "w-12")}>#</th>
                  <th className={agTh}>Month</th>
                  <th className={agTh}>Last Saved</th>
                  <th className={agTh}>Last Uploaded to District</th>
                  <th className={agTh}>Status</th>
                  <th className={cx(agTh, "text-end!")}>Actions</th>
                </tr>
              </thead>
              <tbody className={`${embedded ? "max-sm:block" : ""}`}>
                {months.map((item, index) => {
                  const s = rowStatus(item);
                  const detailHref = monthBase(item.month);
                  const isDownloading = downloadingMonth === item.month;
                  // While ANY month's PDF or Word is being made, every Edit / PDF / Word / Create button on the
                  // list is locked - stops repeated clicks (user 2026-11-13).
                  const busy = pdfMonth != null || downloadingMonth != null;
                  const lockCls = busy ? " pointer-events-none opacity-50" : "";
                  return (
                    <tr key={item.month} className={`hover:bg-background-secondary-default ${embedded ? "max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-4 max-sm:py-3" : ""}`}>
                      <td className={`px-4 py-2.5 text-text-secondary tabular-nums ${embedded ? "max-sm:hidden" : ""}`}>{index + 1}</td>
                      <td className={`px-4 py-2.5 font-medium text-text-primary whitespace-nowrap ${embedded ? "max-sm:p-0 max-sm:flex-1" : ""}`}>
                        <div className="inline-flex items-center gap-2">
                          <Calendar size={13} className="text-text-tertiary" />
                          {item.monthName}
                        </div>
                      </td>
                      <td className={`px-4 py-2.5 text-xs text-text-secondary whitespace-nowrap ${embedded ? "max-sm:p-0" : ""}`}>
                        {fmtDate(item.modifiedDate ?? item.createdDate)}
                      </td>
                      <td className={`px-4 py-2.5 text-xs whitespace-nowrap ${embedded ? "max-sm:p-0" : ""}`}>
                        {item.isUploadedToDistrict
                          ? <span className="text-emerald-700">{cmrUploadDate(item.uploadedToDistrictDate ?? null)}</span>
                          : <span className="text-text-tertiary">Not uploaded</span>}
                      </td>
                      <td className={`px-4 py-2.5 ${embedded ? "max-sm:w-full max-sm:p-0" : ""}`}>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${statusChipClass(s)}`}
                        >
                          {rowStatusIcon(s)} {s}
                        </span>
                        {item.isUploadedToDistrict && (
                          <span className="ml-1.5 inline-flex items-center gap-1 text-[14px] font-medium px-1.5 py-0.5 rounded-md whitespace-nowrap border-transparent bg-status-blue-background text-status-blue-text">
                            District
                          </span>
                        )}
                      </td>
                      <td className={`px-4 py-2.5 ${embedded ? "max-sm:w-full max-sm:p-0" : ""}`}>
                        <div className={`flex flex-wrap items-center gap-2 ${embedded ? "justify-start sm:justify-end" : "justify-end"}`}>
                          {item.isCreated ? (
                            <>
                              {/* Same route either way — the month page IS the report.
                                  Only the promise changes, so a year you cannot edit
                                  still opens, it just says View.
                                  User 2026-11-13: "Edit" below opens the NEW CMR for everyone, and the new CMR now
                                  saves + uploads to district too, so this old one ("Submit CMR") is HIDDEN - not
                                  removed. Set SHOW_OLD_CMR true to bring it back. */}
                              {SHOW_OLD_CMR && !isSuperAdmin && canManage && <LoadingLink
                                href={detailHref}
                                className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default hover:text-status-blue-text"
                              >
                                {canManage
                                  ? <><Upload size={12} /> Submit CMR</>
                                  : <><Eye size={12} /> View</>}
                              </LoadingLink>}
                              {/* NEW CMR (Foundation / Membership from Goal Setting) - for everyone since 2026-11-13. */}
                              {(
                                <LoadingLink
                                  href={detailHref.replace("/club-monthly-report/v2/", "/club-monthly-report/v3/")}
                                  aria-disabled={busy}
                                  tabIndex={busy ? -1 : undefined}
                                  className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border border-separator-border text-text-primary hover:bg-background-secondary-default hover:text-status-blue-text${lockCls}`}
                                  title="Club Monthly Report - view, preview and download (Design B)"
                                >
                                  {/* Was "New CMR" (user 2026-11-13: rename to Edit). */}
                                  {canManage || isSuperAdmin ? <><Pencil size={12} /> Edit</> : <><Eye size={12} /> View</>}
                                </LoadingLink>
                              )}
                              {/* PDF / Word download only after the report is uploaded to district.
                                  While "In Progress" the data is still live/unfrozen, so we hide the
                                  download to avoid handing out a not-yet-submitted copy. */}
                              {item.isUploadedToDistrict && (
                                <>
                                  {/* PDF = Design B, downloaded right here (user 2026-11-13): the new CMR preview is
                                      drawn in a hidden frame which downloads it; the list stays. The old server PDF
                                      (handleDownload "pdf") is kept, not used. */}
                                  <button
                                    type="button"
                                    onClick={() => { setPdfKind("pdf"); setPdfMonth(item.month); }}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default hover:text-status-blue-text disabled:opacity-50"
                                  >
                                    {pdfMonth === item.month && pdfKind === "pdf"
                                      ? <CmrDownloadProgress />
                                      : <><FileText size={12} className="text-rose-500" /> PDF</>}
                                  </button>
                                  <button
                                    type="button"
                                    // New Word (Design B layout, user 2026-11-13) via the same hidden frame; the old
                                    // server Word (handleDownload "word") is kept, not used.
                                    onClick={() => { setPdfKind("word"); setPdfMonth(item.month); }}
                                    disabled={busy}
                                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default hover:text-status-blue-text disabled:opacity-50"
                                  >
                                    {(pdfMonth === item.month && pdfKind === "word") || (isDownloading && downloadFormat === "word")
                                      ? <CmrDownloadProgress />
                                      : <><FileSpreadsheet size={12} className="text-blue-500" /> Word</>}
                                  </button>
                                </>
                              )}
                            </>
                          ) : canManage ? (
                            // Create opens the NEW CMR (it creates the month like the old one) - user 2026-11-13.
                            <LoadingLink
                              href={SHOW_OLD_CMR ? detailHref : detailHref.replace("/club-monthly-report/v2/", "/club-monthly-report/v3/")}
                              aria-disabled={busy}
                              tabIndex={busy ? -1 : undefined}
                              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-accent-700 text-white hover:bg-accent-800${lockCls}`}
                            >
                              <Plus size={12} /> Create
                            </LoadingLink>
                          ) : (
                            // Nothing was ever filled in for this month, and this is
                            // not your year to fill it — say so instead of an empty cell.
                            <span className="text-xs text-text-tertiary">Not created</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

