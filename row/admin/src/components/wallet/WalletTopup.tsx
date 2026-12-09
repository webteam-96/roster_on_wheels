"use client";

import { useCallback, useEffect, useState } from "react";
import { getClubCreditBalance, getDistrictCreditBalance, createWalletTopupOrder, verifyWalletTopup, walletQuote } from "@/services/api";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { checkoutReturnPath, sessionFrom, startCheckout } from "@/lib/checkout";
import CheckoutReturnNotice from "@/components/payments/CheckoutReturnNotice";
// Shown until the server's quote arrives; every figure on screen comes from GET /api/wallet/quote.
const PRICING = {
  Email: { min: 0, label: "Email" },
} as const;

type Quote = {
  creditCount: number; minAmount: number; gstAmount: number; totalAmount: number;
  pricePerCredit: number; platformChargePerCredit: number; providerCostPerCredit: number;
  processingFee: number; payableTotal: number; error?: string | null;
};

type CreditType = "Email";
type Scope = "club" | "district";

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

export default function WalletTopup({ scope, clubId, districtId }: { scope: Scope; clubId?: number | null; districtId?: number | null }) {
  const [balance, setBalance] = useState<any>(null);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const creditType: CreditType = "Email";
  const [amount, setAmount] = useState<string>("1000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);

  const scopeId = scope === "club" ? clubId : districtId;
  const cfg = { ...PRICING[creditType], min: quote?.minAmount ?? PRICING[creditType].min };
  const amt = parseFloat(amount) || 0;
  const belowMin = amt < cfg.min;
  const ok = quote != null && !quote.error;
  const credits = ok ? quote.creditCount : 0;
  const gst = ok ? Number(quote.gstAmount) : 0;
  const fee = ok ? Number(quote.processingFee) : 0;
  const total = ok ? Number(quote.payableTotal) : amt;

  // The server prices everything (credit rate, tax, card fee), so the screen shows what the checkout charges.
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      walletQuote(creditType, amt).then((q) => { if (!stale) setQuote(q as Quote); }).catch(() => {});
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [amt, creditType]);

  const loadBalance = useCallback(async () => {
    if (!scopeId) return;
    setLoadingBalance(true);
    try {
      const b = scope === "club" ? await getClubCreditBalance(scopeId) : await getDistrictCreditBalance(scopeId);
      setBalance(b);
    } catch {
      setBalance(null);
    } finally {
      setLoadingBalance(false);
    }
  }, [scope, scopeId]);

  useEffect(() => { loadBalance(); }, [loadBalance]);


  async function handlePay() {
    setError(null); setSuccess(null);
    if (!scopeId) { setError("Could not determine your club/district."); return; }
    if (belowMin) { setError(`Minimum top-up for ${cfg.label} is ${currencySymbol()}${cfg.min}.`); return; }
    setBusy(true);
    try {
      const order = await createWalletTopupOrder({
        scope, clubId: clubId ?? undefined, districtId: districtId ?? undefined, creditType, amount: amt, returnPath: checkoutReturnPath(),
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

  return (
    <div className="max-w-3xl space-y-6">
      <CheckoutReturnNotice onPaid={loadBalance} />
      <div>
        <h1 className="text-2xl font-bold text-azure">Wallet &amp; Credits</h1>
        <p className="text-sm text-gray-500">Top up your {scope === "club" ? "club" : "district"} email notification credits.</p>
      </div>

      {/* Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border bg-card p-5">
          <div className="text-sm text-gray-500">Email balance</div>
          <div className="text-3xl font-bold text-blue-600">{loadingBalance ? "…" : emailRemaining}</div>
          <div className="text-xs text-gray-400">credits remaining</div>
        </div>
      </div>

      {/* Top-up card */}
      <div className="rounded-2xl border bg-card p-5 space-y-4">
        <div className="font-semibold text-gray-800">Add balance</div>

        {/* Amount */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Amount ({currencySymbol()}) <span className="text-gray-400">,  minimum {currencySymbol()}{cfg.min}</span></label>
          <input
            type="number"
            min={cfg.min}
            step={50}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-azure focus:outline-hidden"
          />
          {belowMin && amount !== "" && <p className="text-xs text-red-600">Minimum for {cfg.label} is {currencySymbol()}{cfg.min}.</p>}
        </div>

        {/* Breakdown */}
        <div className="rounded-lg bg-gray-50 border border-gray-200 p-4 text-sm space-y-1.5">
          <div className="flex justify-between"><span className="text-gray-600">Credits you&apos;ll receive</span><span className="font-semibold">{credits.toLocaleString(appLocale())} {creditType}</span></div>
          {ok && quote.pricePerCredit > 0 && (
            <div className="flex justify-between text-xs text-gray-500">
              <span>Per email: platform {currencySymbol()}{quote.platformChargePerCredit} + email provider {currencySymbol()}{quote.providerCostPerCredit}</span>
            </div>
          )}
          <div className="flex justify-between"><span className="text-gray-600">Amount</span><span>{inr(amt)}</span></div>
          {gst > 0 && <div className="flex justify-between"><span className="text-gray-600">Tax</span><span>{inr(gst)}</span></div>}
          {fee > 0 && <div className="flex justify-between"><span className="text-gray-600">Card processing fee</span><span>{inr(fee)}</span></div>}
          <div className="flex justify-between border-t border-gray-200 pt-1.5 font-semibold text-azure"><span>Total payable</span><span>{inr(total)}</span></div>
        </div>

        {error && <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3">{error}</div>}
        {success && <div className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm p-3">{success}</div>}

        <button
          type="button"
          disabled={busy || belowMin || !scopeId}
          onClick={handlePay}
          className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-azure text-white font-medium disabled:opacity-50"
        >
          {busy ? "Processing…" : `Pay ${inr(total)}`}
        </button>
        <p className="text-xs text-gray-400">Credits are valid for 1 year from purchase.</p>
      </div>
    </div>
  );
}
