"use client";

// M24 Event analytics: registrations, gate check-in and visitor engagement for a date range, and every export in one
// place. Payment figures come with the Stripe phase.

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/hooks/useFormat";
import {
  EventsData, Field, Figures, PageTitle, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { exportRegistrations, getEventAnalytics, getGateAnalytics, getRegistrationSummary, type Range } from "@/lib/events/analytics";
import { exportGateReport, SCAN_STATUS_LABELS } from "@/lib/events/gate";
import { exportExhibitorEngagement, getEngagement } from "@/lib/events/engagement";
import { exportCct } from "@/lib/events/cct";

const STATUS_LABELS: Record<string, string> = {
  holding: "Started, not finished", pending_payment: "Waiting for payment", confirmed: "Confirmed", cancelled: "Cancelled", expired: "Expired",
};
const label = (k: string) => STATUS_LABELS[k] ?? k.replace(/_/g, " ");

/** A plain horizontal bar list: the share of the largest value. */
function Bars({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(6rem,12rem)_1fr_3rem] items-center gap-2 text-sm">
          <span className="truncate">{r.label}</span>
          <span className="h-2 rounded-sm bg-muted" aria-hidden><span className="block h-2 rounded-sm bg-primary" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="text-right tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default function EventAnalyticsPage() {
  const eventId = useEventId();
  const fmt = useFormat();
  const [range, setRange] = useState<Range>({});
  const key = `${eventId}:${JSON.stringify(range)}`;
  const summary = useEventsData(`regsum:${eventId}`, (s) => getRegistrationSummary(eventId, s));
  const reg = useEventsData(`an:${key}`, (s) => getEventAnalytics(eventId, range, s));
  const gate = useEventsData(`gan:${key}`, (s) => getGateAnalytics(eventId, range, s));
  const eng = useEventsData(`engan:${key}`, (s) => getEngagement(eventId, range, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-6">
      <PageTitle title="Analytics" description="Registrations, check-in and engagement for this event." />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From" htmlFor="anFrom"><Input id="anFrom" type="date" value={range.from ?? ""} onChange={(e) => setRange({ ...range, from: e.target.value || undefined })} /></Field>
        <Field label="To" htmlFor="anTo"><Input id="anTo" type="date" value={range.to ?? ""} onChange={(e) => setRange({ ...range, to: e.target.value || undefined })} /></Field>
      </div>

      <EventsData state={summary} skeleton="tiles">
        {(s) => <Figures items={[{ label: "Registrations", value: s.total }, { label: "Today", value: s.today }, { label: "Last 7 days", value: s.last7Days }]} />}
      </EventsData>

      <Panel title="Registrations">
        <EventsData state={reg} isEmpty={(a) => Object.keys(a.byStatus).length === 0} emptyText="No registrations in this period.">
          {(a) => (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2"><h4 className="font-medium">By status</h4><Bars rows={Object.entries(a.byStatus).map(([k, v]) => ({ key: k, label: label(k), value: v }))} /></div>
              <div className="space-y-2"><h4 className="font-medium">By source</h4><Bars rows={Object.entries(a.bySource).map(([k, v]) => ({ key: k, label: label(k), value: v }))} /></div>
              {a.daily.length > 0 && (
                <div className="lg:col-span-2">
                  <SimpleTable rows={a.daily} rowKey={(r) => r.day} columns={[
                    { header: "Day", cell: (r) => fmt.date(r.day) }, { header: "Registrations", cell: (r) => r.registrations }, { header: "Confirmed", cell: (r) => r.confirmed },
                  ]} />
                </div>
              )}
              {a.coupons.length > 0 && <div className="space-y-2"><h4 className="font-medium">Coupon codes used</h4><Bars rows={a.coupons.map((c) => ({ key: c.code, label: c.code, value: c.uses }))} /></div>}
            </div>
          )}
        </EventsData>
      </Panel>

      <Panel title="Gate check-in">
        <EventsData state={gate} skeleton="tiles">
          {(g) => !g.totals.badgesEnabled ? <p className="text-sm text-muted-foreground">Badges are off for this event.</p> : (
            <div className="space-y-4">
              <Figures items={[
                { label: "Checked in", value: `${g.totals.checkedIn} of ${g.totals.registrants}` }, { label: "Check-in rate", value: `${g.totals.checkInRatePercent}%` },
                { label: "Scans", value: g.totals.totalScans },
              ]} />
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2"><h4 className="font-medium">Scans by hour ({fmt.date(g.date)})</h4>
                  <Bars rows={g.hourly.filter((h) => h.scans > 0).map((h) => ({ key: String(h.hour), label: `${String(h.hour).padStart(2, "0")}:00`, value: h.scans }))} /></div>
                <div className="space-y-2"><h4 className="font-medium">By scanner</h4><Bars rows={g.byBooth.map((b) => ({ key: b.boothId, label: b.name, value: b.scans }))} /></div>
                <div className="space-y-2"><h4 className="font-medium">Scan results</h4><Bars rows={Object.entries(g.byStatus).map(([k, v]) => ({ key: k, label: SCAN_STATUS_LABELS[k] ?? k, value: v }))} /></div>
                <div className="space-y-2"><h4 className="font-medium">Check-in by category</h4>
                  <SimpleTable rows={g.byCategory} rowKey={(c) => c.categoryId ?? "none"} columns={[
                    { header: "Category", cell: (c) => c.name }, { header: "Checked in", cell: (c) => `${c.checkedIn} of ${c.people}` }, { header: "Rate", cell: (c) => `${c.ratePercent}%` },
                  ]} /></div>
              </div>
            </div>
          )}
        </EventsData>
      </Panel>

      <Panel title="Visitor engagement">
        <EventsData state={eng} skeleton="tiles">
          {(e) => !e.totals.exhibitorsEnabled ? <p className="text-sm text-muted-foreground">Exhibitors are not part of this event.</p> : (
            <Figures items={[
              { label: "Stall visits", value: e.totals.stallScans }, { label: "Enquiries", value: e.totals.leads },
              { label: "Meetings", value: e.totals.meetings }, { label: "Reviews", value: e.totals.reviews },
            ]} />
          )}
        </EventsData>
      </Panel>

      <Panel title="Exports" description="Excel files of the figures above, for this event.">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportRegistrations(eventId, "xlsx"))}>Registrations</Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportGateReport(eventId, "summary", "xlsx"))}>Gate scan summary</Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportGateReport(eventId, "attendees", "xlsx"))}>Attendees</Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportExhibitorEngagement(eventId, range, "xlsx"))}>Exhibitor engagement</Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportCct(eventId, undefined, "xlsx"))}>CCT referrals</Button>
        </div>
      </Panel>
    </div>
  );
}
