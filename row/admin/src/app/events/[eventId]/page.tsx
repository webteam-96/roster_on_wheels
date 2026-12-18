"use client";

// Event overview (M06 status and toggles, M07 share link, M24 dashboard figures).

import { useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { Pencil } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { EventHero } from "@/components/events/EventHero";
import { GoLiveCard } from "@/components/events/GoLiveCard";
import { EventSetupCard } from "@/components/events/SetupChecklist";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import CopyLink from "@/components/events/CopyLink";
import { useEvent } from "@/components/events/EventContext";
import { Toggle } from "@/components/events/EventForm";
import DataState from "@/components/events/EventsStates";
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
  draft: "Drafts are visible only to the event team. Registration opens once the event is published.",
  active: "The event page is public. Registration follows the switches below.",
  paused: "Registration is paused. The event page stays public.",
  closed: "Registration is closed. The event page stays public.",
  completed: "The event is over. Registrations and reports stay available.",
  archived: "Archived: hidden from the event lists until it is unarchived.",
};

export default function EventOverviewPage() {
  const { event, setEvent } = useEvent();
  const { isSuperAdmin } = useAuth();
  // Only a super admin publishes a draft; an event manager asks on the Go live card.
  const nextStatuses = event.nextStatuses.filter((s) => isSuperAdmin || event.status !== "draft" || s !== "active");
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

  const regs = fmt.number(stats.data?.currentRegistrations ?? 0);
  const loadingFigures = stats.loading || summary.loading;
  const wait = <Skeleton className="h-9 w-20 rounded-lg bg-white/10" />;
  const tiles = [
    { label: "Registrations", value: loadingFigures ? wait : fmt.number(stats.data?.currentRegistrations ?? 0), sub: stats.data?.maxRegistrations ? `of ${fmt.number(stats.data.maxRegistrations)} places` : "No limit set" },
    { label: "Today", value: loadingFigures ? wait : fmt.number(summary.data?.today ?? 0) },
    { label: "Last 7 days", value: loadingFigures ? wait : fmt.number(summary.data?.last7Days ?? 0) },
    { label: "Registration", value: loadingFigures ? wait : stats.data?.registrationOpen ? "Open" : "Closed", sub: stats.data && !stats.data.registrationOpen ? stats.data.registrationMessage ?? undefined : undefined },
  ];

  return (
    <AgPage>
      <EventHero
        section="Overview"
        lead="Registration figures, the event status and switches, and the links to share."
        action={<ButtonLink href={`/events/${event.id}/edit`} variant="secondary" leadingIcon={Pencil}>Edit details</ButtonLink>}
        tiles={tiles}
      />

      {event.status === "draft" && <GoLiveCard eventId={event.id} name={event.name} isSuperAdmin={isSuperAdmin} />}
      <EventSetupCard eventId={event.id} status={event.status} />

      <DataState loading={false} error={stats.error || summary.error} onRetry={() => { stats.reload(); summary.reload(); }}>
        {summary.data && Object.keys(summary.data.byStatus).length > 0 && (
          <AgCard>
            <AgSectionHead title="Registrations by status" hint="Every registration made for this event, by where it stands now." />
            <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Object.entries(summary.data.byStatus).map(([k, v]) => (
                <div key={k} className="min-w-0 border-s border-separator-border ps-3">
                  <dt className="text-body-medium text-text-secondary">{REG_STATUS_LABEL[k] ?? k}</dt>
                  <dd className="m-0 text-title-2-medium tabular-nums text-text-primary">{fmt.number(v)}</dd>
                </div>
              ))}
            </dl>
          </AgCard>
        )}
      </DataState>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-7">
          <AgSectionHead title={`Status: ${STATUS_LABEL[event.status] ?? event.status}`} hint={STATUS_HINT[event.status] ?? ""} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Toggle
              id="ov-invite"
              label="Invited members only"
              hint="Only people on the invite list can register."
              checked={event.registrationVisibility === "invited_only"}
              disabled={busy}
              onChange={(v) => run(() => updateEvent(event.id, { registrationVisibility: v ? "invited_only" : "public" }))}
            />
            <Toggle
              id="ov-app"
              label="Show in the ROW app"
              hint={event.canEditMobileAppAccess ? "Members see the event in the app's Events tab." : "Only Events staff can change this for this event."}
              checked={event.mobileAppEnabled}
              disabled={busy || !event.canEditMobileAppAccess}
              onChange={(v) => run(() => updateEvent(event.id, { mobileAppEnabled: v }))}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
            <Button size="small" variant="danger" disabled={busy} onClick={remove}>Delete</Button>
            {event.status === "archived" ? (
              <Button size="small" variant="secondary" disabled={busy} onClick={() => run(() => unarchiveEvent(event.id))}>Unarchive</Button>
            ) : (
              <Button size="small" variant="secondary" disabled={busy} onClick={archive}>Archive</Button>
            )}
            {nextStatuses.map((s) => (
              <Button key={s} size="small" variant={s === "active" ? "primary" : "secondary"} disabled={busy} onClick={() => status(s)}>
                {ACTION_LABEL[s] ?? STATUS_LABEL[s] ?? s}
              </Button>
            ))}
          </div>
        </AgCard>

        <AgCard className="lg:col-span-5">
          <AgSectionHead title="Share the event" hint="The event page shows the landing page and the form; the form link opens the form alone." />
          <div className="space-y-3">
            <CopyLink url={publicEventLink(event.slug)} label="Event page link" />
            <CopyLink url={publicFormLink(event.slug)} label="Registration form link" />
          </div>
          {event.status === "draft" && <p className="m-0 mt-3 text-caption-1-medium text-text-secondary">The links work once the event is published.</p>}
        </AgCard>
      </div>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
