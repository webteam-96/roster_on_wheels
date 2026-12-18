"use client";
import LocalAmountNote from "@/components/payments/LocalAmountNote";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { HintText } from "@/components/base/input/hint-text";
import { InputBase, TextField } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { RiCheckLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

/**
 * Club Admin › Buy / Renew Club Website (Razorpay).
 * --------------------------------------------------------------------------
 * Self-service purchase of the club's public website (rc<name>.example.org),
 * Yearly price and tax come from the server, which is authoritative on price, subdomain
 * rules, validity and provisioning; on payment the site is auto-provisioned.
 *
 * Flow (New):  subdomain → confirm URL (immutable) → reminder days → pay → result
 * Flow (Renew): reminder days → pay → result  (subdomain fixed, shown read-only)
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { useRouter } from "@/lib/curtainRouter";
import { useAuth } from "@/contexts/AuthContext";
import {
  getWebsiteQuote, checkWebsiteSubdomain, createWebsiteOrder, verifyWebsiteOrder,
} from "@/services/api";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { checkoutReturnPath, sessionFrom, startCheckout } from "@/lib/checkout";
import CheckoutReturnNotice from "@/components/payments/CheckoutReturnNotice";
type Step = "subdomain" | "confirm" | "reminder" | "pay" | "done";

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

const inr = (n: number) => `${currencySymbol()}${Number(n || 0).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "–");

function WebsitePurchasePageBody() {
  const { selectedClubId } = useAuth();
  const router = useRouter();

  const [quote, setQuote] = useState<any>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>("subdomain");
  const [subInput, setSubInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<{ available: boolean; reason?: string } | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [reminderDays, setReminderDays] = useState<string>("15");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  // Step changes run as a transition so AgTabSwap crossfades the step card; the stepper and summary stay still.
  const go = (next: Step) => startTransition(() => setStep(next));
  const isRenewal = quote?.orderType === "Renewal";
  const parentDomain = quote?.parentDomain || "example.org";
  const prefix = quote?.subdomainPrefix || "rc";

  const loadQuote = useCallback(async () => {
    if (!selectedClubId) return;
    setLoadingQuote(true); setLoadError(null);
    try {
      const q = await getWebsiteQuote(selectedClubId);
      setQuote(q);
      setStep(q.orderType === "Renewal" ? "reminder" : "subdomain");
      setReminderDays("15");
    } catch (e: any) {
      setLoadError(e?.response?.data?.message || "Could not load pricing. Please try again.");
    } finally {
      setLoadingQuote(false);
    }
  }, [selectedClubId]);

  useEffect(() => { loadQuote(); }, [loadQuote]);

  // Debounced subdomain availability check.
  useEffect(() => {
    if (isRenewal) return;
    setCheck(null);
    const v = subInput.trim();
    if (v.length < 3) return;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const r = await checkWebsiteSubdomain(v, selectedClubId ?? undefined);
        setCheck({ available: r.available, reason: r.reason });
      } catch {
        setCheck({ available: false, reason: "Could not check availability." });
      } finally {
        setChecking(false);
      }
    }, 500);
    return () => { clearTimeout(t); setChecking(false); };
  }, [subInput, isRenewal, selectedClubId]);

  function sanitize(v: string) {
    return v.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
  }

  const rem = parseInt(reminderDays, 10);
  const reminderValid = !Number.isNaN(rem) && rem >= 1 && rem <= 90;
  const subValid = subInput.length >= 3 && subInput.length <= 30 && check?.available === true;

  async function handlePay() {
    if (!selectedClubId || !quote) return;
    setError(null); setBusy(true);
    try {
      const order = await createWebsiteOrder({
        clubId: selectedClubId,
        subdomainInput: isRenewal ? undefined : subInput,
        reminderDays: rem,
        returnPath: checkoutReturnPath(),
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
        description: `${order.orderType === "Renewal" ? "Club website renewal" : "New club website"}: ${order.subdomain}.${parentDomain}`,
        handler: async (resp: any) => {
          try {
            const v = await verifyWebsiteOrder({
              websiteOrderId: order.websiteOrderId,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            if (v.isSuccess) {
              setResult(v); go("done");
              // Provisioning runs in the background — tell the global toast to start tracking it.
              try { window.dispatchEvent(new Event("rc-website-provisioning-started")); } catch { /* ignore */ }
            } else setError(v.message || "Payment verification failed. If money was deducted it will reconcile shortly.");
          } catch {
            setError("Payment verification failed. If money was deducted it will reconcile shortly.");
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
        theme: { color: "#17458F" },
      });
      rzp.on("payment.failed", () => { setError("Payment failed. Please try again."); setBusy(false); });
      rzp.open();
    } catch (e: any) {
      setError(e?.response?.data?.message || "Could not start the payment. Please try again.");
      setBusy(false);
    }
  }

  const backButton = (label: string) => (
    <Button variant="secondary" onClick={() => router.push("/club-admin-dashboard/my-club-website")}>{label}</Button>
  );

  if (!selectedClubId) return <AgCard className="text-body-regular text-text-secondary">Select a club to buy or renew its website.</AgCard>;
  if (loadingQuote) return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-4 lg:col-span-8">
        <Skeleton className="h-20 rounded-2lg" />
        <Skeleton className="h-16 rounded-2lg" />
        <Skeleton className="h-56 rounded-2lg" />
      </div>
      <Skeleton className="h-72 rounded-2lg lg:col-span-4" />
    </div>
  );
  if (loadError) return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<HeroChip dot="#F7A81B">Pricing not loaded</HeroChip>}
        title="Club Website"
        lead="Buy or renew your club's own website on your own domain."
        action={backButton("My Club Website")}
      >
        <HeroTile label="Website address" value="-" sub="Chosen in step 1" />
        <HeroTile label="Validity" value="-" sub="Set by the server quote" />
        <HeroTile label="Total payable" value="-" sub="Shown once pricing loads" />
      </AgHero>
      {/* One message for the failure: the reason from the API, then what the page does once it loads. */}
      <AgCard className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
        <div className="min-w-0" role="alert">
          <h2 className="m-0 text-headline-semibold text-text-primary">The purchase cannot start yet</h2>
          <p className="m-0 mt-1 text-body-medium text-status-rose-text">{loadError}</p>
          <p className="m-0 mt-1 max-w-[640px] text-body-regular text-text-secondary">
            Once pricing loads, this page walks you through four steps (address, confirm, expiry reminder, review and pay)
            with the order summary and total payable beside them.
          </p>
        </div>
        <Button onClick={loadQuote}>Try again</Button>
      </AgCard>
    </div>
  );

  // Active site with plenty of validity left: renewal isn't open yet.
  if (quote && quote.canPurchase === false) return (
    <AgHero
      chips={<HeroChip dot="#5EEAD4">Active</HeroChip>}
      title="Your club website is active"
      lead={quote.purchaseBlockedReason || "Renewal opens closer to expiry."}
      action={backButton("Go to My Club Website")}
    >
      <HeroTile label="Website" value={<span className="break-all text-title-3-medium">{quote.currentSubdomain ? `${quote.currentSubdomain}.${parentDomain}` : "-"}</span>} sub="Your club's address" />
      <HeroTile label="Valid until" value={fmtDate(quote.currentEndDate)} sub="Renewal opens before this" />
    </AgHero>
  );

  const row = "flex justify-between gap-3";
  const address = isRenewal ? `${quote.currentSubdomain}.${parentDomain}` : `${prefix}${subInput}.${parentDomain}`;

  // Stepper: New = address, confirm, reminder, pay; Renew = reminder, pay. "done" marks every step complete.
  const steps: { key: Step; label: string }[] = isRenewal
    ? [{ key: "reminder", label: "Reminder" }, { key: "pay", label: "Review and pay" }]
    : [{ key: "subdomain", label: "Address" }, { key: "confirm", label: "Confirm" }, { key: "reminder", label: "Reminder" }, { key: "pay", label: "Review and pay" }];
  const current = step === "done" ? steps.length : steps.findIndex((s) => s.key === step);

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#F7A81B">{isRenewal ? "Renewal" : "New website"}</HeroChip>
          <HeroChip>{quote.validityMonths} months validity</HeroChip>
        </>}
        title={isRenewal ? "Renew Club Website" : "Buy Club Website"}
        lead={isRenewal ? "Extend your club website for another year." : "Get your club's own website on your own domain."}
        action={backButton("Back to My Club Website")}
      >
        <HeroTile label="Website address" value={<span className="break-all text-title-3-medium">{isRenewal || subInput ? address : "Not chosen"}</span>} sub={isRenewal ? "Stays the same" : "Cannot change once created"} />
        <HeroTile label={isRenewal ? "Current expiry" : "Step"} value={isRenewal ? fmtDate(quote.currentEndDate) : `${Math.min(current + 1, steps.length)} of ${steps.length}`} sub={isRenewal ? "Before this renewal" : steps[Math.min(current, steps.length - 1)].label} />
        <HeroTile label="Valid until" value={fmtDate(quote.newEndDate)} sub="After payment" />
        <HeroTile label="Total payable" value={inr(quote.totalAmount)} sub={`Includes ${quote.gstPercent}% tax`} />
      </AgHero>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          <AgCard padded={false} className="px-6 py-4">
            <ol className="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-2 p-0" aria-label="Purchase steps">
              {steps.map((s, i) => {
                const doneStep = i < current;
                const active = i === current;
                return (
                  <li key={s.key} className="flex items-center gap-3" aria-current={active ? "step" : undefined}>
                    {i > 0 && <span aria-hidden className="h-px w-6 bg-separator-border sm:w-10" />}
                    <span className="flex items-center gap-2">
                      <span className={cx(
                        "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-caption-1-medium tabular-nums",
                        active ? "bg-accent-950 text-white" : doneStep ? "bg-accent-500 text-white" : "border border-border-button-default text-text-secondary",
                      )}>
                        {doneStep ? <RiCheckLine className="size-4" aria-hidden /> : i + 1}
                      </span>
                      <span className={cx("text-body-medium", active ? "text-text-primary" : "text-text-secondary")}>{s.label}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </AgCard>

          <AgTabSwap id={step}>
          <div className="flex flex-col gap-4">
          {/* Step: subdomain (New only) */}
          {step === "subdomain" && (
            <AgCard>
              <AgSectionHead title="Choose your website address" hint="This becomes the public address of your club site." />
              <TextField aria-label="Choose your website address" autoFocus value={subInput} onChange={(v) => setSubInput(sanitize(v))}>
                <InputBase
                  placeholder="yourclub"
                  leadingAddon={<span className="ps-1 text-body-regular text-text-secondary">{prefix}</span>}
                  trailingAddon={<span className="text-body-regular text-text-secondary">.{parentDomain}</span>}
                />
                <HintText>Lowercase letters and numbers only, 3 to 30 characters.</HintText>
              </TextField>

              {subInput.length >= 3 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-body-regular" aria-live="polite">
                  {checking ? <span className="text-text-tertiary">Checking availability…</span>
                    : check?.available ? <><AgPill tone="good">Available</AgPill><span className="text-text-primary">{prefix}{subInput}.{parentDomain}</span></>
                    : <><AgPill tone="bad">Not available</AgPill><span className="text-text-error-primary">{check?.reason || "Not available."}</span></>}
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <Button disabled={!subValid} onClick={() => go("confirm")}>Continue</Button>
              </div>
            </AgCard>
          )}

          {/* Step: confirm (hyper-focused, New only) */}
          {step === "confirm" && (
            <AgCard>
              <AgSectionHead title="Confirm the address" hint="Your website address will be" />
              <div className="break-all rounded-2lg bg-background-secondary-default px-5 py-4 text-title-1-medium text-text-primary">
                {prefix}{subInput}.{parentDomain}
              </div>
              <div className="mt-4 rounded-lg bg-status-orange-background p-3 text-body-medium text-status-orange-text">
                Please check this carefully. Once created, this address <span className="underline">cannot be changed</span>.
              </div>
              <div className="mt-4">
                <Checkbox isSelected={confirmChecked} onChange={setConfirmChecked}>
                  The address above is correct.
                </Checkbox>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <Button variant="secondary" onClick={() => { setConfirmChecked(false); go("subdomain"); }}>Back</Button>
                <Button disabled={!confirmChecked} onClick={() => go("reminder")}>Confirm &amp; Continue</Button>
              </div>
            </AgCard>
          )}

          {/* Step: reminder */}
          {step === "reminder" && (
            <AgCard>
              <AgSectionHead title="Expiry reminder" hint={isRenewal ? "We email you before the site expires." : `Address: ${address}`} />
              <TextField
                className="w-auto"
                value={reminderDays}
                onChange={setReminderDays}
                isInvalid={!reminderValid && reminderDays !== ""}
              >
                <Label>Remind me this many days before expiry</Label>
                <InputBase type="number" min={1} max={90} fieldClassName="w-32" />
                {!reminderValid && reminderDays !== "" ? <HintText isInvalid>Enter a value between 1 and 90 days.</HintText> : <HintText>Between 1 and 90 days.</HintText>}
              </TextField>
              <div className="mt-6 flex justify-end gap-3">
                {!isRenewal && (
                  <Button variant="secondary" onClick={() => go("confirm")}>Back</Button>
                )}
                <Button disabled={!reminderValid} onClick={() => go("pay")}>Continue to Payment</Button>
              </div>
            </AgCard>
          )}

          {/* Step: pay */}
          {step === "pay" && (
            <AgCard>
              <AgSectionHead title="Review &amp; pay" hint={`Valid for ${quote.validityMonths} months from payment.`} />
              <dl className="m-0 grid gap-3 sm:grid-cols-3">
                {[
                  ["Website", address],
                  ["Valid until", fmtDate(quote.newEndDate)],
                  ["Reminder", `${rem} days before expiry`],
                ].map(([k, v]) => (
                  <div key={k} className="min-w-0 rounded-2lg bg-background-secondary-default p-4">
                    <dt className="text-body-medium text-text-secondary">{k}</dt>
                    <dd className="m-0 mt-1 break-all text-body-semibold text-text-primary">{v}</dd>
                  </div>
                ))}
              </dl>
              {error && <div role="alert" className="mt-4 rounded-lg bg-status-rose-background p-3 text-body-regular text-status-rose-text">{error}</div>}
              <div className="mt-6 flex justify-end gap-3">
                <Button variant="secondary" onClick={() => go("reminder")}>Back</Button>
                <Button disabled={busy} onClick={handlePay}>
                  {busy ? "Processing…" : `Pay ${inr(quote.totalAmount)}`}
                </Button>
              </div>
            </AgCard>
          )}

          {/* Step: done */}
          {step === "done" && result && (
            <AgCard>
              <div className="flex flex-wrap items-center gap-2">
                <AgPill tone="good">Paid</AgPill>
                <h2 className="m-0 text-headline-semibold text-text-primary">Payment successful</h2>
              </div>
              {result.provisionStatus === "Active" ? (
                <>
                  <p className="m-0 mt-3 text-body-regular text-text-secondary">Your website is live{result.endDate ? ` until ${fmtDate(result.endDate)}` : ""}:</p>
                  {result.visitUrl && (
                    <a href={result.visitUrl} target="_blank" rel="noreferrer"
                      className="mt-1 inline-block break-all text-body-medium text-accent-700 hover:underline">{result.visitUrl}</a>
                  )}
                </>
              ) : (
                <p className="m-0 mt-3 text-body-regular text-text-secondary">
                  Your website <span className="font-medium text-text-primary">{address}</span> is
                  being set up in the background. You can safely leave this page: a notification will appear at the top-right and
                  we&apos;ll <span className="font-medium text-text-primary">email you</span> as soon as it&apos;s live.
                </p>
              )}
              <div className="mt-6 flex justify-end">
                <Button onClick={() => router.push("/club-admin-dashboard/my-club-website")}>Go to My Club Website</Button>
              </div>
            </AgCard>
          )}
          </div>
          </AgTabSwap>
        </div>

        {/* Order summary: always visible. Every figure comes from the server quote. */}
        <AgCard dark className="lg:col-span-4" ariaLabel="Order summary">
          <AgSectionHead dark title="Order summary" hint={isRenewal ? "Renewal" : "New website"} />
          <div className="break-all rounded-2lg border border-white/10 bg-white/5 px-4 py-3 text-body-semibold text-white">
            {isRenewal || subInput ? address : <span className="text-accent-300">{prefix}yourclub.{parentDomain}</span>}
          </div>
          <div className="mt-5 space-y-2.5 text-body-regular text-white">
            {isRenewal && (
              <div className={row}><span className="text-accent-300">Current expiry</span><span>{fmtDate(quote.currentEndDate)}</span></div>
            )}
            <div className={row}><span className="text-accent-300">New expiry after payment</span><span>{fmtDate(quote.newEndDate)}</span></div>
            <div className={row}><span className="text-accent-300">Website ({quote.validityMonths} months)</span><span className="tabular-nums">{inr(quote.baseAmount)}</span></div>
            <div className={row}><span className="text-accent-300">Tax ({quote.gstPercent}%)</span><span className="tabular-nums">{inr(quote.gstAmount)}</span></div>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-white/15 pt-4">
            <span className="text-body-medium text-accent-300">Total payable</span>
            <span className="text-title-1-medium tabular-nums text-white">{inr(quote.totalAmount)}</span>
          </div>
          <div className="mt-3 rounded-lg bg-background-primary-default p-3 empty:hidden">
            <LocalAmountNote currency={quote.currency} localCurrency={quote.localCurrency} localTotal={quote.localTotal} rateDate={quote.rateDate} />
          </div>
        </AgCard>
      </div>
    </div>
  );
}

// The notice sits above the body: the body swaps its whole screen while loading and once the site is active,
// which would remove the notice just after payment. A paid return remounts the body so it loads the new state.
export default function WebsitePurchasePage() {
  const [paidCount, setPaidCount] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <div className="empty:hidden">
        <CheckoutReturnNotice onPaid={() => {
          setPaidCount((n) => n + 1);
          window.dispatchEvent(new Event("rc-website-provisioning-started"));
        }} />
      </div>
      <WebsitePurchasePageBody key={paidCount} />
    </div>
  );
}
