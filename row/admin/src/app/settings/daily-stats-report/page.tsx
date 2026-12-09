"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { REPORTS_TABS } from "@/components/superadmin/superAdminNav";
import { useCallback, useEffect, useState } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AgCard, AgError, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { Busy } from "@/app/club-admin-dashboard/communication/commsUi";
import { cx } from "@/utils/cx";
import { RiDownload2Line, RiMailSendLine, RiRefreshLine } from "@remixicon/react";
import {
  getDailyStatsReportCounts,
  downloadDailyStatsReportExcel,
  sendDailyStatsReportNow,
  type DailyStatsBreakdown,
} from "@/services/api";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { appLocale, appTimeZone, todayLocal } from "@/lib/appFormat";
import { groupStats, type Metric, type StatGroup } from "./groupStats";

// isProject comes with the rows: Club Service is the clubs' meetings, so it stays outside the project total.
type AvenueRow = DailyStatsBreakdown["rows"][number] & { isProject?: boolean };
type Report = { subject: string; metrics: Metric[]; breakdowns: DailyStatsBreakdown[]; at: Date };

const num = (v: number) => Number(v).toLocaleString(appLocale());

export default function DailyStatsReportPage() {
  return (
    <ProtectedRoute requireSuperAdmin>
      <DailyStatsReport />
    </ProtectedRoute>
  );
}

/** The figures of the daily statistics email, with the email's own actions. */
function DailyStatsReport() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const dl = useDownloadProgress(); // progress inside the clicked button

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const r = await getDailyStatsReportCounts();
      setReport({ subject: r.subject || "", metrics: r.counts || [], breakdowns: r.breakdowns || [], at: new Date() });
    } catch (e: any) {
      setLoadError(e?.response?.data?.message || "Could not load the figures.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const downloadExcel = () =>
    dl.run("daily-stats-excel", async () => {
      setMsg(null);
      try {
        const blob = await downloadDailyStatsReportExcel();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ROW_Daily_Stats_${todayLocal()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (e: any) {
        setMsg({ kind: "err", text: e?.response?.data?.message || "Could not download the Excel file." });
      }
    });

  const sendNow = async () => {
    setConfirming(false);
    setSending(true);
    setMsg(null);
    try {
      const r = await sendDailyStatsReportNow();
      setMsg({ kind: "ok", text: r.message || "The report was sent." });
    } catch (e: any) {
      setMsg({ kind: "err", text: e?.response?.data?.message || "The report was not sent." });
    } finally {
      setSending(false);
    }
  };

  const stats = report && groupStats(report.metrics);

  const busyIcon = (Icon: typeof RiRefreshLine) => (on: boolean) => (on ? Busy : Icon);
  return (
    <div className="flex w-full flex-col gap-6">
      <AgHero tabs={<HeroTabs tabs={REPORTS_TABS} label="Reports" />} swapKey="daily-stats"
        chips={<><HeroChip>Super Admin</HeroChip><HeroChip>Daily at 6:00 AM ({appTimeZone()})</HeroChip>{report && <HeroChip>Updated {report.at.toLocaleString(appLocale(), { dateStyle: "medium", timeStyle: "short" })}</HeroChip>}</>}
        title="Daily Statistics Report"
        lead="The figures in the daily statistics email, sent every morning to the configured recipients."
        action={
          <div className="flex flex-wrap gap-2">
            <BButton variant="secondary" size="small" leadingIcon={busyIcon(RiRefreshLine)(loading)} onClick={load} disabled={loading}>Refresh</BButton>
            <BButton variant="secondary" size="small" leadingIcon={dl.is("daily-stats-excel") ? undefined : RiDownload2Line} onClick={downloadExcel} disabled={dl.busy}>
              {dl.is("daily-stats-excel") ? dl.bar("daily-stats-excel") : "Download Excel"}
            </BButton>
            <BButton size="small" leadingIcon={busyIcon(RiMailSendLine)(sending)} onClick={() => setConfirming(true)} disabled={sending}>Send email now</BButton>
          </div>
        }
      >
        {stats
          ? stats.headline.slice(0, 4).map((m) => <HeroTile key={m.label} label={m.label} value={num(m.count)} sub={m.note} />)
          : Array.from({ length: 4 }, (_, i) => <HeroTile key={i} label="Loading" value="–" />)}
      </AgHero>

      {msg && (
        <div role={msg.kind === "ok" ? "status" : "alert"} className={cx("rounded-2lg border px-4 py-3 text-body-regular", msg.kind === "ok" ? "border-separator-border bg-status-lime-background text-status-lime-text" : "border-separator-border bg-status-rose-background text-status-rose-text")}>
          {msg.text}
        </div>
      )}

      {/* Figures already on screen stay there while new ones load, or if they cannot be loaded. */}
      {loadError && <AgError message={loadError} />}

      {stats ? (
        <div className={cx("flex flex-col gap-6 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
          {stats.headline.length > 4 && (
            <AgCard>
              <AgSectionHead title="More headline figures" />
              <dl className="m-0 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
                {stats.headline.slice(4).map((m) => (
                  <div key={m.label} className="flex items-baseline justify-between gap-4 border-b border-separator-border py-2.5">
                    <dt className="text-body-regular text-text-secondary">{m.label}</dt>
                    <dd className="m-0 text-body-medium tabular-nums text-text-primary">{num(m.count)}</dd>
                  </div>
                ))}
              </dl>
            </AgCard>
          )}

          {/* The first panel is the long one: the short ones stack beside it. */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {stats.groups.map((g, i) => (
              <StatPanel key={g.title} group={g} className={i === 0 ? "lg:row-span-2 lg:self-stretch" : ""} />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {report.breakdowns.map((b) => (
              <AvenueTable key={b.title} breakdown={b} />
            ))}
          </div>
        </div>
      ) : (
        loading && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" aria-busy="true">
            <span className="sr-only" role="status">Loading</span>
            <AgCard><SkeletonText lines={8} /></AgCard>
            <AgCard><SkeletonText lines={8} /></AgCard>
          </div>
        )
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send the report now?</AlertDialogTitle>
            <AlertDialogDescription>
              The daily statistics email, with the Excel file, goes to the configured recipients straight away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={sendNow}>Send email</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatPanel({ group, className }: { group: StatGroup; className: string }) {
  return (
    <AgCard className={className}>
      <AgSectionHead title={group.title} />
      <dl className="m-0">
        {group.rows.map((m) => (
          <div key={m.label} className="flex items-baseline justify-between gap-4 border-t border-separator-border py-2.5 first:border-t-0">
            <dt className={cx("text-body-regular", m.total ? "text-text-primary" : "text-text-secondary")}>{m.label}</dt>
            <dd className={cx("m-0 shrink-0 tabular-nums text-text-primary", m.total ? "text-headline-semibold" : "text-body-medium")}>{num(m.count)}</dd>
          </div>
        ))}
      </dl>
    </AgCard>
  );
}

function AvenueTable({ breakdown }: { breakdown: DailyStatsBreakdown }) {
  const rows = breakdown.rows as AvenueRow[];
  const projects = rows.filter((r) => r.isProject !== false);
  const meetings = rows.filter((r) => r.isProject === false);
  const sum = (k: "oneTime" | "ongoing" | "total") => projects.reduce((s, r) => s + Number(r[k]), 0);
  const cells = (r: { oneTime: number; ongoing: number; total: number }, strong = false) => (
    <>
      <td className={cx(agTd, "text-end tabular-nums")}>{num(r.oneTime)}</td>
      <td className={cx(agTd, "text-end tabular-nums")}>{num(r.ongoing)}</td>
      <td className={cx(agTd, "text-end tabular-nums", strong ? "text-headline-semibold" : "text-body-medium")}>{num(r.total)}</td>
    </>
  );
  const share = projects.filter((r) => Number(r.total) > 0).map((r) => ({ id: r.avenue, name: r.avenue, value: Number(r.total), display: num(r.total) }));
  return (
    <AgCard>
      <AgSectionHead title={`${breakdown.title}: by avenue`} />
      {share.length > 0 && <div className="mb-5"><AgShareBar items={share} metric={breakdown.title.toLowerCase()} total={num(sum("total"))} /></div>}
      <AgTable label={`${breakdown.title} by avenue`}>
        <thead>
          <tr>
            <th scope="col" className={agTh}>Avenue</th>
            <th scope="col" className={cx(agTh, "text-end")}>One-time</th>
            <th scope="col" className={cx(agTh, "text-end")}>Ongoing</th>
            <th scope="col" className={cx(agTh, "text-end")}>Total</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((r) => (
            <tr key={r.avenue}><td className={agTd}>{r.avenue}</td>{cells(r)}</tr>
          ))}
          <tr className="bg-background-secondary-default">
            <td className={cx(agTd, "text-body-medium")}>Total projects</td>
            {cells({ oneTime: sum("oneTime"), ongoing: sum("ongoing"), total: sum("total") }, true)}
          </tr>
          {meetings.map((r) => (
            <tr key={r.avenue}><td className={cx(agTd, "text-text-secondary")}>{r.avenue} (meetings)</td>{cells(r)}</tr>
          ))}
        </tbody>
      </AgTable>
    </AgCard>
  );
}
