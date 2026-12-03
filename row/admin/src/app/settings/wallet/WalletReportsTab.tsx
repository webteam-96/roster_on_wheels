"use client";

/**
 * SuperAdmin › Wallet › Reports.
 * --------------------------------------------------------------------------
 * Purchase-history reports (Club Website / Email credits): who bought what,
 * for how much, whether/when it settled, which account it settled to, and who to contact
 * (current-year President + Secretary for the club at the time of purchase).
 *
 * Requires at least one narrowing filter (date range or district) before loading — mirrors the
 * "Check balance" popup's rule elsewhere in this module, avoiding an accidental full-table dump.
 * Defaults to the last 90 days on first load.
 */

import { useCallback, useEffect, useState } from "react";
import DateField from "@/components/DateField";
import { RiDownload2Line, RiFileList3Line } from "@remixicon/react";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar, type AgShareItem } from "@/components/ag/AgCharts";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { SkeletonRows } from "@/components/row/AppKit";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import ErrorAlert from "@/components/ErrorAlert";
import { exportToCSV } from "@/utils/csvExport";
import {
  getDistricts,
  getWalletClubWebsiteReport,
  getWalletEmailReport,
  getWalletDistrictEmailReport,
  type WalletReportRow,
} from "@/services/api";

import { appLocale, currencySymbol, todayLocal } from "@/lib/appFormat";
type ReportKey = "club-website" | "email" | "district-email";

const REPORT_OPTIONS: { key: ReportKey; label: string }[] = [
  { key: "club-website", label: "Club Website Purchases" },
  { key: "email", label: "Email Credit Purchases (Club)" },
  { key: "district-email", label: "Email Credit Purchases (District)" },
];

const FETCHERS: Record<ReportKey, typeof getWalletClubWebsiteReport> = {
  "club-website": getWalletClubWebsiteReport,
  email: getWalletEmailReport,
  "district-email": getWalletDistrictEmailReport,
};

const inr = (n: number | null) => (n == null ? "–" : `${currencySymbol()}${Number(n).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "–");
const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");

function todayMinus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function WalletReportsTab() {
  const [reportKey, setReportKey] = useState<ReportKey>("club-website");
  const [dateFrom, setDateFrom] = useState(todayMinus(90));
  const [dateTo, setDateTo] = useState("");
  const [districts, setDistricts] = useState<{ id: number; districtNumber: string }[]>([]);
  const [districtId, setDistrictId] = useState<string>("");
  const [search, setSearch] = useState("");

  const [rows, setRows] = useState<WalletReportRow[]>([]);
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

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await FETCHERS[reportKey]({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        districtId: districtId ? Number(districtId) : undefined,
        search: search.trim() || undefined,
      });
      setRows(data || []);
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setErrorMessage(err?.response?.data?.message || "Failed to load the report.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [reportKey, dateFrom, dateTo, districtId, search]);

  useEffect(() => { load(); }, [reportKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const showCredits = reportKey !== "club-website";
  const isDistrict = reportKey.startsWith("district-");
  const entityLabel = isDistrict ? "District" : "Club";
  const reportLabel = REPORT_OPTIONS.find((r) => r.key === reportKey)?.label || "Report";

  const handleExport = () => {
    exportToCSV(rows.map((r, i) => ({ srNo: i + 1, ...r })), `${reportKey}-purchases-${todayLocal()}`, [
      { key: "srNo", label: "Sr No" },
      ...(isDistrict ? [] : [{ key: "districtNumber", label: "District No" }]),
      { key: "clubName", label: entityLabel },
      { key: "purchaseDate", label: "Purchase Date" },
      { key: "purchaseAmount", label: "Amount", numeric: true },
      ...(showCredits ? [{ key: "creditsPurchased", label: "Credits Purchased", numeric: true }] : []),
      { key: "settlementAmount", label: "Settlement Amount", numeric: true },
      { key: "settlementDate", label: "Settlement Date" },
      { key: "razorpayTransactionId", label: "Transaction ID" },
      { key: "presidentName", label: isDistrict ? "District Governor" : "President" },
      { key: "presidentMobile", label: isDistrict ? "District Governor Mobile" : "President Mobile" },
      { key: "presidentEmail", label: isDistrict ? "District Governor Email" : "President Email" },
      ...(isDistrict ? [] : [
        { key: "secretaryName", label: "Secretary" },
        { key: "secretaryMobile", label: "Secretary Mobile" },
        { key: "secretaryEmail", label: "Secretary Email" },
      ]),
      { key: "settlesInAccount", label: "Settles In" },
      { key: "startDate", label: "Start Date" },
      { key: "endDate", label: "End Date" },
    ], { title: reportLabel, subtitle: `${dateFrom || "…"} to ${dateTo || "today"}` });
  };

  const sum = (f: (r: WalletReportRow) => number | null | undefined) => rows.reduce((t, r) => t + (Number(f(r)) || 0), 0);
  const settled = rows.filter((r) => r.settlementDate);
  const pending = rows.filter((r) => !r.settlementDate);
  const settleShare: AgShareItem[] = [
    { id: "settled", name: `Settled (${settled.length})`, value: settled.reduce((t, r) => t + (Number(r.purchaseAmount) || 0), 0), display: inr(settled.reduce((t, r) => t + (Number(r.purchaseAmount) || 0), 0)) },
    { id: "pending", name: `Pending (${pending.length})`, value: pending.reduce((t, r) => t + (Number(r.purchaseAmount) || 0), 0), display: inr(pending.reduce((t, r) => t + (Number(r.purchaseAmount) || 0), 0)) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2lg border border-separator-border bg-background-secondary-default p-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <span className="text-caption-medium text-text-secondary">Report</span>
            <Select value={reportKey} onValueChange={(v) => setReportKey(v as ReportKey)}>
              <SelectTrigger aria-label="Report"><SelectValue /></SelectTrigger>
              <SelectContent>
                {REPORT_OPTIONS.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">From</span>
            <DateField value={dateFrom} onChange={setDateFrom} className="w-full" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">To</span>
            <DateField value={dateTo} onChange={setDateTo} className="w-full" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">District</span>
            <Select value={districtId || "all"} onValueChange={(v) => setDistrictId(v === "all" ? "" : v)}>
              <SelectTrigger aria-label="District"><SelectValue placeholder="All districts" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All districts</SelectItem>
                {districts.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.districtNumber}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">{entityLabel} name</span>
            <SearchField aria-label={`Search ${entityLabel.toLowerCase()}`} placeholder={`Search ${entityLabel.toLowerCase()}`} value={search} onChange={setSearch} onSubmit={() => load()} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator-border pt-3">
          <BButton variant="secondary" size="small" leadingIcon={RiDownload2Line} onClick={handleExport} disabled={rows.length === 0}>Download report</BButton>
          <BButton size="small" onClick={load} disabled={loading}>{loading ? "Loading" : "Load"}</BButton>
        </div>
      </div>

      <ErrorAlert
        open={!!errorMessage}
        title="Could not load report"
        description={errorMessage || ""}
        onOk={() => setErrorMessage(null)}
      />

      {loading ? (
        <SkeletonRows />
      ) : rows.length === 0 ? (
        <div className="rounded-2lg border border-separator-border">
          <SaEmpty icon={RiFileList3Line} title="No purchases in this range"
            text={`${reportLabel}: nothing was bought between ${dateFrom || "the start"} and ${dateTo || "today"} for these filters. Widen the dates or clear the district and name filters, then load again.`} />
        </div>
      ) : (
        <>
        <div className="grid gap-4 lg:grid-cols-3">
          <AgCard className="lg:col-span-2">
            <AgSectionHead title="Settlement" hint="Purchase amount settled to the bank vs still pending." />
            <AgShareBar items={settleShare} metric="purchased" total={inr(sum((r) => r.purchaseAmount))} />
          </AgCard>
          <AgCard>
            <AgSectionHead title="In this report" />
            <dl className="m-0 grid grid-cols-2 gap-4">
              <div><dt className="text-caption-medium text-text-secondary">Purchases</dt><dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{fmtInt(rows.length)}</dd></div>
              <div><dt className="text-caption-medium text-text-secondary">Settled</dt><dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{inr(sum((r) => r.settlementAmount))}</dd></div>
              {showCredits && <div><dt className="text-caption-medium text-text-secondary">Credits bought</dt><dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{fmtInt(sum((r) => r.creditsPurchased))}</dd></div>}
            </dl>
          </AgCard>
        </div>
        <AgTable label={reportLabel}>
            <thead>
              <tr>
                <th className={agTh}>Sr No</th>
                {!isDistrict && <th className={agTh}>District No</th>}
                <th className={agTh}>{entityLabel}</th>
                <th className={agTh}>Purchase Date</th>
                <th className={cx(agTh, "text-end")}>Amount</th>
                {showCredits && <th className={cx(agTh, "text-end")}>Credits</th>}
                <th className={cx(agTh, "text-end")}>Settlement Amt</th>
                <th className={agTh}>Settlement Date</th>
                <th className={agTh}>Transaction ID</th>
                <th className={agTh}>{isDistrict ? "District Governor" : "President"}</th>
                {!isDistrict && <th className={agTh}>Secretary</th>}
                <th className={agTh}>Settles In</th>
                <th className={agTh}>Start</th>
                <th className={agTh}>End</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{i + 1}</td>
                  {!isDistrict && <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.districtNumber || "–"}</td>}
                  <td className={cx(agTd, "font-medium text-text-primary whitespace-nowrap")}>{r.clubName}</td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.purchaseDate)}</td>
                  <td className={cx(agTd, "text-end tabular-nums text-text-primary whitespace-nowrap")}>{inr(r.purchaseAmount)}</td>
                  {showCredits && <td className={cx(agTd, "text-end tabular-nums text-text-secondary")}>{r.creditsPurchased ?? "–"}</td>}
                  <td className={cx(agTd, "text-end tabular-nums text-text-secondary whitespace-nowrap")}>{inr(r.settlementAmount)}</td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>
                    {r.settlementDate ? fmtDateTime(r.settlementDate) : <Chip variant="caption" color="orange">Pending</Chip>}
                  </td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap font-mono text-caption-regular")}>{r.razorpayTransactionId || "–"}</td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>
                    <div>{r.presidentName || "–"}</div>
                    {(r.presidentMobile || r.presidentEmail) && (
                      <div className="text-caption-regular text-text-tertiary">{[r.presidentMobile, r.presidentEmail].filter(Boolean).join(" · ")}</div>
                    )}
                  </td>
                  {!isDistrict && (
                    <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>
                      <div>{r.secretaryName || "–"}</div>
                      {(r.secretaryMobile || r.secretaryEmail) && (
                        <div className="text-caption-regular text-text-tertiary">{[r.secretaryMobile, r.secretaryEmail].filter(Boolean).join(" · ")}</div>
                      )}
                    </td>
                  )}
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.settlesInAccount}</td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.startDate)}</td>
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.endDate)}</td>
                </tr>
              ))}
            </tbody>
        </AgTable>
        </>
      )}
    </div>
  );
}
