"use client";

// M06 event groups: events that belong together (a conference and its side events). Wallets are not shown:
// payments wait for Stripe (plan E8).

import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ErrorAlert from "@/components/ErrorAlert";
import DataState, { EventsHeader } from "@/components/events/EventsStates";
import OrgNav from "@/components/events/OrgNav";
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
  return (
    <div className="space-y-6 p-6">
      <OrgNav orgId={orgId} />
      <EventsHeader title="Event groups" text="Group events that belong together, such as a conference and its side events." />
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <Input className="max-w-sm" placeholder="New group name" value={name} maxLength={190} onChange={(e) => setName(e.target.value)} aria-label="New group name" />
        <Button type="submit" disabled={busy || !name.trim()}>Add group</Button>
      </form>
      <DataState loading={groups.loading} error={groups.error} onRetry={groups.reload} empty={rows.length === 0} emptyText="No event groups yet.">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Group</th>
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 text-right font-medium">Events</th>
                  <th className="p-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={g.id} className="border-b last:border-0">
                    <td className="p-3">
                      {editing?.id === g.id ? (
                        <form onSubmit={rename} className="flex gap-2">
                          <Input value={editing.name} maxLength={190} onChange={(e) => setEditing({ id: g.id, name: e.target.value })} aria-label="Group name" />
                          <Button type="submit" size="sm" disabled={busy || !editing.name.trim()}>Save</Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                        </form>
                      ) : (
                        <span className="font-medium">{g.name}</span>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground">{g.code}</td>
                    <td className="p-3 text-right tabular-nums">{fmt.number(g.eventCount)}</td>
                    <td className="p-3 text-right">
                      {editing?.id !== g.id && <Button size="sm" variant="outline" onClick={() => setEditing({ id: g.id, name: g.name })}>Rename</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
