"use client";

import { toast } from "@/hooks/use-toast";
import { useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { getLoginLogs } from "@/services/api";
import { LoginAuditLog } from "@/types/auth";
import ProtectedRoute from "@/components/ProtectedRoute";
import { appLocale } from "@/lib/appFormat";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Pagination } from "@/components/base/pagination/pagination";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiArrowLeftLine, RiFileSearchLine, RiResetLeftLine, RiSearchLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

const toCal = (s: string): CalendarDate | null => { try { return s ? parseDate(s) : null; } catch { return null; } };

export default function LoginLogsPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();

  const [logs, setLogs] = useState<LoginAuditLog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const pageSize = 20;

  const fetchLogs = useCallback(async (overridePage?: number) => {
    setLoading(true);
    try {
      const targetPage = overridePage ?? page;
      const data = await getLoginLogs(search, statusFilter, fromDate, toDate, targetPage, pageSize);
      setLogs(data.items);
      setTotalCount(data.totalCount);
      setHasSearched(true);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, fromDate, toDate, page]);

  const handleSearch = () => {
    if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
      toast({ variant: "destructive", title: "From date cannot be after To date." });
      return;
    }
    setPage(1);
    fetchLogs(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    fetchLogs(newPage);
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setLogs([]);
    setTotalCount(0);
    setHasSearched(false);
    setPage(1);
  };

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} onClick={() => router.back()} aria-label="Back" title="Back" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-1-medium text-text-primary">Login Audit Logs</h1>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Every sign-in attempt, successful or failed.</p>
            </div>
          </div>
        </header>

        <AgCard>
          <AgSectionHead title="Find login attempts" hint="Apply at least one filter and click Search. Records are not loaded automatically." />
          <form onSubmit={(e) => { e.preventDefault(); handleSearch(); }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
              <div className="sm:col-span-2 lg:col-span-5">
                <Input label="Name, mobile or email" placeholder="Search by name, mobile or email" value={search} onChange={setSearch} />
              </div>
              <div className="flex flex-col gap-1 lg:col-span-2">
                <Label>From date</Label>
                <DatePicker aria-label="From date" value={toCal(fromDate)} onChange={(v) => setFromDate(v ? v.toString() : "")} />
              </div>
              <div className="flex flex-col gap-1 lg:col-span-2">
                <Label>To date</Label>
                <DatePicker aria-label="To date" value={toCal(toDate)} onChange={(v) => setToDate(v ? v.toString() : "")} />
              </div>
              <div className="lg:col-span-3">
                <Select label="Status" selectedKey={statusFilter || "all"} onSelectionChange={(k) => setStatusFilter(k == null || k === "all" ? "" : String(k))}>
                  <SelectItem id="all">All statuses</SelectItem>
                  <SelectItem id="success">Success</SelectItem>
                  <SelectItem id="failed">Failed</SelectItem>
                </Select>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" size="small" leadingIcon={RiResetLeftLine} onClick={resetFilters}>Reset</Button>
              <Button type="submit" size="small" leadingIcon={RiSearchLine}>Search</Button>
            </div>
          </form>
        </AgCard>

        <AgCard>
          <AgSectionHead title="Login attempts" hint={loading ? "Loading" : hasSearched ? `${fmtInt(totalCount)} match the filters` : "Run a search to load records"} />
          {loading ? (
            <SkeletonText lines={8} />
          ) : !hasSearched ? (
            <div className="flex flex-col items-center py-12 text-center">
              <RiFileSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
              <p className="m-0 max-w-md text-body-regular text-text-secondary">
                Apply filters above (name, mobile or email, date range, or status) and click Search to load login records.
              </p>
            </div>
          ) : logs.length === 0 ? (
            <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No login logs found for the applied filters.</p>
          ) : (
            <>
              <AgTable label="Login attempts">
                <thead>
                  <tr>
                    <th scope="col" className={agTh}>Status</th>
                    <th scope="col" className={agTh}>Name</th>
                    <th scope="col" className={agTh}>Email or mobile</th>
                    <th scope="col" className={agTh}>Login time</th>
                    <th scope="col" className={agTh}>IP address</th>
                    <th scope="col" className={agTh}>Reason</th>
                    <th scope="col" className={agTh}>Browser</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className={agTd}>
                        {log.loginStatus === "success"
                          ? <Chip variant="caption" color="lime">Success</Chip>
                          : <Chip variant="caption" color="rose">Failed</Chip>}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap")}>{log.memberName || "–"}</td>
                      <td className={agTd}>{log.emailOrMobile || "–"}</td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>
                        {new Date(log.loginTime).toLocaleString(appLocale(), {
                          day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
                        })}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap font-mono text-text-secondary")}>{log.ipAddress || "–"}</td>
                      <td className={cx(agTd, log.failureReason ? "text-status-rose-text" : "text-text-tertiary")}>{log.failureReason || "–"}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>
                        {log.userAgent ? <span title={log.userAgent}>{extractBrowser(log.userAgent)}</span> : "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              {totalPages > 1 && (
                <div className="mt-4"><Pagination page={page} totalPages={totalPages} onChange={handlePageChange} /></div>
              )}
            </>
          )}
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}

function extractBrowser(ua: string): string {
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome")) return "Safari";
  if (ua.includes("Opera") || ua.includes("OPR")) return "Opera";
  return "Other";
}
