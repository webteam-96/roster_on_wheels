"use client";

import { useEffect, useRef, useState } from "react";

// AG pages keep what they loaded (per key, for this browser tab), so going back to a page shows it at once and only
// refreshes quietly. The skeleton shows only when there is nothing yet for that key (owner, 2026-12-01: "loader on
// each page"). shortcut: memory only, lost on reload; a TTL or shared cache library if pages start to need one.
const cache = new Map<string, unknown>();
// Requests in flight per key: a page opened while its prefetch is still running waits for that request, not a second one.
const inflight = new Map<string, Promise<unknown>>();

function load<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = fetcher()
    .then((d) => { cache.set(key, d); return d; })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Warm the cache for a page the user has not opened yet (owner 2 Dec: no full-page skeleton on a page change).
 *  Skips keys already cached or loading; a failure is left for the page itself to show. */
export function prefetchAgData<T>(key: string, fetcher: () => Promise<T>): void {
  if (cache.has(key) || inflight.has(key)) return;
  load(key, fetcher).catch(() => { /* the page shows its own error */ });
}

export interface AgData<T> {
  data: T | undefined;
  error: unknown;
  /** True only while there is nothing to show yet (first load for this key). */
  loading: boolean;
  /** True while a cached page refreshes in the background. */
  refreshing: boolean;
  reload: () => void;
}

/** `key` null = don't load (e.g. year not known yet). The key must name everything the request depends on. */
export function useAgData<T>(key: string | null, fetcher: () => Promise<T>): AgData<T> {
  const [data, setData] = useState<T | undefined>(() => (key ? (cache.get(key) as T | undefined) : undefined));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  useEffect(() => {
    if (!key) return;
    let live = true;
    const cached = cache.get(key) as T | undefined;
    setData(cached);
    setError(null);
    setBusy(true);
    load(key, fetchRef.current)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [key, tick]);

  return {
    data,
    error: data === undefined ? error : null, // a failed background refresh keeps showing the last good data
    loading: !!key && data === undefined && busy,
    refreshing: data !== undefined && busy,
    reload: () => setTick((t) => t + 1),
  };
}

/** Test helper. */
export function clearAgDataCache() {
  cache.clear();
  inflight.clear();
}
