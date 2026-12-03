"use client";

// M24 Event analytics: registrations, gate check-in and visitor engagement for a date range, and every export in one
// place. Payment figures come with the Stripe phase.

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/hooks/useFormat";
import { EventHero } from "@/components/events/EventHero";
import {
  EventsData, Figures, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { AG, AgBento, AgCard } from "@/components/ag/AgUi";
import { AgDonut, AgShareBar } from "@/components/ag/AgCharts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Columns, DailyArea, shareOf } from "@/components/events/EventCharts";
import { exportRegistrations, getEventAnalytics, getGateAnalytics, getRegistrationSummary, type Range } from "@/lib/events/analytics";
import { exportGateReport, SCAN_STATUS_LABELS } from "@/lib/events/gate";
import { exportExhibitorEngagement, getEngagement } from "@/lib/events/engagement";
import { exportCct } from "@/lib/events/cct";

const STATUS_LABELS: Record<string, string> = {
  holding: "Started, not finished", pending_payment: "Waiting for payment", confirmed: "Confirmed", cancelled: "Cancelled", expired: "Expired",
};
const label = (k: string) => STATUS_LABELS[k] ?? k.replace(/_/g, " ");

/** A titled chart block inside a section card. */
function Block({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <AgCard className={className}>
      <h3 className="m-0 mb-4 text-body-semibold text-text-primary">{title}</h3>
      {children}
    </AgCard>
  );
}

/** Date input on the navy lead card. */
function RangeInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption-1-medium text-accent-200">{label}</label>
      <Input id={id} type="date" className="w-[160px] bg-background-primary-default text-text-primary" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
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
  const s = summary.data;
  const g = gate.data;
  const wait = <Skeleton className="h-9 w-20 bg-white/10" />;
  const n = (v: number | undefined) => (v === undefined ? wait : fmt.number(v));
  return (
    <div className="space-y-6">
      <EventHero
        section="Analytics"
        lead="Registrations, check-in and engagement for this event."
        action={<>
          <RangeInput id="anFrom" label="From" value={range.from ?? ""} onChange={(v) => setRange({ ...range, from: v || undefined })} />
          <RangeInput id="anTo" label="To" value={range.to ?? ""} onChange={(v) => setRange({ ...range, to: v || undefined })} />
        </>}
        tiles={[
          { label: "Registrations", value: n(s?.total) },
          { label: "Today", value: n(s?.today) },
          { label: "Last 7 days", value: n(s?.last7Days) },
          { label: "Check-in rate", value: g ? (g.totals.badgesEnabled ? `${g.totals.checkInRatePercent}%` : "Badges off") : wait,
            sub: g?.totals.badgesEnabled ? `${fmt.number(g.totals.checkedIn)} of ${fmt.number(g.totals.registrants)} in` : undefined },
        ]}
      />
      {summary.error && <EventsData state={summary}>{() => null}</EventsData>}

      <Panel title="Registrations" description="For the dates chosen above; all dates when none are set.">
        <EventsData state={reg} isEmpty={(a) => Object.keys(a.byStatus).length === 0} emptyText="No registrations in this period.">
          {(a) => {
            const total = Object.values(a.byStatus).reduce((x, y) => x + y, 0);
            return (
              <AgBento>
                {a.daily.length > 0 && (
                  <Block title="Registrations per day" className="lg:col-span-8">
                    <DailyArea rows={a.daily} x="day" format={(d) => fmt.date(d)} label={`Registrations per day from ${fmt.date(a.range.from)} to ${fmt.date(a.range.to)}`}
                      series={[{ key: "registrations", label: "Registrations", color: AG.blue }, { key: "confirmed", label: "Confirmed", color: AG.gold }]} />
                  </Block>
                )}
                <Block title="By status" className={a.daily.length > 0 ? "lg:col-span-4" : "lg:col-span-6"}>
                  <AgDonut items={shareOf(a.byStatus, label, fmt.number)} metric="registrations" total={fmt.number(total)} />
                </Block>
                <Block title="By source" className="lg:col-span-6">
                  <AgShareBar items={shareOf(a.bySource, label, fmt.number)} metric="registrations" total={fmt.number(total)} />
                </Block>
                {a.coupons.length > 0 && (
                  <Block title="Coupon codes used" className="lg:col-span-6">
                    <AgShareBar items={a.coupons.map((c) => ({ id: c.code, name: c.code, value: c.uses, display: fmt.number(c.uses) }))} metric="uses"
                      total={fmt.number(a.coupons.reduce((x, c) => x + c.uses, 0))} />
                  </Block>
                )}
              </AgBento>
            );
          }}
        </EventsData>
      </Panel>

      <Panel title="Gate check-in">
        <EventsData state={gate} skeleton="tiles">
          {(g) => !g.totals.badgesEnabled ? <p className="m-0 text-body-regular text-text-secondary">Badges are off for this event.</p> : (
            <div className="space-y-4">
              <Figures items={[
                { label: "Checked in", value: `${fmt.number(g.totals.checkedIn)} of ${fmt.number(g.totals.registrants)}` }, { label: "Check-in rate", value: `${g.totals.checkInRatePercent}%` },
                { label: "Scans", value: fmt.number(g.totals.totalScans) },
              ]} />
              <AgBento>
                <Block title={`Scans by hour, ${fmt.date(g.date)}`} className="lg:col-span-8">
                  <Columns rows={g.hourly.map((h) => ({ hour: `${String(h.hour).padStart(2, "0")}:00`, scans: h.scans }))} x="hour"
                    series={[{ key: "scans", label: "Scans", color: AG.blue }]} label={`Gate scans per hour on ${fmt.date(g.date)}`} />
                </Block>
                <Block title="Scan results" className="lg:col-span-4">
                  <AgDonut items={shareOf(g.byStatus, (k) => SCAN_STATUS_LABELS[k] ?? k, fmt.number)} metric="scans" total={fmt.number(g.totals.totalScans)} />
                </Block>
                <Block title="By scanner" className="lg:col-span-5">
                  <AgShareBar items={g.byBooth.map((b) => ({ id: b.boothId, name: b.name, value: b.scans, display: fmt.number(b.scans) }))} metric="scans"
                    total={fmt.number(g.byBooth.reduce((x, b) => x + b.scans, 0))} />
                </Block>
                <Block title="Check-in by category" className="lg:col-span-7">
                  <SimpleTable rows={g.byCategory} rowKey={(c) => c.categoryId ?? "none"} columns={[
                    { header: "Category", cell: (c) => c.name },
                    { header: "Checked in", className: "text-right tabular-nums", cell: (c) => `${fmt.number(c.checkedIn)} of ${fmt.number(c.people)}` },
                    { header: "Rate", className: "text-right tabular-nums", cell: (c) => `${c.ratePercent}%` },
                  ]} />
                </Block>
              </AgBento>
            </div>
          )}
        </EventsData>
      </Panel>

      <Panel title="Visitor engagement">
        <EventsData state={eng} skeleton="tiles">
          {(e) => !e.totals.exhibitorsEnabled ? <p className="m-0 text-body-regular text-text-secondary">Exhibitors are not part of this event.</p> : (
            <Figures items={[
              { label: "Stall visits", value: fmt.number(e.totals.stallScans) }, { label: "Enquiries", value: fmt.number(e.totals.leads) },
              { label: "Meetings", value: fmt.number(e.totals.meetings) }, { label: "Reviews", value: fmt.number(e.totals.reviews) },
            ]} />
          )}
        </EventsData>
      </Panel>

      <Panel title="Exports" description="Excel files of the figures above, for this event.">
        <div className="flex flex-wrap justify-end gap-2">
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
