"use client";

// M06 recycle bin: deleted events of this org, with Restore.

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import ErrorAlert from "@/components/ErrorAlert";
import DataState, { EventsHeader } from "@/components/events/EventsStates";
import OrgNav from "@/components/events/OrgNav";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import { listDeletedEvents, restoreEvent } from "@/lib/events/events";

export default function RecycleBinPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const fmt = useFormat();
  const bin = useEventsData(() => listDeletedEvents(orgId), [orgId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function restore(id: string, name: string) {
    if (!(await confirmDialog({ title: "Restore event", message: `Bring "${name}" back? It returns with its registrations.`, confirmLabel: "Restore" }))) return;
    setBusy(id);
    try {
      await restoreEvent(id);
      bin.reload();
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const rows = bin.data ?? [];
  return (
    <div className="space-y-6 p-6">
      <OrgNav orgId={orgId} />
      <EventsHeader title="Recycle bin" text="Deleted events stay here until Events staff remove them for good." />
      <DataState loading={bin.loading} error={bin.error} onRetry={bin.reload} empty={rows.length === 0} emptyText="The recycle bin is empty.">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Event</th>
                  <th className="p-3 font-medium">Deleted</th>
                  <th className="p-3 text-right font-medium">Registrations</th>
                  <th className="p-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{d.name}</td>
                    <td className="p-3">{fmt.dateTime(d.deletedAt)}</td>
                    <td className="p-3 text-right tabular-nums">{fmt.number(d.registrations)}</td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => restore(d.id, d.name)}>Restore</Button>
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
