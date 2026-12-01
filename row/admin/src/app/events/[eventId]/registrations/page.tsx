"use client";

// M09 registrations: search, status filter, paging, export. Nothing payment-related is shown (Stripe comes later).

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Download } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import Pagination from "@/components/Pagination";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { eventsErrorMessage } from "@/lib/events/http";
import { REG_STATUSES, REG_STATUS_LABEL, exportRegistrations, getRegistrationSummary, listRegistrations } from "@/lib/events/registrations";
import { SOURCE_LABEL } from "@/lib/events/reports";

const PAGE_SIZE = 25;

export default function RegistrationsPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summary = useEventsData(() => getRegistrationSummary(event.id), [event.id]);
  const list = useEventsData(() => listRegistrations(event.id, { search: query, status, page, pageSize: PAGE_SIZE }), [event.id, query, status, page]);
  const byStatus = summary.data?.byStatus ?? {};

  async function download(format: "csv" | "xlsx") {
    setBusy(true);
    try {
      await exportRegistrations(event.id, { search: query, status }, format, `${event.slug}-registrations.${format}`);
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setQuery(search.trim());
    setPage(1);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {["", ...REG_STATUSES].map((s) => (
            <Button key={s || "all"} size="sm" variant={status === s ? "default" : "outline"} onClick={() => { setStatus(s); setPage(1); }}>
              {s ? REG_STATUS_LABEL[s] : "All"}{s && byStatus[s] != null ? ` (${fmt.number(byStatus[s])})` : ""}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => download("csv")}><Download className="h-4 w-4" /> CSV</Button>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => download("xlsx")}><Download className="h-4 w-4" /> Excel</Button>
          <Button asChild size="sm" variant="outline"><Link href={`/events/${event.id}/registrations/sync`}>Google Form and Sheet</Link></Button>
        </div>
      </div>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <Input className="max-w-sm" placeholder="Reference, name, phone or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search registrations" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <DataState
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={(list.data?.items.length ?? 0) === 0}
        emptyText={query || status ? "No registrations match." : "No registrations yet. Share the event page to get the first ones."}
      >
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Reference</th><th className="p-3 font-medium">Name</th><th className="p-3 font-medium">Contact</th>
                  <th className="p-3 font-medium">Status</th><th className="p-3 font-medium">From</th><th className="p-3 font-medium">Registered</th>
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="p-3"><Link href={`/events/${event.id}/registrations/${r.id}`} className="font-medium text-primary hover:underline">{r.reference}</Link></td>
                    <td className="p-3">{r.name ?? ""}</td>
                    <td className="p-3"><div>{r.email}</div><div className="text-xs text-muted-foreground">{r.phone}</div></td>
                    <td className="p-3">{REG_STATUS_LABEL[r.status] ?? r.status}</td>
                    <td className="p-3">{SOURCE_LABEL[r.source] ?? r.source}</td>
                    <td className="p-3">{fmt.dateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        {list.data && list.data.total > PAGE_SIZE && (
          <Pagination page={page} totalPages={Math.ceil(list.data.total / PAGE_SIZE)} totalCount={list.data.total} pageSize={PAGE_SIZE} onPageChange={setPage} />
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not export" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
