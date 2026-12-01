"use client";

// M06 create an event in one Events org. It starts as a draft; publish it from the event's overview.

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import DataState, { EventsHeader } from "@/components/events/EventsStates";
import EventForm from "@/components/events/EventForm";
import OrgNav from "@/components/events/OrgNav";
import { useEventsData } from "@/components/events/useEventsData";
import { eventsErrorMessage } from "@/lib/events/http";
import { createEvent, listEventGroups, type SaveEvent } from "@/lib/events/events";

export default function NewEventPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const router = useRouter();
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
    <div className="space-y-6 p-6">
      <OrgNav orgId={orgId} />
      <EventsHeader title="New event" text="The event starts as a draft. Build its form, then publish it from the event's overview." />
      {error != null && <p className="text-sm text-destructive" role="alert">{eventsErrorMessage(error)}</p>}
      <DataState loading={groups.loading} error={groups.error} onRetry={groups.reload}>
        <EventForm groups={groups.data ?? []} saving={saving} error={error} submitLabel="Create event" onSubmit={save} />
      </DataState>
    </div>
  );
}
