"use client";

/**
 * SuperAdmin › Club Websites › Pricing & Reminders (per Rotary year).
 * --------------------------------------------------------------------------
 * Set a per-club price (Amount + Tax %) and payment gateway (Razorpay Normal or
 * Razorpay Route), per Rotary year, for one club or a whole district (batch). Then
 * bulk-send buy/renew reminders (email) carrying an encrypted pay link to
 * each club's current-year President + Secretary.
 *
 * Rule: the Route gateway needs an active linked account (enforced here
 * and on the server). The reminder link's amount is always re-resolved server-side.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import DateField from "@/components/DateField";
import { RiCheckLine, RiFileCopyLine, RiGlobalLine, RiPencilLine, RiRefreshLine, RiSendPlaneLine, RiStackLine, RiWallet3Line } from "@remixicon/react";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar, type AgShareItem } from "@/components/ag/AgCharts";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { Loader2, Wallet, Download } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import {
  getDistricts,
  getClubWebsitePricingYears,
  getClubWebsitePricing,
  upsertClubWebsitePricing,
  batchClubWebsitePricing,
  sendClubWebsiteReminders,
  getRazorpayRouteAccounts,
  getClubWebsiteRouteAccount,
  setClubWebsiteRouteAccount,
  getWalletClubBalances,
  getWebsiteDefaultPricing,
  sendWebsiteDefaultPricingOtp,
  saveWebsiteDefaultPricing,
  type ClubWebsitePricingRow,
  type RazorpayRouteAccount,
  type WalletCommonLinks,
  type WalletClubBalanceRow,
  type WebsiteDefaultPricing,
} from "@/services/api";

import { appLocale, currencySymbol, todayLocal, defaultCurrency } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
const inr = (n: number) => `${currencySymbol()}${Number(n || 0).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "–");

type EditState = {
  open: boolean;
  mode: "single" | "batch";
  clubId?: number;
  clubName?: string;
  orderType?: string;      // "New" | "Renewal" — which amount applies to THIS club (single mode)
  baseAmount: string;      // New / purchase price
  renewalAmount: string;   // Renewal price
  gstPercent: string;
  gatewayType: "normal" | "route";
};

// A price is never guessed: 0 or nothing means "not set" and shows an empty box (it used to pre-fill RIZones rupee
// amounts, which were then saved and charged as that many dollars).
const priceText = (amount: number | null | undefined) => (amount && amount > 0 ? String(amount) : "");

const emptyEdit: EditState = {
  open: false, mode: "single", baseAmount: "", renewalAmount: "", gstPercent: "0",
  gatewayType: "normal",
};

export default function PricingRemindersTab() {
  const [years, setYears] = useState<{ id: number; label: string; isCurrent: number }[]>([]);
  const [yearId, setYearId] = useState<string>("");
  const [districts, setDistricts] = useState<any[]>([]);
  const [districtId, setDistrictId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [expiringInDays, setExpiringInDays] = useState<string>("");   // filter: website expires within N days
  const [expiryFrom, setExpiryFrom] = useState<string>("");           // filter: explicit expiry date range (independent of the above)
  const [expiryTo, setExpiryTo] = useState<string>("");
  const [routeAccounts, setRouteAccounts] = useState<RazorpayRouteAccount[]>([]);
  const [routeAccountId, setRouteAccountId] = useState<string>("");   // the ONE global club-website Route account
  const [routeAll, setRouteAll] = useState(false);                     // route EVERY club-website payment through it
  const [savingRoute, setSavingRoute] = useState(false);

  const [rows, setRows] = useState<ClubWebsitePricingRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const [edit, setEdit] = useState<EditState>(emptyEdit);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);       // which copy button just fired
  const [commonLinks, setCommonLinks] = useState<WalletCommonLinks | null>(null);

  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balanceRows, setBalanceRows] = useState<WalletClubBalanceRow[]>([]);
  const [balanceLoading, setBalanceLoading] = useState(false);

  // System-wide DEFAULT pricing (New/Renewal/GST) — the fallback for clubs with no override. OTP-gated edit.
  const [defPricing, setDefPricing] = useState<WebsiteDefaultPricing | null>(null);
  const [defOpen, setDefOpen] = useState(false);
  const [defNew, setDefNew] = useState("");
  const [defRenewal, setDefRenewal] = useState("");
  const [defGst, setDefGst] = useState("0");
  const [defOtp, setDefOtp] = useState("");
  const [defOtpSent, setDefOtpSent] = useState(false);
  const [defOtpInfo, setDefOtpInfo] = useState("");
  const [defSendingOtp, setDefSendingOtp] = useState(false);
  const [defSaving, setDefSaving] = useState(false);

  const loadDefaultPricing = useCallback(async () => {
    try { setDefPricing(await getWebsiteDefaultPricing()); } catch { /* non-fatal */ }
  }, []);

  const openDefaultEdit = () => {
    setDefNew(priceText(defPricing?.newAmount));
    setDefRenewal(priceText(defPricing?.renewalAmount));
    setDefGst(String(defPricing?.gstPercent ?? 0));
    setDefOtp(""); setDefOtpSent(false); setDefOtpInfo("");
    setDefOpen(true);
  };

  const sendDefaultOtp = async () => {
    const n = Number(defNew), r = Number(defRenewal), g = Number(defGst);
    if ([n, r, g].some((x) => Number.isNaN(x)) || n < 0 || r < 0 || g < 0 || g > 100) {
      setErrorMessage("Enter valid amounts and a tax % between 0 and 100 before sending the OTP."); return;
    }
    setDefSendingOtp(true); setErrorMessage(null);
    try {
      const res = await sendWebsiteDefaultPricingOtp({ newAmount: n, renewalAmount: r, gstPercent: g });
      setDefOtpSent(true);
      setDefOtpInfo(`OTP sent to ${res.maskedEmail || "your registered email"}. Valid ${res.expiryMinutes} min.${res.debugOtp ? ` (dev: ${res.debugOtp})` : ""}`);
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Could not send OTP. Please try again.");
    } finally { setDefSendingOtp(false); }
  };

  const saveDefaultPricing = async () => {
    const n = Number(defNew), r = Number(defRenewal), g = Number(defGst);
    if ([n, r, g].some((x) => Number.isNaN(x)) || n < 0 || r < 0 || g < 0 || g > 100) {
      setErrorMessage("Enter valid amounts and a tax % between 0 and 100."); return;
    }
    if (defOtp.trim().length !== 6) { setErrorMessage("Enter the 6-digit OTP."); return; }
    setDefSaving(true); setErrorMessage(null);
    try {
      await saveWebsiteDefaultPricing({ newAmount: n, renewalAmount: r, gstPercent: g, otp: defOtp.trim() });
      setSuccessMessage("Default pricing updated. Clubs with no override now use these prices.");
      setDefOpen(false);
      await loadDefaultPricing();
      await load();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Could not save default pricing.");
    } finally { setDefSaving(false); }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    } catch {
      // Clipboard blocked (e.g. non-secure context) — surface the link so it can be copied manually.
      setErrorMessage(`Copy failed. Link:\n${text}`);
    }
  };

  const openBalances = async () => {
    setBalanceOpen(true); setBalanceLoading(true);
    try { setBalanceRows(await getWalletClubBalances()); }
    catch { setErrorMessage("Could not load club balances."); }
    finally { setBalanceLoading(false); }
  };

  const downloadBalancesCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Club", "District", "Email Balance",
      "President", "President Mobile", "President Email",
      "Secretary", "Secretary Mobile", "Secretary Email"];
    const lines = [header.map(esc).join(",")];
    for (const r of balanceRows) {
      lines.push([
        r.clubName, r.districtNumber ? `District ${r.districtNumber}` : "",
        r.emailBalance,
        r.presidentName, r.presidentMobile, r.presidentEmail,
        r.secretaryName, r.secretaryMobile, r.secretaryEmail,
      ].map(esc).join(","));
    }
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `club-credit-balances-${todayLocal()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Bootstrap: years, districts, active route accounts.
  useEffect(() => {
    (async () => {
      try {
        const [yr, dRes, ra, gra] = await Promise.all([
          getClubWebsitePricingYears(),
          getDistricts(1, 9999, undefined, 1),
          getRazorpayRouteAccounts(true),
          // Off on ROW (FeatureGate legacy_gateways).
          Promise.resolve({ routeAccountId: null, routeAll: false }),
        ]);
        setYears(yr || []);
        const cur = (yr || []).find((y) => y.isCurrent) || (yr || [])[0];
        if (cur) setYearId(String(cur.id));
        setDistricts(((dRes as any).items || []).sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
        setRouteAccounts(ra || []);
        setRouteAccountId(gra.routeAccountId ? String(gra.routeAccountId) : "");
        setRouteAll(!!gra.routeAll);
      } catch {
        setErrorMessage("Could not load pricing setup. Please refresh.");
      }
    })();
  }, []);

  useEffect(() => { loadDefaultPricing(); }, [loadDefaultPricing]);

  const load = useCallback(async () => {
    if (!yearId) return;
    const expDays = expiringInDays.trim() === "" ? undefined : Number(expiringInDays);
    // Need at least one narrowing filter (district, search, expiring-within, or an expiry date range) to list.
    if (!districtId && !search.trim() && expDays === undefined && !expiryFrom && !expiryTo) {
      setRows([]); setTotal(0); setSelected(new Set()); return;
    }
    setLoading(true);
    try {
      const res = await getClubWebsitePricing({
        yearId: Number(yearId),
        districtId: districtId ? Number(districtId) : undefined,
        search: search.trim() || undefined,
        expiringInDays: expDays !== undefined && !Number.isNaN(expDays) ? expDays : undefined,
        expiryFrom: expiryFrom || undefined,
        expiryTo: expiryTo || undefined,
        page: 1,
        pageSize: 500,
      });
      setRows(res.items || []);
      setTotal(res.total || 0);
      setCommonLinks(res.commonLinks || null);
      setSelected(new Set());
    } catch {
      setErrorMessage("Could not load clubs. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [yearId, districtId, search, expiringInDays, expiryFrom, expiryTo]);

  useEffect(() => { load(); }, [yearId, districtId, expiringInDays, expiryFrom, expiryTo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Common (pick-a-club) links are year-independent — fetch once (pageSize 1) so they show before any filter.
  useEffect(() => {
    if (!yearId || commonLinks) return;
    getClubWebsitePricing({ yearId: Number(yearId), pageSize: 1 })
      .then((res) => setCommonLinks(res.commonLinks || null))
      .catch(() => {});
  }, [yearId, commonLinks]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.clubId));
  const toggleAll = () => {
    setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.clubId)));
  };
  const toggleOne = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const openSingle = (r: ClubWebsitePricingRow) => {
    setEdit({
      open: true, mode: "single", clubId: r.clubId, clubName: r.clubName, orderType: r.orderType,
      baseAmount: priceText(r.baseAmount),
      renewalAmount: priceText(r.renewalAmount ?? r.baseAmount),
      gstPercent: String(r.gstPercent ?? 0),
      gatewayType: (r.gatewayType === "route" ? "route" : "normal"),
    });
  };
  const openBatch = async () => {
    // Pre-fill with the LIVE system-wide default (New / Renewal / GST). Re-fetch on open so the
    // popup always reflects the latest saved default (e.g. changed via the OTP editor or by
    // another admin), never a stale/hardcoded value. SuperAdmin can then override for this district.
    let d = defPricing;
    try { d = await getWebsiteDefaultPricing(); setDefPricing(d); } catch { /* keep last-known */ }
    setEdit({
      ...emptyEdit, open: true, mode: "batch",
      baseAmount: priceText(d?.newAmount),
      renewalAmount: priceText(d?.renewalAmount),
      gstPercent: String(d?.gstPercent ?? emptyEdit.gstPercent),
    });
  };

  // The Route account is the single global one below.
  const editValid = useMemo(() => {
    const base = Number(edit.baseAmount), renewal = Number(edit.renewalAmount), gst = Number(edit.gstPercent);
    // Only the amounts shown have to be filled; an empty hidden one stays "not set" (0).
    if (Number.isNaN(base) || base < 0 || Number.isNaN(renewal) || renewal < 0) return false;
    if ((edit.mode === "batch" || edit.orderType !== "Renewal") && base <= 0) return false;
    if ((edit.mode === "batch" || edit.orderType === "Renewal") && renewal <= 0) return false;
    if (Number.isNaN(gst) || gst < 0 || gst > 100) return false;
    if (edit.gatewayType === "route" && !routeAccountId) return false;   // a global Route account must be selected
    return true;
  }, [edit, routeAccountId]);

  const persistRoute = async (accId: string, all: boolean) => {
    setSavingRoute(true); setErrorMessage(null);
    try { await setClubWebsiteRouteAccount(accId ? Number(accId) : null, all); setSuccessMessage("Saved."); await load(); }
    catch (e: any) { setErrorMessage(e?.response?.data?.message || "Could not save the Route account."); }
    finally { setSavingRoute(false); }
  };
  const saveRouteAccount = async (v: string) => {
    setRouteAccountId(v);
    // Clearing the account can't leave "route all" on.
    const all = v ? routeAll : false;
    if (!v) setRouteAll(false);
    await persistRoute(v, all);
  };
  const saveRouteAll = async (on: boolean) => {
    setRouteAll(on);
    await persistRoute(routeAccountId, on);
  };

  const saveEdit = async () => {
    if (!editValid) return;
    setSaving(true);
    setErrorMessage(null);
    const payload = {
      yearId: Number(yearId),
      // The API needs both; for one club the amount that does not apply to it follows the one entered.
      baseAmount: Number(edit.baseAmount) || Number(edit.renewalAmount),
      renewalAmount: Number(edit.renewalAmount) || Number(edit.baseAmount),
      gstPercent: Number(edit.gstPercent),
      gatewayType: edit.gatewayType,
    };
    try {
      if (edit.mode === "single" && edit.clubId) {
        await upsertClubWebsitePricing(edit.clubId, payload);
        setSuccessMessage("Price updated.");
      } else {
        // Batch: selected clubs if any, else the whole current district.
        const clubIds = selected.size > 0 ? Array.from(selected) : undefined;
        if (!clubIds && !districtId) { setErrorMessage("Select a district or specific clubs first."); setSaving(false); return; }
        const res = await batchClubWebsitePricing({
          ...payload,
          districtId: clubIds ? undefined : Number(districtId),
          clubIds,
        });
        setSuccessMessage(`Price applied to ${res.updated} club(s).`);
      }
      setEdit(emptyEdit);
      await load();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const sendReminders = async () => {
    if (selected.size === 0) return;
    setSending(true);
    setErrorMessage(null);
    try {
      const res = await sendClubWebsiteReminders(Array.from(selected), Number(yearId));
      let msg = `Reminders: ${res.clubsProcessed} club(s) processed: ${res.emailsSent} email(s), ${res.failed} failed.`;
      if (res.skipped?.length) msg += ` Skipped ${res.skipped.length}: ` + res.skipped.slice(0, 5).map((s) => `${s.clubName} (${s.reason})`).join("; ");
      setSuccessMessage(msg);
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Could not send reminders. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const amountOf = (r: ClubWebsitePricingRow) => Number(r.orderType === "Renewal" ? r.renewalTotalAmount : r.totalAmount) || 0;
  const renewRows = rows.filter((r) => r.orderType === "Renewal");
  const newRows = rows.filter((r) => r.orderType !== "Renewal");
  const typeShare: AgShareItem[] = [
    { id: "new", name: `New (${newRows.length})`, value: newRows.reduce((t, r) => t + amountOf(r), 0), display: inr(newRows.reduce((t, r) => t + amountOf(r), 0)) },
    { id: "renew", name: `Renewal (${renewRows.length})`, value: renewRows.reduce((t, r) => t + amountOf(r), 0), display: inr(renewRows.reduce((t, r) => t + amountOf(r), 0)) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SuccessAlert open={!!successMessage} title="Done" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

      <div className="grid gap-4 lg:grid-cols-3">
        <AgCard>
          <AgSectionHead title="Default website price" hint="Used for every club without its own price." />
          <dl className="m-0 grid grid-cols-2 gap-4">
            <div><dt className="text-caption-medium text-text-secondary">New</dt><dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{defPricing ? inr(defPricing.newTotal) : "–"}</dd></div>
            <div><dt className="text-caption-medium text-text-secondary">Renewal</dt><dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{defPricing ? inr(defPricing.renewalTotal) : "–"}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption-regular text-text-tertiary">{defPricing ? `Totals include ${defPricing.gstPercent}% tax.` : ""}</span>
            <BButton variant="secondary" size="small" leadingIcon={RiPencilLine} onClick={openDefaultEdit}>Edit default</BButton>
          </div>
        </AgCard>

        <AgCard>
          <AgSectionHead title="Links for any club" hint="Opens a search: the club leader picks their club, sees its status and pays. No expiry." />
          {commonLinks ? (
            <div className="flex flex-wrap gap-2">
              {([["Club website", "website"], ["Email credits", "email"]] as const).map(([label, kind]) => {
                const key = `common:${kind}`;
                return (
                  <BButton key={kind} variant="secondary" size="small" leadingIcon={copiedKey === key ? RiCheckLine : RiFileCopyLine}
                    onClick={() => copyText(key, commonLinks[kind])}>{copiedKey === key ? "Copied" : label}</BButton>
                );
              })}
            </div>
          ) : <p className="m-0 text-body-regular text-text-secondary">Links are not available yet.</p>}
        </AgCard>

        <AgCard>
          <AgSectionHead title="Clubs in this list" hint={rows.length > 0 ? `${fmtInt(rows.length)} of ${fmtInt(total)} clubs, by amount due` : undefined} />
          {rows.length > 0 ? (
            <AgShareBar items={typeShare} metric="due" total={inr(typeShare[0].value + typeShare[1].value)} />
          ) : (
            <p className="m-0 text-body-regular text-text-secondary">Pick a district, search, or set an expiry filter. The split between new and renewal clubs shows here.</p>
          )}
        </AgCard>
      </div>

      {/* One global Route account for ALL club-website Route payments */}
      <div className="hidden rounded-2xl border border-separator-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-text-secondary">Club-website Route account</Label>
            <Select value={routeAccountId || "none"} onValueChange={(v) => saveRouteAccount(v === "none" ? "" : v)}>
              <SelectTrigger className="w-72"><SelectValue placeholder="Select an account" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (Route disabled)</SelectItem>
                {routeAccounts.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>{a.name} ({a.accountId})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className={`flex items-center gap-2 text-sm pb-2 ${routeAccountId ? "text-text-primary" : "text-text-tertiary"}`}>
            <Checkbox checked={routeAll} disabled={!routeAccountId || savingRoute} onCheckedChange={(v) => saveRouteAll(!!v)} />
            Route <span className="font-medium">all</span> club-website payments through this account
          </label>
          {savingRoute && <span className="text-xs text-text-tertiary pb-2">Saving…</span>}
        </div>
        <p className="text-[14px] text-text-tertiary mt-2">
          {routeAll
            ? <><span className="font-medium text-text-secondary">All</span> club-website payments settle to this one linked account (per-club gateway is overridden).</>
            : <>Only clubs whose gateway is <span className="font-medium">Route</span> settle to this one linked account.</>}
          {routeAccounts.length === 0 && <> No active accounts yet: add one in Settings → Razorpay Route Accounts.</>}
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-2lg border border-separator-border bg-background-secondary-default p-3">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">Rotary year</span>
            <Select value={yearId} onValueChange={setYearId}>
              <SelectTrigger aria-label="Rotary year"><SelectValue placeholder="Year" /></SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y.id} value={String(y.id)}>{y.label}{y.isCurrent ? " (current)" : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">District</span>
            <Select value={districtId || "all"} onValueChange={(v) => setDistrictId(v === "all" ? "" : v)}>
              <SelectTrigger aria-label="District"><SelectValue placeholder="Select district" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All (search required)</SelectItem>
                {districts.map((d: any) => (
                  <SelectItem key={d.id} value={String(d.id)}>{d.districtNumber}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="cw-expiring" className="text-caption-medium text-text-secondary">Expiring in (days)</label>
            <Input id="cw-expiring" type="number" min={0} value={expiringInDays} onChange={(e) => setExpiringInDays(e.target.value)} placeholder="e.g. 30" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">Expiry from</span>
            <DateField value={expiryFrom} onChange={setExpiryFrom} className="w-full" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">Expiry to</span>
            <DateField value={expiryTo} onChange={setExpiryTo} className="w-full" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-caption-medium text-text-secondary">Search club</span>
            <SearchField aria-label="Search club" placeholder="Club name / Rotary ID" value={search} onChange={setSearch} onSubmit={() => load()} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-separator-border pt-3">
          <BButton variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={load} disabled={loading}>Load clubs</BButton>
          <BButton variant="secondary" size="small" leadingIcon={RiWallet3Line} onClick={openBalances}>Check balance</BButton>
          <span className="ms-auto" />
          <BButton variant="secondary" size="small" leadingIcon={RiStackLine} onClick={openBatch} disabled={rows.length === 0}>
            Set price for {selected.size > 0 ? `${selected.size} selected` : "district"}
          </BButton>
          <BButton size="small" leadingIcon={RiSendPlaneLine} onClick={sendReminders} disabled={selected.size === 0 || sending}>
            {sending ? "Sending" : `Send reminders (${selected.size})`}
          </BButton>
        </div>
      </div>

      {loading ? (
        <SkeletonRows />
      ) : rows.length === 0 ? (
        <div className="rounded-2lg border border-separator-border">
          <SaEmpty icon={RiGlobalLine} title="No clubs listed yet"
            text="Pick a district, search for a club, or set an expiring within filter. Then set prices, copy pay links, or send buy and renew reminders to each club's President and Secretary." />
        </div>
      ) : (
        <AgTable label="Club website pricing">
          <thead><tr>
            <th className={cx(agTh, "w-10")}><Checkbox checked={allChecked} onCheckedChange={toggleAll} aria-label="Select all clubs" /></th>
            <th className={agTh}>Club</th>
            <th className={agTh}>Type</th>
            <th className={cx(agTh, "text-end")}>Amount</th>
            <th className={cx(agTh, "text-end")}>Tax</th>
            <th className={cx(agTh, "text-end")}>Total</th>
            <th className={agTh}>President / Secretary</th>
            <th className={cx(agTh, "text-end")} title="Links are valid for 30 days">Pay links (30 days)</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.clubId}>
                <td className={agTd}><Checkbox checked={selected.has(r.clubId)} onCheckedChange={() => toggleOne(r.clubId)} aria-label={`Select ${r.clubName}`} /></td>
                <td className={agTd}>
                  <div className="font-medium">{r.clubName}</div>
                  <div className="text-caption-regular text-text-tertiary">D{r.districtNumber} · {r.clubRotaryId || "–"}</div>
                </td>
                <td className={cx(agTd, "whitespace-nowrap")}>
                  <Chip variant="caption" color={r.orderType === "Renewal" ? "orange" : "lime"}>{r.orderType}</Chip>
                  {r.orderType === "Renewal" && r.endDate && <div className="mt-0.5 text-caption-regular text-text-tertiary">exp {fmtDate(r.endDate)}</div>}
                </td>
                <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>
                  {inr(r.orderType === "Renewal" ? r.renewalAmount : r.baseAmount)}
                  {!r.isCustom && <div className="text-caption-regular text-text-tertiary">default</div>}
                </td>
                <td className={cx(agTd, "text-end tabular-nums")}>{Number(r.gstPercent)}%</td>
                <td className={cx(agTd, "whitespace-nowrap text-end font-medium tabular-nums")}>{inr(amountOf(r))}</td>
                <td className={cx(agTd, "text-caption-regular text-text-secondary")}>
                  <div>{r.presidentName || "–"}{r.presidentMobile ? ` · ${r.presidentMobile}` : ""}</div>
                  <div className="text-text-tertiary">{r.secretaryName || "–"}{r.secretaryMobile ? ` · ${r.secretaryMobile}` : ""}</div>
                </td>
                <td className={cx(agTd, "whitespace-nowrap text-end")}>
                  <div className="inline-flex items-center gap-1">
                    {([["Web", "website", r.payLink], ["Email", "email", r.emailPayLink]] as const).map(([lbl, kind, url]) => {
                      const key = `row:${r.clubId}:${kind}`;
                      return (
                        <BButton key={kind} variant="ghost" size="small" leadingIcon={copiedKey === key ? RiCheckLine : RiFileCopyLine}
                          title={`Copy ${lbl} link`} onClick={() => copyText(key, url)}>{lbl}</BButton>
                      );
                    })}
                    <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit price for ${r.clubName}`} title="Edit price" onClick={() => openSingle(r)} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}

      {/* Edit / batch dialog */}
      <Dialog open={edit.open} onOpenChange={(o) => !o && setEdit(emptyEdit)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {edit.mode === "single" ? `Price: ${edit.clubName}` :
                selected.size > 0 ? `Set price for ${selected.size} selected club(s)` :
                `Set price for entire district`}
            </DialogTitle>
            {edit.mode === "batch" && defPricing && (
              <p className="text-xs text-text-secondary mt-1">
                Pre-filled with the system default: New <span className="font-medium text-text-primary">{inr(defPricing.newAmount)}</span> · Renewal <span className="font-medium text-text-primary">{inr(defPricing.renewalAmount)}</span> (+{defPricing.gstPercent}% tax). Change below to override for this district.
              </p>
            )}
          </DialogHeader>
          <div className="space-y-4">
            {(() => {
              // Single mode → show only the amount that applies to THIS club (Renewal club → Renewal,
              // New club → New). Batch mode → both (a district has a mix of new + renewal clubs).
              const showNew = edit.mode === "batch" || edit.orderType !== "Renewal";
              const showRenewal = edit.mode === "batch" || edit.orderType === "Renewal";
              return (
            <div className="grid grid-cols-2 gap-3">
              {showNew && (
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">New amount in {defaultCurrency()} (excl. tax)</Label>
                <Input type="number" min={0} value={edit.baseAmount} onChange={(e) => setEdit((s) => ({ ...s, baseAmount: e.target.value }))} />
              </div>
              )}
              {showRenewal && (
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Renewal amount in {defaultCurrency()} (excl. tax)</Label>
                <Input type="number" min={0} value={edit.renewalAmount} onChange={(e) => setEdit((s) => ({ ...s, renewalAmount: e.target.value }))} />
              </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Tax %</Label>
                <Input type="number" min={0} max={100} value={edit.gstPercent} onChange={(e) => setEdit((s) => ({ ...s, gstPercent: e.target.value }))} />
              </div>
            </div>
              );
            })()}
            <div className="hidden space-y-1">
              <Label className="text-xs text-text-secondary">Payment gateway</Label>
              <Select
                value={edit.gatewayType}
                onValueChange={(v) => setEdit((s) => ({ ...s, gatewayType: v as "normal" | "route" }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal" >Razorpay Normal</SelectItem>
                  <SelectItem value="route">Razorpay Route</SelectItem>
                </SelectContent>
              </Select>
              {edit.gatewayType === "route" && !routeAccountId && (
                <p className="text-xs text-status-rose-text">Select the club-website Route account at the top of this tab first.</p>
              )}
            </div>
            <div className="rounded-lg bg-background-secondary-default border border-separator-border p-3 text-sm space-y-1.5">
              {(edit.mode === "batch" || edit.orderType !== "Renewal") && (
              <div className="flex justify-between">
                <span className="text-text-secondary">New total payable</span>
                <span className="font-semibold text-text-primary">
                  {inr(Number(edit.baseAmount || 0) + Math.round(Number(edit.baseAmount || 0) * Number(edit.gstPercent || 0)) / 100)}
                </span>
              </div>
              )}
              {(edit.mode === "batch" || edit.orderType === "Renewal") && (
              <div className="flex justify-between">
                <span className="text-text-secondary">Renewal total payable</span>
                <span className="font-semibold text-text-primary">
                  {inr(Number(edit.renewalAmount || 0) + Math.round(Number(edit.renewalAmount || 0) * Number(edit.gstPercent || 0)) / 100)}
                </span>
              </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(emptyEdit)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={!editValid || saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Default pricing — system-wide, OTP-gated edit */}
      <Dialog open={defOpen} onOpenChange={(o) => !o && setDefOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Default pricing: system-wide</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-text-secondary">These prices apply to every club that has no district- or club-specific override. Saving requires an OTP sent to the authorised approver.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">New amount in {defaultCurrency()} (excl. tax)</Label>
                <Input type="number" min={0} value={defNew} onChange={(e) => setDefNew(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Renewal amount in {defaultCurrency()} (excl. tax)</Label>
                <Input type="number" min={0} value={defRenewal} onChange={(e) => setDefRenewal(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-text-secondary">Tax %</Label>
                <Input type="number" min={0} max={100} value={defGst} onChange={(e) => setDefGst(e.target.value)} />
              </div>
            </div>
            <div className="rounded-lg bg-background-secondary-default border border-separator-border p-3 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-text-secondary">New total payable</span>
                <span className="font-semibold text-text-primary">{inr(Number(defNew || 0) + Math.round(Number(defNew || 0) * Number(defGst || 0)) / 100)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Renewal total payable</span>
                <span className="font-semibold text-text-primary">{inr(Number(defRenewal || 0) + Math.round(Number(defRenewal || 0) * Number(defGst || 0)) / 100)}</span>
              </div>
            </div>
            <div className="space-y-2 border-t border-separator-border pt-3">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs text-text-secondary">OTP</Label>
                  <Input value={defOtp} inputMode="numeric" placeholder="6-digit code"
                    onChange={(e) => setDefOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                </div>
                <Button variant="outline" onClick={sendDefaultOtp} disabled={defSendingOtp}>
                  {defSendingOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : (defOtpSent ? "Resend OTP" : "Send OTP")}
                </Button>
              </div>
              {defOtpInfo
                ? <p className="text-[14px] text-status-lime-text">{defOtpInfo}</p>
                : <p className="text-[14px] text-text-tertiary">Click “Send OTP”: a code goes to the authorised approver to confirm the change.</p>}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDefOpen(false)}>Cancel</Button>
            <Button onClick={saveDefaultPricing} disabled={defSaving || !defOtpSent || defOtp.trim().length !== 6}>
              {defSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Check balance — clubs with a live email credit balance */}
      <Dialog open={balanceOpen} onOpenChange={setBalanceOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <Wallet className="h-5 w-5 text-text-secondary" /> Clubs with credit balance
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-text-secondary">
              Clubs where email credits are &gt; 0.
              {balanceRows.length > 0 && <> {balanceRows.length} club(s).</>}
            </p>
            <Button variant="outline" size="sm" onClick={downloadBalancesCsv} disabled={balanceLoading || balanceRows.length === 0}>
              <Download className="h-4 w-4 mr-1.5" /> Download CSV
            </Button>
          </div>
          <div className="max-h-[60vh] overflow-auto rounded-2lg border border-separator-border">
            <table className="w-full text-sm">
              <thead className="bg-background-secondary-default text-text-tertiary sticky top-0">
                <tr>
                  <th className="text-left px-4 py-2.5 font-normal">Club</th>
                  <th className="text-right px-4 py-2.5 font-normal">Email</th>
                  <th className="text-left px-4 py-2.5 font-normal">President</th>
                  <th className="text-left px-4 py-2.5 font-normal">Secretary</th>
                </tr>
              </thead>
              <tbody>
                {balanceLoading ? (
                  <tr><td colSpan={4} className="px-4 py-3"><SkeletonRows /></td></tr>
                ) : balanceRows.length === 0 ? (
                  <tr><td colSpan={4} className="px-3 py-10 text-center text-text-tertiary">No clubs with a credit balance.</td></tr>
                ) : balanceRows.map((r) => (
                  <tr key={r.clubId} className="border-t border-separator-border align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium text-text-primary">{r.clubName}</div>
                      <div className="text-xs text-text-tertiary">D{r.districtNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{r.emailBalance.toLocaleString(appLocale())}</td>
                    <td className="px-4 py-3 text-xs text-text-secondary">
                      <div className="font-medium text-text-primary">{r.presidentName || "–"}</div>
                      <div>{r.presidentMobile || ""}</div>
                      <div className="text-text-tertiary break-all">{r.presidentEmail || ""}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-text-secondary">
                      <div className="font-medium text-text-primary">{r.secretaryName || "–"}</div>
                      <div>{r.secretaryMobile || ""}</div>
                      <div className="text-text-tertiary break-all">{r.secretaryEmail || ""}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
