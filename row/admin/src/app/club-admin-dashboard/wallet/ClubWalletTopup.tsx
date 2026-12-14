"use client";

// Club admin view of the wallet top-up (owner 3 Dec: AG design on every club admin page). A UI fork of
// components/wallet/WalletTopup (still used by district admin): same API calls, pricing mirror, tax quote, Razorpay
// flow and messages; only the layout differs. Keep the logic in step with that file.
import { useCallback, useEffect, useState } from "react";
import { getClubCreditBalance, createWalletTopupOrder, verifyWalletTopup, walletQuote } from "@/services/api";
import { appLocale, currencySymbol } from "@/lib/appFormat";
import { checkoutReturnPath, sessionFrom, startCheckout } from "@/lib/checkout";
import CheckoutReturnNotice from "@/components/payments/CheckoutReturnNotice";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AgCard, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

// Client-side pricing MIRRORS the server (server is authoritative on the actual credit + charge).
const PRICING = {
  Email: { rate: 0.3, min: 10, label: "Email" },
} as const;

type CreditType = "Email";

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && (window as any).Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const inr = (n: number) => `${currencySymbol()}${n.toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ClubWalletTopup({ clubId }: { clubId: number }) {
  const scope = "club" as const;
  const [balance, setBalance] = useState<any>(null);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const creditType: CreditType = "Email";
  const [amount, setAmount] = useState<string>("1000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [gst, setGst] = useState(0);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const scopeId = clubId;
  const cfg = PRICING[creditType];
  const amt = parseFloat(amount) || 0;
  const belowMin = amt < cfg.min;
  const credits = amt > 0 ? Math.floor(amt / cfg.rate) : 0;
  const total = amt + gst;

  // The server sets the tax, so the screen shows the same total the checkout charges.
  useEffect(() => {
    if (belowMin) { setGst(0); setQuoteError(null); return; }
    let stale = false;
    const timer = setTimeout(() => {
      walletQuote(creditType, amt).then((q) => { if (!stale) { setGst(Number(q?.gstAmount ?? 0)); setQuoteError(q?.error ?? null); } }).catch(() => { if (!stale) setQuoteError(null); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [amt, belowMin, creditType]);

  const loadBalance = useCallback(async () => {
    if (!scopeId) return;
    setLoadingBalance(true);
    try {
      setBalance(await getClubCreditBalance(scopeId));
    } catch {
      setBalance(null);
    } finally {
      setLoadingBalance(false);
    }
  }, [scopeId]);

  useEffect(() => { loadBalance(); }, [loadBalance]);

  // Default the amount to the minimum whenever the credit type changes.
  useEffect(() => { setAmount(String(PRICING[creditType].min)); }, [creditType]);

  async function handlePay() {
    setError(null); setSuccess(null);
    if (!scopeId) { setError("Could not determine your club/district."); return; }
    if (belowMin) { setError(`Minimum top-up for ${cfg.label} is ${currencySymbol()}${cfg.min}.`); return; }
    setBusy(true);
    try {
      const order = await createWalletTopupOrder({
        scope, clubId: clubId ?? undefined, districtId: undefined, creditType, amount: amt, returnPath: checkoutReturnPath(),
      });
      if (sessionFrom(order)) { startCheckout(order); return; }
      const ok = await loadRazorpayScript();
      if (!ok) { setError("Could not load the payment gateway. Please try again."); setBusy(false); return; }

      const rzp = new (window as any).Razorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "ROW",
        description: `${creditType} credits top-up`,
        handler: async (resp: any) => {
          try {
            const v = await verifyWalletTopup({
              topupOrderId: order.topupOrderId,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            if (v.isSuccess) {
              setSuccess(`Payment successful: ${v.creditCount} ${creditType} credit(s) added to your wallet.`);
              await loadBalance();
            } else {
              setError(v.message || "Payment verification failed. If money was deducted it will reconcile shortly.");
            }
          } catch {
            setError("Payment verification failed. If money was deducted it will reconcile shortly.");
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
        theme: { color: "#17458f" },
      });
      rzp.on("payment.failed", () => { setError("Payment failed. Please try again."); setBusy(false); });
      rzp.open();
    } catch (e: any) {
      setError(e?.response?.data?.message || "Could not start the payment. Please try again.");
      setBusy(false);
    }
  }

  const emailRemaining = balance?.emailRemaining ?? 0;
  const row = "flex justify-between gap-3";

  return (
    <div className="flex flex-col gap-5">
      <CheckoutReturnNotice onPaid={loadBalance} />

      <AgHero
        chips={<><HeroChip dot="#5EEAD4">Email credits</HeroChip><HeroChip>Valid 1 year from purchase</HeroChip></>}
        title="Wallet & Credits"
        lead="Top up your club email notification credits."
      >
        <HeroTile label="Email balance" value={loadingBalance ? "…" : emailRemaining.toLocaleString(appLocale())} sub="credits remaining" />
        <HeroTile label="Price per credit" value={`${currencySymbol()}${cfg.rate.toFixed(2)}`} sub="plus tax, set at checkout" />
        <HeroTile label="Minimum top-up" value={`${currencySymbol()}${cfg.min}`} sub="per payment" />
      </AgHero>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-7">
          <AgSectionHead title="Add balance" hint="Enter how much to spend. Credits are worked out from the amount." />
          <Input
            label={`Amount (${currencySymbol()})`}
            hint={belowMin && amount !== "" ? undefined : `Minimum ${currencySymbol()}${cfg.min}`}
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={setAmount}
            isInvalid={belowMin && amount !== ""}
            errorMessage={`Minimum for ${cfg.label} is ${currencySymbol()}${cfg.min}.`}
            fieldClassName="sm:max-w-xs"
          />
          {quoteError && !belowMin && <div role="alert" className="mt-4 rounded-lg bg-status-rose-background p-3 text-body-regular text-status-rose-text">{quoteError}</div>}
          {error && <div role="alert" className="mt-4 rounded-lg bg-status-rose-background p-3 text-body-regular text-status-rose-text">{error}</div>}
          {success && <div role="status" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-background-secondary-default p-3 text-body-regular text-text-primary"><AgPill tone="good">Paid</AgPill>{success}</div>}
        </AgCard>

        <AgCard dark className="lg:col-span-5" ariaLabel="Order summary">
          <AgSectionHead dark title="Order summary" hint="Email credits top-up" />
          <div className="space-y-2.5 text-body-regular text-white">
            <div className={row}><span className="text-accent-300">Credits you&apos;ll receive</span><span className="tabular-nums">{credits.toLocaleString(appLocale())} {creditType}</span></div>
            <div className={row}><span className="text-accent-300">Amount</span><span className="tabular-nums">{inr(amt)}</span></div>
            <div className={row}><span className="text-accent-300">Tax</span><span className="tabular-nums">{inr(gst)}</span></div>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-white/15 pt-4">
            <span className="text-body-medium text-accent-300">Total payable</span>
            <span className="text-title-1-medium tabular-nums text-white">{inr(total)}</span>
          </div>
          <Button className="mt-5 w-full" variant="secondary" disabled={busy || belowMin || !!quoteError || !scopeId} onClick={handlePay}>
            {busy ? "Processing…" : `Pay ${inr(total)}`}
          </Button>
          <p className="m-0 mt-3 text-caption-1-medium text-accent-300">Credits are valid for 1 year from purchase.</p>
        </AgCard>
      </div>
    </div>
  );
}
