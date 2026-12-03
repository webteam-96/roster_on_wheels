"use client";

// M06 event groups: events that belong together (a conference and its side events). Wallets are not shown:
// payments wait for Stripe (plan E8).

import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";
import { RiAddLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";
import { Input } from "@/components/ui/input";
import ErrorAlert from "@/components/ErrorAlert";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { eventsErrorMessage } from "@/lib/events/http";
import { createEventGroup, listEventGroups, updateEventGroup } from "@/lib/events/events";

export default function EventGroupsPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const fmt = useFormat();
  const groups = useEventsData(() => listEventGroups(orgId), [orgId]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      groups.reload();
      return true;
    } catch (e) {
      setError(eventsErrorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await run(() => createEventGroup(orgId, { name: name.trim() }))) setName("");
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    if (editing && (await run(() => updateEventGroup(orgId, editing.id, { name: editing.name.trim() })))) setEditing(null);
  }

  const rows = groups.data ?? [];
  const inGroups = rows.reduce((a, g) => a + g.eventCount, 0);
  return (
    <AgPage>
      <AgHero
        chips={<HeroChip dot="#F7A81B">Events and QR</HeroChip>}
        title="Event groups"
        lead="Group events that belong together, such as a conference and its side events."
      >
        <HeroTile label="Groups" value={groups.data ? fmt.number(rows.length) : "-"} />
        <HeroTile label="Events in groups" value={groups.data ? fmt.number(inGroups) : "-"} />
      </AgHero>
      <AgCard>
        <AgSectionHead title="Add a group" hint="Events pick their group when they are created or edited." />
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <Input className="h-9 max-w-sm" placeholder="New group name" value={name} maxLength={190} onChange={(e) => setName(e.target.value)} aria-label="New group name" />
          <Button type="submit" leadingIcon={RiAddLine} disabled={busy || !name.trim()}>Add group</Button>
        </form>
      </AgCard>
      <DataState loading={groups.loading} error={groups.error} onRetry={groups.reload} empty={rows.length === 0} emptyText="No event groups yet. Add the first one above.">
        <AgCard>
          <AgSectionHead title="Groups" />
          <AgTable label="Event groups">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Group</th>
                <th scope="col" className={agTh}>Code</th>
                <th scope="col" className={cx(agTh, "text-end")}>Events</th>
                <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id}>
                  <td className={agTd}>
                    {editing?.id === g.id ? (
                      <form onSubmit={rename} className="flex flex-wrap items-center gap-2">
                        <Input className="h-9 max-w-xs" value={editing.name} maxLength={190} onChange={(e) => setEditing({ id: g.id, name: e.target.value })} aria-label="Group name" />
                        <Button type="button" size="small" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" size="small" disabled={busy || !editing.name.trim()}>Save</Button>
                      </form>
                    ) : (
                      <span className="text-body-semibold">{g.name}</span>
                    )}
                  </td>
                  <td className={cx(agTd, "text-text-secondary")}>{g.code}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{fmt.number(g.eventCount)}</td>
                  <td className={cx(agTd, "text-end")}>
                    {editing?.id !== g.id && <Button size="small" variant="secondary" onClick={() => setEditing({ id: g.id, name: g.name })}>Rename</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
