"use client";

// M24 registration reports for one event: a date range, registrations by day, status and source, coupon use,
// and the registration exports. Money figures wait for Stripe.

import { FormEvent, useState } from "react";
import { Download } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChartSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import { EventHero } from "@/components/events/EventHero";
import { Columns, shareOf } from "@/components/events/EventCharts";
import { AG, AgBento, AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut, AgShareBar } from "@/components/ag/AgCharts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { eventsErrorMessage } from "@/lib/events/http";
import { REG_STATUS_LABEL, exportRegistrations } from "@/lib/events/registrations";
import { SOURCE_LABEL, getEventAnalytics } from "@/lib/events/reports";

export default function EventReportsPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [range, setRange] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useEventsData(() => getEventAnalytics(event.id, range.from, range.to), [event.id, range.from, range.to]);
  const a = data.data;
  const total = a ? Object.values(a.byStatus).reduce((x, y) => x + y, 0) : 0;

  async function download(format: "csv" | "xlsx") {
    setBusy(true);
    try {
      await exportRegistrations(event.id, {}, format, `${event.slug}-registrations.${format}`);
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const wait = <Skeleton className="h-9 w-20 bg-white/10" />;
  const n = (v: number) => (a ? fmt.number(v) : wait);

  return (
    <div className="space-y-6">
      <EventHero
        section="Reports"
        lead={a ? `Registrations from ${fmt.date(a.range.from)} to ${fmt.date(a.range.to)}.` : "Registrations by day, status and source, and the registration exports."}
        action={
          <div className="flex flex-col items-end gap-3">
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); setRange({ from, to }); }}>
              <label className="flex flex-col gap-1"><span className="text-caption-1-medium text-accent-200">From</span>
                <Input type="date" className="w-[160px] bg-background-primary-default text-text-primary" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label className="flex flex-col gap-1"><span className="text-caption-1-medium text-accent-200">To</span>
                <Input type="date" className="w-[160px] bg-background-primary-default text-text-primary" value={to} onChange={(e) => setTo(e.target.value)} /></label>
              <Button type="submit" variant="secondary">Show</Button>
            </form>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="gap-1.5" disabled={busy} onClick={() => download("csv")}><Download className="h-4 w-4" /> All registrations, CSV</Button>
              <Button size="sm" variant="secondary" className="gap-1.5" disabled={busy} onClick={() => download("xlsx")}><Download className="h-4 w-4" /> Excel</Button>
            </div>
          </div>
        }
        tiles={[
          { label: "Registrations", value: n(total) },
          { label: "Confirmed", value: n(a?.byStatus.confirmed ?? 0), sub: a && total > 0 ? `${Math.round(((a.byStatus.confirmed ?? 0) / total) * 100)}% of all` : undefined },
          { label: "Cancelled", value: n(a?.byStatus.cancelled ?? 0) },
          { label: "Coupons used", value: n(a?.coupons.reduce((x, c) => x + c.uses, 0) ?? 0) },
        ]}
      />

      <DataState loading={data.loading} error={data.error} onRetry={data.reload} skeleton={<ChartSkeleton />}
        empty={!!a && total === 0} emptyText="No registrations in this period.">
        {a && (
          <AgBento>
            <AgCard className="lg:col-span-12">
              <AgSectionHead title="Registrations by day" hint="All registrations, with the confirmed ones beside them." />
              <Columns rows={a.daily} x="day" xFormat={(d) => fmt.date(d)} label={`Registrations and confirmed per day, ${fmt.date(a.range.from)} to ${fmt.date(a.range.to)}`} height={280}
                series={[{ key: "registrations", label: "Registrations", color: AG.blue }, { key: "confirmed", label: "Confirmed", color: AG.gold }]} />
            </AgCard>
            <AgCard className="lg:col-span-5">
              <AgSectionHead title="By status" />
              <AgDonut items={shareOf(a.byStatus, (k) => REG_STATUS_LABEL[k] ?? k, fmt.number)} metric="registrations" total={fmt.number(total)} />
            </AgCard>
            <AgCard className="lg:col-span-7">
              <AgSectionHead title="By source" />
              <AgShareBar items={shareOf(a.bySource, (k) => SOURCE_LABEL[k] ?? k, fmt.number)} metric="registrations" total={fmt.number(total)} />
            </AgCard>
            {a.coupons.length > 0 && (
              <AgCard className="lg:col-span-12">
                <AgSectionHead title="Coupon use" />
                <AgShareBar items={a.coupons.map((c) => ({ id: c.code, name: c.code, value: c.uses, display: fmt.number(c.uses) }))} metric="uses"
                  total={fmt.number(a.coupons.reduce((x, c) => x + c.uses, 0))} />
              </AgCard>
            )}
          </AgBento>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not export" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
