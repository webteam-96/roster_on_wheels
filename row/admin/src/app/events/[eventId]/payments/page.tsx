"use client";

// M11 payments (phase 6, Stripe only): the event's payments with filters and export, one payment's detail with its
// invoice, receipt and refund, the review queue and the refunds list. Gateway-neutral: no gateway is named.

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  EventsData, Field, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData, type Column,
} from "@/components/events/EventsData";
import { PaymentsGate, SectionSwitch } from "@/components/events/PaymentsGate";
import { EventHero } from "@/components/events/EventHero";
import { useFormat } from "@/hooks/useFormat";
import { useAuth } from "@/contexts/AuthContext";
import { exportTransactions } from "@/lib/events/finance";
import {
  APPLY_REASONS, PAGE_SIZE, PAYMENT_STATUSES, PAYMENT_STATUS_LABEL, REFUND_STATUS_LABEL, REVIEW_REASON_LABEL,
  createRefund, downloadInvoice, listPayments, listRefunds, money, newKey, platformMoneyAllowed, refundable, resendReceipt, resolveReview, toPaise,
  type PaymentRow,
} from "@/lib/events/money";

type Section = "payments" | "review" | "refunds";

export default function PaymentsPage() {
  return (
    <div className="space-y-6">
      <EventHero section="Payments" lead="Every payment and refund for this event, and the ones that need a review." />
      <PaymentsGate><Payments /></PaymentsGate>
    </div>
  );
}

function Payments() {
  const [section, setSection] = useState<Section>("payments");
  // The review queue is resolved through platform/** (SuperAdmin only).
  const platform = platformMoneyAllowed(useAuth().isSuperAdmin);
  return (
    <div className="space-y-4">
      <SectionSwitch label="Payments sections" value={section} onChange={setSection} items={[
        { key: "payments", label: "Payments" },
        ...(platform ? [{ key: "review" as const, label: "Needs review" }] : []),
        { key: "refunds", label: "Refunds" },
      ]} />
      {section === "payments" && <PaymentList />}
      {section === "review" && platform && <ReviewQueue />}
      {section === "refunds" && <RefundList />}
    </div>
  );
}

function usePaymentColumns(): Column<PaymentRow>[] {
  const fmt = useFormat();
  return [
    { header: "Registration", cell: (p) => <><span className="font-medium">{p.reference ?? "No registration"}</span><div className="text-caption-1-medium text-text-secondary">{p.registrantName}</div></> },
    { header: "Amount", className: "text-right tabular-nums", cell: (p) => money(p.amountPaise) },
    { header: "Refunded", className: "text-right tabular-nums", cell: (p) => (p.refundedPaise ? money(p.refundedPaise) : "") },
    { header: "Status", cell: (p) => PAYMENT_STATUS_LABEL[p.status] ?? p.status },
    { header: "Date", cell: (p) => fmt.dateTime(p.paidAt ?? p.createdAt) },
  ];
}

function PaymentList() {
  const eventId = useEventId();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<PaymentRow | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { busy, run } = useEventsAction();
  const state = useEventsData(`${eventId}|${status}|${page}`, (signal) => listPayments(eventId, { status, page }, signal));
  const columns = usePaymentColumns();
  const term = search.trim().toLowerCase();

  if (open) return <PaymentDetail payment={open} onClose={() => { setOpen(null); state.reload(); }} />;
  return (
    <Panel title="Payments" description="Every payment for this event. Search looks in the page shown."
      actions={<>
        <Input type="date" aria-label="Export from" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        <Input type="date" aria-label="Export to" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="w-40" />
        <Button variant="outline" size="sm" disabled={busy || (!!from && !!to && to < from)} onClick={() => run(() => exportTransactions(eventId, from || undefined, to || undefined))}>Export</Button>
      </>}>
      <div className="flex flex-wrap gap-3">
        <Field label="Status" htmlFor="pay-status">
          <NativeSelect id="pay-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Search" htmlFor="pay-search">
          <Input id="pay-search" placeholder="Reference or name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
      </div>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No payments yet.">
        {(d) => {
          const rows = term ? d.items.filter((p) => `${p.reference ?? ""} ${p.registrantName ?? ""}`.toLowerCase().includes(term)) : d.items;
          return (
            <div className="space-y-3">
              {rows.length === 0
                ? <p className="text-body-regular text-text-secondary">No payment on this page matches.</p>
                : <SimpleTable rows={rows} rowKey={(p) => p.id} columns={[...columns, { header: "", cell: (p) => <Button size="sm" variant="outline" onClick={() => setOpen(p)}>Details</Button> }]} />}
              <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
            </div>
          );
        }}
      </EventsData>
    </Panel>
  );
}

function PaymentDetail({ payment: p, onClose }: { payment: PaymentRow; onClose: () => void }) {
  const canRefund = platformMoneyAllowed(useAuth().isSuperAdmin);
  const eventId = useEventId();
  const fmt = useFormat();
  const { busy, run } = useEventsAction();
  const left = refundable(p);
  const [refund, setRefund] = useState<{ amount: string; reason: string; note: string; kind: "gateway" | "manual"; cancel: boolean; key: string } | null>(null);
  const amountPaise = refund ? toPaise(refund.amount) : NaN;
  const refundError = refund && (Number.isNaN(amountPaise) || amountPaise <= 0 || amountPaise > left) ? `Enter an amount up to ${money(left)}.` : null;

  async function sendRefund() {
    if (!refund || refundError || !refund.reason.trim()) return;
    const done = await run(() => createRefund(p.id, {
      amountPaise, idempotencyKey: refund.key, reason: refund.reason.trim(), kind: refund.kind,
      cancelRegistration: refund.cancel && !!p.registrationId, note: refund.note.trim() || undefined,
    }), "Refund sent");
    if (done) onClose();
  }

  return (
    <Panel title={`Payment ${p.reference ?? ""}`.trim()} description={p.registrantName}
      actions={<Button variant="outline" size="sm" onClick={onClose}>Back to payments</Button>}>
      <Figures items={[
        { label: "Amount", value: money(p.amountPaise) },
        { label: "Refunded", value: money(p.refundedPaise) },
        { label: "Status", value: PAYMENT_STATUS_LABEL[p.status] ?? p.status },
        { label: "Fee", value: p.feePaise != null ? money(p.feePaise + (p.taxPaise ?? 0)) : "None" },
      ]} />
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-text-secondary">Started</dt><dd>{fmt.dateTime(p.createdAt)}</dd></div>
        {p.paidAt && <div><dt className="text-text-secondary">Paid</dt><dd>{fmt.dateTime(p.paidAt)}</dd></div>}
        {p.method && <div><dt className="text-text-secondary">Method</dt><dd>{p.method}</dd></div>}
        {p.invoiceNumber && <div><dt className="text-text-secondary">Invoice</dt><dd>{p.invoiceNumber}</dd></div>}
        {p.manualReference && <div><dt className="text-text-secondary">Reference</dt><dd>{p.manualReference}</dd></div>}
        {p.reviewReason && <div><dt className="text-text-secondary">Review</dt><dd>{REVIEW_REASON_LABEL[p.reviewReason] ?? p.reviewReason}{p.reviewNote ? `: ${p.reviewNote}` : ""}</dd></div>}
      </dl>
      <div className="flex flex-wrap gap-2">
        {p.registrationId && p.status === "paid" && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => downloadInvoice(eventId, p))}>Download invoice</Button>}
        {p.registrationId && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => resendReceipt(eventId, p.registrationId!), "Receipt sent")}>Send receipt again</Button>}
        {left > 0 && !refund && canRefund && <Button size="sm" onClick={() => setRefund({ amount: (left / 100).toFixed(2), reason: "", note: "", kind: "gateway", cancel: left === p.amountPaise, key: newKey("rf") })}>Refund</Button>}
      </div>
      {refund && (
        <div className="space-y-3 rounded-2lg border border-separator-border p-4">
          <h4 className="font-semibold">Refund</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount" htmlFor="rf-amount" hint={`Up to ${money(left)}`}>
              <Input id="rf-amount" inputMode="decimal" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} aria-invalid={!!refundError} />
            </Field>
            <Field label="How the money goes back" htmlFor="rf-kind">
              <NativeSelect id="rf-kind" value={refund.kind} onChange={(e) => setRefund({ ...refund, kind: e.target.value as "gateway" | "manual" })}>
                <option value="gateway">To the card or account that paid</option>
                <option value="manual">Returned outside the system</option>
              </NativeSelect>
            </Field>
            <div className="sm:col-span-2"><Field label="Reason (required)" htmlFor="rf-reason"><Input id="rf-reason" maxLength={500} value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Note" htmlFor="rf-note"><Textarea id="rf-note" rows={2} maxLength={500} value={refund.note} onChange={(e) => setRefund({ ...refund, note: e.target.value })} /></Field></div>
            {p.registrationId && (
              <label className="flex items-center gap-2 text-sm"><Switch checked={refund.cancel} onCheckedChange={(v) => setRefund({ ...refund, cancel: v })} />Cancel the registration too</label>
            )}
          </div>
          {refundError && <p className="text-sm text-destructive">{refundError}</p>}
          <div className="flex gap-2">
            <Button disabled={busy || !!refundError || !refund.reason.trim()} onClick={sendRefund}>Send refund</Button>
            <Button variant="outline" onClick={() => setRefund(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function ReviewQueue() {
  const eventId = useEventId();
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { busy, run } = useEventsAction();
  const state = useEventsData(`${eventId}|review|${page}`, (signal) => listPayments(eventId, { reviewOnly: true, page }, signal));
  const columns = usePaymentColumns();

  const resolve = async (p: PaymentRow, action: "keep" | "apply") => {
    const note = (notes[p.id] ?? "").trim();
    if (await run(() => resolveReview(p.id, { action, note }), "Review closed")) state.reload();
  };

  return (
    <Panel title="Needs review" description="Payments that arrived after the registration changed. Keep them as they are, or apply them to the registration.">
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="Nothing needs review.">
        {(d) => (
          <div className="space-y-3">
            <SimpleTable rows={d.items} rowKey={(p) => p.id} columns={[
              ...columns,
              { header: "Why", cell: (p) => (p.reviewResolvedAt ? "Closed" : REVIEW_REASON_LABEL[p.reviewReason ?? ""] ?? p.reviewReason ?? "") },
              { header: "", cell: (p) => p.reviewResolvedAt ? null : (
                <div className="flex min-w-[220px] flex-col gap-2">
                  <Input aria-label={`Note for ${p.reference ?? "payment"}`} placeholder="Note (required)" maxLength={500} value={notes[p.id] ?? ""} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={busy || !(notes[p.id] ?? "").trim()} onClick={() => resolve(p, "keep")}>Keep</Button>
                    {APPLY_REASONS.includes(p.reviewReason ?? "") && <Button size="sm" disabled={busy || !(notes[p.id] ?? "").trim()} onClick={() => resolve(p, "apply")}>Apply</Button>}
                  </div>
                </div>
              ) },
            ]} />
            <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
          </div>
        )}
      </EventsData>
    </Panel>
  );
}

function RefundList() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [page, setPage] = useState(1);
  const state = useEventsData(`${eventId}|refunds|${page}`, (signal) => listRefunds(eventId, page, signal));
  return (
    <Panel title="Refunds" description="To refund, open a paid payment from the Payments list.">
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No refunds yet.">
        {(d) => (
          <div className="space-y-3">
            <SimpleTable rows={d.items} rowKey={(r) => r.id} columns={[
              { header: "Date", cell: (r) => fmt.dateTime(r.createdAt) },
              { header: "Amount", className: "text-right tabular-nums", cell: (r) => money(r.amountPaise) },
              { header: "Status", cell: (r) => <>{REFUND_STATUS_LABEL[r.status] ?? r.status}{r.failureMessage && <div className="text-xs text-destructive">{r.failureMessage}</div>}</> },
              { header: "Kind", cell: (r) => (r.kind === "manual" ? "Outside the system" : "To the payer") },
              { header: "Reason", cell: (r) => <>{r.reason}{r.cancelRegistration && <div className="text-caption-1-medium text-text-secondary">Registration cancelled</div>}</> },
            ]} />
            <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
          </div>
        )}
      </EventsData>
    </Panel>
  );
}
