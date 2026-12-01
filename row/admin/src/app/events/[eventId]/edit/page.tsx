"use client";

// M06 edit an event's details.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useEvent } from "@/components/events/EventContext";
import EventForm from "@/components/events/EventForm";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { eventsErrorMessage } from "@/lib/events/http";
import { listEventGroups, updateEvent, type SaveEvent } from "@/lib/events/events";

export default function EditEventPage() {
  const { event, setEvent } = useEvent();
  const router = useRouter();
  const groups = useEventsData(() => listEventGroups(event.organizationId), [event.organizationId]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function save(body: SaveEvent) {
    setSaving(true);
    setError(null);
    try {
      setEvent(await updateEvent(event.id, body));
      router.push(`/events/${event.id}`);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  }

  return (
    <>
      {error != null && <p className="text-sm text-destructive" role="alert">{eventsErrorMessage(error)}</p>}
      {/* Event groups are org-level; an event admin without org access still edits the rest. */}
      <DataState loading={groups.loading} error={null}>
        <EventForm event={event} groups={groups.data ?? []} saving={saving} error={error} submitLabel="Save changes" onSubmit={save} />
      </DataState>
    </>
  );
}
