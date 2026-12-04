"use client";

import { useState, useEffect, useCallback } from "react";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { getAuditLog, type AuditLogFilter } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import { exportToCSV } from "@/utils/csvExport";
import ProtectedRoute from "@/components/ProtectedRoute";
import { appLocale } from "@/lib/appFormat";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Pagination } from "@/components/base/pagination/pagination";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiArrowLeftLine, RiDownload2Line, RiResetLeftLine, RiSearchLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

const actionColors: Record<string, ChipColor> = {
  Create: "lime", Update: "blue", Delete: "rose", Upload: "cyan", Reorder: "yellow",
  Approve: "lime", Reject: "rose", Assign: "cyan", Remove: "orange",
};
const ACTIONS = ["Create", "Update", "Delete", "Upload", "Reorder", "Approve", "Reject", "Assign", "Remove"];
const toCal = (s: string): CalendarDate | null => { try { return s ? parseDate(s) : null; } catch { return null; } };

// Local YYYY-MM-DD (device timezone) — the log view defaults to today's entries.
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDate(d: string | null) {
  if (!d) return "–";
  const dt = new Date(d);
  if (isNaN(dt.getTime()) || dt.getFullYear() < 2000) return "–";
  return dt.toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function AuditLogPage() {
  const { isSuperAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [items, setItems] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  // Dynamic entity types from API
  const [entityTypes, setEntityTypes] = useState<string[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<string>("all");
  const [entityType, setEntityType] = useState<string>("all");
  // Default to today's logs — change the date range via the filters to see more.
  const [fromDate, setFromDate] = useState(todayStr());
  const [toDate, setToDate] = useState(todayStr());

  type Overrides = { search?: string; action?: string; entityType?: string; fromDate?: string; toDate?: string };
  const buildFilter = (pg: number, size: number, ov?: Overrides): AuditLogFilter => {
    const s = ov?.search ?? search, a = ov?.action ?? action, et = ov?.entityType ?? entityType;
    const fd = ov?.fromDate ?? fromDate, td = ov?.toDate ?? toDate;
    const filter: AuditLogFilter = { page: pg, pageSize: size };
    if (s.trim()) filter.search = s.trim();
    if (a && a !== "all") filter.action = a;
    if (et && et !== "all") filter.entityType = et;
    if (fd) filter.fromDate = fd;
    if (td) filter.toDate = td;
    return filter;
  };

  const fetchLogs = useCallback(async (pg: number = 1, ov?: Overrides) => {
    setLoading(true);
    try {
      const result = await getAuditLog(buildFilter(pg, pageSize, ov));
      setItems(result.items || []);
      setTotalCount(result.totalCount || 0);
      setPage(pg);
      if (result.entityTypes) setEntityTypes(result.entityTypes);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [search, action, entityType, fromDate, toDate]);

  useEffect(() => { fetchLogs(1); }, []); // eslint-disable-line

  const resetFilters = () => {
    // Reset returns to the default view = today's logs (not an all-time dump).
    const t = todayStr();
    setSearch(""); setAction("all"); setEntityType("all"); setFromDate(t); setToDate(t);
    fetchLogs(1, { search: "", action: "all", entityType: "all", fromDate: t, toDate: t });
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <AgCard className="flex flex-col items-center py-14 text-center">
          <h2 className="m-0 text-headline-semibold text-text-primary">Access denied</h2>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Only SuperAdmin can view audit logs.</p>
        </AgCard>
      </ProtectedRoute>
    );
  }

  // Every row that matches the filters, not just the page on screen (capped so one click cannot pull the whole table).
  const EXPORT_CAP = 20000;
  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: any[] = [];
      for (let pg = 1; rows.length < EXPORT_CAP; pg++) {
        const r = await getAuditLog(buildFilter(pg, 1000));
        rows.push(...(r.items || []));
        if ((r.items || []).length < 1000 || rows.length >= (r.totalCount || 0)) break;
      }
      writeCsv(rows.slice(0, EXPORT_CAP));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to export audit logs.");
    } finally {
      setExporting(false);
    }
  };
  const writeCsv = (rows: any[]) => exportToCSV(rows, "audit_log", [
    { key: "districtNumber", label: "District" }, { key: "clubName", label: "Club" },
    { key: "entityType", label: "Module" }, { key: "memberName", label: "User" },
    { key: "roleName", label: "Role" }, { key: "action", label: "Action" },
    { key: "createdDate", label: "Date & Time" }, { key: "entityName", label: "Name / Title" },
    { key: "details", label: "API Path" }, { key: "ipAddress", label: "IP Address" },
  ]);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <ButtonLink href="/settings" variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back to settings" title="Back to settings" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-1-medium text-text-primary">Audit Log</h1>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Every create, update and delete across the system.</p>
            </div>
          </div>
        </header>

        <AgCard>
          <AgSectionHead title="Filters" hint="Shows today by default. Change the dates to see more." />
          <form onSubmit={(e) => { e.preventDefault(); fetchLogs(1); }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
              <div className="sm:col-span-2 lg:col-span-4">
                <Input label="Search" placeholder="User, entity or IP" value={search} onChange={setSearch} />
              </div>
              <div className="lg:col-span-2">
                <Select label="Action" selectedKey={action} onSelectionChange={(k) => { if (k != null) setAction(String(k)); }}>
                  {[<SelectItem key="all" id="all">All</SelectItem>, ...ACTIONS.map((a) => <SelectItem key={a} id={a}>{a}</SelectItem>)]}
                </Select>
              </div>
              <div className="lg:col-span-2">
                <Select label="Module" selectedKey={entityType} onSelectionChange={(k) => { if (k != null) setEntityType(String(k)); }}>
                  {[<SelectItem key="all" id="all">All</SelectItem>, ...entityTypes.map((et) => <SelectItem key={et} id={et}>{et}</SelectItem>)]}
                </Select>
              </div>
              <div className="flex flex-col gap-1 lg:col-span-2">
                <Label>From date</Label>
                <DatePicker aria-label="From date" value={toCal(fromDate)} onChange={(v) => setFromDate(v ? v.toString() : "")} />
              </div>
              <div className="flex flex-col gap-1 lg:col-span-2">
                <Label>To date</Label>
                <DatePicker aria-label="To date" value={toCal(toDate)} onChange={(v) => setToDate(v ? v.toString() : "")} />
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" size="small" leadingIcon={RiDownload2Line} onClick={exportCsv} disabled={items.length === 0 || exporting}>{exporting ? "Exporting..." : "Export CSV"}</Button>
              <Button type="button" variant="secondary" size="small" leadingIcon={RiResetLeftLine} onClick={resetFilters} disabled={loading}>Reset</Button>
              <Button type="submit" size="small" leadingIcon={RiSearchLine} disabled={loading} aria-label="Apply filters">Apply</Button>
            </div>
          </form>
        </AgCard>

        <AgCard>
          <AgSectionHead title="Audit entries" hint={loading ? "Loading" : `${fmtInt(totalCount)} match the filters`} />
          {loading ? (
            <SkeletonText lines={8} />
          ) : items.length === 0 ? (
            <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No audit entries match your filters.</p>
          ) : (
            <>
              <AgTable label="Audit entries">
                <thead>
                  <tr>
                    <th scope="col" className={agTh}>Date and time</th>
                    <th scope="col" className={agTh}>User</th>
                    <th scope="col" className={agTh}>Action</th>
                    <th scope="col" className={agTh}>Module</th>
                    <th scope="col" className={agTh}>Name or title</th>
                    <th scope="col" className={agTh}>District</th>
                    <th scope="col" className={agTh}>Club</th>
                    <th scope="col" className={agTh}>API path</th>
                    <th scope="col" className={agTh}>IP address</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((log: any) => (
                    <tr key={log.id}>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{formatDate(log.createdDate)}</td>
                      <td className={agTd}>
                        <div className="whitespace-nowrap">{log.memberName || "–"}</div>
                        {log.roleName && <div className="text-caption-1-medium text-text-secondary">{log.roleName}</div>}
                      </td>
                      <td className={agTd}><Chip variant="caption" color={actionColors[log.action] ?? "neutral"}>{log.action}</Chip></td>
                      <td className={cx(agTd, "whitespace-nowrap")}>{log.entityType}</td>
                      <td className={cx(agTd, "max-w-[220px] truncate")} title={log.entityName}>{log.entityName || (log.entityId ? `#${log.entityId}` : "–")}</td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{log.districtNumber || "–"}</td>
                      <td className={cx(agTd, "max-w-[180px] truncate")} title={log.clubName || ""}>{log.clubName || "–"}</td>
                      <td className={cx(agTd, "max-w-[260px] truncate font-mono text-caption-1-medium text-text-secondary")} title={log.details || ""}>{log.details || "–"}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{log.ipAddress || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              {totalPages > 1 && <div className="mt-4"><Pagination page={page} totalPages={totalPages} onChange={(p) => fetchLogs(p)} /></div>}
            </>
          )}
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
