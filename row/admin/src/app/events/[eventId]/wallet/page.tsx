"use client";

// M19 wallets (phase 6): the event's badge wallets at a glance, the top-ups, sales per booth vendor, and the event
// group's shared wallet when the event belongs to a group.

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useEvent } from "@/components/events/EventContext";
import {
  EventsData, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { PaymentsGate, SectionSwitch } from "@/components/events/PaymentsGate";
import { EventHero } from "@/components/events/EventHero";
import { useFormat } from "@/hooks/useFormat";
import { TX_TYPE_LABEL, exportWallet, getGroupWallet, getWalletSummary, listTopUps, listVendorSales } from "@/lib/events/finance";
import { PAGE_SIZE, money } from "@/lib/events/money";

type Section = "overview" | "topups" | "vendors" | "group";

export default function WalletPage() {
  return (
    <div className="space-y-6">
      <EventHero section="Wallets" lead="Badge wallets: balances, top-ups, booth sales and the group wallet." />
      <PaymentsGate><Wallet /></PaymentsGate>
    </div>
  );
}

function Wallet() {
  const { event } = useEvent();
  const [section, setSection] = useState<Section>("overview");
  const items: { key: Section; label: string }[] = [
    { key: "overview", label: "Overview" }, { key: "topups", label: "Top-ups" }, { key: "vendors", label: "Booth vendors" },
    ...(event.eventGroupId ? [{ key: "group" as const, label: "Group wallet" }] : []),
  ];
  return (
    <div className="space-y-4">
      <SectionSwitch label="Wallet sections" value={section} onChange={setSection} items={items} />
      {section === "overview" && <Overview />}
      {section === "topups" && <TopUps />}
      {section === "vendors" && <Vendors />}
      {section === "group" && <GroupWallet />}
    </div>
  );
}

function Overview() {
  const eventId = useEventId();
  const fmt = useFormat();
  const { busy, run } = useEventsAction();
  const state = useEventsData(`${eventId}|wallet`, (signal) => getWalletSummary(eventId, signal));
  return (
    <Panel title="Wallets" description="Attendees load money on their badge and spend it at the booths."
      actions={<Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => exportWallet(eventId))}>Export transactions</Button>}>
      <EventsData state={state} skeleton="tiles" isEmpty={(s) => s.wallets === 0} emptyText="No wallets yet. They appear once attendees top up their badge.">
        {(s) => (
          <div className="space-y-3">
            {s.scopeType === "group" && <p className="text-body-regular text-text-secondary">These wallets are shared across the group {s.scopeName}.</p>}
            <Figures items={[
              { label: "Wallets", value: fmt.number(s.wallets) },
              { label: "Balance held", value: money(s.balancePaise) },
              { label: "Topped up", value: money(s.toppedUpPaise) },
              { label: "Spent", value: money(s.spentPaise) },
              { label: "Topped up today", value: money(s.todayTopUpPaise) },
              { label: "Spent today", value: money(s.todaySpentPaise) },
            ]} />
          </div>
        )}
      </EventsData>
    </Panel>
  );
}

function TopUps() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [page, setPage] = useState(1);
  const state = useEventsData(`${eventId}|topups|${page}`, (signal) => listTopUps(eventId, page, signal));
  return (
    <Panel title="Top-ups">
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No top-ups yet.">
        {(d) => (
          <div className="space-y-3">
            <SimpleTable rows={d.items} rowKey={(t) => t.id} columns={[
              { header: "Number", cell: (t) => `#${t.number}` },
              { header: "When", cell: (t) => fmt.dateTime(t.at) },
              { header: "Type", cell: (t) => TX_TYPE_LABEL[t.type] ?? t.type },
              { header: "Amount", className: "text-right tabular-nums", cell: (t) => money(t.amountPaise) },
              { header: "Balance after", className: "text-right tabular-nums", cell: (t) => money(t.balanceAfterPaise) },
            ]} />
            <Pager page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
          </div>
        )}
      </EventsData>
    </Panel>
  );
}

function Vendors() {
  const eventId = useEventId();
  const fmt = useFormat();
  const state = useEventsData(`${eventId}|vendors`, (signal) => listVendorSales(eventId, signal));
  return (
    <Panel title="Booth vendors" description={<>Booths are set up under <Link className="underline" href={`/events/${eventId}/gate`}>Gate</Link>. Each booth signs in with its own login and sells against attendee wallets.</>}>
      <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No booth has made a sale yet.">
        {(rows) => (
          <SimpleTable rows={rows} rowKey={(v) => v.boothId} columns={[
            { header: "Booth", cell: (v) => v.boothName },
            { header: "Sales", className: "text-right tabular-nums", cell: (v) => fmt.number(v.count) },
            { header: "Total", className: "text-right tabular-nums", cell: (v) => money(v.totalPaise) },
            { header: "Last sale", cell: (v) => (v.lastAt ? fmt.dateTime(v.lastAt) : "") },
          ]} />
        )}
      </EventsData>
    </Panel>
  );
}

function GroupWallet() {
  const { event } = useEvent();
  const fmt = useFormat();
  const groupId = event.eventGroupId ?? "";
  const state = useEventsData(`${event.organizationId}|${groupId}`, (signal) => getGroupWallet(event.organizationId, groupId, signal));
  return (
    <Panel title={`Group wallet: ${event.eventGroupName ?? "event group"}`} description="One wallet balance used across every event of the group.">
      <EventsData state={state} skeleton="tiles">
        {(g) => !g.groupWalletEnabled ? <p className="text-body-regular text-text-secondary">The group wallet is off for this group. Each event keeps its own wallets.</p> : (
          <div className="space-y-3">
            <Figures items={[
              { label: "Wallets", value: fmt.number(g.wallets) },
              { label: "Balance held", value: money(g.balancePaise) },
              { label: "Topped up", value: money(g.toppedUpPaise) },
              { label: "Spent", value: money(g.spentPaise) },
            ]} />
            <SimpleTable rows={g.events} rowKey={(e) => e.eventId} columns={[
              { header: "Event", cell: (e) => e.eventName },
              { header: "Topped up", className: "text-right tabular-nums", cell: (e) => money(e.toppedUpPaise) },
              { header: "Spent", className: "text-right tabular-nums", cell: (e) => money(e.spentPaise) },
              { header: "Transactions", className: "text-right tabular-nums", cell: (e) => fmt.number(e.transactions) },
            ]} />
          </div>
        )}
      </EventsData>
    </Panel>
  );
}
