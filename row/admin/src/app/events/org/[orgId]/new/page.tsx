"use client";

// M06 create an event in one Events org. It starts as a draft; publish it from the event's overview.

import { useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import DataState, { EventsErrorCard } from "@/components/events/EventsStates";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useFormat } from "@/hooks/useFormat";
import EventForm from "@/components/events/EventForm";
import { useEventsData } from "@/components/events/useEventsData";
import { createEvent, listEventGroups, type SaveEvent } from "@/lib/events/events";

export default function NewEventPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
  const fmt = useFormat();
  const groups = useEventsData(() => listEventGroups(orgId), [orgId]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function save(body: SaveEvent) {
    setSaving(true);
    setError(null);
    try {
      const ev = await createEvent(orgId, body);
      router.push(`/events/${ev.id}`);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  }

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#F7A81B">Events and QR</HeroChip><HeroChip>Starts as a draft</HeroChip></>}
        title="New event"
        lead="The event starts as a draft. Build its form, then publish it from the event's overview."
      >
        <HeroTile label="Status on create" value="Draft" sub="Publish from the overview" />
        <HeroTile label="Event groups" value={groups.data ? fmt.number(groups.data.length) : "-"} sub="To put the event in" />
      </AgHero>
      {error != null && <EventsErrorCard error={error} />}
      <DataState loading={groups.loading} error={groups.error} onRetry={groups.reload}>
        <EventForm groups={groups.data ?? []} saving={saving} error={error} submitLabel="Create event" onSubmit={save} />
      </DataState>
    </AgPage>
  );
}
