"use client";

// Email log panel in the AG design, scoped by `base` ("district/{id}" | "club/{id}"): filters, paging, delivery summary
// and Excel export. Club admin has its own fork (club-admin-dashboard/email-log/ClubEmailLog.tsx).

import { useCallback, useEffect, useState } from "react";
import { parseDate, type CalendarDate } from "@internationalized/date";
import {
  getScopedEmailLog, getScopedEmailLogSummary, exportScopedEmailLog,
  type EmailLogFilter, type EmailLogItem,
} from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { appLocale } from "@/lib/appFormat";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgBento, AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Pagination } from "@/components/base/pagination/pagination";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiArrowLeftLine, RiDownload2Line, RiResetLeftLine, RiSearchLine } from "@remixicon/react";
import ErrorAlert from "@/components/ErrorAlert";
import { cx } from "@/utils/cx";

function fmtDate(d: string | null) {
  if (!d) return "–";
  const dt = new Date(d);
  if (isNaN(dt.getTime()) || dt.getFullYear() < 2000) return "–";
  return dt.toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
const toCal = (s: string): CalendarDate | null => { try { return s ? parseDate(s) : null; } catch { return null; } };

export default function EmailLogPanel({ base, backHref }: { base: string; backHref?: string }) {
  const scope = base.startsWith("district") ? "district" : "club";
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [items, setItems] = useState<EmailLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 100;

  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [summary, setSummary] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  const buildFilter = useCallback((): EmailLogFilter => {
    const f: EmailLogFilter = {};
    if (recipient.trim()) f.recipient = recipient.trim();
    if (subject.trim()) f.subject = subject.trim();
    if (status !== "all") f.status = status;
    if (fromDate) f.from = fromDate;
    if (toDate) f.to = toDate;
    return f;
  }, [recipient, subject, status, fromDate, toDate]);

  const fetchLogs = useCallback(async (pg = 1) => {
    setLoading(true);
    try {
      const result = await getScopedEmailLog(base, { ...buildFilter(), page: pg, pageSize });
      setItems(result.items || []);
      setTotal(result.total || 0);
      setPage(pg);
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setErrorMessage(err?.response?.data?.message || "Failed to load email log.");
    } finally {
      setLoading(false);
    }
  }, [base, buildFilter]);

  useEffect(() => {
    getScopedEmailLogSummary(base).then(setSummary).catch(() => {});
    fetchLogs(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const resetFilters = () => {
    setRecipient(""); setSubject(""); setStatus("all"); setFromDate(""); setToDate("");
    setTimeout(() => fetchLogs(1), 0);
  };
  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await exportScopedEmailLog(base, buildFilter());
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `Email_Log_${fileTimestamp()}.xlsx`;
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      setErrorMessage(err?.response?.data?.message || "Failed to export email log.");
    } finally { setExporting(false); }
  };

  const totalPages = Math.ceil(total / pageSize) || 1;
  const sent = summary?.totalSent ?? 0, failed = summary?.totalFailed ?? 0, all = summary?.totalAll ?? 0;
  const other = Math.max(0, all - sent - failed);
  const delivery = [
    { id: "s", name: "Sent", value: sent, display: fmtInt(sent) },
    { id: "f", name: "Failed", value: failed, display: fmtInt(failed) },
    { id: "p", name: "Pending", value: other, display: fmtInt(other) },
  ];

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>{scope === "district" ? "District email" : "Club email"}</HeroChip>
          <HeroChip>{fmtInt(all)} emails on record</HeroChip>
        </>}
        title="Email log"
        lead="Every email sent to your members: announcements, events, newsletters, credentials and mass email."
        action={backHref && <ButtonLink href={backHref} variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>Back to reports</ButtonLink>}
      >
        <HeroTile label="Last 24 hours" value={fmtInt(summary?.last24h ?? 0)} sub="Emails sent" />
        <HeroTile label="Last 7 days" value={fmtInt(summary?.last7d ?? 0)} sub="Emails sent" />
        <HeroTile label="Last 30 days" value={fmtInt(summary?.last30d ?? 0)} sub="Emails sent" />
        <HeroTile label="Failed" value={fmtInt(failed)} sub={all > 0 ? `${((failed / all) * 100).toFixed(1)}% of all emails` : "None yet"} />
      </AgHero>

      <ErrorAlert open={!!errorMessage} title="Email Log" description={errorMessage ?? ""} onOk={() => setErrorMessage(null)} />

      <AgBento>
        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Delivery" hint={`All emails for this ${scope}, by result`} />
          {all > 0
            ? <AgDonut items={delivery} metric="emails" total={fmtInt(all)} />
            : <p className="m-0 text-body-regular text-text-secondary">No emails yet. They appear here once the {scope} sends its first announcement, event or mass email.</p>}
        </AgCard>

        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Find emails" hint="Filter by date, recipient, subject or result" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
            <div className="flex flex-col gap-1 lg:col-span-3">
              <Label>From</Label>
              <DatePicker aria-label="From date" value={toCal(fromDate)} onChange={(v) => setFromDate(v ? v.toString() : "")} />
            </div>
            <div className="flex flex-col gap-1 lg:col-span-3">
              <Label>To</Label>
              <DatePicker aria-label="To date" value={toCal(toDate)} onChange={(v) => setToDate(v ? v.toString() : "")} />
            </div>
            <div className="lg:col-span-6">
              <Select label="Status" selectedKey={status} onSelectionChange={(k) => { if (k != null) setStatus(String(k)); }}>
                <SelectItem id="all">All</SelectItem>
                <SelectItem id="Sent">Sent</SelectItem>
                <SelectItem id="Failed">Failed</SelectItem>
                <SelectItem id="Pending">Pending</SelectItem>
              </Select>
            </div>
            <div className="lg:col-span-6"><Input label="Recipient email" placeholder="Contains" value={recipient} onChange={setRecipient} /></div>
            <div className="lg:col-span-6"><Input label="Subject" placeholder="Contains" value={subject} onChange={setSubject} /></div>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="small" onClick={handleExport} disabled={exporting || total === 0} leadingIcon={RiDownload2Line}>
              {exporting ? "Exporting" : "Export to Excel"}
            </Button>
            <Button variant="secondary" size="small" onClick={resetFilters} leadingIcon={RiResetLeftLine}>Reset</Button>
            <Button size="small" onClick={() => fetchLogs(1)} leadingIcon={RiSearchLine}>Search</Button>
          </div>
        </AgCard>
      </AgBento>

      <AgCard>
        <AgSectionHead title="Emails" hint={loading ? "Loading" : `${fmtInt(total)} match the filters`} />
        {loading ? (
          <SkeletonText lines={8} />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <p className="m-0 text-headline-semibold text-text-primary">No emails match</p>
            <p className="m-0 max-w-md text-body-regular text-text-secondary">Widen the date range or reset the filters to see the full history.</p>
          </div>
        ) : (
          <AgTable label="Email log">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Sent at</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Recipient</th>
                <th scope="col" className={agTh}>Subject</th>
                <th scope="col" className={agTh}>Type</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id}>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{fmtDate(it.sentAt)}</td>
                  <td className={agTd}>
                    <Chip variant="bold" color={it.status === "Sent" ? "lime" : it.status === "Failed" ? "rose" : "orange"} title={it.errorMessage || undefined}>{it.status}</Chip>
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap")}>{it.recipientEmail}</td>
                  <td className={cx(agTd, "min-w-[280px]")}>{it.subject ?? "–"}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{it.emailType ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
        {total > pageSize && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-body-medium text-text-secondary">
              Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, total)} of {fmtInt(total)}
            </p>
            <Pagination page={page} totalPages={totalPages} onChange={fetchLogs} />
          </div>
        )}
      </AgCard>
    </AgPage>
  );
}
