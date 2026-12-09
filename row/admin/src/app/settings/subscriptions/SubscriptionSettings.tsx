"use client";

// Super Admin subscription settings (KIS/ROW/SUB/01): the yearly price and activating a payment made offline
// (exception 7). Owner 8 Dec: split in two, a Club subscription tab under Clubs and a District subscription tab under
// Districts; each page passes its kind. The server checks the Super Admin role on every call.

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
import { Button as BButton } from "@/components/base/buttons/button";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import HeroTabs from "@/components/ag/HeroTabs";
import { CLUBS_TABS, DISTRICTS_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

type Kind = "district" | "club";

const messageOf = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function SubscriptionSettings({ kind }: { kind: Kind }) {
  const { isSuperAdmin } = useAuth();
  const [prices, setPrices] = useState<Record<Kind, { amount: string; currency: string }>>({
    district: { amount: "", currency: "USD" }, club: { amount: "", currency: "USD" },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState({ id: "", amount: "", currency: "USD" });
  const who = kind === "club" ? "Club" : "District";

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

  async function savePrice() {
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
        kind, districtId: kind === "district" ? id : 0, clubId: kind === "club" ? id : 0,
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

  const price = prices[kind];
  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={kind === "club" ? <HeroTabs tabs={CLUBS_TABS} label="Clubs" /> : <HeroTabs tabs={DISTRICTS_TABS} label="Districts" />}
          swapKey={`${kind}-subscription`}
          title={`${who} subscription`}
          lead={`What a ${kind} pays for one year, and activating a payment made offline.`}
        >
          <HeroTile label="Yearly price" value={loading ? "–" : price.amount ? `${price.currency} ${price.amount}` : "Not set"} sub="New orders use it" />
        </AgHero>

        <SuccessAlert open={!!success} title="Done" description={success || ""} onOk={() => setSuccess(null)} />
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />

        {/* One card (owner 8 Dec): the price on top, offline activation below. */}
        <AgCard>
          <AgSectionHead title="Yearly price" hint={`What a ${kind} pays for one year.`} />
          {loading ? <SkeletonText lines={2} /> : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex w-40 flex-col gap-1">
                <Label htmlFor="amount">Amount</Label>
                <Input id="amount" type="number" min="0" step="0.01" className="tabular-nums" value={price.amount}
                  onChange={(e) => setPrices((p) => ({ ...p, [kind]: { ...p[kind], amount: e.target.value } }))} />
              </div>
              <div className="flex w-24 flex-col gap-1">
                <Label htmlFor="currency">Currency</Label>
                <Input id="currency" maxLength={3} className="uppercase" value={price.currency}
                  onChange={(e) => setPrices((p) => ({ ...p, [kind]: { ...p[kind], currency: e.target.value } }))} />
              </div>
              <BButton onClick={savePrice} disabled={saving !== null}>{saving === kind ? "Saving" : "Save price"}</BButton>
            </div>
          )}

          <div className="mt-6 border-t border-separator-border pt-6">
            <AgSectionHead title="Activate an offline payment" hint="Starts one year today, or adds one year to the current term if the subscription still works. This cannot be undone here." />
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="offline-id">{who} id</Label>
                <Input id="offline-id" type="number" min="1" className="tabular-nums" value={offline.id}
                  onChange={(e) => setOffline((o) => ({ ...o, id: e.target.value }))} />
                <p className="m-0 text-caption-1-regular text-text-secondary">The number in the {kind} address, also shown in Global Search results.</p>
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
          </div>
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
