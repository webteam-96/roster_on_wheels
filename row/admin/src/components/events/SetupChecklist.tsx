"use client";

// Event setup checklist (Events 7de80218, 10 Dec): the event's setup in lanes, each with its owner and progress. Events
// ticks the items from the event's data; each open item links to the ROW page that fixes it. MySetupCard (Events
// 63b51a45 / f865409e) lists the caller's open required items across the events they help set up.

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AgCard, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { CheckCircle2, ChevronRight, Circle, Clock, MessageSquare } from "@/components/icons";
import { SetupComments } from "@/components/events/SetupComments";
import { useEventsData } from "@/components/events/useEventsData";
import type { EventStatus } from "@/lib/events/events";
import { SETUP_LANES, getEventSetup, getMySetup, getSetupCommentCounts, setupHint, setupHref, setupLabel, type SetupItem } from "@/lib/events/setup";
import { orgOfEvent } from "@/lib/events/frame";

/** An item's comment button and thread; My setup lists items without them. */
interface ItemComments { count: number; open: boolean; toggle: () => void; changed: () => void }

function ItemRow({ item, eventId, comments }: { item: SetupItem; eventId: string; comments?: ItemComments }) {
  const done = item.status === "done";
  const waiting = item.status === "waiting";
  const Icon = done ? CheckCircle2 : waiting ? Clock : Circle;
  const href = setupHref(item.key, eventId);
  const body = (
    <>
      <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${done ? "text-go-success-600" : waiting ? "text-go-warning-600" : "text-text-secondary"}`} />
      <span className="min-w-0 flex-1">
        <span className={`block text-body-medium ${done ? "text-text-secondary" : "text-text-primary"}`}>
          {setupLabel(item.key)}
          {!item.required && <span className="ms-2 text-caption-1-medium text-text-secondary">Optional</span>}
          <span className="sr-only">{done ? " (done)" : waiting ? " (waiting)" : " (to do)"}</span>
        </span>
        {!done && (
          <span className="block text-caption-1-medium text-text-secondary">
            {waiting && item.waitingFor ? `Waiting for: ${setupLabel(item.waitingFor)}` : setupHint(item.key)}
          </span>
        )}
      </span>
      {!done && href && <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-text-secondary" />}
    </>
  );
  const cls = "flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-2";
  const row = done || !href ? <div className={cls}>{body}</div> : <Link href={href} className={`${cls} hover:bg-background-secondary-hover`}>{body}</Link>;
  if (!comments) return <li className="flex">{row}</li>;
  return (
    <li>
      <div className="flex items-start">
        {row}
        <button
          type="button"
          aria-expanded={comments.open}
          aria-label={`Comments on ${setupLabel(item.key)} (${comments.count})`}
          onClick={comments.toggle}
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-2 text-caption-1-medium tabular-nums text-text-secondary hover:bg-background-secondary-hover"
        >
          <MessageSquare aria-hidden="true" className="size-4" />
          {comments.count || ""}
        </button>
      </div>
      {comments.open && <SetupComments eventId={eventId} itemKey={item.key} label={setupLabel(item.key)} onChanged={comments.changed} />}
    </li>
  );
}

/** Shown while the event is a draft or a required item is open; hidden once a live event has all it needs. */
export function EventSetupCard({ eventId, status }: { eventId: string; status: EventStatus }) {
  const archived = status === "archived";
  // Reloaded with the status, so publishing refreshes it. A failed read hides the card: it is a helper, not the page.
  const setup = useEventsData(archived ? null : () => getEventSetup(eventId), [eventId, status]);
  const counts = useEventsData(archived ? null : () => getSetupCommentCounts(eventId), [eventId]);
  // A comment notice opens its thread (?comments=<item>), also after the event went live.
  const asked = useSearchParams().get("comments");
  const [open, setOpen] = useState<string | null>(asked);
  const s = setup.data;
  if (!s || archived || (s.ready && status !== "draft" && !asked)) return null;
  const done = s.items.filter((i) => i.status === "done").length;
  return (
    <AgCard ariaLabel="Event setup">
      <AgSectionHead
        title="Event setup"
        hint={s.ready ? "Everything needed is in place. Optional items can still be added." : "Each part has its owner. Items tick themselves when the work is saved."}
        action={<span className="text-body-medium font-semibold tabular-nums text-text-primary">{`${done} of ${s.items.length} done`}</span>}
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4 [&>*]:min-w-0">
        {s.lanes.map((lane) => {
          const items = s.items.filter((i) => i.lane === lane);
          const laneDone = items.filter((i) => i.status === "done").length;
          const title = SETUP_LANES[lane]?.title ?? lane;
          return (
            <section key={lane} aria-label={title} className="rounded-lg border border-separator-border p-4">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h3 className="m-0 text-body-medium font-semibold text-text-primary">{title}</h3>
                <span className="text-caption-1-medium tabular-nums text-text-secondary">{`${laneDone}/${items.length}`}</span>
              </div>
              <p className="m-0 mb-2 text-caption-1-medium text-text-secondary">{SETUP_LANES[lane]?.owner}</p>
              <AgProgress value={items.length ? (laneDone / items.length) * 100 : 100} label={`${title} progress`} />
              <ul className="m-0 mt-2 list-none space-y-0.5 p-0">
                {items.map((i) => (
                  <ItemRow
                    key={i.key}
                    item={i}
                    eventId={eventId}
                    comments={{
                      count: counts.data?.[i.key] ?? 0,
                      open: open === i.key,
                      toggle: () => setOpen((o) => (o === i.key ? null : i.key)),
                      changed: counts.reload,
                    }}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </AgCard>
  );
}

/** The caller's open setup items in the events of one district or club; nothing when there is nothing to do. */
export function MySetupCard({ orgId }: { orgId: string }) {
  const mine = useEventsData(async () => {
    const all = await getMySetup(); // of every district and club the caller helps in
    const orgs = await Promise.all(all.events.map((e) => orgOfEvent(e.eventId).catch(() => null)));
    return { ...all, events: all.events.filter((_, i) => orgs[i] === orgId) };
  }, [orgId]);
  const events = mine.data?.events ?? [];
  if (events.length === 0) return null;
  return (
    <AgCard ariaLabel="My setup">
      <AgSectionHead title="My setup" hint="Open setup items in your part of each event. They tick themselves when the work is saved." />
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
        {events.map((e) => (
          <li key={e.eventId} className="min-w-0 rounded-lg border border-separator-border p-4">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <Link href={`/events/${encodeURIComponent(e.eventId)}`} className="text-body-medium font-semibold text-text-primary hover:underline">{e.eventName}</Link>
              <span className="text-caption-1-medium tabular-nums text-text-secondary">{`${e.done}/${e.total}`}</span>
            </div>
            <p className="m-0 mb-2 text-caption-1-medium text-text-secondary">
              {e.lanes.map((l) => SETUP_LANES[l]?.title ?? l).join(", ")}
              {e.optionalOpen ? ` · ${e.optionalOpen} optional open` : ""}
            </p>
            {e.open.length === 0 ? (
              <p className="m-0 text-caption-1-medium text-text-secondary">Your part is done.</p>
            ) : (
              <ul className="m-0 list-none space-y-0.5 p-0">
                {e.open.map((i) => <ItemRow key={i.key} item={i} eventId={e.eventId} />)}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {mine.data?.truncated && <p className="m-0 mt-3 text-caption-1-medium text-text-secondary">Only the soonest events are listed.</p>}
    </AgCard>
  );
}
