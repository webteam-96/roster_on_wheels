"use client";

// M09 registrations: search, status filter, paging, export. Nothing payment-related is shown (Stripe comes later).

import { FormEvent, useState } from "react";
import Link from "next/link";
import { cx } from "@/utils/cx";
import { Download } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { EventHero } from "@/components/events/EventHero";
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

  const total = Object.values(byStatus).reduce((n, v) => n + v, 0);
  const tiles = [
    { label: "Registrations", value: summary.data ? fmt.number(total) : "..." },
    { label: "Today", value: summary.data ? fmt.number(summary.data.today) : "..." },
    { label: "Last 7 days", value: summary.data ? fmt.number(summary.data.last7Days) : "..." },
    { label: query || status ? "Matching" : "Listed", value: list.data ? fmt.number(list.data.total) : "...", sub: status ? REG_STATUS_LABEL[status] : query ? `"${query}"` : undefined },
  ];

  return (
    <AgPage>
      <EventHero
        section="Registrations"
        lead="Everyone who registered, with search, status filter and export."
        action={<>
          <Button size="small" variant="secondary" leadingIcon={Download} disabled={busy} onClick={() => download("csv")}>CSV</Button>
          <Button size="small" variant="secondary" leadingIcon={Download} disabled={busy} onClick={() => download("xlsx")}>Excel</Button>
          <ButtonLink size="small" variant="secondary" href={`/events/${event.id}/registrations/sync`}>Google Form and Sheet</ButtonLink>
        </>}
        tiles={tiles}
      />
      <AgCard>
        <AgSectionHead title="All registrations" hint={`${PAGE_SIZE} a page, newest first. Open a reference to see the answers.`} />
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
            {["", ...REG_STATUSES].map((s) => (
              <Button key={s || "all"} size="small" variant={status === s ? "primary" : "secondary"} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>
                {s ? REG_STATUS_LABEL[s] : "All"}{s && byStatus[s] != null ? ` (${fmt.number(byStatus[s])})` : ""}
              </Button>
            ))}
          </div>
          <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
            <SearchField className="w-72 max-w-full" placeholder="Reference, name, phone or email" value={search} onChange={setSearch} aria-label="Search registrations" />
            <Button type="submit" size="small" variant="secondary">Search</Button>
          </form>
        </div>
        <DataState
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          empty={(list.data?.items.length ?? 0) === 0}
          emptyText={query || status ? "No registrations match." : "No registrations yet. Share the event page to get the first ones."}
        >
          <AgTable label="Registrations">
            <thead>
              <tr>
                <th className={agTh}>Reference</th><th className={agTh}>Name</th><th className={agTh}>Contact</th>
                <th className={agTh}>Status</th><th className={agTh}>From</th><th className={agTh}>Registered</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((r) => (
                <tr key={r.id}>
                  <td className={agTd}><Link href={`/events/${event.id}/registrations/${r.id}`} className="rounded-sm text-body-semibold text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">{r.reference ?? "Pending"}</Link></td>
                  <td className={agTd}>{r.name ?? ""}</td>
                  <td className={agTd}><div>{r.email}</div><div className="text-caption-1-medium text-text-secondary">{r.phone}</div></td>
                  <td className={agTd}>{REG_STATUS_LABEL[r.status] ?? r.status}</td>
                  <td className={agTd}>{SOURCE_LABEL[r.source] ?? r.source}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}>{fmt.dateTime(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
          {list.data && list.data.total > PAGE_SIZE && (
            <div className="mt-4">
              <Pagination page={page} totalPages={Math.ceil(list.data.total / PAGE_SIZE)} totalCount={list.data.total} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          )}
        </DataState>
      </AgCard>
      <ErrorAlert open={!!error} title="Could not export" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
