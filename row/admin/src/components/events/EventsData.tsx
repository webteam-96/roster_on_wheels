"use client";

// Shared pieces for the event module pages: one load hook, one loading/empty/error/unavailable wrapper, one write
// helper, and the plain building blocks (panel, figures, table) so every module reads the same.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { KpiTileSkeleton, TableSkeleton, Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { toast } from "@/hooks/use-toast";
import { EventsApiError, EVENTS_MODULE_OFF, EVENTS_UNAVAILABLE_TEXT, isEventsUnavailable, toEventsError } from "@/lib/events/http";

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
  if (kind === "form") return <div className="space-y-3 rounded-lg border p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>;
  return <TableSkeleton rows={5} />;
}

export function EventsError({ error, onRetry }: { error: EventsApiError; onRetry?: () => void }) {
  const unavailable = isEventsUnavailable(error);
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 p-4">
      <p className="font-medium">{unavailable ? EVENTS_UNAVAILABLE_TEXT : error.status === 403 && error.code !== EVENTS_MODULE_OFF ? "You do not have access to this." : error.message}</p>
      {unavailable && <p className="mt-1 text-sm text-muted-foreground">Try again in a few minutes.</p>}
      {onRetry && <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>Try again</Button>}
    </div>
  );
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
  return <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">{children}</p>;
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

export function Panel({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Figures({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-lg border p-3">
          <dt className="text-sm text-muted-foreground">{i.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{i.value}</dd>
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
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>{columns.map((c) => <th key={c.header} scope="col" className={`px-3 py-2 font-medium ${c.className ?? ""}`}>{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={rowKey(r)}>{columns.map((c) => <td key={c.header} className={`px-3 py-2 align-top ${c.className ?? ""}`}>{c.cell(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Previous / next for an offset list. */
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span>Page {page} of {pages}</span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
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
