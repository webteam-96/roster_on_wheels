"use client";

// M14 event finance (phase 6): the statement for a financial year with its export, the transactions report, and the
// manual transactions (money received outside online payment) with add and void-with-reason.

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  EventsData, Field, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { PaymentsGate, SectionSwitch } from "@/components/events/PaymentsGate";
import { EventHero } from "@/components/events/EventHero";
import { Columns } from "@/components/events/EventCharts";
import { AG } from "@/components/ag/AgUi";
import { useFormat } from "@/hooks/useFormat";
import {
  LINE_LABEL, RECEIVED_VIA, addManual, exportStatement, exportTransactions, getFinanceSummary, getManualExpected, getStatement,
  listManual, manualReferenceError, searchManualRegistrations, sendVoidCode, voidManual, voidReasonError,
  type ManualOption, type ManualTransaction, type StatementLine,
} from "@/lib/events/finance";
import { PAGE_SIZE, PAYMENT_STATUS_LABEL, money, newKey, toPaise } from "@/lib/events/money";

type Section = "statement" | "reports" | "manual";

export default function FinancePage() {
  return (
    <div className="space-y-6">
      <EventHero section="Finance" lead="The event's statement by financial year, the transactions report and manual entries." />
      <PaymentsGate><Finance /></PaymentsGate>
    </div>
  );
}

function Finance() {
  const [section, setSection] = useState<Section>("statement");
  return (
    <div className="space-y-4">
      <SectionSwitch label="Finance sections" value={section} onChange={setSection} items={[
        { key: "statement", label: "Statement" }, { key: "reports", label: "Reports" }, { key: "manual", label: "Manual transactions" },
      ]} />
      {section === "statement" && <StatementView />}
      {section === "reports" && <Reports />}
      {section === "manual" && <Manual />}
    </div>
  );
}

/** Statement lines summed per calendar month (YYYY-MM), in date order. */
function byMonth(lines: StatementLine[]): { month: string; in: number; out: number }[] {
  const m = new Map<string, { month: string; in: number; out: number }>();
  for (const l of lines) {
    const k = l.date.slice(0, 7);
    const row = m.get(k) ?? { month: k, in: 0, out: 0 };
    row.in += l.creditPaise;
    row.out += l.debitPaise;
    m.set(k, row);
  }
  return [...m.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** Financial years run April to March: the start year of the current one and the three before it. */
function fyYears(): number[] {
  const now = new Date();
  const current = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return [current, current - 1, current - 2, current - 3];
}

function StatementView() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [fy, setFy] = useState("");
  const { busy, run } = useEventsAction();
  const year = fy ? Number(fy) : undefined;
  const summary = useEventsData(`${eventId}|summary`, (signal) => getFinanceSummary(eventId, signal));
  const statement = useEventsData(`${eventId}|statement|${fy}`, (signal) => getStatement(eventId, year, signal));

  return (
    <div className="space-y-4">
      <EventsData state={summary} skeleton="tiles">
        {(s) => (
          <Figures items={[
            { label: "Collected", value: money(s.collectedPaise) },
            { label: "Refunded", value: money(s.refundedPaise) },
            { label: "Fees", value: s.platformFeePaise == null ? "Not shown" : money(s.platformFeePaise + (s.platformGstPaise ?? 0)) },
            { label: "Net", value: money(s.netPayablePaise) },
          ]} />
        )}
      </EventsData>
      <Panel title="Statement" description="Money in and out of this event for one financial year (April to March)."
        actions={<>
          <NativeSelect aria-label="Financial year" value={fy} onChange={(e) => setFy(e.target.value)}>
            <option value="">This financial year</option>
            {fyYears().slice(1).map((y) => <option key={y} value={y}>{`April ${y} to March ${y + 1}`}</option>)}
          </NativeSelect>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => exportStatement(eventId, year))}>Export</Button>
        </>}>
        <EventsData state={statement}>
          {(st) => (
            <div className="space-y-3">
              {st.provisional && <p className="m-0 text-body-regular text-text-secondary">Some figures are provisional until the payments settle.</p>}
              <Figures items={[
                { label: "Opening", value: money(st.openingPaise) },
                { label: "Payments in", value: money(st.creditsPaise) },
                { label: "Refunds", value: money(st.refundsPaise) },
                { label: "Closing", value: money(st.closingPaise) },
              ]} />
              {st.lines.length === 0 ? <p className="m-0 text-body-regular text-text-secondary">No money moved in {st.label}.</p> : (<>
                <Columns rows={byMonth(st.lines)} x="month" format={money} label={`Money in and out per month, ${st.label}`}
                  series={[{ key: "in", label: "In", color: AG.blue }, { key: "out", label: "Out", color: AG.gold }]} />
                <SimpleTable rows={st.lines} rowKey={(l) => `${l.at}|${l.reference}|${l.type}`} columns={[
                  { header: "Date", cell: (l) => fmt.date(l.date) },
                  { header: "Type", cell: (l) => LINE_LABEL[l.type] ?? l.type },
                  { header: "Reference", cell: (l) => l.reference },
                  { header: "In", className: "text-right tabular-nums", cell: (l) => (l.creditPaise ? money(l.creditPaise) : "") },
                  { header: "Out", className: "text-right tabular-nums", cell: (l) => (l.debitPaise ? money(l.debitPaise) : "") },
                  { header: "Balance", className: "text-right tabular-nums", cell: (l) => (l.balancePaise == null ? "" : money(l.balancePaise)) },
                ]} />
              </>)}
            </div>
          )}
        </EventsData>
      </Panel>
    </div>
  );
}

function Reports() {
  const eventId = useEventId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { busy, run } = useEventsAction();
  const bad = !!from && !!to && to < from;
  return (
    <Panel title="Transactions report" description="Every completed payment and refund as a spreadsheet. Leave the dates empty for all of them.">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From" htmlFor="rep-from"><Input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To" htmlFor="rep-to"><Input id="rep-to" type="date" min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Button disabled={busy || bad} onClick={() => run(() => exportTransactions(eventId, from || undefined, to || undefined))}>Download</Button>
      </div>
      {bad && <p className="text-sm text-destructive">The end date is before the start date.</p>}
    </Panel>
  );
}

function Manual() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [voiding, setVoiding] = useState<{ tx: ManualTransaction; code: string; reason: string; sentTo?: string } | null>(null);
  const { busy, run } = useEventsAction();
  const state = useEventsData(`${eventId}|manual|${page}`, (signal) => listManual(eventId, page, signal));

  const sendCode = async (tx: ManualTransaction) => {
    const sent = await run(() => sendVoidCode(eventId, tx.paymentId));
    if (sent) setVoiding({ tx, code: "", reason: "", sentTo: sent.sentTo });
  };
  const doVoid = async () => {
    if (!voiding || voidReasonError(voiding.reason) || !voiding.code.trim()) return;
    if (await run(() => voidManual(eventId, voiding.tx.paymentId, voiding.code.trim(), voiding.reason.trim()), "Transaction voided")) {
      setVoiding(null);
      state.reload();
    }
  };

  return (
    <div className="space-y-4">
      {adding
        ? <AddManual onClose={(saved) => { setAdding(false); if (saved) state.reload(); }} />
        : <div><Button onClick={() => setAdding(true)}>Add manual transaction</Button></div>}
      {voiding && (
        <Panel title={`Void ${voiding.tx.reference ?? voiding.tx.registrationReference ?? "transaction"}`} description={`A code was sent to ${voiding.sentTo ?? "your email"}.`}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code from the email" htmlFor="void-code"><Input id="void-code" autoComplete="one-time-code" value={voiding.code} onChange={(e) => setVoiding({ ...voiding, code: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Reason (required)" htmlFor="void-reason" hint="5 to 500 characters.">
                <Textarea id="void-reason" rows={2} maxLength={500} value={voiding.reason} onChange={(e) => setVoiding({ ...voiding, reason: e.target.value })} />
              </Field>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={busy || !!voidReasonError(voiding.reason) || !voiding.code.trim()} onClick={doVoid}>Void</Button>
            <Button variant="outline" onClick={() => setVoiding(null)}>Cancel</Button>
          </div>
        </Panel>
      )}
      <Panel title="Manual transactions" description="Money received by bank transfer, UPI, cheque or demand draft and entered by hand.">
        <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No manual transactions yet.">
          {(d) => (
            <div className="space-y-3">
              <SimpleTable rows={d.items} rowKey={(t) => t.paymentId} columns={[
                { header: "Registration", cell: (t) => t.registrationReference ?? "" },
                { header: "Amount", className: "text-right tabular-nums", cell: (t) => money(t.amountPaise) },
                { header: "Received", cell: (t) => <>{RECEIVED_VIA[t.receivedVia ?? ""] ?? t.receivedVia}<div className="text-caption-1-medium text-text-secondary">{t.reference}{t.receivedAt ? `, ${fmt.date(t.receivedAt)}` : ""}</div></> },
                { header: "Status", cell: (t) => <>{PAYMENT_STATUS_LABEL[t.status] ?? t.status}{t.voidReason && <div className="text-caption-1-medium text-text-secondary">{t.voidReason}</div>}</> },
                { header: "Entered by", cell: (t) => t.enteredBy?.name ?? "" },
                { header: "", cell: (t) => (!t.voidedAt && t.status !== "voided" ? <Button size="sm" variant="outline" disabled={busy} onClick={() => sendCode(t)}>Void</Button> : null) },
              ]} />
              <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
            </div>
          )}
        </EventsData>
      </Panel>
    </div>
  );
}

function AddManual({ onClose }: { onClose: (saved: boolean) => void }) {
  const eventId = useEventId();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<ManualOption | null>(null);
  const [form, setForm] = useState({ amount: "", receivedVia: "bank_transfer", reference: "", receivedAt: "", note: "" });
  const [key] = useState(() => newKey("manual"));
  const { busy, run } = useEventsAction();
  const options = useEventsData(term ? `${eventId}|${term}` : null, (signal) => searchManualRegistrations(eventId, term, signal));
  const expected = useEventsData(picked ? `${eventId}|${picked.id}` : null, (signal) => getManualExpected(eventId, picked!.id, signal));

  const amountPaise = toPaise(form.amount);
  const refError = form.reference ? manualReferenceError(form.reference) : null;
  const ready = !!picked && expected.data?.payable && amountPaise > 0 && !!form.reference && !refError && !!form.receivedAt;

  const save = async () => {
    if (!ready || !picked) return;
    const saved = await run(() => addManual(eventId, {
      registrationId: picked.id, amountPaise, receivedVia: form.receivedVia, reference: form.reference.trim(),
      receivedAt: new Date(form.receivedAt).toISOString(), note: form.note.trim() || undefined, idempotencyKey: key,
    }), "Transaction added");
    if (saved) onClose(true);
  };

  return (
    <Panel title="Add manual transaction" actions={<Button size="sm" variant="outline" onClick={() => onClose(false)}>Cancel</Button>}>
      {!picked ? (
        <div className="space-y-3">
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }}>
            <Field label="Find the registration" htmlFor="man-q"><Input id="man-q" placeholder="Registration number or name" value={q} onChange={(e) => setQ(e.target.value)} className="w-72" /></Field>
            <Button type="submit" disabled={q.trim().length < 2}>Search</Button>
          </form>
          {term && (
            <EventsData state={options} isEmpty={(d) => d.items.length === 0} emptyText="No registration matches.">
              {(d) => (
                <SimpleTable rows={d.items} rowKey={(o) => o.id} columns={[
                  { header: "Registration", cell: (o) => <><span className="font-medium">{o.reference ?? o.name ?? "Pending registration"}</span><div className="text-caption-1-medium text-text-secondary">{o.name}</div></> },
                  { header: "Status", cell: (o) => o.status },
                  { header: "", cell: (o) => <Button size="sm" variant="outline" onClick={() => setPicked(o)}>Choose</Button> },
                ]} />
              )}
            </EventsData>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">Registration <span className="font-medium">{picked.reference ?? "pending"}</span>{picked.name ? `, ${picked.name}` : ""}. <button type="button" className="underline" onClick={() => setPicked(null)}>Change</button></p>
          <EventsData state={expected} skeleton="form">
            {(x) => !x.payable ? <p className="text-sm text-destructive">This registration cannot take a manual payment ({x.reason ?? x.status}).</p> : (
              <div className="space-y-3">
                <p className="text-body-regular text-text-secondary">Amount due: <span className="font-medium text-foreground">{money(x.expectedPaise)}</span></p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Amount received" htmlFor="man-amount"><Input id="man-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
                  <Field label="Received by" htmlFor="man-via">
                    <NativeSelect id="man-via" value={form.receivedVia} onChange={(e) => setForm({ ...form, receivedVia: e.target.value })}>
                      {Object.entries(RECEIVED_VIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label="Bank or cheque reference" htmlFor="man-ref" hint={refError ?? "Letters, digits, - and /."}>
                    <Input id="man-ref" maxLength={100} value={form.reference} aria-invalid={!!refError} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
                  </Field>
                  <Field label="Received on" htmlFor="man-at"><Input id="man-at" type="datetime-local" value={form.receivedAt} onChange={(e) => setForm({ ...form, receivedAt: e.target.value })} /></Field>
                  <div className="sm:col-span-2"><Field label="Note" htmlFor="man-note"><Textarea id="man-note" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field></div>
                </div>
                <Button disabled={busy || !ready} onClick={save}>Add transaction</Button>
              </div>
            )}
          </EventsData>
        </div>
      )}
    </Panel>
  );
}
