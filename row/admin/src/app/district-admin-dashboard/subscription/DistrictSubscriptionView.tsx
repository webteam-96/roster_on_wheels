"use client";

// District admin view of the district subscription (owner 3 Dec: AG design on every admin page). A UI fork of the
// district branch of components/subscriptions/SubscriptionPanel (layout copied from
// club-admin-dashboard/subscription/ClubSubscriptionView): same API calls, checkout return, lock reasons, buy rule and
// wording; only the layout differs. Keep the logic in step with SubscriptionPanel.
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgError, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, ClubAvatar, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { checkoutReturnPath, readCheckoutReturn, sessionFrom, startCheckout } from "@/lib/checkout";
import {
  buySubscription, getDistrictSubscription, getSubscriptionPrices,
  type DistrictSubscriptionStatus, type SubscriptionPrice, type SubscriptionTerm,
} from "@/services/api";

const getErrorMessage = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const LOCK_REASON: Record<string, string> = {
  subscription_required: "This area needs an active subscription.",
  club_subscription_required: "That feature is available with the Club subscription.",
  executives_only: "Under the District subscription only the club's executives on record with Rotary International can sign in.",
};

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

function formatMoney(p: SubscriptionPrice | undefined): string {
  if (!p) return "Price not set yet";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: p.currency }).format(p.amount); }
  catch { return `${p.amount} ${p.currency}`; }
}

/** One line on the state of a subscription, in words a buyer reads at a glance. */
function describe(term: SubscriptionTerm, graceDays: number): { label: string; tone: AgTone; dot: string; detail: string } {
  switch (term.state) {
    case "Active":
      return { label: "Active", tone: "good", dot: "#4ADE80", detail: `Runs until ${formatDate(term.termEnd)}.` };
    case "Grace":
      return {
        label: "Grace period", tone: "warn", dot: "#F7A81B",
        detail: `The term ended on ${formatDate(term.termEnd)}. Everything keeps working for ${graceDays} days after that date. Renew to avoid a lock.`,
      };
    case "Expired":
      return { label: "Expired", tone: "bad", dot: "#F87171", detail: `The term ended on ${formatDate(term.termEnd)}. Nothing was deleted. Renewing restores everything as it was.` };
    default:
      return { label: "Not subscribed", tone: "neutral", dot: "#94A3B8", detail: "No subscription yet." };
  }
}

export default function DistrictSubscriptionView({ ownerId }: { ownerId: number | null }) {
  const searchParams = useSearchParams();
  const lockReason = LOCK_REASON[searchParams?.get("locked") ?? ""];
  const [district, setDistrict] = useState<DistrictSubscriptionStatus | null>(null);
  const [prices, setPrices] = useState<SubscriptionPrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true); setError(null);
    try {
      const [status, priceList] = await Promise.all([getDistrictSubscription(ownerId), getSubscriptionPrices()]);
      setDistrict(status);
      setPrices(priceList);
    } catch (e) {
      setError(getErrorMessage(e, "The subscription could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [ownerId]);

  // Back from the hosted checkout. Runs once: the token leaves the address on the first read (ROW-65).
  useEffect(() => {
    readCheckoutReturn().then((outcome) => {
      if (!outcome) return;
      setNotice(outcome === "paid" ? "Payment received. The subscription is active."
        : outcome === "pending" ? "The payment is being confirmed. This page updates once it is."
        : "The payment did not go through. Nothing has changed. You can try again.");
    });
  }, []);

  // The status is read again once the outcome is known.
  useEffect(() => { load(); }, [load, notice]);

  const term: SubscriptionTerm | null = district;
  const graceDays = district?.graceDays ?? 30;
  const canBuy = district?.canBuy ?? false;
  const price = prices.find((p) => p.kind === "district");
  const working = term?.state === "Active" || term?.state === "Grace";
  const name = district ? `District ${district.districtNumber}` : "your district";
  const state = term ? describe(term, graceDays) : null;
  const flagged = district?.flaggedClubs ?? [];

  async function handleBuy() {
    if (!ownerId) return;
    setBusy(true); setError(null);
    try {
      const order = await buySubscription("district", ownerId, 0, checkoutReturnPath());
      if (sessionFrom(order)) { startCheckout(order); return; }
      setError("Online payment is not set up yet. Contact ROW support to activate the subscription.");
    } catch (e) {
      setError(getErrorMessage(e, "The payment could not be started."));
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          {state && <HeroChip dot={state.dot}>{state.label}</HeroChip>}
          {district && <HeroChip>{name}</HeroChip>}
        </>}
        title="District subscription"
        lead="Gives the district office its district modules, and the executives of every club access to club reporting."
      >
        <HeroTile label="Status" value={loading || !state ? "\u2026" : state.label} sub={term?.termEnd ? `Term end ${formatDate(term.termEnd)}` : "No term on file"} />
        <HeroTile label="Price" value={loading ? "\u2026" : formatMoney(price)} sub={price ? "per year" : "Published once this year's price is set"} />
        <HeroTile label="Clubs to follow up" value={loading ? "\u2026" : flagged.length} sub={flagged.length ? "Nobody invited yet" : "Every club has an invited executive"} />
      </AgHero>

      {lockReason && <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Locked"><AgPill tone="info">Locked</AgPill><p role="status" className="m-0 text-body-medium text-text-primary">{lockReason}</p></AgCard>}
      {notice && <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Payment"><AgPill tone="info">Payment</AgPill><p role="status" className="m-0 text-body-medium text-text-primary">{notice}</p></AgCard>}
      {error && (
        <div className="flex flex-col gap-2">
          <AgError message={error} />
          <div><Button variant="secondary" size="small" onClick={load}>Try again</Button></div>
        </div>
      )}

      <AgCard>
        <AgSectionHead title={name} hint={working ? "Renewing adds one year to the end of the current term." : "One year from the day of payment."} />
        {!ownerId ? (
          <p className="m-0 text-body-regular text-text-secondary">Open a district first, then come back to this page.</p>
        ) : loading || !term || !state ? (
          <div className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-6 w-40 rounded-lg" /><Skeleton className="h-5 w-2/3 rounded-lg" /></div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0 space-y-2">
              <AgPill tone={state.tone}>{state.label}</AgPill>
              <p className="m-0 max-w-[60ch] text-body-regular text-text-primary">{state.detail}</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 rounded-2lg bg-background-secondary-default p-5 md:min-w-[280px]">
              <p className="m-0 text-title-1-medium tabular-nums text-text-primary">
                {formatMoney(price)} {price && <span className="text-body-medium text-text-secondary">per year</span>}
              </p>
              <Button onClick={handleBuy} disabled={busy || !canBuy || !price}>
                {busy ? "Opening checkout" : working ? "Renew for one year" : "Subscribe"}
              </Button>
              {/* Without this the greyed-out button reads as broken (ROW-65). */}
              {!price && <p className="m-0 max-w-[36ch] text-caption-1-medium text-text-secondary">Subscriptions open once this year&apos;s price is published.</p>}
              {price && !canBuy && <p className="m-0 max-w-[36ch] text-caption-1-medium text-text-secondary">Only the District Governor, Governor-Elect or District Secretary can buy this.</p>}
            </div>
          </div>
        )}
      </AgCard>

      {flagged.length > 0 && (
        <AgCard>
          <AgSectionHead title="Clubs that need attention" hint="Nobody from these clubs was invited. Ask them to update My Rotary, then the nightly sync picks them up." />
          <AgTable label="Clubs that need attention">
            <thead><tr><th scope="col" className={agTh}>Club</th><th scope="col" className={agTh}>Reason</th><th scope="col" className={agTh}>Last checked</th></tr></thead>
            <tbody>
              {flagged.map((c, i) => (
                <tr key={c.clubId}>
                  <td className={agTd}><span className="flex items-center gap-3"><ClubAvatar name={c.clubName} index={i + 1} size={30} />{c.clubName}</span></td>
                  <td className={agTd}>{c.reason}</td>
                  <td className={`${agTd} whitespace-nowrap text-text-secondary`}>{c.syncedAt ? formatDate(c.syncedAt) : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      )}
    </div>
  );
}
