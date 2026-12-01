"use client";

import { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { toEventsError } from "@/lib/events/http";
import { EventsEmpty, EventsError, PageTitle } from "@/components/events/EventsData";

// The prop-driven twin of EventsData's <EventsData> (for pages that load with useEventsData.ts); the error and empty
// states are EventsData's, so both read the same.

interface DataStateProps {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  emptyText?: ReactNode;
  onRetry?: () => void;
  skeleton?: ReactNode;
  children: ReactNode;
}

/** The four states of every Events data view: skeleton, error (or Events unavailable), empty, content. */
export default function DataState({ loading, error, empty, emptyText, onRetry, skeleton, children }: DataStateProps) {
  if (error) return <EventsError error={toEventsError(error)} onRetry={onRetry} />;
  if (loading) return <div aria-busy="true">{skeleton ?? <TableSkeleton rows={4} />}</div>;
  if (empty) return <EventsEmpty>{emptyText}</EventsEmpty>;
  return <>{children}</>;
}

interface HeaderProps {
  title: string;
  text?: ReactNode;
  actions?: ReactNode;
}

export function EventsHeader({ title, text, actions }: HeaderProps) {
  return <PageTitle title={title} description={text} actions={actions} />;
}
/** A small "label: value" figure for overview strips. */
export function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  );
}
