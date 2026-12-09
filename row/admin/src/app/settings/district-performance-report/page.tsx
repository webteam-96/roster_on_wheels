"use client";

import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Pagination as BPagination } from "@/components/base/pagination/pagination";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { Busy } from "@/app/club-admin-dashboard/communication/commsUi";
import { cx } from "@/utils/cx";
import { RiDownload2Line, RiEyeLine, RiMailSendLine, RiPrinterLine } from "@remixicon/react";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/app/settings/_ag/agUiCompat";

import { useEffect, useState } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AlertTriangle } from "@/components/icons";
import SearchableCombo from "@/components/SearchableCombo";
import { Label } from "@/app/settings/_ag/agUiCompat";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { fileTimestamp } from "@/lib/dateUtils";
import { useDownloadProgress } from "@/lib/downloadProgress";
import {
  getDistrictPerformanceReportSettings,
  getDistrictPerformanceReportDistricts,
  getDistrictPerformanceReportView,
  downloadDistrictPerformanceReportExcel,
  sendDistrictPerformanceReportTest,
  type PerformanceReportHighlight,
  type PerformanceReportSection,
  type DistrictPerformanceReportView,
  type PerformanceReportDistrictOption,
  type PerformanceReportSettings,
} from "@/services/api";

import { appLocale } from "@/lib/appFormat";
const PCT_HEADER = "Percentage Achieved";

// Text columns align left, numbers right: the first column, plus the club name in "#"-ranked tables.
const isTextCol = (headers: string[] | null | undefined, i: number) =>
  i === 0 || (i === 1 && !!headers && headers[0] === "#");

// Same progress colours as the email: under 30% red, under 60% amber, otherwise green.
const ragColor = (pct: number) => (pct < 30 ? "var(--go-danger-600)" : pct < 60 ? "var(--go-warning-600)" : "var(--go-success-600)");

// RAG Analysis band rows ("RED (10 – 25)") in their own colour.
const bandColor = (text: string) =>
  text.startsWith("RED") ? "var(--go-danger-600)" : text.startsWith("AMBER") || text.startsWith("YELLOW") ? "var(--go-warning-600)"
    : text.startsWith("GREEN") ? "var(--go-success-600)" : text.startsWith("ORANGE") ? "#C2410C"
    : text.startsWith("BLUE") ? "#1D4ED8" : text.startsWith("PURPLE") ? "#6D28D9" : null;

// % columns show the figure only (no bar), coloured red / amber / green.
const isPctCol = (header: string | undefined) => !!header && (header === PCT_HEADER || header.endsWith("%"));

// Print = the email body itself (the API returns it with the view), so a printed copy is identical to
// what the DG receives. The window is opened on the click (never after an await, or the
// pop-up blocker stops it), shows "Preparing…", and prints itself once the report is in.
function openPrintWindow(): Window | null {
  const w = window.open("", "_blank");
  if (!w) return null;
  w.document.write("<p style='font-family:Arial,sans-serif;color:#2A3F5C;padding:24px'>Preparing the report…</p>");
  return w;
}

function writePrintDoc(w: Window, html: string, title: string) {
  const head = `<head><meta charset="utf-8"><title>${title}</title><style>
      @page { margin: 10mm; }
      html, body { background: #fcfdfe !important; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    </style><script>window.onload=function(){setTimeout(function(){window.focus();window.print();},350);}</script></head>`;
  w.document.open();
  w.document.write(html.includes("<html>") ? html.replace("<html>", `<html>${head}`) : `<html>${head}<body>${html}</body></html>`);
  w.document.close();
}

// Highlights ("At a glance") + parts/sections of the District report.
// tilesPerRow: 4 on the District report (two rows of four).
function ReportBody({ highlights, sections, scopeNote, rccSyncNote, tilesPerRow = 3 }: { highlights: PerformanceReportHighlight[]; sections: PerformanceReportSection[]; scopeNote?: string | null; rccSyncNote?: string | null; tilesPerRow?: 3 | 4 }) {
  return (
    <>
            {highlights?.length > 0 && (
              <div className="space-y-3">
                {/* Tiles are grouped: one unnamed group on the DG report. */}
                {Array.from(new Set(highlights.map((h) => h.group ?? ""))).map((group) => (
                  <div key={group}>
                    <div className="text-sm font-semibold text-text-primary mb-2">{group || "At a glance"}</div>
                    <div className={`grid gap-3 grid-cols-2 ${tilesPerRow === 4 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
                      {highlights.filter((h) => (h.group ?? "") === group).map((h, hi) => (
                        <div key={hi} className={`row-rise rounded-xl border border-(--row-line) bg-card p-4 ${h.newRow ? "md:col-start-1" : ""}`}>
                          <div className="text-[14px] font-semibold text-text-secondary">{h.label}</div>
                          <div className="text-2xl font-bold tabular-nums" style={{ color: h.percent != null ? ragColor(h.percent) : "var(--go-navy-900)" }}>{h.value}</div>
                          {h.sub && <div className="text-xs text-text-secondary">{h.sub}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* RCC sync message for the DG (user 2026-11-24): a sentence with the last sync date, not a tile. */}
            {rccSyncNote && <p className="rounded-md border border-amber-200 bg-status-orange-background px-3 py-2 text-sm text-text-primary"><b>RCC Sync:</b> {rccSyncNote}</p>}
            {/* Plain scope line under the tiles — no box, no colour. */}
            {scopeNote && <p className="text-xs text-text-primary -mt-1">{scopeNote}</p>}

            {Array.from(new Set(sections.map((s) => s.part))).map((part, pi) => {
              const partSections = sections.filter((s) => s.part === part);
              return (
            <div key={part || pi} className="space-y-3">
              {part && (
                <div className="mt-2 rounded-xl bg-azure px-6 py-4">
                  <div className="text-[14px] text-[#cfe2f6]">Part {pi + 1}</div>
                  <div className="text-lg font-bold text-white">{part}</div>
                  {partSections[0]?.partSubtitle && <div className="text-xs text-slate-300">{partSections[0].partSubtitle}</div>}
                </div>
              )}
            <div className="grid gap-4 md:grid-cols-2">
              {partSections.map((s, si) => {
                const wide = !!s.tableRows && s.tableRows.length > 0 && (s.tableHeaders?.length ?? 0) > 3;
                return (
                  <div key={si} className={`overflow-hidden rounded-xl border border-(--row-line) bg-card ${wide ? "md:col-span-2" : ""}`}>
                    <h3 className="row-h2 px-4 pb-2 pt-4">{s.title}</h3>
                    {s.intro && <div className="px-4 py-2 text-xs italic text-text-primary border-b border-separator-border">{s.intro}</div>}
                    {s.items.length > 0 && (
                      <Table className="w-full table-fixed text-sm">
                        <TableBody className="divide-y divide-slate-100">
                          {s.items.map((it, i) => {
                            // A leading space in the label marks a sub-row (e.g. "   Banners") — indent it.
                            const sub = it.label.startsWith(" ");
                            return (
                              <TableRow key={i} className={i % 2 ? "bg-slate-50/50" : ""}>
                                <TableCell className={`py-2 pr-2 w-3/5 ${sub ? "pl-8 text-text-secondary" : "pl-4 text-text-primary"}`}>{it.label.trim()}</TableCell>
                                <TableCell className="px-4 py-2 text-right font-semibold text-text-primary tabular-nums wrap-anywhere">
                                  {it.url ? (
                                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-900">{it.value}</a>
                                  ) : it.value}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    )}
                    {s.tableHeaders && s.tableRows && s.tableRows.length > 0 && (
                      <div className="overflow-x-auto">
                        <Table className="w-full min-w-[640px] md:min-w-full text-sm">
                          <TableHeader className="bg-background-secondary-default">
                            <TableRow>
                              {s.tableHeaders.map((h, hi) => (
                                <TableHead key={hi} className={`px-3 py-2 font-medium ${isTextCol(s.tableHeaders, hi) ? "text-left" : "text-right"}`}>{h}</TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody className="divide-y divide-slate-100">
                            {s.tableRows.map((row, ri) => (
                              <TableRow key={ri} className={ri % 2 ? "bg-slate-50/50" : ""}>
                                {row.map((cell, ci) => (
                                  <TableCell key={ci} className={`px-3 py-1.5 ${isTextCol(s.tableHeaders, ci) ? "text-left text-text-primary" : "text-right tabular-nums text-text-primary"} whitespace-pre-line`}>
                                    {isPctCol(s.tableHeaders?.[ci]) && !Number.isNaN(parseFloat(cell))
                                      ? <span className="font-semibold" style={{ color: ragColor(parseFloat(cell)) }}>{cell}</span>
                                      : ci === 0 && bandColor(cell)
                                        ? <span className="font-semibold" style={{ color: bandColor(cell)! }}>{cell}</span>
                                        : cell}
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {s.note && <div className="px-4 py-2 text-xs italic text-text-primary border-t border-separator-border">{s.note}</div>}
                  </div>
                );
              })}
            </div>
            </div>
              );
            })}
    </>
  );
}

// SuperAdmin page for the District Performance Report (DG progress report). Pick a district, view the
// counts exactly as the email shows them, download the Excel, or send a TEST email to the configured
// test recipients. The report only goes to District Governors once the schedule is switched to Live.
export default function DistrictPerformanceReportPage() {
  const [settings, setSettings] = useState<PerformanceReportSettings | null>(null);
  const [districts, setDistricts] = useState<PerformanceReportDistrictOption[]>([]);
  const [districtId, setDistrictId] = useState<number>(0);
  const [report, setReport] = useState<DistrictPerformanceReportView | null>(null);
  const [viewing, setViewing] = useState(false);
  // Report downloads: progress inside the clicked button, one at a time on this page.
  const dl = useDownloadProgress();
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [runDate, setRunDate] = useState<string | null>(null); // null = every run
  const [printing, setPrinting] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // ── Sent list (user 2026-09-29) ───────────────────────────────────────────────────────────────
  // The run log of the per-district DG mails. A live run writes one row per district, so
  // it is paged and summarised per run date.
  const SEND_PAGE_SIZE = 20;
  const [sendPage, setSendPage] = useState(1);

  const allRuns = settings?.recentRuns ?? [];
  const runDay = (d: string) =>
    new Date(d).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" });
  const sendRows = runDate ? allRuns.filter((r) => runDay(r.createdDate) === runDate) : allRuns;
  const sendPageCount = Math.max(1, Math.ceil(sendRows.length / SEND_PAGE_SIZE));
  const sendStart = (sendPage - 1) * SEND_PAGE_SIZE;
  const sendPageRows = sendRows.slice(sendStart, sendStart + SEND_PAGE_SIZE);
  const sendRuns = (() => {
    const by = new Map<string, { date: string; sent: number; skipped: number; failed: number }>();
    for (const r of allRuns) {
      const d = runDay(r.createdDate);
      const g = by.get(d) ?? { date: d, sent: 0, skipped: 0, failed: 0 };
      if (r.status === "Sent") g.sent++;
      else if (r.status === "Failed") g.failed++;
      else g.skipped++;
      by.set(d, g);
    }
    return Array.from(by.values()).slice(0, 6);
  })();

  const loadSettings = async () => {
    try { setSettings(await getDistrictPerformanceReportSettings()); } catch { /* screen still usable */ }
  };

  useEffect(() => {
    (async () => {
      try {
        const [s, d] = await Promise.all([getDistrictPerformanceReportSettings(), getDistrictPerformanceReportDistricts()]);
        setSettings(s);
        setDistricts(d);
        const preferred = d.find((x) => s.testDistricts.includes(x.districtNumber)) ?? d[0];
        if (preferred) setDistrictId(preferred.districtId);
      } catch (e: any) {
        setMsg({ kind: "err", text: e?.response?.data?.message || "Failed to load districts." });
      }
    })();
  }, []);

  const selected = districts.find((d) => d.districtId === districtId);

  const view = async () => {
    if (!districtId) return;
    setViewing(true); setMsg(null);
    try {
      setReport(await getDistrictPerformanceReportView(districtId));
    } catch (e: any) {
      setMsg({ kind: "err", text: e?.response?.data?.message || "Failed to build the report." });
    } finally { setViewing(false); }
  };

  const download = () => dl.run("district-excel", async () => {
    if (!districtId) return;
    setMsg(null);
    try {
      const blob = await downloadDistrictPerformanceReportExcel(districtId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `District_${selected?.districtNumber ?? districtId}_Performance_Report_${fileTimestamp()}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setMsg({ kind: "err", text: "Failed to download the Excel." });
    }
  });

  const sendTest = async () => {
    if (!districtId || !settings) return;
    setConfirming(false);
    setSending(true); setMsg(null);
    try {
      const r = await sendDistrictPerformanceReportTest(districtId);
      setMsg({ kind: "ok", text: r.message || "Test email sent." });
      loadSettings();
    } catch (e: any) {
      setMsg({ kind: "err", text: e?.response?.data?.message || "Failed to send the test email." });
      loadSettings();
    } finally { setSending(false); }
  };

  // Prints one district's report in the email's own format (builds it first if it is not on screen).
  const printReport = async () => {
    if (!districtId) return;
    const w = openPrintWindow();
    if (!w) { setMsg({ kind: "err", text: "Allow pop-ups for this site to print the report." }); return; }
    setPrinting(true); setMsg(null);
    try {
      const r = report?.html ? report : await getDistrictPerformanceReportView(districtId);
      if (!report?.html) setReport(r);
      if (!r.html) throw new Error("The report could not be prepared for printing.");
      writePrintDoc(w, r.html, `District ${r.districtNumber} Performance Report`);
    } catch (e: any) {
      w.close();
      setMsg({ kind: "err", text: e?.response?.data?.message || e?.message || "Failed to build the report." });
    } finally { setPrinting(false); }
  };

  const list = (v?: string[]) => (v ?? []).map((x) => x.trim()).filter(Boolean).join(", ");
  const testTo = list(settings?.testRecipients);
  const liveCc = list(settings?.liveCc);
  const live = settings?.mode === "Live";
  const scheduleText = !settings
    ? ""
    : !settings.scheduleEnabled
      ? "Nothing is emailed on a schedule. Use the buttons below to check a report."
      : live
        ? `On day ${settings.liveDays.join(" and ")} of each month at ${settings.hour}:00 in the district's own time zone, each District Governor gets their district's report.`
        : `Every morning at ${settings.hour}:00 in the district's time zone, District ${settings.testDistricts.join(", ")}'s report goes to the test recipients.`;
  const lastRun = sendRuns[0];

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={DISTRICTS_TABS} label="Districts" />}
          swapKey="performance-report"
          chips={<><HeroChip>Super Admin</HeroChip>{settings && <HeroChip>Schedule: {!settings.scheduleEnabled ? "Off" : live ? "Live" : "Test"}</HeroChip>}</>}
          title="Performance Report"
          lead="Each district's progress report for its District Governor: this Rotary year, 1 July to today."
        >
          <HeroTile label="Sent in the last run" value={lastRun ? lastRun.sent : "–"} sub={lastRun?.date ?? "No run yet"} />
          <HeroTile label="Not sent" value={lastRun ? lastRun.skipped + lastRun.failed : "–"} sub={lastRun ? `${lastRun.skipped} skipped, ${lastRun.failed} failed` : undefined} />
          <HeroTile label="Runs logged" value={sendRuns.length} sub={`${allRuns.length} sends in total`} />
        </AgHero>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <AgCard className="lg:col-span-2">
            <AgSectionHead title="One district" hint="Exactly as its District Governor receives it." />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                <Label>District</Label>
                <SearchableCombo
                  value={districtId ? String(districtId) : ""}
                  onChange={(v) => { setDistrictId(Number(v) || 0); setReport(null); setMsg(null); }}
                  options={districts.map((d) => ({
                    value: String(d.districtId),
                    label: `${d.districtNumber}${d.zoneName ? `: ${d.zoneName}` : ""}`,
                  }))}
                  placeholder="Choose a district"
                  searchPlaceholder="District number or zone"
                  emptyText="No district matches."
                />
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <BButton variant="secondary" size="small" leadingIcon={printing ? Busy : RiPrinterLine} onClick={printReport} disabled={printing || !districtId}>{printing ? "Preparing" : "Print"}</BButton>
              <BButton variant="secondary" size="small" leadingIcon={sending ? Busy : RiMailSendLine} onClick={() => setConfirming(true)} disabled={sending || !districtId || !testTo}>{sending ? "Sending" : "Send test email"}</BButton>
              <BButton variant="secondary" size="small" leadingIcon={dl.is("district-excel") ? undefined : RiDownload2Line} onClick={download} disabled={dl.busy || !districtId}>
                {dl.is("district-excel") ? dl.bar("district-excel") : "Download Excel"}
              </BButton>
              <BButton size="small" leadingIcon={viewing ? Busy : RiEyeLine} onClick={view} disabled={viewing || !districtId}>View report</BButton>
            </div>
          </AgCard>

          <AgCard>
            <AgSectionHead title="Schedule" action={settings ? <Chip variant="caption" color={!settings.scheduleEnabled ? "neutral" : live ? "lime" : "orange"}>{!settings.scheduleEnabled ? "Off" : live ? "Live" : "Test"}</Chip> : undefined} />
            {!settings ? (
              !msg && <SkeletonText lines={4} />
            ) : (
              <>
                <p className="m-0 text-body-regular text-text-primary">{scheduleText}</p>
                <dl className="m-0 mt-4 flex flex-col gap-3">
                  <div>
                    <dt className="text-caption-1-regular text-text-secondary">Copy to</dt>
                    <dd className="m-0 wrap-break-word text-body-regular text-text-primary">{liveCc || "Nobody"}</dd>
                  </div>
                  <div>
                    <dt className="text-caption-1-regular text-text-secondary">Test emails go to</dt>
                    <dd className="m-0 wrap-break-word text-body-regular text-text-primary">{testTo || "Nobody. Set test recipients on the server first."}</dd>
                  </div>
                </dl>
              </>
            )}
          </AgCard>
        </div>

        {msg && (
          <div role={msg.kind === "ok" ? "status" : "alert"} className={cx("rounded-2lg border border-separator-border px-4 py-3 text-body-regular", msg.kind === "ok" ? "bg-status-lime-background text-status-lime-text" : "bg-status-rose-background text-status-rose-text")}>
            {msg.text}
          </div>
        )}

        {report && (
          <div className="space-y-4">
            <AgCard padded={false} className="p-5">
              <div className="text-base font-semibold text-text-primary">District {report.districtNumber}</div>
              <div className="text-xs text-text-secondary">{report.zoneName} · Rotary Year {report.yearLabel} · {report.periodLabel}</div>
              {report.governorEmail ? (
                <div className="text-sm text-text-primary mt-2">
                  District Governor: <span className="font-medium">{report.governorName}</span> · {report.governorEmail}
                  {report.governorMobile ? ` · ${report.governorMobile}` : ""}
                </div>
              ) : (
                <div className="mt-2 inline-flex items-center gap-1.5 text-sm text-status-orange-text">
                  <AlertTriangle className="h-4 w-4" />
                  No District Governor email on record. This district would be skipped when the report goes live.
                </div>
              )}
            </AgCard>

            <ReportBody highlights={report.highlights} sections={report.sections} scopeNote={report.scopeNote} rccSyncNote={report.rccSyncNote} tilesPerRow={4} />
            <p className="text-xs text-text-secondary">
              The Excel adds the full listings: District, All Clubs (every module count per club), Synced Clubs, Non-Synced Clubs,
              Goals – District, Goals – Clubs (one sheet per category), Projects Ranking, Club Monthly Report Grid and Club Websites.
            </p>
          </div>
        )}

        {settings && allRuns.length > 0 && (
          <AgCard>
            <AgSectionHead title="Sends to District Governors" hint={`${sendRows.length} sends${runDate ? ` on ${runDate}` : ""}`} />
            {/* One button per run, so "did the 1st go out?" is answered without reading the rows. */}
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by run">
              {[null, ...sendRuns].map((g) => {
                const on = (g?.date ?? null) === runDate;
                return (
                  <BButton key={g?.date ?? "all"} size="small" variant={on ? "primary" : "secondary"} aria-pressed={on} onClick={() => { setRunDate(g?.date ?? null); setSendPage(1); }}>
                    {g ? `${g.date}: ${g.sent} sent, ${g.skipped} skipped${g.failed > 0 ? `, ${g.failed} failed` : ""}` : "All runs"}
                  </BButton>
                );
              })}
            </div>
            <AgTable label="Sends to District Governors">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>District</th>
                  <th scope="col" className={agTh}>Result</th>
                  <th scope="col" className={agTh}>Sent to</th>
                  <th scope="col" className={agTh}>When</th>
                </tr>
              </thead>
              <tbody>
                {sendPageRows.map((r) => (
                  <tr key={r.id}>
                    <td className={cx(agTd, "tabular-nums")}>{r.districtNumber ?? "–"}</td>
                    <td className={agTd}>
                      <Chip variant="caption" color={r.status === "Sent" ? "lime" : r.status === "Failed" ? "rose" : "orange"}>{r.status}</Chip>
                      {r.status !== "Sent" && r.message && <span className="ms-2 text-caption-1-regular text-text-secondary">{r.message}</span>}
                    </td>
                    <td className={cx(agTd, "text-text-secondary")}>
                      {r.toEmail ?? "–"}
                      {r.ccEmails ? `, copy to ${r.ccEmails}` : ""}
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>
                      {new Date(r.createdDate).toLocaleString(appLocale(), { dateStyle: "medium", timeStyle: "short" })}
                      {r.runType === "ScheduledLive" ? "" : r.runType === "ScheduledTest" ? " (test run)" : ` (${r.runType})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
            {sendPageCount > 1 && (
              <div className="mt-4"><BPagination page={sendPage} totalPages={sendPageCount} onChange={setSendPage} /></div>
            )}
          </AgCard>
        )}

        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Send a test email?</AlertDialogTitle>
              <AlertDialogDescription>
                District {selected?.districtNumber ?? ""}&apos;s report goes to {testTo}. The District Governor does not get it.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={sendTest}>Send test email</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ProtectedRoute>
  );
}
