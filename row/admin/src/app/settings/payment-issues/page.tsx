"use client";

// Payments and Dues > Payments to check: money that does not match its order, orders paid twice, refunds and disputes.
// ROW writes the list from the payment provider's events; a Super Admin writes what was done about each one.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { PAYMENTS_DUES_TABS } from "@/components/superadmin/superAdminNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import { getPaymentIssues, resolvePaymentIssue, type PaymentIssue } from "@/services/api";
import { useFormat } from "@/hooks/useFormat";

const KIND: Record<PaymentIssue["kind"], string> = { mismatch: "Does not match an order", duplicate: "Paid twice", refund: "Refund", dispute: "Dispute" };

export default function PaymentIssuesPage() {
  const { isSuperAdmin } = useAuth();
  const fmt = useFormat();
  const [rows, setRows] = useState<PaymentIssue[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setRows(await getPaymentIssues()); }
    catch (e: any) { setError(e?.response?.data?.message || "Could not load the payments."); setRows((r) => r ?? []); }
  }, []);
  useEffect(() => { if (isSuperAdmin) void load(); }, [isSuperAdmin, load]);

  const resolve = async (id: number) => {
    setBusy(true);
    try { await resolvePaymentIssue(id, (notes[id] ?? "").trim()); await load(); }
    catch (e: any) { setError(e?.response?.data?.message || "Could not save."); }
    finally { setBusy(false); }
  };

  if (!isSuperAdmin) {
    return <ProtectedRoute><p className="py-20 text-center">Only a Super Admin sees these payments.</p></ProtectedRoute>;
  }
  const open = rows?.filter((r) => !r.resolvedAt) ?? [];
  const done = rows?.filter((r) => r.resolvedAt) ?? [];

  const item = (r: PaymentIssue) => (
    <li key={r.id} className="space-y-2 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span><strong>{KIND[r.kind]}</strong>{r.description && `: ${r.description}`}{r.amount != null && r.currency && `, ${fmt.money(r.amount, r.currency)}`}</span>
        <span className="text-sm text-muted-foreground">{fmt.dateTime(r.createdAt)}</span>
      </div>
      <p className="text-sm">{r.note}</p>
      <p className="break-all text-sm text-muted-foreground">Stripe payment {r.gatewayPaymentId}{r.merchantOrderId && `, ROW order ${r.merchantOrderId}`}</p>
      {r.resolvedAt ? (
        <p className="text-sm text-muted-foreground">{r.resolution}. {r.resolvedBy ? `${r.resolvedBy}, ` : ""}{fmt.dateTime(r.resolvedAt)}</p>
      ) : (
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void resolve(r.id); }}>
          <Input aria-label="What was done" maxLength={500} placeholder="What was done"
            value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
          <Button type="submit" className="shrink-0" disabled={busy || !(notes[r.id] ?? "").trim()}>Mark as done</Button>
        </form>
      )}
    </li>
  );

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={PAYMENTS_DUES_TABS} label="Payments and dues" />}
          swapKey="payment-issues"
          title="Payments to check"
          lead="Payments that do not match an order, orders paid twice, refunds and disputes. Refunds themselves are made in the Stripe Dashboard."
        />
        {rows === null ? <TableSkeleton rows={4} /> : (
          <>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">To do</h2>
              {open.length === 0 ? <p className="text-muted-foreground">Nothing to check.</p> : <ul className="divide-y rounded-lg border">{open.map(item)}</ul>}
            </section>
            {done.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">Done</h2>
                <ul className="divide-y rounded-lg border">{done.map(item)}</ul>
              </section>
            )}
          </>
        )}
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      </div>
    </ProtectedRoute>
  );
}
