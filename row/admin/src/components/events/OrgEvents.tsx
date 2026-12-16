"use client";

// M06 events list of one Events org, with the org dashboard figures (M24). Tick events to delete several at once
// (Events D-69, 9 Dec catch-up): active ones are archived first; all go to the recycle bin.

import { useState } from "react";
import Link from "next/link";
import { RiAddLine, RiDeleteBin6Line, RiFolderLine, RiSearchLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/ui/input";
import Pagination from "@/components/Pagination";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import DataState, { EventsErrorCard } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { EVENT_STATUSES, STATUS_LABEL, bulkDeleteEvents, listEvents } from "@/lib/events/events";
import { eventsErrorMessage } from "@/lib/events/http";
import { confirmDialog } from "@/lib/confirm";
import { getOrgDashboard, orgName } from "@/lib/events/orgs";
import { rememberEventOrg } from "@/lib/events/frame";
import { useAuth } from "@/contexts/AuthContext";
import { NoticesCard } from "@/components/events/NoticesCard";
import { MySetupCard } from "@/components/events/SetupChecklist";
import { cx } from "@/utils/cx";

const PAGE_SIZE = 20;
const SORTS: [string, string][] = [
  ["created_desc", "Newest first"],
  ["starts_asc", "Event date, soonest"],
  ["starts_desc", "Event date, latest"],
  ["name_asc", "Name A to Z"],
];
const STATUS_TONE: Record<string, AgTone> = { active: "good", draft: "neutral", paused: "warn", closed: "info", completed: "info", archived: "neutral" };

export default function OrgEvents({ orgId }: { orgId: string }) {
  const { isSuperAdmin } = useAuth();
  const fmt = useFormat();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("created_desc");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  const dash = useEventsData(() => getOrgDashboard(orgId), [orgId]);
  const list = useEventsData(
    () => listEvents({ organizationId: orgId, status, search: query, sort, page, pageSize: PAGE_SIZE }),
    [orgId, status, query, sort, page],
  );
  const counts = list.data?.statusCounts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const d = dash.data;
  const items = list.data?.items ?? [];
  items.forEach((ev) => rememberEventOrg(ev.id, orgId));
  // Events cannot be reached: no buttons, filters or figures that would not work, only the message.
  if (list.error && !list.data) return <AgPage><EventsErrorCard error={list.error} onRetry={() => { list.reload(); dash.reload(); }} /></AgPage>;
  const allPicked = items.length > 0 && items.every((ev) => picked.has(ev.id));
  const toggle = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });

  async function removePicked() {
    const ids = [...picked];
    const ok = await confirmDialog({
      title: `Delete ${ids.length} event${ids.length === 1 ? "" : "s"}`,
      message: "Active events are archived first: registrations close and they leave the app. All of them move to the recycle bin, where you can restore them.",
      confirmLabel: "Delete", destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await bulkDeleteEvents(ids);
      const failed = r.results.filter((x) => x.outcome === "failed");
      setNote(failed.length
        ? { tone: "bad", text: `${r.deleted + r.alreadyDeleted} deleted. Not deleted: ${failed.map((x) => `${x.name ?? "an event"} (${x.message ?? x.code ?? "refused"})`).join("; ")}.` }
        : { tone: "good", text: `${r.deleted + r.alreadyDeleted} event${ids.length === 1 ? "" : "s"} moved to the recycle bin.` });
      setPicked(new Set(failed.map((x) => x.eventId)));
      list.reload();
      dash.reload();
    } catch (e) {
      setNote({ tone: "bad", text: eventsErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  }
  const tile = (n: number | undefined) => (d ? fmt.number(n ?? 0) : "-");
  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#F7A81B">Events and QR</HeroChip>{d && d.upcomingEvents.length > 0 && <HeroChip>{fmt.number(d.upcomingEvents.length)} upcoming</HeroChip>}</>}
        title={orgName(d?.name) || "Events"}
        lead="Every event of this district or club. Open one to edit it, build its form and follow registrations."
        action={<ButtonLink href={`/events/org/${orgId}/new`} leadingIcon={RiAddLine}>New event</ButtonLink>}
      >
        <HeroTile label="Events" value={tile(d?.totalEvents)} />
        <HeroTile label="Active" value={tile(d?.eventsByStatus?.active)} />
        <HeroTile label="Drafts" value={tile(d?.eventsByStatus?.draft)} />
        <HeroTile label="Registrations" value={tile(d?.totalRegistrations)} />
      </AgHero>

      <NoticesCard />
      <MySetupCard orgId={orgId} />

      {dash.error != null && list.error == null && <EventsErrorCard error={dash.error} onRetry={dash.reload} />}

      <AgCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <AgSectionHead title="Events" hint="Filter by status, search by name or change the order." />
          <div className="flex flex-wrap gap-2">
            <ButtonLink size="small" variant="secondary" href={`/events/org/${orgId}/groups`} leadingIcon={RiFolderLine}>Event groups</ButtonLink>
            {/* Events lists deleted events only on a platform route the bridge opens to ROW SuperAdmins alone. */}
            {isSuperAdmin && <ButtonLink size="small" variant="secondary" href={`/events/org/${orgId}/recycle-bin`} leadingIcon={RiDeleteBin6Line}>Recycle bin</ButtonLink>}
          </div>
        </div>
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
          {picked.size > 0 && (
            <Button type="button" variant="danger" className="ms-auto" disabled={busy} onClick={removePicked}>
              Delete selected ({fmt.number(picked.size)})
            </Button>
          )}
        </form>
        {note && <p role="status" className={cx("mb-4 text-body-medium", note.tone === "bad" ? "text-[#B91C1C]" : "text-[#15803D]")}>{note.text}</p>}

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
                <th scope="col" className={cx(agTh, "w-12")}>
                  <Checkbox aria-label="Select every event on this page" isSelected={allPicked}
                    isIndeterminate={!allPicked && items.some((ev) => picked.has(ev.id))}
                    onChange={(on) => items.forEach((ev) => toggle(ev.id, on))} />
                </th>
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
                  <td className={agTd}><Checkbox aria-label={`Select ${ev.name}`} isSelected={picked.has(ev.id)} onChange={(on) => toggle(ev.id, on)} /></td>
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
