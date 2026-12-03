"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import {
  getClubDuesOfficerClubs, getClubDuesOfficerSnapshot, payClubDuesOfficer,
  verifyClubDuesOfficer, getClubDuesOfficerPayLink, recordClubDuesOfficerOffline,
  getClubDuesOfficerOfflineAccounts, ClubDuesOfflineAccountOption,
} from "@/services/api";
import { getCurrencySymbol } from "@/lib/currency";
import { RiLink, RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgCard, AgPage, AgPill, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";

import { appLocale, defaultCurrency } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
declare global { interface Window { Razorpay?: any } }

// Native file picker kept (no BoardUI field that just holds a File); its button styled like a secondary Button.
const fileInputClass = "text-body-regular text-text-secondary file:me-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-border-button-default file:bg-background-primary-default file:px-2 file:py-1 file:text-body-medium file:text-text-primary";

interface OfficerClub {
  duesId: number;
  clubId: number;
  clubName?: string;
  purpose?: string;
  rotaryYear?: string;
  districtNumber?: string;
}

export default function ClubAdminClubDuesPage() {
  const [clubs, setClubs] = useState<OfficerClub[]>([]);
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the club open on this dashboard (user 2026-10-08): an officer of another club
  // must not see that club's dues while viewing this one.
  const { selectedClubId } = useAuth();
  const { overview } = useClubAdminCache();
  const openClubId = selectedClubId ?? overview?.club?.clubId ?? null;
  // Snapshots the dues cards have loaded, for the hero figures (summed over the club's open campaigns).
  const [snaps, setSnaps] = useState<Record<string, any>>({});
  const onLoaded = useCallback((key: string, d: any) => setSnaps((p) => ({ ...p, [key]: d })), []);

  useEffect(() => {
    (async () => {
      try { setClubs(await getClubDuesOfficerClubs()); }
      catch (e: any) { setError(e?.response?.data?.message || "Failed to load district dues."); }
      finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <div className="flex justify-center py-20"><ListPageSkeleton /></div>;
  const shown = openClubId ? clubs.filter((c) => c.clubId === openClubId) : [];

  const loaded = shown.map((c) => snaps[`${c.duesId}-${c.clubId}`]).filter(Boolean);
  const sum = (k: string) => loaded.reduce((t, d) => t + Number(d[k] ?? 0), 0);
  const members = sum("memberCount");
  const paid = sum("paidCount");
  const heroCur = getCurrencySymbol(loaded[0]?.currency);
  const first = shown[0];

  return (
    <AgPage>
      <AgHero
        chips={<>
          {first?.districtNumber && <HeroChip>District {first.districtNumber}</HeroChip>}
          {first?.rotaryYear && <HeroChip>RY {first.rotaryYear}</HeroChip>}
          <HeroChip dot={shown.length ? "#F7A81B" : undefined}>{shown.length ? (shown.length === 1 ? "1 campaign open" : `${shown.length} campaigns open`) : "No campaign open"}</HeroChip>
        </>}
        title="District Dues"
        lead="Pay your club's district dues. Amount due = unpaid members × rate."
      >
        <HeroTile label="Members billed" value={loaded.length ? members.toLocaleString(appLocale()) : "-"} sub="In the open campaign" />
        <HeroTile label="Paid" value={loaded.length ? paid.toLocaleString(appLocale()) : "-"} sub={members > 0 ? `${Math.round((paid / members) * 100)}% of members` : "Members paid so far"} />
        <HeroTile label="Rate / member" value={loaded.length === 1 ? `${heroCur}${loaded[0].perMemberRate}` : "-"} sub={loaded.length > 1 ? "Differs by campaign" : "Set by the district"} />
        <HeroTile label="Amount due" value={loaded.length ? `${heroCur}${sum("amountOwed").toLocaleString(appLocale())}` : "-"} sub="Offline amount, before any online fee" />
      </AgHero>

      {shown.length === 0 ? (
        <AgCard>
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">No district dues to pay</h2>
            <p className="m-0 mt-1 max-w-[620px] text-body-regular text-text-secondary">
              No active district dues campaign for this club, or you are not its office bearer.
            </p>
            <p className="m-0 mt-3 max-w-[620px] text-body-regular text-text-secondary">
              When the district opens a dues campaign, the club&apos;s office bearers see the members billed, who has paid,
              the rate per member and the amount owed here, and can pay online, record an offline payment or share a pay link.
            </p>
          </div>
        </AgCard>
      ) : (
        <div className="flex flex-col gap-4">
          {shown.map((c) => (
            <ClubDuesCard key={`${c.duesId}-${c.clubId}`} club={c} onSuccess={setSuccess} onError={setError} onLoaded={onLoaded} />
          ))}
        </div>
      )}

      <SuccessAlert open={!!success} title="Success" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}

function ClubDuesCard({ club, onSuccess, onError, onLoaded }: { club: OfficerClub; onSuccess: (m: string) => void; onError: (m: string) => void; onLoaded: (key: string, d: any) => void }) {
  const [data, setData] = useState<any>(null);
  const cur = getCurrencySymbol(data?.currency); // sign only - the charge stays INR
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [showOffline, setShowOffline] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await getClubDuesOfficerSnapshot(club.duesId, club.clubId);
      setData(d);
      onLoaded(`${club.duesId}-${club.clubId}`, d);
    }
    catch (e: any) { onError(e?.response?.data?.message || "Failed to load dues."); }
    finally { setLoading(false); }
  }, [club.duesId, club.clubId, onError, onLoaded]);

  useEffect(() => { load(); }, [load]);

  const payOnline = async () => {
    setPaying(true);
    try {
      const res = await payClubDuesOfficer(club.duesId, club.clubId);
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = () => resolve(); s.onerror = () => reject();
          document.body.appendChild(s);
        });
      }
      const rzp = new window.Razorpay({
        key: res.keyId,
        order_id: res.razorpayOrderId,
        amount: res.amountPaise,
        currency: defaultCurrency(),
        name: data?.purpose || "District Dues",
        description: `${data?.clubName || club.clubName}: District ${data?.districtNumber || club.districtNumber}`,
        prefill: { name: res.customerName || "", email: res.customerEmail || "", contact: res.customerPhone || "" },
        handler: async (r: any) => {
          try {
            const v = await verifyClubDuesOfficer(club.duesId, club.clubId, {
              paymentId: res.paymentId,
              razorpayOrderId: r.razorpay_order_id,
              razorpayPaymentId: r.razorpay_payment_id,
              razorpaySignature: r.razorpay_signature,
            });
            if (v.isSuccess) { onSuccess(`Payment received for ${data?.clubName || club.clubName}.`); load(); }
            else onError("Payment could not be verified.");
          } catch { onError("Payment verification failed."); }
          finally { setPaying(false); }
        },
        modal: { ondismiss: () => setPaying(false) },
      });
      rzp.open();
    } catch (e: any) {
      onError(e?.response?.data?.message || "Payment could not be started.");
      setPaying(false);
    }
  };

  const copyLink = async () => {
    try {
      const res = await getClubDuesOfficerPayLink(club.duesId, club.clubId);
      await navigator.clipboard.writeText(res.url);
      onSuccess("Pay link copied. This link stays active and does not expire.");
    } catch { onError("Failed to generate link."); }
  };

  const paidPct = data?.memberCount > 0 ? Math.round((data.paidCount / data.memberCount) * 100) : 0;
  const money = (n: number) => `${cur}${Number(n).toLocaleString(appLocale())}`;

  return (
    <div className="flex flex-col gap-4">
      <AgCard>
        <AgSectionHead
          title={data?.clubName || club.clubName || "Club"}
          hint={`${data?.purpose || club.purpose || "District Dues"} · District ${data?.districtNumber || club.districtNumber} · ${club.rotaryYear}`}
          action={<Button size="small" variant="ghost" iconOnly leadingIcon={RiRefreshLine} onClick={load} title="Refresh" aria-label="Refresh" />}
        />

        {loading ? (
          <div className="grid gap-4 lg:grid-cols-12" aria-busy="true"><Skeleton className="h-40 rounded-2lg lg:col-span-7" /><Skeleton className="h-40 rounded-2lg lg:col-span-5" /></div>
        ) : !data ? null : data.isFullyPaid ? (
          <div className="flex flex-wrap items-center gap-3 rounded-2lg bg-background-secondary-default p-5">
            <AgPill tone="good">Fully paid</AgPill>
            <span className="text-body-medium text-text-primary">All members are fully paid. Nothing due.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="flex flex-col gap-4 lg:col-span-7">
              <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Members", data.memberCount],
                  ["Paid", data.paidCount],
                  ["Unpaid", data.unpaidCount],
                  ["Rate / member", `${cur}${data.perMemberRate}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-2lg bg-background-secondary-default p-4">
                    <dt className="text-body-medium text-text-secondary">{k}</dt>
                    <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between text-body-medium">
                  <span className="text-text-secondary">Members paid</span>
                  <span className="tabular-nums text-text-primary">{data.paidCount} of {data.memberCount} ({paidPct}%)</span>
                </div>
                <AgProgress value={paidPct} label="Members paid" />
              </div>
              {data.isPending && <div className="flex flex-wrap items-center gap-2"><AgPill tone="warn">Awaiting approval</AgPill><span className="text-body-medium text-text-secondary">An offline payment is already awaiting approval.</span></div>}
              {!data.isPending && data.lastRejectedDate != null && (
                <div className="rounded-lg bg-status-rose-background p-3 text-body-regular text-status-rose-text">
                  <span className="text-body-medium">Your last offline payment was rejected.</span>
                  {data.lastRejectedReason && <> Reason: {data.lastRejectedReason}.</>} Please resubmit.
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 rounded-2lg bg-accent-950 p-5 text-white lg:col-span-5">
              {data.onlineAmountOwed !== data.amountOwed ? (
                <div className="grid grid-cols-2 gap-3">
                  <div><div className="text-body-medium text-accent-300">Offline amount</div><div className="text-title-1-medium tabular-nums">{money(data.amountOwed)}</div></div>
                  <div><div className="text-body-medium text-accent-300">Online amount{data.onlineSurchargePercent > 0 ? ` (+${data.onlineSurchargePercent}%)` : ""}</div><div className="text-title-1-medium tabular-nums">{money(data.onlineAmountOwed)}</div></div>
                </div>
              ) : (
                <div><div className="text-body-medium text-accent-300">Amount due</div><div className="text-display-4-medium tabular-nums">{money(data.amountOwed)}</div></div>
              )}
              <div className="flex flex-col gap-2">
                {(data.modeOfPayment === 1 || data.modeOfPayment === 3) && (
                  <Button onClick={payOnline} disabled={paying}>
                    {paying && <Spinner size="sm" aria-hidden className="me-1.5 text-white" />}Pay {cur}{Number(data.onlineAmountOwed).toLocaleString(appLocale())} online
                  </Button>
                )}
                {(data.modeOfPayment === 2 || data.modeOfPayment === 3) && (
                  <Button variant="secondary" onClick={() => setShowOffline((v) => !v)}>Record offline payment</Button>
                )}
                <Button variant="secondary" size="small" leadingIcon={RiLink} onClick={copyLink}>Copy 3-hour pay link</Button>
              </div>
            </div>
          </div>
        )}
      </AgCard>

      {data && !data.isFullyPaid && showOffline && (
        <OfflineForm cur={cur} duesId={club.duesId} clubId={club.clubId} amountOwed={data.amountOwed}
          onDone={() => { setShowOffline(false); onSuccess("Submitted for approval. The district will review it."); load(); }}
          onError={onError} />
      )}
    </div>
  );
}

function OfflineForm({ cur, duesId, clubId, amountOwed, onDone, onError }: { cur: string; duesId: number; clubId: number; amountOwed: number; onDone: () => void; onError: (m: string) => void }) {
  const [mode, setMode] = useState("1");
  const [ref, setRef] = useState("");
  const [remark, setRemark] = useState("");
  const [accounts, setAccounts] = useState<ClubDuesOfflineAccountOption[]>([]);
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getClubDuesOfficerOfflineAccounts(duesId, clubId).then(setAccounts).catch(() => {});
  }, [duesId, clubId]);

  const selectedAccount = accounts.find((a) => a.fkRouteAccountId === Number(accountId));

  const submit = async () => {
    if (accounts.length > 0 && !accountId) { onError("Select which account this payment went into."); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      if (accountId) fd.append("FkRouteAccountId", accountId);
      fd.append("TransactionType", mode);
      fd.append("TransactionId", ref);
      fd.append("Remark", remark);
      if (file) fd.append("attachment", file);
      await recordClubDuesOfficerOffline(duesId, clubId, fd);
      onDone();
    } catch (e: any) { onError(e?.response?.data?.message || "Failed to submit."); } finally { setBusy(false); }
  };
  return (
    <AgCard>
      <AgSectionHead title="Record offline payment" hint="Offline payments are submitted for district approval before members are marked paid." />
      <div className="grid gap-4 sm:grid-cols-2">
        {accounts.length > 0 && (
          <Select label="Account" placeholder="Which bank account did this go into?" className="w-full"
            selectedKey={accountId || null} onSelectionChange={(k) => setAccountId(k == null ? "" : String(k))}>
            {accounts.map((a) => <SelectItem key={a.fkRouteAccountId} id={String(a.fkRouteAccountId)}>{a.accountLabel}</SelectItem>)}
          </Select>
        )}
        <Select label="Mode" className="w-full" selectedKey={mode} onSelectionChange={(k) => { if (k != null) setMode(String(k)); }}>
          <SelectItem id="1">Cash</SelectItem><SelectItem id="2">Cheque</SelectItem><SelectItem id="3">NEFT</SelectItem><SelectItem id="4">UPI</SelectItem><SelectItem id="5">Other</SelectItem>
        </Select>
        <Input label="Transaction / reference" value={ref} onChange={setRef} />
        <Input label="Remark" value={remark} onChange={setRemark} />
        <label className="flex flex-col gap-1.5 text-body-medium text-text-primary sm:col-span-2">Receipt (optional)
          <input type="file" className={fileInputClass} onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-separator-border pt-4">
        {(accounts.length === 0 || accountId) && (
          <p className="m-0 me-auto text-body-regular text-text-secondary">
            Amount: <b className="text-text-primary tabular-nums">{cur}{Number(accounts.length === 0 ? amountOwed : selectedAccount?.amount ?? 0).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
          </p>
        )}
        <Button onClick={submit} disabled={busy}>{busy && <Spinner size="sm" aria-hidden className="me-1.5 text-white" />}Submit for approval</Button>
      </div>
    </AgCard>
  );
}
