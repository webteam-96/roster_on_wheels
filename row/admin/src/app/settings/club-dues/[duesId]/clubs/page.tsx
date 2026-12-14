"use client";
import { saveBlob } from "@/lib/serviceHours";
import { moneyText } from "@/lib/money";
import { AgCard, AgProgress, AgSectionHead, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import { RiArrowLeftLine, RiDownloadLine, RiFileTextLine, RiNotification3Line, RiRefreshLine, RiSearchLine } from "@remixicon/react";

import { useEffect, useState, useCallback, Fragment } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getClubDuesClubs, updateClubDuesRate, recordClubDuesOffline, approveClubDuesPayment, sendClubDuesReminder, bulkClubDuesReminder, sendClubDuesReceipt, getClubDuesOfflineDetails, updateClubDuesOffline, getClubDuesClubVendors, saveClubDuesClubVendors, getRazorpayRouteAccounts, RazorpayRouteAccount, getClubDuesOfflineAccounts, ClubDuesOfflineAccountOption, getClubDuesPayLink, downloadClubDuesExport, syncClubDues, getClubDuesDetail } from "@/services/api";
import { getCurrencySymbol } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Bell, Link2, Check, Receipt, Pencil, Split, Plus, X, Send } from "@/components/icons";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import Pagination from "@/components/Pagination";
import { BASE_PATH } from "@/lib/basePath";
interface AccountBreakdown {
  fkRouteAccountId: number;
  accountLabel: string | null;
  amount: number;
  isPaid: boolean;
}
interface ClubRow {
  clubDuesClubId: number;
  fkClubId: number;
  clubName: string;
  isSyncedFromRotaryOrg: boolean;
  perMemberRate: number;
  onlinePerMemberRate: number;
  offlinePerMemberRate: number;
  memberCount: number;
  paidCount: number;
  unpaidCount: number;
  amountPaid: number;
  onlineAmount: number;
  onlinePaid: number;
  onlineAccountBreakdown: AccountBreakdown[];
  offlineAmount: number;
  offlinePaid: number;
  offlineAccountBreakdown: AccountBreakdown[];
  totalPaid: number;
  paidOnline: boolean | null;
  status: string;
  hasPendingApproval: boolean;
  pendingPaymentId?: number;
  lastPaidPaymentId?: number;
  lastOfflinePaymentId?: number;
  hasClubVendorSplit?: boolean;
}

export default function ClubDuesClubsPage() {
  const params = useParams();
  const duesId = Number(params.duesId);
  const { isSuperAdmin } = useAuth();

  const [rows, setRows] = useState<ClubRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [includeNonSynced, setIncludeNonSynced] = useState(true);
  const [offlineRateEdits, setOfflineRateEdits] = useState<Record<number, string>>({});
  const [onlineRateEdits, setOnlineRateEdits] = useState<Record<number, string>>({});
  const [statusFilter, setStatusFilter] = useState("all"); // all | Fully Paid | Partial | Unpaid
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [offlineFor, setOfflineFor] = useState<ClubRow | null>(null);
  const [editOffline, setEditOffline] = useState<{ club: ClubRow; paymentId: number } | null>(null);
  const [approveFor, setApproveFor] = useState<ClubRow | null>(null);
  const [splitFor, setSplitFor] = useState<{ club: ClubRow; isOnline: boolean } | null>(null);
  const [routeAccounts, setRouteAccounts] = useState<RazorpayRouteAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bulkConfirmChannel, setBulkConfirmChannel] = useState<"email" | null>(null);
  // Super Admin's per-dues email switch + currency (RIZones 2026-11-09, ROW form; no WhatsApp).
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [currency, setCurrency] = useState<string | null>(null);
  const cur = getCurrencySymbol(currency);
  useEffect(() => {
    if (!Number.isInteger(duesId)) return; // no numeric dues id in the URL: nothing to ask the API for
    getClubDuesDetail(duesId).then((d: any) => {
      setNotifyEmail(d?.notifyEmail !== false);
      setCurrency(d?.currency || null);
    }).catch(() => {});
  }, [duesId]);

  const load = useCallback(async () => {
    if (!Number.isInteger(duesId)) {
      setError("Dues not found.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getClubDuesClubs(duesId, { search, includeNonSynced });
      setRows(data);
    } catch (e: any) {
      setError(e?.response?.data?.message || "Failed to load clubs.");
    } finally {
      setLoading(false);
    }
  }, [duesId, search, includeNonSynced]);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [includeNonSynced]);
  useEffect(() => {
    getRazorpayRouteAccounts(true)
      .then((k) => setRouteAccounts(k.filter((x) => x.isActive && ["activated", "active"].includes((x.status || "").toLowerCase()))))
      .catch(() => {});
  }, []);

  const receipt = async (r: ClubRow) => {
    if (!r.lastPaidPaymentId) return;
    try { await sendClubDuesReceipt(r.lastPaidPaymentId); setSuccess(`Receipt sent for ${r.clubName}.`); }
    catch { setError("Failed to send receipt."); }
  };

  const saveOfflineRate = async (r: ClubRow) => {
    const v = offlineRateEdits[r.clubDuesClubId];
    if (v == null || v === "" || Number(v) < 0) return;
    try {
      await updateClubDuesRate(duesId, r.clubDuesClubId, Number(v), undefined, Number(v));
      setOfflineRateEdits((p) => { const n = { ...p }; delete n[r.clubDuesClubId]; return n; });
      load();
    } catch (err) { setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to update rate."); }
  };
  const saveOnlineRate = async (r: ClubRow) => {
    const v = onlineRateEdits[r.clubDuesClubId];
    if (v == null || v === "" || Number(v) < 0) return;
    try {
      await updateClubDuesRate(duesId, r.clubDuesClubId, r.perMemberRate, Number(v), undefined);
      setOnlineRateEdits((p) => { const n = { ...p }; delete n[r.clubDuesClubId]; return n; });
      load();
    } catch (err) { setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to update rate."); }
  };

  const copyLink = async (r: ClubRow) => {
    try {
      const res = await getClubDuesPayLink(duesId, r.fkClubId);
      await navigator.clipboard.writeText(res.url);
      setSuccess(`Pay link for ${r.clubName} copied. This link stays active and does not expire.`);
    } catch { setError("Failed to generate link."); }
  };

  const copyReportLink = async () => {
    try {
      const url = `${window.location.origin}${BASE_PATH}/report/club-dues/${duesId}`;
      await navigator.clipboard.writeText(url);
      setSuccess("Report link copied.");
    } catch { setError("Failed to copy report link."); }
  };

  // Live campaign-wide totals (from all rows, ignores the status filter).
  const summary = {
    totalClubs: rows.length,
    fullyPaid: rows.filter((r) => r.status === "Fully Paid").length,
    totalMembers: rows.reduce((s, r) => s + r.memberCount, 0),
    paidMembers: rows.reduce((s, r) => s + r.paidCount, 0),
    unpaidMembers: rows.reduce((s, r) => s + r.unpaidCount, 0),
    collected: rows.reduce((s, r) => s + Number(r.amountPaid || 0), 0),
  };
  const statusItems = [
    { id: "full", name: "Fully paid", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status === "Fully Paid").length },
    { id: "part", name: "Partial", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status === "Partial").length },
    { id: "unpaid", name: "Unpaid", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status !== "Fully Paid" && r.status !== "Partial").length },
    { id: "nosync", name: "Not synced", value: rows.filter((r) => !r.isSyncedFromRotaryOrg).length },
  ].filter((i) => i.value > 0).map((i) => ({ ...i, display: fmtInt(i.value) }));

  const remind = async (r: ClubRow) => {
    try { await sendClubDuesReminder(duesId, r.fkClubId); setSuccess(`Reminder sent to ${r.clubName}.`); }
    catch { setError("Failed to send reminder."); }
  };


  // Non-sync clubs (not synced from Rotary.org — often zero-member) sink to the bottom, so they land on
  // the last page(s). Stable sort keeps each group's A-Z order from the backend.
  const filtered = (statusFilter === "all" ? [...rows] : rows.filter((r) => r.status === statusFilter))
    .sort((a, b) => Number(b.isSyncedFromRotaryOrg) - Number(a.isSyncedFromRotaryOrg));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // Column counts stay stable across pages/filters — computed over all rows, not just the current page.
  const maxOnlineAccountCols = rows.reduce((m, r) => Math.max(m, r.onlineAccountBreakdown?.length || 0), 0);
  const maxOfflineAccountCols = rows.reduce((m, r) => Math.max(m, r.offlineAccountBreakdown?.length || 0), 0);
  useEffect(() => { setPage(1); }, [statusFilter, rows]);

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          chips={<><HeroChip>Super Admin</HeroChip><HeroChip>District dues</HeroChip><HeroChip>Campaign {duesId}</HeroChip></>}
          title="District Dues: Clubs"
          lead="Each club owes members × rate. Track payment status and send reminders."
          action={<div className="flex flex-wrap gap-2">
            <BButtonLink href="/settings/club-dues" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>All campaigns</BButtonLink>
            <BButton variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={async () => { setBusy(true); try { await syncClubDues(duesId); await load(); } finally { setBusy(false); } }} disabled={busy}>Sync members</BButton>
            {notifyEmail && <BButton variant="secondary" size="small" leadingIcon={RiNotification3Line} onClick={() => setBulkConfirmChannel("email")}>Email all</BButton>}
            <BButton variant="secondary" size="small" leadingIcon={RiFileTextLine} onClick={copyReportLink} title="Copy public report link">Copy report link</BButton>
            <BButton variant="secondary" size="small" leadingIcon={RiDownloadLine} disabled={busy} onClick={async () => { setBusy(true); try { saveBlob(await downloadClubDuesExport(duesId), `DistrictDues_${duesId}.xlsx`); } catch { setError("The export could not be downloaded. Please try again."); } finally { setBusy(false); } }}>Export</BButton>
          </div>}
        >
          <HeroTile label="Clubs fully paid" value={loading ? "–" : `${fmtInt(summary.fullyPaid)} / ${fmtInt(summary.totalClubs)}`} />
          <HeroTile label="Members paid" value={loading ? "–" : fmtInt(summary.paidMembers)} sub={loading ? undefined : `of ${fmtInt(summary.totalMembers)}`} />
          <HeroTile label="Members pending" value={loading ? "–" : fmtInt(summary.unpaidMembers)} />
          <HeroTile label="Collected" value={loading ? "–" : `${cur}${summary.collected.toLocaleString(appLocale())}`} />
        </AgHero>

        {!loading && rows.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-3">
            <AgCard className="lg:col-span-2">
              <AgSectionHead title="Clubs by status" hint="Non-sync clubs have no members to bill until they are synced from Rotary.org." />
              <AgShareBar
                metric="clubs"
                total={fmtInt(summary.totalClubs)}
                items={statusItems}
              />
            </AgCard>
            <AgCard>
              <AgSectionHead title="Members paid" hint="Across every club in this campaign" />
              <p className="m-0 text-display-3-medium tabular-nums text-text-primary">{summary.totalMembers ? Math.round((summary.paidMembers / summary.totalMembers) * 100) : 0}%</p>
              <p className="m-0 mb-3 text-body-regular text-text-secondary">{fmtInt(summary.paidMembers)} paid, {fmtInt(summary.unpaidMembers)} pending</p>
              <AgProgress value={summary.totalMembers ? (summary.paidMembers / summary.totalMembers) * 100 : 0} label="Members paid" />
            </AgCard>
          </div>
        )}

        <AgCard>
        <AgSectionHead title="Clubs" hint={loading ? "Loading" : `${fmtInt(filtered.length)} of ${fmtInt(rows.length)} clubs`} />
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-72"><Input placeholder="Search club" aria-label="Search club" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} /></div>
          <BButton variant="secondary" size="medium" leadingIcon={RiSearchLine} onClick={load}>Search</BButton>
          <div className="w-full sm:w-44">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="Fully Paid">Fully Paid</SelectItem>
              <SelectItem value="Partial">Partial</SelectItem>
              <SelectItem value="Unpaid">Unpaid</SelectItem>
            </SelectContent>
          </Select>
          </div>
          <label className="flex items-center gap-2 text-body-regular text-text-primary">
            <Checkbox checked={includeNonSynced} onCheckedChange={(c) => setIncludeNonSynced(c === true)} aria-label="Include non-synced clubs" />
            Include non-synced clubs
          </label>
        </div>

        {loading ? (
          <SkeletonText lines={8} />
        ) : (
          <div>
            <div className="overflow-x-auto rounded-2lg border border-separator-border">
              <table className="w-full text-body-medium">
                <thead className="text-start">
                  <tr>
                    <th scope="col" className={cx(agTh, "min-w-56")}>Club</th>
                    <th scope="col" className={cx(agTh, "text-center")}>Total Members</th>
                    <th scope="col" className={cx(agTh, "text-right")}>Offline Rate</th>
                    <th scope="col" className={cx(agTh, "text-right")}>Offline Amount</th>
                    {Array.from({ length: maxOfflineAccountCols }, (_, i) => (
                      <Fragment key={`off-${i}`}>
                        <th scope="col" className={cx(agTh, "text-right whitespace-nowrap")}>Off. A/C {i + 1} Amount</th>
                        <th scope="col" className={cx(agTh, "text-center whitespace-nowrap")}>Off. A/C {i + 1} Status</th>
                      </Fragment>
                    ))}
                    <th scope="col" className={cx(agTh, "text-right")}>Offline Paid</th>
                    <th scope="col" className={cx(agTh, "text-right")}>Online Rate</th>
                    <th scope="col" className={cx(agTh, "text-right")}>Online Amount</th>
                    {Array.from({ length: maxOnlineAccountCols }, (_, i) => (
                      <Fragment key={`on-${i}`}>
                        <th scope="col" className={cx(agTh, "text-right whitespace-nowrap")}>On. A/C {i + 1} Amount</th>
                        <th scope="col" className={cx(agTh, "text-center whitespace-nowrap")}>On. A/C {i + 1} Status</th>
                      </Fragment>
                    ))}
                    <th scope="col" className={cx(agTh, "text-right")}>Online Paid</th>
                    <th scope="col" className={cx(agTh, "text-right")}>Total Paid</th>
                    <th scope="col" className={cx(agTh, "text-center")}>Payment Type</th>
                    <th scope="col" className={cx(agTh, "")}>Status</th>
                    <th scope="col" className={cx(agTh, "")}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((r) => !r.isSyncedFromRotaryOrg ? (
                    // Non-sync club (no members synced from Rotary.org) — nothing to bill. Show one message
                    // spanning Total Members → Action instead of the empty numeric/action columns.
                    <tr key={r.clubDuesClubId} className="bg-background-secondary-default">
                      <td className={cx(agTd, "tabular-nums align-top")}>
                        {r.clubName}
                        <span className="ms-2" title="This club is not synced from Rotary.org"><Chip variant="caption" color="orange">non-sync</Chip></span>
                        {/* Phone: the spanning cell would sit off-screen, so the note goes under the name. */}
                        <p className="m-0 mt-1 max-w-[16rem] whitespace-normal text-caption-regular text-text-secondary sm:hidden">Not synced from Rotary.org, so no members to bill. Sync this club first.</p>
                      </td>
                      <td colSpan={10 + maxOfflineAccountCols * 2 + maxOnlineAccountCols * 2} className={cx(agTd, "hidden text-text-secondary sm:table-cell")}>
                        This club is not synced from Rotary.org, so it has no members to bill: sync this club first to track its dues.
                      </td>
                    </tr>
                  ) : (
                    <tr key={r.clubDuesClubId}>
                      <td className={cx(agTd, "tabular-nums")}>
                        {r.clubName}
                        {r.hasPendingApproval && <span className="ms-2"><Chip variant="caption" color="blue">pending approval</Chip></span>}
                      </td>
                      <td className={cx(agTd, "tabular-nums text-center")} title={`${r.paidCount} paid + ${r.unpaidCount} pending`}>{r.paidCount}+{r.unpaidCount}</td>
                      <td className={cx(agTd, "tabular-nums text-right")}>
                        <div className="flex items-center justify-end gap-1">
                          <Input className="h-8 w-20" type="number" min="0" step="0.01" value={offlineRateEdits[r.clubDuesClubId] ?? String(r.offlinePerMemberRate)}
                            onChange={(e) => setOfflineRateEdits((p) => ({ ...p, [r.clubDuesClubId]: moneyText(e.target.value) }))} />
                          {offlineRateEdits[r.clubDuesClubId] != null && offlineRateEdits[r.clubDuesClubId] !== String(r.offlinePerMemberRate) && (
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => saveOfflineRate(r)}><Check className="h-4 w-4" /></Button>
                          )}
                        </div>
                      </td>
                      <td className={cx(agTd, "tabular-nums text-right font-medium")}>{r.paidOnline === true ? "-" : `${cur}${Number(r.offlineAmount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                      {Array.from({ length: maxOfflineAccountCols }, (_, i) => {
                        const acc = r.paidOnline === true ? undefined : r.offlineAccountBreakdown?.[i];
                        return (
                          <Fragment key={`off-${i}`}>
                            <td className={cx(agTd, "tabular-nums text-right whitespace-nowrap")}>
                              {acc ? `${cur}${Number(acc.amount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "-"}
                            </td>
                            <td className={cx(agTd, "tabular-nums text-center whitespace-nowrap")} title={acc?.accountLabel || ""}>
                              {acc ? (
                                <Chip variant="caption" color={acc.isPaid ? "lime" : "rose"}>{acc.isPaid ? "Paid" : "Unpaid"}</Chip>
                              ) : "-"}
                            </td>
                          </Fragment>
                        );
                      })}
                      <td className={cx(agTd, "tabular-nums text-right")}>{r.paidOnline === true ? "-" : `${cur}${Number(r.offlinePaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                      <td className={cx(agTd, "tabular-nums text-right")}>
                        <div className="flex items-center justify-end gap-1">
                          <Input className="h-8 w-20" type="number" min="0" step="0.01" value={onlineRateEdits[r.clubDuesClubId] ?? String(r.onlinePerMemberRate)}
                            onChange={(e) => setOnlineRateEdits((p) => ({ ...p, [r.clubDuesClubId]: moneyText(e.target.value) }))} />
                          {onlineRateEdits[r.clubDuesClubId] != null && onlineRateEdits[r.clubDuesClubId] !== String(r.onlinePerMemberRate) && (
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => saveOnlineRate(r)}><Check className="h-4 w-4" /></Button>
                          )}
                        </div>
                      </td>
                      <td className={cx(agTd, "tabular-nums text-right font-medium")}>{r.paidOnline === false ? "-" : `${cur}${Number(r.onlineAmount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                      {Array.from({ length: maxOnlineAccountCols }, (_, i) => {
                        const acc = r.paidOnline === false ? undefined : r.onlineAccountBreakdown?.[i];
                        return (
                          <Fragment key={`on-${i}`}>
                            <td className={cx(agTd, "tabular-nums text-right whitespace-nowrap")}>
                              {acc ? `${cur}${Number(acc.amount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "-"}
                            </td>
                            <td className={cx(agTd, "tabular-nums text-center whitespace-nowrap")} title={acc?.accountLabel || ""}>
                              {acc ? (
                                <Chip variant="caption" color={acc.isPaid ? "lime" : "rose"}>{acc.isPaid ? "Paid" : "Unpaid"}</Chip>
                              ) : "-"}
                            </td>
                          </Fragment>
                        );
                      })}
                      <td className={cx(agTd, "tabular-nums text-right")}>{r.paidOnline === false ? "-" : `${cur}${Number(r.onlinePaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                      <td className={cx(agTd, "tabular-nums text-right")}>{cur}{Number(r.totalPaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className={cx(agTd, "tabular-nums text-center")}>{r.paidOnline == null ? "-" : r.paidOnline ? "Online" : "Offline"}</td>
                      <td className={agTd}><Chip variant="caption" color={r.status === "Fully Paid" ? "lime" : r.status === "Partial" ? "orange" : "rose"}>{r.status}</Chip></td>
                      <td className={cx(agTd, "tabular-nums whitespace-nowrap")}>
                        <div className="flex gap-1 flex-nowrap">
                          <Button size="sm" variant="outline" disabled={r.unpaidCount === 0} onClick={() => setOfflineFor(r)}>Offline</Button>
                          {r.lastOfflinePaymentId && <Button size="sm" variant="ghost" onClick={() => setEditOffline({ club: r, paymentId: r.lastOfflinePaymentId! })} title="Edit offline payment"><Pencil className="h-4 w-4" /></Button>}
                          {r.hasPendingApproval && <Button size="sm" onClick={() => setApproveFor(r)}>Review</Button>}
                          {notifyEmail && r.lastPaidPaymentId && <Button size="sm" variant="ghost" onClick={() => receipt(r)} title="Send receipt"><Receipt className="h-4 w-4" /></Button>}
                          <Button size="sm" variant="ghost" className="hidden" onClick={() => setSplitFor({ club: r, isOnline: true })} title={r.hasClubVendorSplit ? "Per-club online split" : "Set per-club online split"}>
                            <Split className={`h-4 w-4 ${r.hasClubVendorSplit ? "text-primary" : ""}`} />
                          </Button>
                          <Button size="sm" variant="ghost" className="hidden" onClick={() => setSplitFor({ club: r, isOnline: false })} title={r.hasClubVendorSplit ? "Per-club offline split" : "Set per-club offline split"}>
                            <Split className={`h-4 w-4 rotate-90 ${r.hasClubVendorSplit ? "text-primary" : ""}`} />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => copyLink(r)} title="Copy 3-hour pay link"><Link2 className="h-4 w-4" /></Button>
                          {r.status === "Fully Paid" ? (
                            // Fully paid — nothing left to remind about. Receipt is already offered above
                            // (lastPaidPaymentId); reminder buttons would just be noise/confusing here.
                            null
                          ) : (
                            <>
                              {notifyEmail && <Button size="sm" variant="ghost" onClick={() => remind(r)} title="Send email reminder"><Bell className="h-4 w-4" /></Button>}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={11 + maxOfflineAccountCols * 2 + maxOnlineAccountCols * 2} className={cx(agTd, "py-10 text-center text-text-secondary")}>No clubs match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
            {filtered.length > PAGE_SIZE && (
              <div className="pt-4"><Pagination page={page} totalPages={totalPages} totalCount={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} /></div>
            )}
          </div>
        )}
        </AgCard>
      </div>

      {offlineFor && (
        <OfflineDialog cur={cur} duesId={duesId} club={offlineFor} onClose={() => setOfflineFor(null)}
          onDone={() => { setOfflineFor(null); setSuccess("Offline payment recorded."); load(); }} onError={setError} />
      )}
      {editOffline && (
        <OfflineDialog cur={cur} duesId={duesId} club={editOffline.club} editPaymentId={editOffline.paymentId} onClose={() => setEditOffline(null)}
          onDone={() => { setEditOffline(null); setSuccess("Offline payment updated."); load(); }} onError={setError} />
      )}
      {approveFor && approveFor.pendingPaymentId && (
        <ApproveDialog cur={cur} club={approveFor} onClose={() => setApproveFor(null)}
          onDone={(msg) => { setApproveFor(null); setSuccess(msg); load(); }} onError={setError} />
      )}
      {splitFor && (
        <SplitDialog cur={cur} duesId={duesId} club={splitFor.club} isOnline={splitFor.isOnline} routeAccounts={routeAccounts} onClose={() => setSplitFor(null)}
          onDone={() => { setSplitFor(null); setSuccess("Per-club split saved."); load(); }} onError={setError} />
      )}

      <SuccessAlert open={!!success} title="Success" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />

      <AlertModal
        open={!!bulkConfirmChannel}
        icon={Send}
        iconClassName="text-orange-600"
        title="Send Email Reminder to All Clubs"
        description="Send an email reminder to every unpaid club in this campaign? This cannot be undone."
        confirmLabel="Send"
        confirmClassName="bg-accent-700 text-white hover:bg-accent-700"
        onConfirm={async () => {
          setBulkConfirmChannel(null);
          try {
            await bulkClubDuesReminder(duesId);
            setSuccess("Email reminders sent to all unpaid clubs.");
          } catch { setError("Failed."); }
        }}
        cancelLabel="Cancel"
        onCancel={() => setBulkConfirmChannel(null)}
      />
    </ProtectedRoute>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-background-primary-default rounded-2lg border border-border-button-default w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="m-0 text-headline-semibold text-text-primary">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function OfflineDialog({ cur, duesId, club, editPaymentId, onClose, onDone, onError }: { cur: string; duesId: number; club: ClubRow; editPaymentId?: number; onClose: () => void; onDone: () => void; onError: (m: string) => void }) {
  const [transactionType, setType] = useState("1");
  const [transactionId, setTid] = useState("");
  const [remark, setRemark] = useState("");
  const [accounts, setAccounts] = useState<ClubDuesOfflineAccountOption[]>([]);
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);
  const isEdit = !!editPaymentId;

  useEffect(() => {
    getClubDuesOfflineAccounts(duesId, club.fkClubId).then(setAccounts).catch(() => {});
  }, [duesId, club.fkClubId]);

  useEffect(() => {
    if (editPaymentId) {
      getClubDuesOfflineDetails(editPaymentId).then((d: any) => {
        setType(d.transactionType || "1");
        setTid(d.transactionId || "");
        setRemark(d.remark || "");
        setAccountId(d.fkRouteAccountId ? String(d.fkRouteAccountId) : "");
      }).catch(() => {});
    }
  }, [editPaymentId]);

  const selectedAccount = accounts.find((a) => a.fkRouteAccountId === Number(accountId));

  const submit = async () => {
    if (!isEdit && accounts.length > 0 && !accountId) { onError("Select which account this payment went into."); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("FkClubId", String(club.fkClubId));
      if (accountId) fd.append("FkRouteAccountId", accountId);
      fd.append("TransactionType", transactionType);
      fd.append("TransactionId", transactionId);
      fd.append("Remark", remark);
      fd.append("SendReceiptEmail", "true");
      if (isEdit) await updateClubDuesOffline(editPaymentId!, fd);
      else await recordClubDuesOffline(duesId, fd);
      onDone();
    } catch (e: any) { onError(e?.response?.data?.message || "Failed."); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${isEdit ? "Edit" : "Record"} offline payment: ${club.clubName}`} onClose={onClose}>
      {isEdit && <p className="text-xs text-status-orange-text">Saving a pending payment also approves it.</p>}
      {accounts.length > 0 && (
        <div className="space-y-2">
          <Label>Account</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger><SelectValue placeholder="Which bank account did this go into?" /></SelectTrigger>
            <SelectContent>
              {accounts.map((a) => <SelectItem key={a.fkRouteAccountId} value={String(a.fkRouteAccountId)}>{a.accountLabel}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {!isEdit && (accounts.length === 0 || accountId) && (
        <p className="text-sm text-text-secondary">
          Amount: <b>{cur}{Number(accounts.length === 0 ? club.unpaidCount * club.offlinePerMemberRate : selectedAccount?.amount ?? 0).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>.
        </p>
      )}
      <div className="space-y-2">
        <Label>Mode</Label>
        <Select value={transactionType} onValueChange={setType}>
          <SelectTrigger aria-label="Payment type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Cash</SelectItem><SelectItem value="2">Cheque</SelectItem><SelectItem value="3">NEFT</SelectItem><SelectItem value="4">UPI</SelectItem><SelectItem value="5">Other</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2"><Label>Transaction / reference</Label><Input value={transactionId} onChange={(e) => setTid(e.target.value)} /></div>
      <div className="space-y-2"><Label>Remark</Label><Input value={remark} onChange={(e) => setRemark(e.target.value)} /></div>
      <div className="flex gap-2 justify-end">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy && <RotaryLoader size="sm" />}{isEdit ? "Save changes" : "Record as paid"}</Button>
      </div>
    </Modal>
  );
}

function SplitDialog({ cur, duesId, club, isOnline, routeAccounts, onClose, onDone, onError }: { cur: string; duesId: number; club: ClubRow; isOnline: boolean; routeAccounts: RazorpayRouteAccount[]; onClose: () => void; onDone: () => void; onError: (m: string) => void }) {
  const [amountType, setAmountType] = useState("2"); // 1=amount, 2=percentage
  const [rows, setRows] = useState<{ routeAccountId: string; value: string }[]>([{ routeAccountId: "", value: "" }]);
  const [busy, setBusy] = useState(false);
  const rate = Number(isOnline ? club.onlinePerMemberRate : club.offlinePerMemberRate) || 0;

  useEffect(() => {
    getClubDuesClubVendors(duesId, club.fkClubId).then((vs: any[]) => {
      const channelRows = (vs || []).filter((v) => (v.isOnline !== false) === isOnline);
      if (channelRows.length > 0) {
        // stored as percentage; show as % (amount mode reconstruct not needed — default to %)
        setAmountType("2");
        setRows(channelRows.map((v) => ({ routeAccountId: String(v.fkRouteAccountId), value: v.splitPercentage ? String(v.splitPercentage) : "" })));
      }
    }).catch(() => {});
  }, [duesId, club.fkClubId, isOnline]);

  const filled = rows.filter((r) => r.routeAccountId && Number(r.value) > 0);
  const total = rows.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const target = amountType === "2" ? 100 : rate;
  const ok = filled.length === 0 || Math.abs(total - target) < 0.01;
  const update = (i: number, f: "routeAccountId" | "value", v: string) => setRows((p) => p.map((r, idx) => (idx === i ? { ...r, [f]: v } : r)));

  const save = async () => {
    if (filled.length > 0 && !ok) { onError(amountType === "2" ? "Percentages must total 100%." : `Amounts must total ${cur}${rate}.`); return; }
    setBusy(true);
    try {
      const vendors = filled.map((r) => {
        const acc = routeAccounts.find((x) => x.id === Number(r.routeAccountId));
        const val = Number(r.value);
        return {
          fkRouteAccountId: Number(r.routeAccountId),
          accountId: acc?.accountId || "",
          splitPercentage: amountType === "2" ? val : (rate > 0 ? (val / rate) * 100 : 0),
          splitAmount: amountType === "1" ? val : 0,
        };
      });
      await saveClubDuesClubVendors(duesId, club.fkClubId, JSON.stringify(vendors), isOnline);
      onDone();
    } catch (e: any) { onError(e?.response?.data?.message || "Failed."); } finally { setBusy(false); }
  };

  return (
    <Modal title={`${isOnline ? "Online" : "Offline"} split: ${club.clubName}`} onClose={onClose}>
      <p className="text-sm text-text-secondary">Overrides the campaign&apos;s {isOnline ? "online" : "offline"} split for this club only (rate {currencySymbol()}{rate}/member). Clear all to use the campaign default.</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Label>Split by</Label>
        <div role="group" aria-label="Split by" className="inline-flex rounded-md border overflow-hidden text-sm">
          <button type="button" onClick={() => setAmountType("2")} className={`px-3 py-1 ${amountType === "2" ? "bg-button-primary text-text-white" : "bg-background-primary-default"}`}>Percentage</button>
          <button type="button" onClick={() => setAmountType("1")} className={`px-3 py-1 ${amountType === "1" ? "bg-button-primary text-text-white" : "bg-background-primary-default"}`}>Amount</button>
        </div>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="flex gap-2 items-center">
          <Select value={row.routeAccountId} onValueChange={(v) => update(i, "routeAccountId", v)}>
            <SelectTrigger className="flex-1"><SelectValue placeholder="Select account" /></SelectTrigger>
            <SelectContent>
              {routeAccounts.map((a) => <SelectItem key={a.id} value={String(a.id)}>••••{a.bankAccountLast4 || "----"} · Bank code {a.bankIfsc || "N/A"}: {a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="w-24"><Input type="number" value={row.value} onChange={(e) => update(i, "value", e.target.value)} placeholder={amountType === "2" ? "%" : cur} /></div>
          <Button variant="ghost" size="icon" onClick={() => setRows((p) => (p.length > 1 ? p.filter((_, idx) => idx !== i) : p))} disabled={rows.length === 1}><X className="h-4 w-4" /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={() => setRows((p) => [...p, { routeAccountId: "", value: "" }])}><Plus className="mr-1 h-4 w-4" />Add</Button>
        {filled.length > 0 && <span className={`text-sm ${ok ? "text-green-600" : "text-red-600"}`}>Total: {amountType === "2" ? `${total}% / 100%` : `${cur}${total} / ${cur}${rate}`}</span>}
      </div>
      <div className="flex gap-2 justify-end">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{busy && <RotaryLoader size="sm" />}Save</Button>
      </div>
    </Modal>
  );
}

function ApproveDialog({ cur, club, onClose, onDone, onError }: { cur: string; club: ClubRow; onClose: () => void; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (club.pendingPaymentId) getClubDuesOfflineDetails(club.pendingPaymentId).then(setDetail).catch(() => {});
  }, [club.pendingPaymentId]);

  const decide = async (isApproved: boolean) => {
    // A rejection must carry a reason; approval needs nothing. Validate here on the dialog.
    if (!isApproved && !reason.trim()) { setReasonErr(true); return; }
    setBusy(true);
    try {
      const res = await approveClubDuesPayment(club.pendingPaymentId!, { isApproved, rejectionReason: reason.trim() });
      onDone(res?.alreadyHandled ? res.message : isApproved ? "Approved." : "Rejected.");
    } catch (e: any) { onError(e?.response?.data?.message || "Failed."); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Review offline payment: ${club.clubName}`} onClose={onClose}>
      <p className="text-sm text-text-secondary">
        Amount: <b>{cur}{Number(detail?.amount ?? club.unpaidCount * club.offlinePerMemberRate).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>{" "}
        for {detail?.memberCountCovered ?? club.unpaidCount} member(s).
      </p>
      <p className="text-sm text-text-secondary">Account: <b>{detail?.accountLabel || "-"}</b></p>
      <div className="space-y-1">
        <Label>Rejection reason <span className="text-text-secondary">(required only to reject)</span></Label>
        <Input value={reason} onChange={(e) => { setReason(e.target.value); if (reasonErr) setReasonErr(false); }}
          className={reasonErr ? "border-red-500" : ""} placeholder="Why is this being rejected?" />
        {reasonErr && <p className="text-xs text-red-600">Please enter a reason to reject this payment.</p>}
      </div>
      <div className="flex gap-2 justify-end">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button variant="destructive" onClick={() => decide(false)} disabled={busy}>Reject</Button>
        <Button onClick={() => decide(true)} disabled={busy}>{busy && <RotaryLoader size="sm" />}Approve</Button>
      </div>
    </Modal>
  );
}
