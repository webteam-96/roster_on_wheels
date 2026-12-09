"use client";

// M13 cash at the venue and the kiosk (phase 6): find a registration, take the exact amount due in cash and show the
// receipt; the list of venue registrations still waiting for cash; the kiosk figures and its volunteers.

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { confirmDialog } from "@/lib/confirm";
import {
  EventsData, Field, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { PaymentsGate, SectionSwitch } from "@/components/events/PaymentsGate";
import { EventHero } from "@/components/events/EventHero";
import { useFormat } from "@/hooks/useFormat";
import {
  PAGE_SIZE, addVolunteer, getKiosk, kioskCheckIn, listCashPending, listVolunteers, markNoShow, money, newKey, removeVolunteer,
  resendVenueCode, searchKiosk, takeCash, type CashReceipt,
} from "@/lib/events/money";

type Section = "desk" | "kiosk";

export default function CashPage() {
  return (
    <div className="space-y-6">
      <EventHero section="Cash and kiosk" lead="Cash at the venue desk, the registration kiosk and its volunteers." />
      <PaymentsGate><Cash /></PaymentsGate>
    </div>
  );
}

function Cash() {
  const [section, setSection] = useState<Section>("desk");
  return (
    <div className="space-y-4">
      <SectionSwitch label="Cash sections" value={section} onChange={setSection} items={[{ key: "desk", label: "Cash desk" }, { key: "kiosk", label: "Kiosk" }]} />
      {section === "desk" ? <CashDesk /> : <Kiosk />}
    </div>
  );
}

/** Takes the exact amount due for one registration; one key per registration so a double click gives one receipt. */
function useTakeCash(onDone: () => void) {
  const eventId = useEventId();
  const { busy, run } = useEventsAction();
  const keys = useRef(new Map<string, string>());
  const [receipt, setReceipt] = useState<CashReceipt | null>(null);
  const take = async (registrationId: string, amountPaise: number, checkIn: boolean) => {
    if (!(await confirmDialog({ title: "Take cash", message: `Collect ${money(amountPaise)} in cash?`, confirmLabel: "Cash received" }))) return;
    if (!keys.current.has(registrationId)) keys.current.set(registrationId, newKey("cash"));
    const r = await run(() => takeCash(eventId, registrationId, { amountPaise, idempotencyKey: keys.current.get(registrationId)!, checkIn }), "Cash recorded");
    if (r) { keys.current.delete(registrationId); setReceipt(r); onDone(); }
  };
  return { busy, run, take, receipt, clearReceipt: () => setReceipt(null) };
}

function Receipt({ r, onClose }: { r: CashReceipt; onClose: () => void }) {
  const fmt = useFormat();
  return (
    <section aria-live="polite" className="space-y-2 rounded-2lg border border-accent-500 bg-background-tertiary-default p-4">
      <h3 className="text-lg font-semibold">Receipt {r.receiptNumber}</h3>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-text-secondary">Registration</dt><dd>{r.reference}</dd></div>
        <div><dt className="text-text-secondary">Amount</dt><dd className="tabular-nums">{money(r.amountPaise)}</dd></div>
        <div><dt className="text-text-secondary">Collected</dt><dd>{fmt.dateTime(r.collectedAt)} by {r.collectedBy.name}</dd></div>
        <div><dt className="text-text-secondary">Checked in</dt><dd>{r.checkedIn ? "Yes" : "No"}</dd></div>
      </dl>
      {r.replayed && <p className="text-body-regular text-text-secondary">This cash was already recorded; this is the same receipt.</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => window.print()}>Print</Button>
        <Button size="sm" variant="outline" onClick={onClose}>Close</Button>
      </div>
    </section>
  );
}

function CashDesk() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [checkIn, setCheckIn] = useState(true);
  const [page, setPage] = useState(1);
  const found = useEventsData(term ? `${eventId}|${term}` : null, (signal) => searchKiosk(eventId, term, signal));
  const pending = useEventsData(`${eventId}|pending|${page}`, (signal) => listCashPending(eventId, "", page, signal));
  const cash = useTakeCash(() => { pending.reload(); if (term) found.reload(); });

  return (
    <div className="space-y-4">
      {cash.receipt && <Receipt r={cash.receipt} onClose={cash.clearReceipt} />}
      <Panel title="Find a registration" description="Search by name, phone, email or registration number.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }}>
          <Field label="Search" htmlFor="cash-q"><Input id="cash-q" value={q} onChange={(e) => setQ(e.target.value)} className="w-72" /></Field>
          <Button type="submit" disabled={q.trim().length < 2}>Search</Button>
          <label className="flex items-center gap-2 text-sm"><Switch checked={checkIn} onCheckedChange={setCheckIn} />Check in when cash is taken</label>
        </form>
        {term && (
          <EventsData state={found} isEmpty={(d) => d.length === 0} emptyText="Nobody matches that search.">
            {(rows) => (
              <SimpleTable rows={rows} rowKey={(p) => p.registrationId ?? p.memberId ?? p.name} columns={[
                { header: "Name", cell: (p) => <><span className="font-medium">{p.name}</span><div className="text-caption-1-medium text-text-secondary">{p.reference ?? "No reference until paid"}</div></> },
                { header: "Status", cell: (p) => p.status },
                { header: "Due", className: "text-right tabular-nums", cell: (p) => (p.amountDuePaise ? money(p.amountDuePaise) : "Nothing") },
                { header: "Checked in", cell: (p) => (p.checkedInAt ? fmt.time(p.checkedInAt) : "No") },
                { header: "", cell: (p) => p.registrationId && (
                  <div className="flex gap-2">
                    {p.amountDuePaise > 0 && <Button size="sm" disabled={cash.busy} onClick={() => cash.take(p.registrationId!, p.amountDuePaise, checkIn)}>Take cash</Button>}
                    {p.amountDuePaise === 0 && !p.checkedInAt && (
                      <Button size="sm" variant="outline" disabled={cash.busy} onClick={async () => { if (await cash.run(() => kioskCheckIn(eventId, p.registrationId!), "Checked in")) found.reload(); }}>Check in</Button>
                    )}
                  </div>
                ) },
              ]} />
            )}
          </EventsData>
        )}
      </Panel>
      <Panel title="Waiting for cash" description="Registrations that chose to pay at the venue, oldest hold first.">
        <EventsData state={pending} isEmpty={(d) => d.items.length === 0} emptyText="Nobody is waiting to pay cash.">
          {(d) => (
            <div className="space-y-3">
              <SimpleTable rows={d.items} rowKey={(r) => r.registrationId} columns={[
                { header: "Registration", cell: (r) => <><span className="font-medium">{r.name ?? r.reference ?? "Registration"}</span><div className="text-caption-1-medium text-text-secondary">{r.reference ?? "No reference until paid"}</div></> },
                { header: "Due", className: "text-right tabular-nums", cell: (r) => money(r.amountPaise) },
                { header: "Held until", cell: (r) => fmt.dateTime(r.holdUntil) },
                { header: "", cell: (r) => (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={cash.busy} onClick={() => cash.take(r.registrationId, r.amountPaise, checkIn)}>Take cash</Button>
                    <Button size="sm" variant="outline" disabled={cash.busy} onClick={() => cash.run(() => resendVenueCode(eventId, r.registrationId), "Code sent by email")}>Send code again</Button>
                    <Button size="sm" variant="outline" disabled={cash.busy} onClick={async () => {
                      if (!(await confirmDialog({ title: "No-show", message: `Free the seat of ${r.name ?? r.reference ?? "this registration"}?`, confirmLabel: "Free the seat", destructive: true }))) return;
                      if (await cash.run(() => markNoShow(eventId, r.registrationId), "Seat freed")) pending.reload();
                    }}>No-show</Button>
                  </div>
                ) },
              ]} />
              <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
            </div>
          )}
        </EventsData>
      </Panel>
    </div>
  );
}

function Kiosk() {
  const eventId = useEventId();
  const fmt = useFormat();
  const info = useEventsData(`${eventId}|kiosk`, (signal) => getKiosk(eventId, signal));
  const volunteers = useEventsData(`${eventId}|volunteers`, (signal) => listVolunteers(eventId, signal));
  const { busy, run } = useEventsAction();
  const [form, setForm] = useState({ fullName: "", phone: "" });

  const add = async () => {
    if (await run(() => addVolunteer(eventId, { fullName: form.fullName.trim(), phone: form.phone.trim() }), "Volunteer added")) {
      setForm({ fullName: "", phone: "" });
      volunteers.reload();
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Kiosk" description="The registration desk at the venue: walk-ins, check-in and cash.">
        <EventsData state={info} skeleton="tiles">
          {(k) => (
            <div className="space-y-3">
              <Figures items={[
                { label: "Confirmed", value: fmt.number(k.stats.confirmed) },
                { label: "Checked in", value: fmt.number(k.stats.checkedIn) },
                { label: "Waiting for cash", value: fmt.number(k.stats.pendingVenue) },
                { label: "Walk-ins today", value: fmt.number(k.stats.walkInsToday) },
                { label: "Cash collected", value: money(k.stats.cashCollectedPaise) },
                { label: "Cash still due", value: money(k.stats.cashPendingPaise) },
                { label: "My cash today", value: money(k.stats.myCashTodayPaise) },
                { label: "Revenue", value: money(k.stats.revenuePaise) },
              ]} />
              <p className="text-body-regular text-text-secondary">
                {k.cashOpen ? "Cash is being taken at the venue." : "Cash at the venue is closed."}{" "}
                {k.canWalkIn ? "Walk-ins can register." : "Walk-ins cannot register now."}
              </p>
            </div>
          )}
        </EventsData>
      </Panel>
      <Panel title="Kiosk volunteers" description="People who can run the kiosk for this event. They sign in with their phone number.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <Field label="Full name" htmlFor="vol-name"><Input id="vol-name" maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Phone" htmlFor="vol-phone"><Input id="vol-phone" type="tel" maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Button type="submit" disabled={busy || !form.fullName.trim() || form.phone.trim().length < 6}>Add volunteer</Button>
        </form>
        <EventsData state={volunteers} isEmpty={(d) => d.length === 0} emptyText="No kiosk volunteers yet.">
          {(rows) => (
            <SimpleTable rows={rows} rowKey={(v) => v.membershipId} columns={[
              { header: "Name", cell: (v) => v.name },
              { header: "Phone", cell: (v) => v.phone ?? "" },
              { header: "Added", cell: (v) => `${fmt.date(v.addedAt)}${v.addedBy ? ` by ${v.addedBy.name}` : ""}` },
              { header: "", cell: (v) => (
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: "Remove volunteer", message: `Remove ${v.name} from the kiosk?`, confirmLabel: "Remove", destructive: true }))) return;
                  if (await run(() => removeVolunteer(eventId, v.membershipId), "Volunteer removed")) volunteers.reload();
                }}>Remove</Button>
              ) },
            ]} />
          )}
        </EventsData>
      </Panel>
    </div>
  );
}
