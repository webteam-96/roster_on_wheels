"use client";

// Super Admin: every district and club, and the way into its events, which open in that district's or club's dashboard.

import { useMemo, useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/ui/input";
import Pagination from "@/components/Pagination";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { cx } from "@/utils/cx";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { getEventsLinks, type EventsLink } from "@/lib/events/orgs";

const PAGE_SIZE = 25;

export default function EventsHubPage() {
  const links = useEventsData(() => getEventsLinks(), []);
  const { selectScope } = useAuth();
  const router = useRouter();
  const fmt = useFormat();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const rows = useMemo(() => links.data ?? [], [links.data]);
  const districts = rows.filter((l) => l.scopeType === "district").length;
  const q = search.trim().toLowerCase();
  const hits = q ? rows.filter((l) => l.name.toLowerCase().includes(q)) : rows;

  function openEvents(l: EventsLink) {
    const district = l.scopeType === "district";
    selectScope(district ? { districtId: l.scopeId } : { clubId: l.scopeId });
    router.push(district ? "/district-admin-dashboard/events" : "/club-admin-dashboard/events");
  }

  return (
    <AgPage>
      <AgHero title="Events">
        <HeroTile label="Districts" value={links.data ? fmt.number(districts) : "-"} />
        <HeroTile label="Clubs" value={links.data ? fmt.number(rows.length - districts) : "-"} />
      </AgHero>
      <DataState loading={links.loading} error={links.error} onRetry={links.reload} empty={rows.length === 0} emptyText="There are no active districts or clubs.">
        <AgCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <AgSectionHead title="Districts and clubs" />
            <Input className="h-9 max-w-xs" placeholder="Search by name" aria-label="Search districts and clubs" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <AgTable label="Districts and clubs">
            <thead>
              <tr>
                <th scope="col" className={agTh}>District or club</th>
                <th scope="col" className={agTh}>Type</th>
                <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {hits.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((l) => (
                <tr key={`${l.scopeType}-${l.scopeId}`}>
                  <td className={cx(agTd, "text-body-semibold")}>{l.name}</td>
                  <td className={agTd}>{l.scopeType === "district" ? "District" : "Club"}</td>
                  <td className={cx(agTd, "text-end")}><Button size="small" onClick={() => openEvents(l)}>Open events</Button></td>
                </tr>
              ))}
              {hits.length === 0 && <tr><td className={agTd} colSpan={3}>No district or club matches this name.</td></tr>}
            </tbody>
          </AgTable>
          {hits.length > PAGE_SIZE && (
            <div className="mt-4"><Pagination page={page} totalPages={Math.ceil(hits.length / PAGE_SIZE)} totalCount={hits.length} pageSize={PAGE_SIZE} onPageChange={setPage} /></div>
          )}
        </AgCard>
      </DataState>
    </AgPage>
  );
}
