"use client";

/**
 * Settings › Wallet — combined email credit list.
 * Offline = given by Super Admin (Offline button); Online = bought by the club/district itself.
 * Both show here, one row per entry, so a club that got 500 from Super Admin and also bought
 * 1000 online shows both rows.
 */

import { agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { cx } from "@/utils/cx";
import { RiCoinsLine } from "@remixicon/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import DateField from "@/components/DateField";
import { Download, Loader2, Search } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Badge } from "@/app/settings/_ag/agUiCompat";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import ErrorAlert from "@/components/ErrorAlert";
import RotaryLoader from "@/components/RotaryLoader";
import { exportToCSV } from "@/utils/csvExport";
import {
  getDistricts,
  getDistrictClubs,
  getWalletCreditEntries,
  type WalletCreditEntryRow,
} from "@/services/api";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import Pagination from "@/components/Pagination";
const PAGE_SIZE = 50;
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const inr = (n: number | null) => (n == null ? "–" : `${currencySymbol()}${Number(n).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "–");
const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");

function creditsText(r: WalletCreditEntryRow): string {
  if (r.credits == null) return "Not recorded";
  if (r.entryType === "Edited") return `${r.credits > 0 ? "+" : ""}${r.credits} (${r.countBefore} → ${r.countAfter})`;
  return String(r.credits);
}

const statusClass: Record<string, string> = {
  Active: "bg-status-lime-background text-status-lime-text border-emerald-200",
  Expired: "bg-background-secondary-default text-text-secondary border-separator-border",
  Deleted: "bg-status-rose-background text-status-rose-text border-red-200",
};

export default function AllCreditsList({ refreshKey = 0 }: { refreshKey?: number }) {
  const [districts, setDistricts] = useState<{ id: number; districtNumber: string }[]>([]);
  const [clubs, setClubs] = useState<{ id: number; clubName: string }[]>([]);
  const [districtId, setDistrictId] = useState("");
  const [clubId, setClubId] = useState("");
  const [source, setSource] = useState("");
  const [creditType, setCreditType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");

  const [rows, setRows] = useState<WalletCreditEntryRow[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await getDistricts(1, 9999, undefined, 1);
        setDistricts(((res as any).items || []).sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
      } catch { /* non-critical: district filter just stays empty */ }
    })();
  }, []);

  useEffect(() => {
    setClubId("");
    setClubs([]);
    if (!districtId) return;
    (async () => {
      try {
        const res = await getDistrictClubs(Number(districtId));
        setClubs(res.map((c: any) => ({ id: c.id, clubName: c.clubName })));
      } catch { /* non-critical */ }
    })();
  }, [districtId]);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await getWalletCreditEntries({
        districtId: districtId ? Number(districtId) : undefined,
        clubId: districtId && clubId !== "" ? Number(clubId) : undefined,
        source: source || undefined,
        creditType: creditType || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search.trim() || undefined,
      });
      setRows(data || []);
      setPage(1);
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setErrorMessage(err?.response?.data?.message || "Failed to load credits.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [districtId, clubId, source, creditType, dateFrom, dateTo, search]);

  // Dropdown filters apply at once; dates and search apply on "Load".
  useEffect(() => { load(); }, [districtId, clubId, source, creditType, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => {
    const sum = (src: string, type: string) =>
      rows.filter((r) => r.source === src && r.creditType === type).reduce((a, r) => a + (r.credits ?? 0), 0);
    return {
      offlineEmail: sum("Offline", "Email"),
      onlineEmail: sum("Online", "Email"),
      onlineAmount: rows.filter((r) => r.source === "Online").reduce((a, r) => a + (r.amount ?? 0), 0),
    };
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExport = () => {
    exportToCSV(rows.map((r, i) => ({
      srNo: i + 1,
      entryDate: fmtDateTime(r.entryDate),
      source: r.source,
      entryType: r.entryType,
      districtNumber: r.districtNumber || "",
      clubName: r.clubName || "",
      creditType: r.creditType,
      credits: creditsText(r),
      amount: r.amount ?? "",
      transactionId: r.transactionId || "",
      paymentDate: r.paymentDate ? fmtDate(r.paymentDate) : "",
      expiryDate: r.expiryDate ? fmtDate(r.expiryDate) : "",
      packStatus: r.packStatus || "",
      byName: r.byName || "",
      note: r.note || "",
    })), "wallet-credits", [
      { key: "srNo", label: "Sr No" },
      { key: "entryDate", label: "Date" },
      { key: "source", label: "Source" },
      { key: "entryType", label: "Entry" },
      { key: "districtNumber", label: "District No" },
      { key: "clubName", label: "Club" },
      { key: "creditType", label: "Type" },
      { key: "credits", label: "Credits", numeric: true },
      { key: "amount", label: "Amount Paid", numeric: true },
      { key: "transactionId", label: "Transaction ID" },
      { key: "paymentDate", label: "Payment Date" },
      { key: "expiryDate", label: "Expiry" },
      { key: "packStatus", label: "Status" },
      { key: "byName", label: "By" },
      { key: "note", label: "Note" },
    ], { title: "Email Credits | Offline + Online" });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <Label>Source</Label>
          <Select value={source || "all"} onValueChange={(v) => setSource(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Offline + Online</SelectItem>
              <SelectItem value="Offline">Offline</SelectItem>
              <SelectItem value="Online">Online</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Type</Label>
          <Select value={creditType || "all"} onValueChange={(v) => setCreditType(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="Email">Email</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>District</Label>
          <Select value={districtId || "all"} onValueChange={(v) => setDistrictId(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="All districts" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All districts</SelectItem>
              {districts.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.districtNumber}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Club</Label>
          <Select value={clubId === "" ? "all" : clubId} onValueChange={(v) => setClubId(v === "all" ? "" : v)} disabled={!districtId}>
            <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">District + all clubs</SelectItem>
              <SelectItem value="0">District level only</SelectItem>
              {clubs.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.clubName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>From</Label>
          <DateField value={dateFrom} onChange={setDateFrom} className="w-full" />
        </div>
        <div>
          <Label>To</Label>
          <DateField value={dateTo} onChange={setDateTo} className="w-full" />
        </div>
        <div className="col-span-2">
          <Label>Search</Label>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-secondary" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(); }}
              placeholder="Club, district or txn id…" className="pl-7" />
          </div>
        </div>
        <div className="col-span-2 flex justify-end gap-2 sm:col-span-1 lg:col-span-4">
        <Button onClick={load} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
          Load
        </Button>
        <Button variant="outline" onClick={handleExport} disabled={rows.length === 0}>
          <Download className="h-4 w-4 mr-1.5" /> Download
        </Button>
        </div>
      </div>

      {!loading && rows.length > 0 && (
        <div className="grid gap-4 rounded-2lg border border-separator-border p-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <AgShareBar
              metric="Email credits"
              total={(totals.offlineEmail + totals.onlineEmail).toLocaleString(appLocale())}
              items={[
                { id: "offline", name: "Offline (given)", value: totals.offlineEmail, display: totals.offlineEmail.toLocaleString(appLocale()) },
                { id: "online", name: "Online (bought)", value: totals.onlineEmail, display: totals.onlineEmail.toLocaleString(appLocale()) },
              ]}
            />
          </div>
          <div className="flex flex-col justify-center gap-1 border-t border-separator-border pt-4 md:border-s md:border-t-0 md:ps-4 md:pt-0">
            <span className="text-caption-regular text-text-tertiary">Paid online</span>
            <span className="text-display-4-medium tabular-nums text-text-primary">{inr(totals.onlineAmount)}</span>
            <span className="text-body-regular text-text-secondary">{rows.length} entries</span>
          </div>
        </div>
      )}

      <ErrorAlert
        open={!!errorMessage}
        title="Could not load credits"
        description={errorMessage || ""}
        onOk={() => setErrorMessage(null)}
      />

      {loading ? (
        <RotaryLoader />
      ) : rows.length === 0 ? (
        <SaEmpty icon={RiCoinsLine} title="No credit entries" text="Nothing matches these filters. Widen the dates or pick All districts, then Load." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2lg border border-separator-border">
            <table className="w-full min-w-[640px] md:min-w-full border-collapse text-body-medium">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Sr No</th>
                  <th scope="col" className={agTh}>Date</th>
                  <th scope="col" className={agTh}>Source</th>
                  <th scope="col" className={agTh}>District</th>
                  <th scope="col" className={agTh}>Club</th>
                  <th scope="col" className={agTh}>Type</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Credits</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Amount Paid</th>
                  <th scope="col" className={agTh}>Transaction ID</th>
                  <th scope="col" className={agTh}>Expiry</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={agTh}>By</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r, i) => (
                  <tr key={`${r.source}-${(page - 1) * PAGE_SIZE + i}`} className="align-top">
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDateTime(r.entryDate)}</td>
                    <td className={cx(agTd, "whitespace-nowrap")}>
                      <Badge variant="outline" className={r.source === "Offline" ? "bg-status-orange-background" : "bg-blue-50"}>
                        {r.source}
                      </Badge>
                      {r.entryType !== "Added" && r.entryType !== "Purchased" && (
                        <div className="text-[11px] text-text-tertiary mt-0.5">{r.entryType}</div>
                      )}
                    </td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.districtNumber || "–"}</td>
                    <td className={cx(agTd, "min-w-48  font-medium text-text-primary")}>
                      {r.clubName || "–"}
                      {r.note && <div className="text-[11px] font-normal text-status-orange-text max-w-xs">{r.note}</div>}
                    </td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.creditType}</td>
                    <td className={cx(agTd, "text-end whitespace-nowrap tabular-nums", r.credits == null ? "text-text-tertiary italic" : "text-text-primary")}>{creditsText(r)}</td>
                    <td className={cx(agTd, "text-end tabular-nums text-text-primary whitespace-nowrap")}>{inr(r.amount)}</td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap font-mono text-xs")}>
                      {r.transactionId || "–"}
                      {r.proofDocumentPath && (
                        <div>
                          <a href={`${API_BASE}${r.proofDocumentPath}`} target="_blank" rel="noopener noreferrer" className="font-sans text-primary underline">Proof</a>
                        </div>
                      )}
                    </td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.expiryDate)}</td>
                    <td className={cx(agTd, "whitespace-nowrap")}>
                      {r.packStatus ? <Badge variant="outline" className={statusClass[r.packStatus] || ""}>{r.packStatus}</Badge> : "–"}
                    </td>
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.byName || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} totalCount={rows.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}
