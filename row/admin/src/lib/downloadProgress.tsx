"use client";
// Report download progress INSIDE the clicked button (user 2026-11-13).
// While a report downloads, the button's label is replaced by a small progress bar + %, and comes back when done.
// Only one report at a time per page: `busy` is true while any download runs, so every report button can be disabled.
//
// The server first builds the whole file - that time cannot be measured, so the % is an estimate (user 2026-11-25):
// with an expected time (e.g. how long this report took last time) the bar follows that time up to 95%; without one
// it moves up to 85% and then keeps creeping slowly (never stuck). The real transfer of the file takes it to 100%. Every blob request made through services/api.ts while a download runs
// reports its transfer here (see the interceptor there), so the api functions themselves need no change.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Listener = (fraction: number) => void;
let current: Listener | null = null;
/** Used by the axios interceptor in services/api.ts. */
export const downloadProgressListener = () => current;

export function useDownloadProgress() {
  const [active, setActive] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  // After a finished download (user 2026-11-25): that button shows "✓ Downloaded" for a few seconds and cannot be
  // clicked, so nobody clicks again thinking nothing happened.
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const busyRef = useRef(false);
  const stop = () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } };
  useEffect(() => () => { stop(); current = null; if (doneTimer.current) clearTimeout(doneTimer.current); }, []);

  /** Runs one download with progress on the button `key`. Ignored while another download is running.
   *  expectSecs = how long it usually takes (e.g. last time) - the % then follows that time. */
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, slow = false, expectSecs?: number): Promise<T | undefined> => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    if (doneTimer.current) clearTimeout(doneTimer.current);
    setDoneKey(null);
    setActive(key);
    setPct(3);
    stop();
    const started = Date.now();
    timer.current = setInterval(() => {
      const t = (Date.now() - started) / 1000;
      setPct((p) => {
        if (expectSecs && expectSecs > 0) {
          // follow the expected time to 90%, then creep on to 97% if it takes longer
          const est = t <= expectSecs ? 90 * (t / expectSecs) : 90 + 7 * (1 - Math.exp(-(t - expectSecs) / expectSecs));
          return Math.max(p, Math.min(97, est));
        }
        if (p < 85) return p + (85 - p) * (slow ? 0.02 : 0.06);
        return Math.min(97, p + 0.05);   // keep moving, slowly - never sits still
      });
    }, 500);
    current = (f) => { if (f >= 0) setPct((p) => Math.max(p, 90 + 10 * f)); };
    let ok = false;
    try {
      const r = await fn();
      ok = true;
      return r;
    } finally {
      stop();
      current = null;
      if (ok) {
        setPct(100);
        await new Promise((res) => setTimeout(res, 600));
      }
      busyRef.current = false;
      setActive(null);
      setPct(0);
      if (ok) {
        setDoneKey(key);
        doneTimer.current = setTimeout(() => setDoneKey(null), 10_000);
      }
    }
  }, []);

  /** True while this button's download runs. */
  const is = (key: string) => active === key;
  /** True for ~10 s after this button's download finished (show "✓ Downloaded", keep it disabled). */
  const isDone = (key: string) => doneKey === key;
  /** The label shown after a finished download. */
  const doneLabel = (
    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700" role="status" aria-live="polite">
      ✓ Downloaded - see Downloads folder
    </span>
  );

  /** The progress bar shown in place of the button label. */
  const bar = (key: string, color = "bg-blue-600") => {
    const v = active === key ? Math.min(100, Math.round(pct)) : 0;
    return (
      <span className="flex w-full min-w-[90px] items-center gap-2" role="status" aria-live="polite">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <span className={`block h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${v}%` }} />
        </span>
        <span className="tabular-nums text-xs">{v}%</span>
      </span>
    );
  };

  return { busy: active !== null, active, is, isDone, doneLabel, run, bar };
}


// ── Every report button with progress + % (user 2026-11-23) ─────────────────────────────────────────────────────
// A report page provides its download tracker once; each ReportDlButton then shows the bar + % while its own file
// downloads, and every report button on the page is off while any download runs (one at a time).
export type DownloadTracker = ReturnType<typeof useDownloadProgress>;
export const DownloadProgressContext = createContext<DownloadTracker | null>(null);

export function ReportDlButton({ onClick, disabled, kind = "excel", children }: {
  onClick: () => unknown | Promise<unknown>;
  disabled?: boolean;
  kind?: "excel" | "word";
  children: ReactNode;
}) {
  const dl = useContext(DownloadProgressContext);
  const key = useId();
  const word = kind === "word";
  const cls = word ? "text-blue-700 border-blue-200 hover:bg-blue-50 hover:text-blue-700" : "text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700";
  const go = () => { if (dl) void dl.run(key, async () => { await onClick(); }, word); else void onClick(); };
  return (
    <Button variant="outline" size="sm" className={`${cls} min-w-[104px]`} onClick={go} disabled={!!disabled || !!dl?.busy || !!dl?.isDone(key)}>
      {dl?.is(key) ? dl.bar(key, word ? "bg-blue-600" : "bg-emerald-600") : dl?.isDone(key) ? dl.doneLabel : children}
    </Button>
  );
}
