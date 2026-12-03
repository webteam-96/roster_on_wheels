"use client";

import { ReactNode } from "react";
import { RiRefreshLine } from "@remixicon/react";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { AgCard, AgKpi } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { EVENTS_MODULE_OFF, EVENTS_UNAVAILABLE_TEXT, isEventsUnavailable, toEventsError } from "@/lib/events/http";

// The prop-driven twin of EventsData's <EventsData> (for pages that load with useEventsData.ts). Admin look (3 Dec):
// error and empty are AgCards; the messages match EventsData's EventsError.

interface DataStateProps {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  emptyText?: ReactNode;
  /** The real next step for the empty state (e.g. a New event button). */
  emptyAction?: ReactNode;
  onRetry?: () => void;
  skeleton?: ReactNode;
  children: ReactNode;
}

/** The four states of every Events data view: skeleton, error (or Events unavailable), empty, content. */
export default function DataState({ loading, error, empty, emptyText, emptyAction, onRetry, skeleton, children }: DataStateProps) {
  if (error) return <EventsErrorCard error={error} onRetry={onRetry} />;
  if (loading) return <div aria-busy="true">{skeleton ?? <TableSkeleton rows={4} />}</div>;
  if (empty) return <EventsEmptyCard action={emptyAction}>{emptyText}</EventsEmptyCard>;
  return <>{children}</>;
}

export function EventsErrorCard({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const e = toEventsError(error);
  const unavailable = isEventsUnavailable(e);
  const message = unavailable
    ? EVENTS_UNAVAILABLE_TEXT
    : e.status === 403 && e.code !== EVENTS_MODULE_OFF ? "You do not have access to this." : e.message;
  return (
    <AgCard className="flex flex-wrap items-center gap-4" ariaLabel="Could not load">
      <Chip variant="bold" color="rose">{unavailable ? "Unavailable" : "Error"}</Chip>
      <div role="alert" className="min-w-[200px] flex-1">
        <p className="m-0 text-body-medium text-text-primary">{message}</p>
        {unavailable && <p className="m-0 mt-1 text-body-regular text-text-secondary">Try again in a few minutes.</p>}
      </div>
      {onRetry && <Button variant="secondary" leadingIcon={RiRefreshLine} onClick={onRetry}>Try again</Button>}
    </AgCard>
  );
}

export function EventsEmptyCard({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <AgCard className="flex flex-wrap items-center justify-between gap-4">
      <p className="m-0 max-w-[620px] text-body-regular text-text-secondary">{children ?? "Nothing here yet."}</p>
      {action}
    </AgCard>
  );
}

interface HeaderProps {
  title: string;
  text?: ReactNode;
  actions?: ReactNode;
}

/** Section heading for pages without a hero. */
export function EventsHeader({ title, text, actions }: HeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="m-0 text-title-2-semibold text-text-primary">{title}</h2>
        {text && <p className="m-0 mt-1 max-w-[720px] text-body-regular text-text-secondary">{text}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A "label: value" figure for overview strips. */
export function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <AgCard className="p-4">
      <AgKpi label={label} value={value} />
    </AgCard>
  );
}
