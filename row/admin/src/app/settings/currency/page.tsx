"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { SYSTEM_TABS } from "@/components/superadmin/superAdminNav";
import { AG, AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Pagination as BPagination } from "@/components/base/pagination/pagination";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiGlobalLine } from "@remixicon/react";

/**
 * SuperAdmin › Settings › Currency.
 * --------------------------------------------------------------------------
 * Sets each district's default currency (one the instance offers), pre-selected on the
 * currency dropdown when a club in that district adds a project, and overridable
 * per-project either way. A district without one uses the instance's default currency.
 * Dashboards show a district's totals in this currency, converted at the day's rate;
 * stored amounts are never changed.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Loader2 } from "@/components/icons";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import { SkeletonRows } from "@/components/row/AppKit";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { getCurrencyRates, getDistricts, setDistrictCurrenciesFromCountry, updateDistrictDefaultCurrency, type CurrencyRateInfo } from "@/services/api";
import { currencyOptions } from "@/lib/currency";
import { DistrictListItem } from "@/types/district";

import { appFormat, defaultCurrency } from "@/lib/appFormat";
const PAGE_SIZE = 25;

export default function CurrencySettingsPage() {
  const { isSuperAdmin } = useAuth();
  const [rows, setRows] = useState<DistrictListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [rates, setRates] = useState<CurrencyRateInfo | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => { getCurrencyRates().then(setRates).catch(() => setRates(null)); }, []);

  const base = defaultCurrency();
  const options = useMemo(() => currencyOptions(), []);
  const currencyOf = (d: DistrictListItem) => (d.defaultCurrency || base).toUpperCase();
  // Still on the platform default although the country has its own currency.
  const toFix = rows.filter((d) => d.countryCurrency && currencyOf(d) === base && d.countryCurrency !== base);
  const onBase = rows.filter((d) => currencyOf(d) === base).length;
  const inUse = Object.entries(rows.reduce<Record<string, number>>((m, d) => { m[currencyOf(d)] = (m[currencyOf(d)] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);

  const applyFromCountry = async () => {
    setIsApplying(true);
    try {
      const { changed } = await setDistrictCurrenciesFromCountry();
      setSuccessMessage(`${changed} districts now use their country's currency.`);
      await load();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not set the currencies. Please try again.");
    } finally {
      setIsApplying(false);
      setIsConfirmOpen(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDistricts(1, 9999, search.trim() || undefined, 1);
      setRows((res.items || []).sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
    } catch {
      setErrorMessage("Could not load districts. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const handleChange = async (district: DistrictListItem, currency: string) => {
    setRows((prev) => prev.map((r) => (r.id === district.id ? { ...r, defaultCurrency: currency } : r)));
    setSavingId(district.id);
    try {
      await updateDistrictDefaultCurrency(district.id, currency);
      setSavedId(district.id);
      setTimeout(() => setSavedId((id) => (id === district.id ? null : id)), 1500);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save currency.");
      // Revert on failure
      setRows((prev) => prev.map((r) => (r.id === district.id ? { ...r, defaultCurrency: district.defaultCurrency } : r)));
    } finally {
      setSavingId(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="row-h2">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero tabs={<HeroTabs tabs={SYSTEM_TABS} label="System" />} swapKey="currency"
          chips={<><HeroChip>Super admin</HeroChip><HeroChip>Base currency {base}</HeroChip>{rates && <HeroChip dot={rates.isLive ? "#4ADE80" : AG.gold}>{rates.isLive ? "Live rates" : "Rates not reachable"}</HeroChip>}</>}
          title="Currency"
          lead="Each district's default currency for project-add forms. Totals are shown in it, converted at the day's rate."
          action={!search && toFix.length > 0 ? (
            <BButton leadingIcon={RiGlobalLine} onClick={() => setIsConfirmOpen(true)} disabled={isApplying}>Use country currency ({toFix.length})</BButton>
          ) : undefined}
        >
          <HeroTile label="Districts" value={loading ? "–" : fmtInt(rows.length)} sub={search ? "matching the search" : "active districts"} />
          <HeroTile label="Currencies in use" value={loading ? "–" : fmtInt(inUse.length)} sub={inUse.slice(0, 4).map(([c, n]) => `${c} ${n}`).join(", ") || "–"} />
          <HeroTile label="On a chosen currency" value={loading ? "–" : fmtInt(rows.length - onBase)} sub={`${fmtInt(onBase)} still on ${base}`} />
          <HeroTile label="Rates as of" value={rates ? appFormat().date(rates.asOf) : "–"} sub={`${toFix.length} could use their country's currency`} />
        </AgHero>

        <AgCard>
          <AgSectionHead title="District currencies" hint="A change saves straight away. Projects can still pick another currency." />
          <div className="mb-4 grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <SearchField aria-label="Search district number" placeholder="Search district number" value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
            </div>
          </div>
          {loading ? (
            <SkeletonRows rows={8} />
          ) : rows.length === 0 ? (
            <SaEmpty icon={RiGlobalLine} title="No districts found" text={search ? "No district number matches the search. Clear it to see every district." : "Districts appear here once they are added."} />
          ) : (
            <>
              <AgTable label="District currencies">
                <thead>
                  <tr>
                    <th scope="col" className={agTh}>District</th>
                    <th scope="col" className={agTh}>Zone</th>
                    <th scope="col" className={agTh}>Country</th>
                    <th scope="col" className={cx(agTh, "w-72")}>Default currency</th>
                    <th scope="col" className={cx(agTh, "text-end!")}>1 {base} is</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((d) => (
                    <tr key={d.id}>
                      <td className={cx(agTd, "whitespace-nowrap")}>District {d.districtNumber}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{d.zoneName || "–"}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{d.country || "–"}</td>
                      <td className={agTd}>
                        {/* Save state sits beside the picker (owner 8 Dec: an empty last column read as cut off). */}
                        <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                        <Select
                          aria-label={`Currency of district ${d.districtNumber}`}
                          selectedKey={currencyOf(d)}
                          onSelectionChange={(k) => { if (k != null && String(k) !== currencyOf(d)) handleChange(d, String(k)); }}
                          isDisabled={savingId === d.id}
                        >
                          {[
                            /* A stored currency the list does not offer is still shown as what it is. */
                            ...(!options.some((c) => c.code === currencyOf(d)) ? [<SelectItem key={currencyOf(d)} id={currencyOf(d)}>{currencyOf(d)}</SelectItem>] : []),
                            ...options.map((c) => <SelectItem key={c.code} id={c.code} textValue={c.label}>{c.label}</SelectItem>),
                          ]}
                        </Select>
                        </div>
                        <span className="inline-flex w-4 shrink-0" aria-live="polite">
                          {savingId === d.id && <Loader2 className="h-4 w-4 animate-spin text-text-tertiary" aria-label="Saving" />}
                          {savedId === d.id && <Check className="h-4 w-4 text-status-lime-text" aria-label="Saved" />}
                        </span>
                        </div>
                        {d.countryCurrency && d.countryCurrency !== currencyOf(d) && (
                          <p className="m-0 mt-1 text-caption-regular text-text-secondary">{d.country} uses {d.countryCurrency}</p>
                        )}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums text-text-secondary")}>
                        {rates?.rates[currencyOf(d)] ? `${(1 / rates.rates[currencyOf(d)]).toLocaleString(appFormat().locale, { maximumSignificantDigits: 6 })} ${currencyOf(d)}` : "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              {rows.length > PAGE_SIZE && (
                <div className="mt-4"><BPagination page={page} totalPages={Math.ceil(rows.length / PAGE_SIZE)} onChange={setPage} /></div>
              )}
            </>
          )}
        </AgCard>

        <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Set {toFix.length} districts to their country&apos;s currency?</AlertDialogTitle>
              <AlertDialogDescription>
                Only districts still on {base} change; a currency someone chose stays. Stored amounts stay as they are.
                Totals of these districts are then shown in their own currency, converted at the day&apos;s rate.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isApplying}>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={isApplying} onClick={(e) => { e.preventDefault(); applyFromCountry(); }}>
                {isApplying ? "Saving…" : "Set currencies"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <SuccessAlert open={!!successMessage} title="Saved" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
