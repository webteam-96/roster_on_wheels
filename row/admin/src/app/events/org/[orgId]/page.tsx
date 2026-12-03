"use client";

// M06 events list of one Events org, with the org dashboard figures (M24).

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiAddLine, RiSearchLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { Input } from "@/components/ui/input";
import Pagination from "@/components/Pagination";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import DataState, { EventsErrorCard } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { EVENT_STATUSES, STATUS_LABEL, listEvents } from "@/lib/events/events";
import { getOrgDashboard } from "@/lib/events/orgs";
import { cx } from "@/utils/cx";

const PAGE_SIZE = 20;
const SORTS: [string, string][] = [
  ["created_desc", "Newest first"],
  ["starts_asc", "Event date, soonest"],
  ["starts_desc", "Event date, latest"],
  ["name_asc", "Name A to Z"],
];
const STATUS_TONE: Record<string, AgTone> = { active: "good", draft: "neutral", paused: "warn", closed: "info", completed: "info", archived: "neutral" };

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

  const d = dash.data;
  const tile = (n: number | undefined) => (d ? fmt.number(n ?? 0) : "-");
  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#F7A81B">Events and QR</HeroChip>{d && d.upcomingEvents.length > 0 && <HeroChip>{fmt.number(d.upcomingEvents.length)} upcoming</HeroChip>}</>}
        title={d?.name ?? "Events"}
        lead="Every event of this district or club. Open one to edit it, build its form and follow registrations."
        action={<ButtonLink href={`/events/org/${orgId}/new`} leadingIcon={RiAddLine}>New event</ButtonLink>}
      >
        <HeroTile label="Events" value={tile(d?.totalEvents)} />
        <HeroTile label="Active" value={tile(d?.eventsByStatus?.active)} />
        <HeroTile label="Drafts" value={tile(d?.eventsByStatus?.draft)} />
        <HeroTile label="Registrations" value={tile(d?.totalRegistrations)} />
      </AgHero>

      {dash.error != null && list.error == null && <EventsErrorCard error={dash.error} onRetry={dash.reload} />}

      <AgCard>
        <AgSectionHead title="Events" hint="Filter by status, search by name or change the order." />
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Status">
          {["", ...EVENT_STATUSES].map((s) => (
            <Button key={s || "all"} size="small" variant={status === s ? "primary" : "secondary"} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>
              {s ? STATUS_LABEL[s] : "All"} ({fmt.number(s ? counts[s] ?? 0 : total)})
            </Button>
          ))}
        </div>
        <form
          className="mb-4 flex flex-wrap items-center gap-2"
          onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }}
        >
          <Input className="h-9 max-w-xs" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search events" />
          <Select aria-label="Sort" className="w-[220px]" selectedKey={sort} onSelectionChange={(k) => { if (k != null) { setSort(String(k)); setPage(1); } }}>
            {SORTS.map(([id, text]) => <SelectItem key={id} id={id} textValue={text}>{text}</SelectItem>)}
          </Select>
          <Button type="submit" variant="secondary" leadingIcon={RiSearchLine}>Search</Button>
        </form>

        <DataState
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          empty={(list.data?.items.length ?? 0) === 0}
          emptyText={query || status ? "No events match these filters." : "No events yet. Create the first one with New event."}
          emptyAction={!query && !status && <ButtonLink href={`/events/org/${orgId}/new`} leadingIcon={RiAddLine}>New event</ButtonLink>}
        >
          <AgTable label="Events">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Event</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Dates</th>
                <th scope="col" className={agTh}>Who can register</th>
                <th scope="col" className={cx(agTh, "text-end")}>Registrations</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((ev) => (
                <tr key={ev.id}>
                  <td className={agTd}>
                    <Link href={`/events/${ev.id}`} className="text-body-semibold text-text-primary underline-offset-2 hover:underline">{ev.name}</Link>
                    <div className="text-caption-1-medium text-text-secondary">
                      {[ev.eventGroupName, ev.mobileAppEnabled ? "In the app" : null].filter(Boolean).join(", ")}
                    </div>
                  </td>
                  <td className={agTd}><AgPill tone={STATUS_TONE[ev.status] ?? "neutral"}>{STATUS_LABEL[ev.status] ?? ev.status}</AgPill></td>
                  <td className={cx(agTd, "whitespace-nowrap")}>
                    {ev.startsOn ? fmt.date(ev.startsOn) : "Not set"}
                    {ev.endsOn && ev.endsOn !== ev.startsOn ? ` to ${fmt.date(ev.endsOn)}` : ""}
                  </td>
                  <td className={agTd}>{ev.registrationVisibility === "invited_only" ? "Invited only" : "Anyone"}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>
                    {fmt.number(ev.registrationsCurrent)}
                    {ev.registrationsMax ? ` of ${fmt.number(ev.registrationsMax)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
          {list.data && list.data.total > PAGE_SIZE && (
            <div className="mt-4">
              <Pagination
                page={page}
                totalPages={Math.ceil(list.data.total / PAGE_SIZE)}
                totalCount={list.data.total}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          )}
        </DataState>
      </AgCard>
    </AgPage>
  );
}
