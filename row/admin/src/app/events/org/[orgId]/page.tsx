"use client";

// M06 events list of one Events org, with the org dashboard figures (M24).

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import Pagination from "@/components/Pagination";
import { KpiTileSkeleton } from "@/components/dashboard/DashboardSkeleton";
import DataState, { EventsHeader, Figure } from "@/components/events/EventsStates";
import OrgNav from "@/components/events/OrgNav";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { EVENT_STATUSES, STATUS_LABEL, listEvents } from "@/lib/events/events";
import { getOrgDashboard } from "@/lib/events/orgs";

const PAGE_SIZE = 20;

export default function OrgEventsPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const fmt = useFormat();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("created_desc");
  const [page, setPage] = useState(1);

  const dash = useEventsData(() => getOrgDashboard(orgId), [orgId]);
  const list = useEventsData(
    () => listEvents({ organizationId: orgId, status, search: query, sort, page, pageSize: PAGE_SIZE }),
    [orgId, status, query, sort, page],
  );
  const counts = list.data?.statusCounts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6 p-6">
      <OrgNav orgId={orgId} />
      <EventsHeader
        title={dash.data?.name ?? "Events"}
        text="Every event of this district or club. Open one to edit it, build its form and follow registrations."
        actions={
          <Button asChild className="gap-1.5">
            <Link href={`/events/org/${orgId}/new`}><Plus className="h-4 w-4" /> New event</Link>
          </Button>
        }
      />

      <DataState
        loading={dash.loading}
        error={dash.error}
        onRetry={dash.reload}
        skeleton={<div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <KpiTileSkeleton key={i} />)}</div>}
      >
        {dash.data && (
          <div className="grid gap-3 sm:grid-cols-4">
            <Figure label="Events" value={fmt.number(dash.data.totalEvents)} />
            <Figure label="Active" value={fmt.number(dash.data.eventsByStatus?.active ?? 0)} />
            <Figure label="Drafts" value={fmt.number(dash.data.eventsByStatus?.draft ?? 0)} />
            <Figure label="Registrations" value={fmt.number(dash.data.totalRegistrations)} />
          </div>
        )}
      </DataState>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Status">
        {["", ...EVENT_STATUSES].map((s) => (
          <Button key={s || "all"} size="sm" variant={status === s ? "default" : "outline"} onClick={() => { setStatus(s); setPage(1); }}>
            {s ? STATUS_LABEL[s] : "All"} ({fmt.number(s ? counts[s] ?? 0 : total)})
          </Button>
        ))}
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }}
      >
        <Input className="max-w-xs" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search events" />
        <NativeSelect className="max-w-[200px]" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort">
          <option value="created_desc">Newest first</option>
          <option value="starts_asc">Event date, soonest</option>
          <option value="starts_desc">Event date, latest</option>
          <option value="name_asc">Name A to Z</option>
        </NativeSelect>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      <DataState
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={(list.data?.items.length ?? 0) === 0}
        emptyText={query || status ? "No events match these filters." : "No events yet. Create the first one with New event."}
      >
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Event</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Dates</th>
                  <th className="p-3 font-medium">Who can register</th>
                  <th className="p-3 text-right font-medium">Registrations</th>
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((ev) => (
                  <tr key={ev.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link href={`/events/${ev.id}`} className="font-medium text-primary hover:underline">{ev.name}</Link>
                      <div className="text-xs text-muted-foreground">
                        {[ev.eventGroupName, ev.mobileAppEnabled ? "In the app" : null].filter(Boolean).join(", ")}
                      </div>
                    </td>
                    <td className="p-3">{STATUS_LABEL[ev.status] ?? ev.status}</td>
                    <td className="p-3">
                      {ev.startsOn ? fmt.date(ev.startsOn) : "Not set"}
                      {ev.endsOn && ev.endsOn !== ev.startsOn ? ` to ${fmt.date(ev.endsOn)}` : ""}
                    </td>
                    <td className="p-3">{ev.registrationVisibility === "invited_only" ? "Invited only" : "Anyone"}</td>
                    <td className="p-3 text-right tabular-nums">
                      {fmt.number(ev.registrationsCurrent)}
                      {ev.registrationsMax ? ` of ${fmt.number(ev.registrationsMax)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        {list.data && list.data.total > PAGE_SIZE && (
          <Pagination
            page={page}
            totalPages={Math.ceil(list.data.total / PAGE_SIZE)}
            totalCount={list.data.total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}
      </DataState>
    </div>
  );
}
