"use client";

// M24 registration reports for one event: a date range, registrations by day, status and source, coupon use,
// and the registration exports. Money figures wait for Stripe.

import { FormEvent, useState } from "react";
import { Download } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ChartSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState, { Figure } from "@/components/events/EventsStates";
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
  const peak = Math.max(1, ...(a?.daily ?? []).map((d) => d.registrations));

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

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); setRange({ from, to }); }}>
          <label className="space-y-1 text-sm"><span className="block">From</span><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span className="block">To</span><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <Button type="submit" variant="outline">Show</Button>
        </form>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => download("csv")}><Download className="h-4 w-4" /> All registrations, CSV</Button>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => download("xlsx")}><Download className="h-4 w-4" /> Excel</Button>
        </div>
      </div>

      <DataState loading={data.loading} error={data.error} onRetry={data.reload} skeleton={<ChartSkeleton />}
        empty={!!a && total === 0} emptyText="No registrations in this period.">
        {a && (
          <>
            <p className="text-sm text-muted-foreground">{fmt.date(a.range.from)} to {fmt.date(a.range.to)}</p>
            <div className="grid gap-3 sm:grid-cols-4">
              <Figure label="Registrations" value={fmt.number(total)} />
              <Figure label="Confirmed" value={fmt.number(a.byStatus.confirmed ?? 0)} />
              <Figure label="Cancelled" value={fmt.number(a.byStatus.cancelled ?? 0)} />
              <Figure label="Coupons used" value={fmt.number(a.coupons.reduce((x, c) => x + c.uses, 0))} />
            </div>
            <Card>
              <CardContent className="space-y-2 p-4">
                <h3 className="font-semibold">Registrations by day</h3>
                <table className="w-full text-sm">
                  <caption className="sr-only">Registrations per day, with confirmed</caption>
                  <tbody>
                    {a.daily.map((d) => (
                      <tr key={d.day}>
                        <th scope="row" className="w-28 py-0.5 pr-2 text-left font-normal text-muted-foreground">{fmt.date(d.day)}</th>
                        <td className="py-0.5">
                          <div className="h-3 rounded-sm bg-primary/80" style={{ width: `${(d.registrations / peak) * 100}%`, minWidth: d.registrations ? 4 : 0 }} />
                        </td>
                        <td className="w-24 py-0.5 text-right tabular-nums">{fmt.number(d.registrations)} ({fmt.number(d.confirmed)})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <Breakdown title="By status" rows={Object.entries(a.byStatus).map(([k, v]) => [REG_STATUS_LABEL[k] ?? k, v])} fmt={fmt.number} />
              <Breakdown title="By source" rows={Object.entries(a.bySource).map(([k, v]) => [SOURCE_LABEL[k] ?? k, v])} fmt={fmt.number} />
            </div>
            {a.coupons.length > 0 && <Breakdown title="Coupon use" rows={a.coupons.map((c) => [c.code, c.uses])} fmt={fmt.number} />}
          </>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not export" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}

function Breakdown({ title, rows, fmt }: { title: string; rows: [string, number][]; fmt: (n: number) => string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <h3 className="mb-2 font-semibold">{title}</h3>
        <dl className="divide-y text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between py-1.5"><dt>{k}</dt><dd className="tabular-nums">{fmt(v)}</dd></div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
