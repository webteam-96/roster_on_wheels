"use client";

// Event overview (M06 status and toggles, M07 share link, M24 dashboard figures).

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { KpiTileSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import CopyLink from "@/components/events/CopyLink";
import { useEvent } from "@/components/events/EventContext";
import { Toggle } from "@/components/events/EventForm";
import DataState, { Figure } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  STATUS_LABEL, archiveEvent, changeEventStatus, deleteEvent, getEventStats, unarchiveEvent, updateEvent, type EventDetail, type EventStatus,
} from "@/lib/events/events";
import { publicEventLink, publicFormLink } from "@/lib/events/landing";
import { REG_STATUS_LABEL, getRegistrationSummary } from "@/lib/events/registrations";

const ACTION_LABEL: Partial<Record<EventStatus, string>> = {
  active: "Publish", paused: "Pause registrations", closed: "Close registrations", completed: "Mark completed",
};

// One line under "Status:" per status (2 Dec live test: the draft text stayed after publishing).
const STATUS_HINT: Record<string, string> = {
  draft: "Drafts are visible only to the event team. Publish to open registration.",
  active: "The event page is public. Registration follows the switches below.",
  paused: "Registration is paused. The event page stays public.",
  closed: "Registration is closed. The event page stays public.",
  completed: "The event is over. Registrations and reports stay available.",
  archived: "Archived: hidden from the event lists until it is unarchived.",
};

export default function EventOverviewPage() {
  const { event, setEvent } = useEvent();
  const router = useRouter();
  const fmt = useFormat();
  const stats = useEventsData(() => getEventStats(event.id), [event.id, event.status]);
  const summary = useEventsData(() => getRegistrationSummary(event.id), [event.id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<EventDetail | unknown>) {
    setBusy(true);
    try {
      const r = await work();
      if (r && typeof r === "object" && "id" in r) setEvent(r as EventDetail);
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function status(s: EventStatus) {
    const ok = await confirmDialog({ title: ACTION_LABEL[s] ?? STATUS_LABEL[s], message: `Change "${event.name}" to ${STATUS_LABEL[s]}?`, confirmLabel: "Change" });
    if (ok) run(() => changeEventStatus(event.id, s));
  }

  async function archive() {
    const ok = await confirmDialog({ title: "Archive event", message: "The event ends: registrations close and it leaves the app. You can bring it back later.", confirmLabel: "Archive" });
    if (ok) run(() => archiveEvent(event.id));
  }

  async function remove() {
    const ok = await confirmDialog({ title: "Delete event", message: `Move "${event.name}" to the recycle bin? You can restore it from there.`, confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteEvent(event.id);
      router.push(`/events/org/${event.organizationId}`);
    } catch (e) {
      setError(eventsErrorMessage(e));
      setBusy(false);
    }
  }

  const figures = (
    <div className="grid gap-3 sm:grid-cols-4">
      <Figure label="Registrations" value={fmt.number(stats.data?.currentRegistrations ?? 0) + (stats.data?.maxRegistrations ? ` of ${fmt.number(stats.data.maxRegistrations)}` : "")} />
      <Figure label="Today" value={fmt.number(summary.data?.today ?? 0)} />
      <Figure label="Last 7 days" value={fmt.number(summary.data?.last7Days ?? 0)} />
      <Figure label="Registration" value={stats.data?.registrationOpen ? "Open" : "Closed"} />
    </div>
  );

  return (
    <>
      <DataState
        loading={stats.loading || summary.loading}
        error={stats.error || summary.error}
        onRetry={() => { stats.reload(); summary.reload(); }}
        skeleton={<div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <KpiTileSkeleton key={i} />)}</div>}
      >
        {figures}
        {stats.data && !stats.data.registrationOpen && stats.data.registrationMessage && (
          <p className="text-sm text-muted-foreground">{stats.data.registrationMessage}</p>
        )}
        {summary.data && (
          <Card>
            <CardContent className="flex flex-wrap gap-x-6 gap-y-2 p-4 text-sm">
              {Object.entries(summary.data.byStatus).map(([k, v]) => (
                <span key={k}>{REG_STATUS_LABEL[k] ?? k}: <strong className="tabular-nums">{fmt.number(v)}</strong></span>
              ))}
            </CardContent>
          </Card>
        )}
      </DataState>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Status: {STATUS_LABEL[event.status] ?? event.status}</h3>
              <p className="text-sm text-muted-foreground">{STATUS_HINT[event.status] ?? ""}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {event.nextStatuses.map((s) => (
                <Button key={s} size="sm" variant={s === "active" ? "default" : "outline"} disabled={busy} onClick={() => status(s)}>
                  {ACTION_LABEL[s] ?? STATUS_LABEL[s] ?? s}
                </Button>
              ))}
              {event.status === "archived" ? (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => unarchiveEvent(event.id))}>Unarchive</Button>
              ) : (
                <Button size="sm" variant="outline" disabled={busy} onClick={archive}>Archive</Button>
              )}
              <Button size="sm" variant="destructive" disabled={busy} onClick={remove}>Delete</Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Toggle
              id="ov-invite"
              label="Invited members only"
              checked={event.registrationVisibility === "invited_only"}
              disabled={busy}
              onChange={(v) => run(() => updateEvent(event.id, { registrationVisibility: v ? "invited_only" : "public" }))}
            />
            <Toggle
              id="ov-app"
              label="Show in the ROW app"
              hint={event.canEditMobileAppAccess ? undefined : "Only Events staff can change this for this event."}
              checked={event.mobileAppEnabled}
              disabled={busy || !event.canEditMobileAppAccess}
              onChange={(v) => run(() => updateEvent(event.id, { mobileAppEnabled: v }))}
            />
          </div>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/events/${event.id}/edit`}><Pencil className="h-4 w-4" /> Edit details</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 p-5">
          <h3 className="font-semibold">Share the event</h3>
          <p className="text-sm text-muted-foreground">The event page shows the landing page and the form; the form link opens the form alone.</p>
          <CopyLink url={publicEventLink(event.slug)} label="Event page link" />
          <CopyLink url={publicFormLink(event.slug)} label="Registration form link" />
          {event.status === "draft" && <p className="text-xs text-muted-foreground">The link works once the event is published.</p>}
        </CardContent>
      </Card>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
