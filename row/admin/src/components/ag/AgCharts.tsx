// AG charts in CSS on BoardUI tokens (owner, 2 Dec: different chart types, no flicker). Drawn once from the data,
// every value printed, nothing moves or redraws on hover. Club colours come from clubColor so a club keeps its
// colour across the page.
import type { ReactNode } from "react";
import { clubColor } from "@/app/ag-dashboard/membership/agPageParts";
import { useId } from "react";
import { Chip } from "@/components/base/badges/chip";
import m from "./agMotion.module.css";
const motionCss = m;

export interface AgShareItem {
  id: number | string;
  name: string;
  value: number;
  display: string;
}

/** Share bar: one bar split by each club's part of the total, then a legend row per club with figure and percent. */
/** `extra`: counts shown under the legend (not part of the bar), e.g. Paul Harris Fellows next to the fund split. */
export interface AgExtraRow { label: string; display: string }
function ExtraRows({ rows }: { rows?: AgExtraRow[] }) {
  if (!rows?.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 border-t border-separator-border p-0 pt-3">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-2.5">
          <span className="min-w-0 flex-1 truncate text-body-medium text-text-secondary">{r.label}</span>
          <span className="text-body-semibold tabular-nums text-text-primary">{r.display}</span>
        </li>
      ))}
    </ul>
  );
}

export function AgShareBar({ items, metric, total, extra }: { items: AgShareItem[]; metric: string; total: ReactNode; extra?: AgExtraRow[] }) {
  if (items.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No clubs yet.</p>;
  const sum = items.reduce((s, i) => s + i.value, 0);
  const pct = (v: number) => (sum > 0 ? (v / sum) * 100 : 0);
  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex items-baseline gap-2">
        <span className="text-display-4-medium tabular-nums text-text-primary">{total}</span>
        <span className="text-body-medium text-text-secondary">{metric} in total</span>
      </div>
      <div
        role="img"
        aria-label={`${metric} share: ${items.map((i) => `${i.name} ${i.display} (${pct(i.value).toFixed(0)}%)`).join(", ")}`}
        className={`flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-background-tertiary-default ${m.wipe}`}
      >
        {items.map((i, idx) => pct(i.value) > 0 && (
          <span key={i.id} className="h-full first:rounded-s-full last:rounded-e-full" style={{ width: `${pct(i.value)}%`, background: clubColor(idx) }} />
        ))}
      </div>
      {/* Two legend columns only when the card is wide enough (container width, not screen width). */}
      <ul className="m-0 grid list-none gap-x-6 gap-y-3 p-0 @lg:grid-cols-2">
        {items.map((i, idx) => (
          <li key={i.id} className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: clubColor(idx) }} />
            <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary" title={i.name}>{i.name}</span>
            <span className="text-body-semibold tabular-nums text-text-primary">{i.display}</span>
            <span className="w-11 text-end text-body-2-medium tabular-nums text-text-secondary">{pct(i.value).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
      <ExtraRows rows={extra} />
    </div>
  );
}

/** Donut: each club's share of a total, the total in the hole, legend with figure and percent. 2px gaps between arcs. */
export function AgDonut({ items, metric, total, extra }: { items: AgShareItem[]; metric: string; total: ReactNode; extra?: AgExtraRow[] }) {
  const maskId = useId();
  if (items.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No clubs yet.</p>;
  const sum = items.reduce((s, i) => s + Math.max(0, i.value), 0);
  const pct = (v: number) => (sum > 0 ? (Math.max(0, v) / sum) * 100 : 0);
  const R = 42, C = 2 * Math.PI * R, GAP = items.filter((i) => i.value > 0).length > 1 ? 1.2 : 0;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-[148px] shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img"
          aria-label={`${metric} share: ${items.map((i) => `${i.name} ${i.display} (${pct(i.value).toFixed(0)}%)`).join(", ")}`}>
          <defs>
            <mask id={maskId}>
              <circle cx="50" cy="50" r={R} fill="none" stroke="white" strokeWidth="14" pathLength={100} strokeDasharray="100 100" className={m.draw} />
            </mask>
          </defs>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-background-tertiary-default)" strokeWidth="12" />
          <g mask={`url(#${maskId})`}>
          {sum > 0 && items.map((i, idx) => {
            const len = (pct(i.value) / 100) * C;
            if (len <= 0) return null;
            const el = (
              <circle key={i.id} cx="50" cy="50" r={R} fill="none" stroke={clubColor(idx)} strokeWidth="12"
                strokeDasharray={`${Math.max(0, len - GAP)} ${C}`} strokeDashoffset={-offset}>
                <title>{`${i.name}: ${i.display} (${pct(i.value).toFixed(0)}%)`}</title>
              </circle>
            );
            offset += len;
            return el;
          })}
          </g>
        </svg>
        <div className={`absolute inset-0 flex flex-col items-center justify-center text-center`}>
          <span className="text-title-2-semibold tabular-nums text-text-primary">{total}</span>
          <span className="text-caption-1-medium text-text-secondary">{metric}</span>
        </div>
      </div>
      <div className="flex min-w-[180px] flex-1 flex-col gap-3">
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {items.map((i, idx) => (
          <li key={i.id} className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: clubColor(idx) }} />
            <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary" title={i.name}>{i.name}</span>
            <span className="text-body-semibold tabular-nums text-text-primary">{i.display}</span>
            <span className="w-10 text-end text-body-2-medium tabular-nums text-text-secondary">{pct(i.value).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
      <ExtraRows rows={extra} />
      </div>
    </div>
  );
}

/** Heatmap: clubs down, measures across; each cell shaded by its value against that measure's leader, figure printed. */
export function AgHeatmap({ clubs, metrics }: { clubs: { id: number | string; name: string }[]; metrics: AgColumnMetric[] }) {
  if (clubs.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No clubs to show.</p>;
  const max = metrics.map((m) => Math.max(0, ...m.values));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate border-spacing-0.5 text-body-2-medium">
        <caption className="sr-only">Each measure shaded against its leading club</caption>
        <thead>
          <tr>
            <th scope="col" className="px-2 pb-2 text-start font-medium text-text-secondary">Club</th>
            {metrics.map((m) => <th key={m.label} scope="col" className="px-2 pb-2 text-center font-medium text-text-secondary">{m.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {clubs.map((c, ci) => (
            <tr key={c.id}>
              <th scope="row" className="max-w-[220px] truncate py-0.5 pe-3 text-start text-body-medium font-normal text-text-primary" title={c.name}>
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: clubColor(ci) }} />
                  {c.name}
                </span>
              </th>
              {metrics.map((m, mi) => {
                const v = m.values[ci] ?? 0;
                const t = max[mi] > 0 ? Math.max(0, v) / max[mi] : 0;
                return (
                  <td key={m.label} className={`h-11 min-w-[72px] rounded-md text-center tabular-nums ${motionCss.cell}`}
                    style={{
                      animationDelay: `${120 + ci * 60 + mi * 25}ms`,
                      background: t > 0 ? `color-mix(in oklab, var(--color-accent-600) ${Math.round(12 + t * 78)}%, var(--color-background-primary-default))` : "var(--color-background-secondary-default)",
                      color: t > 0.55 ? "white" : "var(--color-text-primary)",
                    }}>
                    {m.fmt(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-caption-1-medium text-text-secondary" aria-hidden>
        <span>Lower</span>
        <span className="h-2 w-28 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in oklab, var(--color-accent-600) 12%, var(--color-background-primary-default)), var(--color-accent-600))" }} />
        <span>Leader in each measure</span>
      </div>
    </div>
  );
}

export interface AgColumnMetric {
  label: string;
  values: number[]; // one per club, same order as `clubs`
  fmt: (v: number) => string;
}

/** Grouped columns: one group per metric, one column per club, each metric scaled to its own leader, figures on top. */
export function AgClubColumns({ clubs, metrics, extra }: {
  clubs: { id: number | string; name: string }[];
  metrics: AgColumnMetric[];
  /** Optional per-club note in the legend, e.g. the district rank. */
  extra?: (index: number) => ReactNode;
}) {
  if (clubs.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No clubs to show.</p>;
  const summary = metrics.map((m) => `${m.label}: ${clubs.map((c, i) => `${c.name} ${m.fmt(m.values[i] ?? 0)}`).join(", ")}`).join("; ");
  return (
    <div className="flex flex-col gap-5">
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {clubs.map((c, i) => (
          <li key={c.id}>
            <Chip variant="subtle" color="neutral">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{ background: clubColor(i) }} />
                {c.name}
                {extra?.(i)}
              </span>
            </Chip>
          </li>
        ))}
      </ul>
      <div role="img" aria-label={summary} className="overflow-x-auto">
        <div className="grid min-w-[560px] gap-4" style={{ gridTemplateColumns: `repeat(${metrics.length}, minmax(0, 1fr))` }}>
          {metrics.map((m) => {
            const max = Math.max(0, ...m.values);
            return (
              <div key={m.label} className="flex flex-col rounded-2lg bg-background-secondary-default p-3">
                <div className="flex h-[180px] items-end justify-center gap-1.5 border-b border-separator-border">
                  {clubs.map((c, i) => {
                    const v = m.values[i] ?? 0;
                    const h = max > 0 ? (v / max) * 100 : 0;
                    return (
                      <div key={c.id} className="flex h-full min-w-0 max-w-9 flex-1 flex-col items-center justify-end gap-1">
                        <span className="text-caption-1-medium tabular-nums text-text-primary">{m.fmt(v)}</span>
                        <span className={`w-full rounded-t-md ${motionCss.growY}`} style={{ height: `calc(${h}% - 20px)`, minHeight: v > 0 ? 3 : 0, background: clubColor(i), animationDelay: `${150 + i * 60}ms` }} />
                      </div>
                    );
                  })}
                </div>
                <div className="pt-2 text-center text-body-2-medium text-text-secondary">{m.label}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
