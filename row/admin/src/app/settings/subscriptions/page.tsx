"use client";

// Super Admin > Subscriptions (KIS/ROW/SUB/01): the yearly price of each subscription, and activating a payment
// made offline (exception 7). The server checks the Super Admin role on every call.

import { useEffect, useState } from "react";
import {
  activateSubscriptionOffline, getSubscriptionPrices, setSubscriptionPrice, type SubscriptionPrice,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import { RiArrowLeftLine } from "@remixicon/react";

type Kind = "district" | "club";
const KINDS: { kind: Kind; label: string }[] = [
  { kind: "district", label: "District subscription" },
  { kind: "club", label: "Club subscription" },
];

const messageOf = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function SubscriptionSettingsPage() {
  const { isSuperAdmin } = useAuth();
  const [prices, setPrices] = useState<Record<Kind, { amount: string; currency: string }>>({
    district: { amount: "", currency: "USD" }, club: { amount: "", currency: "USD" },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState({ kind: "club" as Kind, id: "", amount: "", currency: "USD" });

  useEffect(() => {
    if (!isSuperAdmin) return;
    getSubscriptionPrices()
      .then((list: SubscriptionPrice[]) => setPrices((p) => {
        const next = { ...p };
        for (const row of list) next[row.kind] = { amount: String(row.amount), currency: row.currency };
        return next;
      }))
      .catch((e) => setError(messageOf(e, "The prices could not be loaded.")))
      .finally(() => setLoading(false));
  }, [isSuperAdmin]);

  async function savePrice(kind: Kind) {
    const amount = Number(prices[kind].amount);
    if (!(amount > 0)) { setError("Enter a price above 0."); return; }
    setSaving(kind); setError(null); setSuccess(null);
    try {
      await setSubscriptionPrice(kind, amount, prices[kind].currency.trim().toUpperCase());
      setSuccess("Price saved. New orders use it; orders already started keep their amount.");
    } catch (e) { setError(messageOf(e, "The price could not be saved.")); }
    setSaving(null);
  }

  async function activate() {
    const id = Number(offline.id);
    const amount = Number(offline.amount);
    if (!(id > 0) || !(amount > 0)) { setError("Enter the record id and the amount received."); return; }
    setSaving("offline"); setError(null); setSuccess(null);
    try {
      const r = await activateSubscriptionOffline({
        kind: offline.kind, districtId: offline.kind === "district" ? id : 0, clubId: offline.kind === "club" ? id : 0,
        amount, currency: offline.currency.trim().toUpperCase(),
      });
      setSuccess(`Activated. Order ${r.orderId}. The executives on record with RI get their sign-in email.`);
      setOffline((o) => ({ ...o, id: "", amount: "" }));
    } catch (e) { setError(messageOf(e, "The subscription could not be activated.")); }
    setSaving(null);
  }

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-muted-foreground mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <header className="flex min-w-0 items-center gap-3">
          <ButtonLink href="/settings" variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back to settings" />
          <div className="min-w-0">
            <h1 className="m-0 text-title-1-medium text-text-primary">Subscriptions</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Yearly prices, and activating a payment made offline.</p>
          </div>
        </header>

        <SuccessAlert open={!!success} title="Done" description={success || ""} onOk={() => setSuccess(null)} />
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
          <AgCard className="lg:col-span-2">
            <AgSectionHead title="Yearly price" hint="What a district or a club pays for one year." />
            {loading ? <SkeletonText lines={4} /> : (
              <div className="flex flex-col">
                {KINDS.map(({ kind, label }, i) => (
                  <div key={kind} className={cx("grid grid-cols-[1fr_6rem_auto] items-end gap-3 py-4", i > 0 && "border-t border-separator-border")}>
                    <div className="col-span-3 text-headline-medium text-text-primary">{label}</div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`amount-${kind}`}>Amount</Label>
                      <Input id={`amount-${kind}`} type="number" min="0" step="0.01" className="tabular-nums" value={prices[kind].amount}
                        onChange={(e) => setPrices((p) => ({ ...p, [kind]: { ...p[kind], amount: e.target.value } }))} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`currency-${kind}`}>Currency</Label>
                      <Input id={`currency-${kind}`} maxLength={3} className="uppercase" value={prices[kind].currency}
                        onChange={(e) => setPrices((p) => ({ ...p, [kind]: { ...p[kind], currency: e.target.value } }))} />
                    </div>
                    <BButton onClick={() => savePrice(kind)} disabled={saving !== null}>{saving === kind ? "Saving" : "Save"}</BButton>
                  </div>
                ))}
              </div>
            )}
          </AgCard>

          <AgCard className="lg:col-span-3">
            <AgSectionHead title="Activate an offline payment" hint="Starts one year today, or adds one year to the current term if the subscription still works. This cannot be undone here." />
            <div className="grid gap-4 sm:grid-cols-2">
              <BSelect label="Subscription" selectedKey={offline.kind} onSelectionChange={(k) => k != null && setOffline((o) => ({ ...o, kind: String(k) as Kind }))}>
                {KINDS.map(({ kind, label }) => <BSelectItem key={kind} id={kind}>{label}</BSelectItem>)}
              </BSelect>
              <div className="flex flex-col gap-1">
                <Label htmlFor="offline-id">{offline.kind === "club" ? "Club id" : "District id"}</Label>
                <Input id="offline-id" type="number" min="1" className="tabular-nums" value={offline.id}
                  onChange={(e) => setOffline((o) => ({ ...o, id: e.target.value }))} />
                <p className="m-0 text-caption-1-regular text-text-secondary">The number in the club or district address, also shown in Global Search results.</p>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="offline-amount">Amount received</Label>
                <Input id="offline-amount" type="number" min="0" step="0.01" className="tabular-nums" value={offline.amount}
                  onChange={(e) => setOffline((o) => ({ ...o, amount: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="offline-currency">Currency</Label>
                <Input id="offline-currency" maxLength={3} className="uppercase" value={offline.currency}
                  onChange={(e) => setOffline((o) => ({ ...o, currency: e.target.value }))} />
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <BButton onClick={activate} disabled={saving !== null}>{saving === "offline" ? "Activating" : "Activate subscription"}</BButton>
            </div>
          </AgCard>
        </div>
      </div>
    </ProtectedRoute>
  );
}
