"use client";

/**
 * NEW CMR (v3) preview - SUPER ADMIN ONLY, DOWNLOAD ONLY (user 2026-11-10).
 * Reads the month's report (meetings, projects, AG, prepared by, upload status), the member counts from the
 * member records and Club Goals' month-wise Foundation / Membership - the same figures as the new CMR wizard.
 * "Upload to District" (user 2026-11-13): the same server upload as the old CMR (status + PDF emailed to the
 * DG, AG, President and Secretary). The old CMR preview (v2/.../preview) is not touched.
 *
 * Design B is the chosen one (user 2026-11-13) - see FIXED_DESIGN; A / C / D and the switch are hidden, kept in code.
 * Four designs to compare (user 2026-11-10), same content, switch kept in the link (?design=b|c|d):
 *   A = the A4 report look, B = printed-report style, C = timeline, D = infographic (CmrReportDesignA..D).
 * The PDF is a picture of the design on screen (cmrPdfFromPage), so page and PDF are always the same.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams, usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { ArrowLeft, CheckCircle2, Download, FileText, Loader2, Upload } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import LoadingLink from "@/components/v2/LoadingLink";
import { useAuth } from "@/contexts/AuthContext";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { getMonthlyReportPreview, getTrfContributionsByMonth, uploadMonthlyReportToDistrict, downloadClubMonthlyReportWordV2 } from "@/services/api";
import type { MonthlyReportPreview } from "@/types/clubMonthlyReport";
import type { TrfContribution } from "@/types/trfContribution";
import {
  useClubMonthlyGoals, useFoundationSourceDates, foundationTable, membershipTable, MEMBERSHIP, FOUNDATION, type CmrMemberCounts,
} from "@/components/cmr/CmrGoalPanels";
import { cmrCalendarYear, cmrUploadDate } from "@/components/cmr/cmrLabels";
import CmrReportDesignA from "@/components/cmr/CmrReportDesignA";
import CmrReportDesignB, { type CmrChanges } from "@/components/cmr/CmrReportDesignB";
import CmrReportDesignC from "@/components/cmr/CmrReportDesignC";
import CmrReportDesignD from "@/components/cmr/CmrReportDesignD";

type Design = "a" | "b" | "c" | "d";
const DESIGNS: Design[] = ["a", "b", "c", "d"];
const DESIGN_NAMES: Record<Design, string> = { a: "Report", b: "Printed", c: "Timeline", d: "Infographic" };
// Boss picked Design B (user 2026-11-13): preview + PDF always use B; the switch and designs A / C / D are
// HIDDEN, not removed (add-only rule) - set SHOW_DESIGN_SWITCH true to bring the choice back.
const FIXED_DESIGN: Design = "b";
const SHOW_DESIGN_SWITCH = false;
import { downloadReportPdf, reportPdfBase64 } from "@/components/cmr/cmrPdfFromPage";
import { fileTimestamp } from "@/lib/dateUtils";
import CmrDownloadProgress from "@/components/cmr/CmrDownloadProgress";

// What changed since the last upload (user 2026-12-02): meetings / projects not in the uploaded copy = New, the same
// one with other details = Updated; a section with a change (or a removed item) gets "Updated" on its heading.
function cmrChanges(live: MonthlyReportPreview, base: MonthlyReportPreview): CmrChanges {
  const newIds: number[] = [], updatedIds: number[] = [], sections = new Set<string>();
  const cmp = <T extends { projectId: number }>(a: T[], b: T[], sec: string, same: (x: T, y: T) => boolean) => {
    const old = new Map(b.map((x) => [x.projectId, x]));
    for (const x of a) {
      const y = old.get(x.projectId);
      if (!y) { newIds.push(x.projectId); sections.add(sec); }
      else if (!same(x, y)) { updatedIds.push(x.projectId); sections.add(sec); }
    }
    if (b.some((y) => !a.some((x) => x.projectId === y.projectId))) sections.add(sec);   // removed since the upload
  };
  cmp(live.meetings, base.meetings, "meetings", (x, y) => x.title === y.title && x.projectDate === y.projectDate
    && x.meetingType === y.meetingType && x.attendance === y.attendance && x.attendancePercentage === y.attendancePercentage);
  const all = (r: MonthlyReportPreview) => Object.values(r.projects ?? {}).flat();
  cmp(all(live), all(base), "projects", (x, y) => x.title === y.title && x.projectDate === y.projectDate
    && x.areaOfFocusName === y.areaOfFocusName && x.projectCost === y.projectCost && x.directBeneficiaries === y.directBeneficiaries
    && x.manHours === y.manHours);   // ROW projects have no category / sub-category (Area of Focus only)
  if (live.memberCountLastMonth !== base.memberCountLastMonth || live.membersAdded !== base.membersAdded || live.membersDeleted !== base.membersDeleted)
    sections.add("membership");
  if ((live.additionalRemarks ?? "").trim() !== (base.additionalRemarks ?? "").trim()) sections.add("remarks");
  return { newIds, updatedIds, sections: Array.from(sections) };
}

const MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function DesignSwitch({ value, onChange }: { value: Design; onChange: (v: Design) => void }) {
  return (
    <div role="group" aria-label="Report design" className="inline-flex flex-wrap rounded-2lg bg-background-secondary-default p-1">
      {DESIGNS.map((d) => (
        <button key={d} type="button" aria-pressed={value === d} onClick={() => onChange(d)} title={DESIGN_NAMES[d]}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${value === d ? "bg-background-primary-default text-text-primary" : "text-text-tertiary hover:text-text-primary"}`}>
          Design {d.toUpperCase()} <span className="font-normal opacity-70">· {DESIGN_NAMES[d]}</span>
        </button>
      ))}
    </div>
  );
}

function PreviewInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const clubId = Number(params.id), yearId = Number(params.yearId), month = Number(params.month);
  const returnTo = searchParams.get("returnTo") || "";
  const editHref = `/clubs/${clubId}/club-monthly-report/v3/${yearId}/${month}?step=members${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`;
  const asked = searchParams.get("design") as Design | null;
  const design: Design = !SHOW_DESIGN_SWITCH ? FIXED_DESIGN : asked && DESIGNS.includes(asked) ? asked : "a";
  const setDesign = (d: Design) => {
    const q = new URLSearchParams(searchParams.toString());
    if (d !== "a") q.set("design", d); else q.delete("design");
    router.replace(`${pathname}${q.toString() ? `?${q}` : ""}`, { scroll: false });
  };

  const [report, setReport] = useState<MonthlyReportPreview | null>(null);
  // The last uploaded copy (club preview of an uploaded month) - only to mark what is New / Updated since.
  const [uploadedCopy, setUploadedCopy] = useState<MonthlyReportPreview | null>(null);
  const [capturing, setCapturing] = useState(false);   // drawing the emailed PDF: no New / Updated tags in it
  const [counts, setCounts] = useState<CmrMemberCounts | null>(null);
  const [trf, setTrf] = useState<TrfContribution[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadingWord, setDownloadingWord] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  // While the emailed PDF is drawn, the page already shows "Uploaded to District: <today>" (user 2026-11-13).
  const [stampUploaded, setStampUploaded] = useState<string | null>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const membershipForm = useClubMonthlyGoals(MEMBERSHIP, clubId, yearId);
  const foundationForm = useClubMonthlyGoals(FOUNDATION, clubId, yearId);
  const foundationDates = useFoundationSourceDates(clubId, yearId);   // "Updated from …" notes in the report

  // The club's own preview shows TODAY's data (user 2026-12-02); the PDF / Word downloads (hidden frame) and the
  // District view show ONLY the last uploaded copy, and refuse a month never uploaded.
  const fileMode = searchParams.get("download") === "1" || searchParams.get("word") === "1" || searchParams.get("embed") === "1";
  const districtView = searchParams.get("view") === "1";
  const live = !fileMode && !districtView;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rep, trfRows] = await Promise.all([
          getMonthlyReportPreview(clubId, yearId, month, live),
          getTrfContributionsByMonth(clubId, yearId, month).catch(() => [] as TrfContribution[]),
        ]);
        if (cancelled) return;
        if (!live && !rep.isUploadedToDistrict) {
          setError(districtView ? "This month's report is not uploaded to the District yet."
            : "This month's report is not uploaded to the District yet. Upload to District first, then download.");
          return;
        }
        if (live && rep.isUploadedToDistrict)
          setUploadedCopy(await getMonthlyReportPreview(clubId, yearId, month).catch(() => null));
        if (cancelled) return;
        setReport(rep);
        setTrf(trfRows);
        setCounts({ start: rep.memberCountLastMonth, added: rep.membersAdded, terminated: rep.membersDeleted });
        setRemarks(rep.additionalRemarks ?? null);
      } catch (e: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const d = (e as any)?.response?.data;
        if (!cancelled) setError(d?.message || d?.detail || (e instanceof Error ? e.message : "Failed to load the report."));
      }
    })();
    return () => { cancelled = true; };
  }, [clubId, yearId, month, live, districtView]);

  const monthName = MONTHS[month] || `Month ${month}`;
  const foundation = useMemo(() => foundationTable(foundationForm, month, trf), [foundationForm, month, trf]);
  const membership = useMemo(() => (counts ? membershipTable(membershipForm, month, counts, monthName.slice(0, 3)) : []), [membershipForm, month, counts, monthName]);
  const ready = !!report && !!counts && membershipForm !== undefined && foundationForm !== undefined;
  // ?download=1 (the CMR list's PDF button, user 2026-11-13): download the Design B PDF once the page is ready.
  // ?embed=1: loaded in the list's hidden frame - tells the list when the PDF is done (or failed).
  const autoDownload = searchParams.get("download") === "1";
  const autoWord = searchParams.get("word") === "1";
  // ?view=1 (District E-Governance): look + download only - no "Upload to District", Back goes to the district page.
  const viewOnly = searchParams.get("view") === "1";   // the CMR list's Word button (user 2026-11-13)
  const embed = searchParams.get("embed") === "1";
  useEffect(() => {
    if (embed && error) window.parent?.postMessage({ type: "cmr-pdf", ok: false, month, message: error }, window.location.origin);
  }, [embed, error, month]);
  const autoDone = useRef(false);
  useEffect(() => {
    if (!(autoDownload || autoWord) || !ready || autoDone.current) return;
    autoDone.current = true;
    const t = setTimeout(() => document.getElementById(autoWord ? "cmr-download-word" : "cmr-download-pdf")?.click(), 300);   // after the page paints
    return () => clearTimeout(t);
  }, [autoDownload, autoWord, ready]);

  if (error) return <div className="rounded-2lg bg-background-tertiary-error p-6 text-sm text-text-error-primary">{error}</div>;
  if (!report || !counts) return <div className="flex min-h-[400px] items-center justify-center"><RotaryLoader /></div>;

  const year = cmrCalendarYear(report.yearLabel, month);
  const uploadedLabel = stampUploaded ?? (report.isUploadedToDistrict ? cmrUploadDate(report.uploadedToDistrictDate) : null);
  const props = { report, monthName, calendarYear: year, foundation, membership, counts, remarks, uploadedLabel, foundationDates };
  const changes = live && uploadedCopy && !capturing && !stampUploaded ? cmrChanges(report, uploadedCopy) : null;
  const changeCount = changes ? changes.newIds.length + changes.updatedIds.length + changes.sections.filter((s) => s === "membership" || s === "remarks").length : 0;

  const download = async () => {
    if (!paperRef.current) return;
    setDownloading(true);
    try {
      const safe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
      await downloadReportPdf(
        paperRef.current,
        `CMR_${safe(report.clubName)}_${monthName}_${year ?? ""}_${design.toUpperCase()}_${fileTimestamp()}.pdf`,
        `${report.clubName} | ${monthName} ${year ?? ""} | ${uploadedLabel ? `Uploaded to District: ${uploadedLabel}` : "Preview - not submitted to the district"}`,
      );
      if (embed) window.parent?.postMessage({ type: "cmr-pdf", ok: true, month }, window.location.origin);
    } catch (e) { console.error("CMR PDF failed", e); setError("The PDF could not be made. Please try again."); }
    finally { setDownloading(false); }
  };

  // Word (user 2026-11-13): the server builds the Design B Word; it gets the Foundation + Membership tables exactly as
  // shown here (saved data only), with their "Updated from …" dates.
  const downloadWord = async () => {
    setDownloadingWord(true);
    try {
      const safe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
      await downloadClubMonthlyReportWordV2(clubId, yearId, month, {
        foundation: { synced: foundation.synced, rows: foundation.rows, total: foundation.total },
        membership, rotaryOrgDate: foundationDates.sync, importDate: foundationDates.imp, memberDate: foundationDates.member,
        calendarYear: year,
      }, `CMR_${safe(report.clubName)}_${monthName}_${year ?? ""}_${fileTimestamp()}.docx`);
      if (embed) window.parent?.postMessage({ type: "cmr-pdf", ok: true, month }, window.location.origin);
    } catch { setError("The Word file could not be made. Please try again."); }
    finally { setDownloadingWord(false); }
  };

  // Upload to District - same as the old CMR preview (user 2026-11-13), but the emailed PDF is this Design B
  // page, stamped "Uploaded to District: <today>". If the PDF cannot be drawn, the server sends its own.
  const upload = async () => {
    setUploading(true); setError(null); setSuccess(null);
    try {
      let pdf: string | undefined;
      if (paperRef.current) {
        const today = cmrUploadDate(new Date().toISOString());
        setCapturing(true);
        setStampUploaded(today);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));   // let the stamp paint
        try {
          pdf = await reportPdfBase64(paperRef.current, `${report.clubName} | ${monthName} ${year ?? ""} | Uploaded to District: ${today}`);
        } catch { pdf = undefined; }
      }
      await uploadMonthlyReportToDistrict(clubId, report.reportId, pdf);
      const fresh = await getMonthlyReportPreview(clubId, yearId, month, true);
      setReport(fresh);
      setUploadedCopy(await getMonthlyReportPreview(clubId, yearId, month).catch(() => null));
      setSuccess("Report uploaded to district successfully. The report PDF is being emailed to the DG, AG, President and Secretary.");
      setTimeout(() => router.push(returnTo || `/clubs/${clubId}/club-monthly-report/v2`), 4000);
    } catch (e: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = (e as any)?.response?.data;
      setError(d?.message || d?.detail || d?.title || (e instanceof Error ? e.message : "Failed to upload report to district"));
    } finally { setUploading(false); setStampUploaded(null); setCapturing(false); }
  };

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LoadingLink href={viewOnly && returnTo ? returnTo : editHref} className="inline-flex items-center gap-1.5 rounded-2lg border border-border-button-default px-3 py-2 text-sm font-medium text-text-secondary hover:bg-background-secondary-default">
          <ArrowLeft size={14} /> {viewOnly ? "Back" : "Back to the report"}
        </LoadingLink>
        <div className="flex flex-wrap items-center gap-2">
          {SHOW_DESIGN_SWITCH && <DesignSwitch value={design} onChange={setDesign} />}
          {/* Club preview: no PDF / Word here (RIZones 2026-12-02); they download the LAST UPLOADED copy from the CMR list.
              The buttons stay (hidden) for the list's hidden download frame, and visible in the District view. */}
          <button id="cmr-download-pdf" type="button" onClick={download} disabled={!ready || downloading} hidden={live}
            className="inline-flex min-h-10 items-center gap-2 rounded-2lg bg-marigold px-4 text-body-medium text-accent-950 disabled:opacity-60">
            {downloading ? <CmrDownloadProgress color="bg-navy-950" /> : <><Download size={15} /> Download PDF</>}
          </button>
          <button id="cmr-download-word" type="button" onClick={downloadWord} disabled={!ready || downloadingWord} hidden={live}
            className="inline-flex min-h-10 items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default px-4 text-body-medium text-text-primary hover:bg-background-primary-hover disabled:opacity-60">
            {downloadingWord ? <CmrDownloadProgress /> : <><FileText size={15} /> Download Word</>}
          </button>
          {!viewOnly && <button type="button" onClick={upload} disabled={!ready || uploading}
            className="inline-flex min-h-10 items-center gap-2 rounded-2lg bg-button-primary px-4 text-body-medium text-text-white disabled:opacity-60">
            {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />} {report.isUploadedToDistrict ? "Upload again" : "Upload to District"}
          </button>}
        </div>
      </div>
      {success && (
        <p className="flex items-start gap-2 rounded-2lg bg-notification-success-background px-4 py-3 text-sm font-medium text-state-success-text ring-1 ring-separator-border">
          <CheckCircle2 size={16} className="mt-px shrink-0" /> {success}
        </p>
      )}
      {/* Club preview of an uploaded month: today's data; tags show what is not in the uploaded copy. */}
      {live && report.isUploadedToDistrict && (
        <p className={`rounded-2lg px-4 py-3 text-sm ring-1 ${changeCount > 0 ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-background-secondary-default text-text-secondary ring-separator-border"}`}>
          {changeCount > 0
            ? <>Showing today&apos;s data. Items marked <b>New</b> or <b>Updated</b> changed after the last upload ({uploadedLabel}). The District, the PDF and the Word keep the uploaded copy until you <b>Upload again</b>.</>
            : <>Showing today&apos;s data. Nothing has changed since the last upload ({uploadedLabel}).</>}
        </p>
      )}
      {/* The amber "Agenda, MOM … not shared to the District" note is removed from the preview (user 2026-11-13). */}

      {/* The report page (A4 width) on a grey desk - this exact element becomes the PDF. */}
      <div className="overflow-x-auto rounded-2lg bg-background-tertiary-default p-4 sm:p-8">
        <div className="mx-auto w-[794px] ring-1 ring-border-button-default">
          {design === "b" ? <CmrReportDesignB ref={paperRef} {...props} changes={changes} />
            : design === "c" ? <CmrReportDesignC ref={paperRef} {...props} />
            : design === "d" ? <CmrReportDesignD ref={paperRef} {...props} />
            : <CmrReportDesignA ref={paperRef} {...props} />}
        </div>
      </div>
    </div>
  );
}

// Opened to everyone who can open the club's CMR (user 2026-11-13); set NEW_CMR_FOR_ALL false to close again.
const NEW_CMR_FOR_ALL = true;
function SuperAdminOnly({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin } = useAuth();
  if (!NEW_CMR_FOR_ALL && !isSuperAdmin) return <p className="py-10 text-center text-sm text-text-tertiary">This new Club Monthly Report is not available yet.</p>;
  return <>{children}</>;
}

export default function ClubMonthlyReportV3PreviewPage() {
  // In a hidden frame (CMR list / District page PDF + Word): just the report, no page chrome - and it must NOT
  // change the viewer's selected club (a District Admin downloading a club's report stays on their district).
  const embed = useSearchParams().get("embed") === "1";
  useSyncClubIdFromUrl(!embed);
  if (embed) return <ProtectedRoute><SuperAdminOnly><PreviewInner /></SuperAdminOnly></ProtectedRoute>;
  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Club Monthly Report (New - Preview)"
        pageSubtitle="Preview and download - nothing is submitted"
        activeNavHref="/club-admin-dashboard/e-governance"
        hideYearSelector
      >
        <SuperAdminOnly><PreviewInner /></SuperAdminOnly>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
