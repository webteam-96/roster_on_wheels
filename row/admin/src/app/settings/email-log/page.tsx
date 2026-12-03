"use client";

import { useState, useEffect, useCallback } from "react";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { getEmailLog, getEmailLogDetail, getEmailLogSummary, exportEmailLog, type EmailLogFilter, type EmailLogItem, type EmailLogDetail } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { appLocale } from "@/lib/appFormat";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgBento, AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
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
import { RiArrowLeftLine, RiDownload2Line, RiEyeLine, RiResetLeftLine, RiSearchLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

const toCal = (s: string): CalendarDate | null => { try { return s ? parseDate(s) : null; } catch { return null; } };

function formatDate(d: string | null) {
  if (!d) return "–";
  const dt = new Date(d);
  if (isNaN(dt.getTime()) || dt.getFullYear() < 2000) return "–";
  return dt.toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function statusBadge(status: string) {
  return <Chip variant="bold" color={status === "Sent" ? "lime" : status === "Failed" ? "rose" : "orange"}>{status}</Chip>;
}

export default function EmailLogPage() {
  const { isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [items, setItems] = useState<EmailLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 100;

  // Filters
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Summary tiles
  const [summary, setSummary] = useState<any>(null);

  // Detail dialog
  const [detail, setDetail] = useState<EmailLogDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const fetchLogs = useCallback(async (pg: number = 1) => {
    setLoading(true);
    try {
      const filter: EmailLogFilter = { page: pg, pageSize };
      if (recipient.trim()) filter.recipient = recipient.trim();
      if (subject.trim()) filter.subject = subject.trim();
      if (status && status !== "all") filter.status = status;
      if (fromDate) filter.from = fromDate;
      if (toDate) filter.to = toDate;
      const result = await getEmailLog(filter);
      setItems(result.items || []);
      setTotal(result.total || 0);
      setPage(pg);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load email log.");
    } finally {
      setLoading(false);
    }
  }, [recipient, subject, status, fromDate, toDate]);

  const fetchSummary = useCallback(async () => {
    try {
      const s = await getEmailLogSummary();
      setSummary(s);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { fetchLogs(1); fetchSummary(); }, []); // eslint-disable-line

  const openDetail = async (id: number) => {
    try {
      const d = await getEmailLogDetail(id);
      setDetail(d);
      setDetailOpen(true);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to load email body.");
    }
  };

  const resetFilters = () => {
    setRecipient(""); setSubject(""); setStatus("all"); setFromDate(""); setToDate("");
    setTimeout(() => fetchLogs(1), 0);
  };

  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    try {
      const filter: Omit<EmailLogFilter, "page" | "pageSize"> = {};
      if (recipient.trim()) filter.recipient = recipient.trim();
      if (subject.trim()) filter.subject = subject.trim();
      if (status && status !== "all") filter.status = status;
      if (fromDate) filter.from = fromDate;
      if (toDate) filter.to = toDate;
      const blob = await exportEmailLog(filter);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Email_Log_${fileTimestamp()}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to export email log.");
    } finally {
      setExporting(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute requireSuperAdmin>
        <div />
      </ProtectedRoute>
    );
  }

  const totalPages = Math.ceil(total / pageSize) || 1;
  const sent = summary?.totalSent ?? 0, failed = summary?.totalFailed ?? 0, all = summary?.totalAll ?? 0;
  const other = Math.max(0, all - sent - failed);
  const delivery = [
    { id: "s", name: "Sent", value: sent, display: fmtInt(sent) },
    { id: "f", name: "Failed", value: failed, display: fmtInt(failed) },
    { id: "p", name: "Pending", value: other, display: fmtInt(other) },
  ];

  return (
    <ProtectedRoute requireSuperAdmin>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <AgHero
          chips={<><HeroChip>All districts and clubs</HeroChip><HeroChip>{fmtInt(all)} emails on record</HeroChip></>}
          title="Email Log"
          lead="Every email sent via Brevo. Click a row to view the full HTML body."
          action={<ButtonLink href="/settings" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>Back to Settings</ButtonLink>}
        >
          <HeroTile label="Last 24 hours" value={fmtInt(summary?.last24h ?? 0)} sub="Emails sent" />
          <HeroTile label="Last 7 days" value={fmtInt(summary?.last7d ?? 0)} sub="Emails sent" />
          <HeroTile label="Last 30 days" value={fmtInt(summary?.last30d ?? 0)} sub="Emails sent" />
          <HeroTile label="Failed" value={fmtInt(failed)} sub={all > 0 ? `${((failed / all) * 100).toFixed(1)}% of all emails` : "None yet"} />
        </AgHero>

        <ErrorAlert open={!!errorMessage} title="Email Log" description={errorMessage ?? ""} onOk={() => setErrorMessage(null)} />

        <AgBento>
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="Delivery" hint="All emails, by result" />
            {all > 0
              ? <AgDonut items={delivery} metric="emails" total={fmtInt(all)} />
              : <p className="m-0 text-body-regular text-text-secondary">No emails on record yet.</p>}
          </AgCard>

          <AgCard className="lg:col-span-8">
            <AgSectionHead title="Find emails" hint="Filter by date, recipient, subject or result" />
            <form onSubmit={(e) => { e.preventDefault(); fetchLogs(1); }}>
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
                <div className="lg:col-span-6"><Input label="Recipient email (To, Cc)" placeholder="Contains" value={recipient} onChange={setRecipient} /></div>
                <div className="lg:col-span-6"><Input label="Subject" placeholder="Contains" value={subject} onChange={setSubject} /></div>
              </div>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" size="small" onClick={handleExport} disabled={exporting || total === 0} leadingIcon={RiDownload2Line} title="Export the current filtered rows to Excel">
                  {exporting ? "Exporting" : "Export to Excel"}
                </Button>
                <Button type="button" variant="secondary" size="small" onClick={resetFilters} leadingIcon={RiResetLeftLine}>Reset</Button>
                <Button type="submit" size="small" leadingIcon={RiSearchLine}>Search</Button>
              </div>
            </form>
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
                  <th scope="col" className={agTh}><span className="sr-only">View</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className="cursor-pointer hover:bg-background-primary-hover" onClick={() => openDetail(it.id)}>
                    <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{formatDate(it.sentAt)}</td>
                    <td className={agTd}>{statusBadge(it.status)}</td>
                    <td className={cx(agTd, "break-all")}>{it.recipientEmail}</td>
                    <td className={cx(agTd, "min-w-[260px]")}>{it.subject ?? "–"}</td>
                    <td className={cx(agTd, "whitespace-nowrap")}>{it.emailType ? <Chip variant="caption" color="neutral">{it.emailType}</Chip> : <span className="text-text-tertiary">–</span>}</td>
                    <td className={cx(agTd, "w-px text-end")}>
                      <Button size="small" variant="ghost" iconOnly leadingIcon={RiEyeLine} aria-label="View email" onClick={(e) => { e.stopPropagation(); openDetail(it.id); }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
          {total > pageSize && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="m-0 text-body-medium text-text-secondary">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {fmtInt(total)}
              </p>
              <Pagination page={page} totalPages={totalPages} onChange={fetchLogs} />
            </div>
          )}
        </AgCard>

        <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-headline-semibold">{detail?.subject ?? "Email"}</DialogTitle>
            </DialogHeader>
            {detail && (
              <div className="flex flex-col overflow-hidden">
                <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-2 border-b border-separator-border py-3 text-body-medium sm:grid-cols-2">
                  <div><dt className="inline text-text-secondary">To: </dt><dd className="inline m-0 break-all">{detail.recipientEmail}</dd></div>
                  {detail.ccEmails && <div><dt className="inline text-text-secondary">Cc: </dt><dd className="inline m-0 break-all">{detail.ccEmails}</dd></div>}
                  <div><dt className="inline text-text-secondary">Sent: </dt><dd className="inline m-0">{formatDate(detail.sentAt)}</dd></div>
                  <div><dt className="inline text-text-secondary">Status: </dt><dd className="inline m-0">{statusBadge(detail.status)}</dd></div>
                  {detail.brevoMessageId && <div className="sm:col-span-2"><dt className="inline text-text-secondary">Brevo ID: </dt><dd className="inline m-0 break-all">{detail.brevoMessageId}</dd></div>}
                  {detail.errorMessage && <div className="sm:col-span-2 text-status-rose-text"><dt className="inline text-text-secondary">Error: </dt><dd className="inline m-0">{detail.errorMessage}</dd></div>}
                </dl>
                <div className="mt-2 flex-1 overflow-auto rounded-lg border border-separator-border">
                  <iframe
                    sandbox=""
                    srcDoc={detail.bodyHtml ?? "<em>No body</em>"}
                    className="h-[60vh] w-full bg-background-primary-default"
                    title="Email body"
                  />
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
