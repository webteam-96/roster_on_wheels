"use client";

// Shared pieces for the event module pages: one load hook, one loading/empty/error/unavailable wrapper, one write
// helper, and the plain building blocks (panel, figures, table) so every module reads the same.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { KpiTileSkeleton, TableSkeleton, Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { toast } from "@/hooks/use-toast";
import { AgCard, AgKpi, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button as BoardButton } from "@/components/base/buttons/button";
import { EventsEmptyCard, EventsErrorCard } from "@/components/events/EventsStates";
import { cx } from "@/utils/cx";
import { EventsApiError, EVENTS_UNAVAILABLE_TEXT, toEventsError } from "@/lib/events/http";

export interface DataState<T> {
  data: T | undefined;
  error: EventsApiError | null;
  loading: boolean;
  reload: () => void;
}

/** Loads with `load` whenever `key` changes; a null key waits. The previous data stays on screen while reloading. */
export function useEventsData<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): DataState<T> {
  const loader = useRef(load);
  useEffect(() => { loader.current = load; });
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<T>();
  const [error, setError] = useState<EventsApiError | null>(null);
  // Loading until the answer for this key and reload count has arrived.
  const [loaded, setLoaded] = useState<string | null>(null);
  const current = `${key}#${tick}`;
  useEffect(() => {
    if (key === null) return;
    const ctl = new AbortController();
    const done = `${key}#${tick}`;
    loader.current(ctl.signal).then(
      (d) => { if (!ctl.signal.aborted) { setData(d); setError(null); setLoaded(done); } },
      (e) => { if (!ctl.signal.aborted) { setError(toEventsError(e)); setLoaded(done); } },
    );
    return () => ctl.abort();
  }, [key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading: loaded !== current, reload };
}

/** The event id from the route /events/[eventId]/... */
export function useEventId(): string {
  const params = useParams<{ eventId: string }>();
  return String(params?.eventId ?? "");
}

type SkeletonKind = "table" | "tiles" | "form";

function SkeletonFor({ kind }: { kind: SkeletonKind }) {
  if (kind === "tiles") return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <KpiTileSkeleton key={i} />)}</div>;
  if (kind === "form") return <div className="space-y-3 rounded-2lg border border-separator-border p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>;
  return <TableSkeleton rows={5} />;
}

/** The module's one error card (EventsStates), typed for EventsApiError callers. */
export function EventsError({ error, onRetry }: { error: EventsApiError; onRetry?: () => void }) {
  return <EventsErrorCard error={error} onRetry={onRetry} />;
}

interface EventsDataProps<T> {
  state: DataState<T>;
  skeleton?: SkeletonKind;
  /** True when the loaded data has nothing to show. */
  isEmpty?: (d: T) => boolean;
  emptyText?: ReactNode;
  children: (d: T) => ReactNode;
}

/** Skeleton while the first load runs, then error, empty or the content. */
export function EventsData<T>({ state, skeleton = "table", isEmpty, emptyText = "Nothing here yet.", children }: EventsDataProps<T>) {
  if (state.error && state.data === undefined) return <EventsError error={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return <SkeletonFor kind={skeleton} />;
  return (
    <div aria-busy={state.loading} className={state.loading ? "opacity-70 transition-opacity" : undefined}>
      {state.error && <div className="mb-3"><EventsError error={state.error} onRetry={state.reload} /></div>}
      {isEmpty?.(state.data) ? <EventsEmpty>{emptyText}</EventsEmpty> : children(state.data)}
    </div>
  );
}

export function EventsEmpty({ children }: { children: ReactNode }) {
  return <EventsEmptyCard>{children}</EventsEmptyCard>;
}

/** Runs one write at a time; shows the server's message on failure and an optional note on success. */
export function useEventsAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <R,>(fn: () => Promise<R>, success?: string): Promise<R | undefined> => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast({ title: success });
      return r;
    } catch (e) {
      const err = toEventsError(e);
      toast({ variant: "destructive", title: "That did not work", description: err.status === 503 ? EVENTS_UNAVAILABLE_TEXT : err.message });
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, run };
}

/** A titled AgCard section; actions sit top-right. */
export function Panel({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <AgCard>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-headline-semibold text-text-primary">{title}</h2>
          {description && <p className="m-0 mt-1 text-body-regular text-text-secondary">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="space-y-4">{children}</div>
    </AgCard>
  );
}

/** Figure tiles: BoardUI stat type on hairline tiles, two a row on phones. */
export function Figures({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-3 sm:[grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
      {items.map((i) => (
        <div key={i.label} className="min-w-0 rounded-2lg border border-separator-border bg-background-secondary-default p-4">
          <AgKpi label={i.label} value={i.value} />
        </div>
      ))}
    </dl>
  );
}

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

export function SimpleTable<T>({ rows, columns, rowKey }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string }) {
  // Right-aligned columns keep their alignment in the header too.
  const end = (c: Column<T>) => (c.className?.includes("text-right") ? "text-end!" : "");
  return (
    <AgTable label={columns.map((c) => c.header).filter(Boolean).join(", ")}>
      <thead>
        <tr>{columns.map((c) => <th key={c.header} scope="col" className={cx(agTh, end(c))}>{c.header}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={rowKey(r)}>{columns.map((c) => <td key={c.header} className={cx(agTd, c.className)}>{c.cell(r)}</td>)}</tr>
        ))}
      </tbody>
    </AgTable>
  );
}

/** Previous / next for an offset list. */
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-3 text-body-medium text-text-secondary">
      <BoardButton variant="secondary" size="small" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</BoardButton>
      <span className="tabular-nums">Page {page} of {pages}</span>
      <BoardButton variant="secondary" size="small" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</BoardButton>
    </div>
  );
}

export function PageTitle({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">{title}</h2>
        {description && <p className="text-base text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A labelled form row. */
export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
