"use client";

// M06 recycle bin: deleted events of this org, with Restore.

import { useState } from "react";
import { useParams } from "next/navigation";
import { RiArrowGoBackLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";
import ErrorAlert from "@/components/ErrorAlert";
import DataState from "@/components/events/EventsStates";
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
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#F7A81B">Events and QR</HeroChip><HeroChip>Super admin</HeroChip></>}
        title="Recycle bin"
        lead="Deleted events stay here until Events staff remove them for good."
      >
        <HeroTile label="Deleted events" value={bin.data ? fmt.number(rows.length) : "-"} />
        <HeroTile label="Their registrations" value={bin.data ? fmt.number(rows.reduce((a, d) => a + d.registrations, 0)) : "-"} sub="Come back on restore" />
      </AgHero>
      <DataState loading={bin.loading} error={bin.error} onRetry={bin.reload} empty={rows.length === 0} emptyText="The recycle bin is empty.">
        <AgCard>
          <AgSectionHead title="Deleted events" />
          <AgTable label="Deleted events">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Event</th>
                <th scope="col" className={agTh}>Deleted</th>
                <th scope="col" className={cx(agTh, "text-end")}>Registrations</th>
                <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className={cx(agTd, "text-body-semibold")}>{d.name}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}>{fmt.dateTime(d.deletedAt)}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{fmt.number(d.registrations)}</td>
                  <td className={cx(agTd, "text-end")}>
                    <Button size="small" variant="secondary" leadingIcon={RiArrowGoBackLine} disabled={busy === d.id} onClick={() => restore(d.id, d.name)}>Restore</Button>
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
