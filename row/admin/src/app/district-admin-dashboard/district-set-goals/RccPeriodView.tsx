"use client";

// District Admin fork (AG design, 3 Dec) of components/goal-flow/RccPeriodView in its District Set Goals mode (dsg):
// the same load, the same month / quarter figures (yearly goal spread over the months by GoalSettingService.SpreadTarget,
// running in Month-wise, per quarter in Quarterly; RCC lines show their year figures) and the same below / equal / above
// colouring, drawn as AgCards with AgTables and BoardUI controls. The shared view stays for Disha / RCC callers.

import { startTransition, useEffect, useState } from "react";
import { RiDownloadLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AgCard, AgError, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import type { MonthlyLine } from "@/services/dishaApi";
import { cx } from "@/utils/cx";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

type Data = { months: number[]; lines: MonthlyLine[] };
type Period = "month" | "quarter";
const MONTH = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const QUARTERS = [{ label: "Q1 Jul-Sep", months: [7, 8, 9] }, { label: "Q2 Oct-Dec", months: [10, 11, 12] },
  { label: "Q3 Jan-Mar", months: [1, 2, 3] }, { label: "Q4 Apr-Jun", months: [4, 5, 6] }];

// Money (two = a fund / contribution line) shows with $ as on the main pages; counts with a comma (RIZones 2026-12-02).
const fmt = (v: number | null | undefined, two = false) =>
  v == null ? "-" : two ? "$" + (Math.round(v * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 }) : Math.round(v).toLocaleString("en-IN");

// GoalSettingService.SpreadTarget: less than one per slot = one each from the first slot; else equal, leftover last.
function spread(total: number, slots: number): number[] {
  if (slots <= 0) return [];
  const each = Math.trunc(total / slots);
  let rem = total - each * slots;
  const extra = each === 0 ? Math.trunc(rem) : 0;
  const out = Array.from({ length: slots }, (_, i) => each + (i < Math.abs(extra) ? Math.sign(extra) : 0));
  rem -= extra;
  out[slots - 1] += rem;
  return out;
}

/** Achieved against the goal: below rose, equal yellow, above lime; null when there is nothing to compare. */
function statusColor(target: number | null, achieved: number | null): ChipColor | null {
  if (achieved == null || target == null) return null;
  const t = Math.round(target), a = Math.round(achieved);
  return a < t ? "rose" : a === t ? "yellow" : "lime";
}

function startedMonths(months: number[], yearLabel?: string | null): Set<number> {
  const now = new Date();
  const curStart = now.getMonth() + 1 >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const ryStart = Number((yearLabel ?? "").match(/^(\d{4})/)?.[1] ?? curStart);
  const out = new Set<number>();
  months.forEach((m) => { if (new Date(m >= 7 ? ryStart : ryStart + 1, m - 1, 1) <= now) out.add(m); });
  return out;
}

const num = (v: string | null) => (v != null && v !== "" && !isNaN(Number(v)) ? Number(v) : null);
const twoDp = (l: MonthlyLine) => l.isRisao || /fund|contribution|giving|csr|endowment|amount/i.test(l.title);

function Achieved({ t, a, two }: { t: number | null; a: number | null; two: boolean }) {
  const c = statusColor(t, a);
  return c ? <Chip variant="caption" color={c} className="tabular-nums">{fmt(a, two)}</Chip> : <span className="tabular-nums">{fmt(a, two)}</span>;
}

export default function RccPeriodView({ load, reloadKey, yearLabel, onReport, initial = "month" }: {
  load: () => Promise<Data>;
  reloadKey: string;
  yearLabel?: string | null;
  onReport?: () => Promise<void>;
  initial?: Period;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null); setErr(null);
    load().then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setErr(e?.response?.data?.message || "Failed to load month-wise figures."); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  if (err) return <AgError message={err} />;
  if (!data) return <div className="flex flex-col gap-3" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>;

  const months = data.months.length ? data.months : [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
  const started = startedMonths(months, yearLabel);
  const groups: { name: string; lines: MonthlyLine[] }[] = [];
  data.lines.filter((l) => l.answerType === "number" && (l.monthly != null || l.isRcc)).forEach((l) => {
    const hit = groups.find((x) => x.name === l.categoryName);
    if (hit) hit.lines.push(l); else groups.push({ name: l.categoryName, lines: [l] });
  });
  const slots = period === "quarter" ? QUARTERS.map((q) => ({ key: q.label, label: q.label, months: q.months }))
    : months.map((m) => ({ key: String(m), label: MONTH[m], months: [m] }));

  if (groups.length === 0)
    return (
      <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
        <p className="m-0 text-headline-medium text-text-primary">No month-wise figures yet</p>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">Only questions counted by month (Rotary.org, RISAO, monthly counts) show here.</p>
      </div>
    );

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl aria-label="Period" selectedKeys={[period]}
        onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setPeriod(k as Period)); }}>
        <SegmentedControlItem id="month">Month-wise</SegmentedControlItem>
        <SegmentedControlItem id="quarter">Quarterly</SegmentedControlItem>
      </SegmentedControl>
      {onReport && (
        <Button variant="secondary" size="small" leadingIcon={RiDownloadLine} disabled={busy}
          onClick={async () => { setBusy(true); try { await onReport(); } finally { setBusy(false); } }}>
          {busy ? "Preparing..." : "Report"}
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-body-medium text-text-secondary">
          <span className="text-text-primary">Achieved vs District Set Goal:</span>
          <Chip variant="caption" color="rose">Below</Chip><Chip variant="caption" color="yellow">Equal</Chip><Chip variant="caption" color="lime">Above</Chip>
        </div>
        {controls}
      </div>
      {groups.map((g) => (
        <AgCard key={g.name} padded={false} className="overflow-hidden">
          <div className="px-4 pt-4 sm:px-6"><AgSectionHead title={g.name} hint="Worked out by ROW from the month figures" /></div>
          <AgTable label={`${g.name} by ${period === "month" ? "month" : "quarter"}`}>
            <thead>
              <tr>
                <th rowSpan={2} className={`${agTh} sticky start-0 z-10 min-w-56`}>Question</th>
                <th rowSpan={2} className={`${agThEnd}`}>RCC goal</th>
                <th rowSpan={2} className={`${agThEnd}`}>District Set Goal</th>
                <th rowSpan={2} className={`${agThEnd}`}>Achieved</th>
                {slots.map((s) => (
                  <th key={s.key} colSpan={2} className={cx(agTh, "border-s border-separator-border text-center", !started.has(s.months[0]) && "text-text-disabled")}>{s.label}</th>
                ))}
              </tr>
              <tr>
                {slots.map((s) => [
                  <th key={`${s.key}t`} className={`${agThEnd} border-s border-separator-border`}>Goal</th>,
                  <th key={`${s.key}a`} className={`${agThEnd}`}>Achieved</th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {g.lines.map((l) => {
                const two = twoDp(l);
                const name = <td className={`${agTd} sticky start-0 z-10 bg-background-primary-default text-body-medium`}>{l.title}</td>;
                // Same rule as the shared view: the goal counts from the July 1st figure when the line has one.
                const start = l.baseline ?? 0;
                const goal = l.goalValue != null ? Number(l.goalValue) : null;
                const growth = goal == null ? null : goal - start;
                const m = l.monthly;
                const mv = (x: number) => Number(m?.[x] ?? 0);
                const yearAch = m ? months.reduce((t, x) => t + mv(x), 0) : (num(l.answerValue) != null ? num(l.answerValue)! - start : null);
                const shares = growth == null ? null : growth <= 0 ? months.map(() => 0) : spread(Math.round(growth), months.length);
                const share = (x: number) => shares?.[months.indexOf(x)] ?? 0;
                let runT = 0, runA = 0;
                const cells = slots.map((s, i) => {
                  if (period === "month") {
                    runT += share(s.months[0]); runA += mv(s.months[0]);
                    return { t: shares ? runT : null, a: m && started.has(s.months[0]) ? runA : null, i };
                  }
                  const t = shares ? s.months.reduce((x, y) => x + share(y), 0) : null;
                  return { t, a: m && started.has(s.months[0]) ? s.months.reduce((x, y) => x + mv(y), 0) : null, i };
                });
                return (
                  <tr key={`${l.lineType}-${l.lineId}`}>
                    {name}
                    <td className={`${agTd} whitespace-nowrap text-end tabular-nums text-text-secondary`}>{l.isRcc ? fmt(l.rccGoal ?? null, two) : "-"}</td>
                    <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{fmt(goal, two)}</td>
                    <td className={`${agTd} whitespace-nowrap text-end`}><Achieved t={growth} a={yearAch} two={two} /></td>
                    {m ? cells.map((c) => [
                      <td key={`${c.i}t`} className={`${agTd} whitespace-nowrap border-s text-end tabular-nums text-text-secondary`}>{fmt(c.t, two)}</td>,
                      <td key={`${c.i}a`} className={`${agTd} whitespace-nowrap text-end`}><Achieved t={c.t} a={c.a} two={two} /></td>,
                    ]) : slots.map((s) => <td key={s.key} colSpan={2} className={`${agTd} border-s text-center text-text-tertiary`}>-</td>)}
                  </tr>
                );
              })}
            </tbody>
          </AgTable>
        </AgCard>
      ))}
    </div>
  );
}
