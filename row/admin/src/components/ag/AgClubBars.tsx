// Per-club comparison from BoardUI parts (Avatar via AgClubMark, Meter via AgProgress): one row per club, the figure
// always printed, bars scaled to the leader. Replaces the hand-drawn Recharts bar charts, so nothing redraws or
// flickers on hover (owner, 2 Dec).
import { AgClubMark } from "./AgClubMark";
import { AgProgress } from "./AgUi";

export interface AgClubBar {
  id: number | string;
  name: string;
  value: number;
  /** Formatted figure, e.g. "$6,689" or "24". */
  display: string;
}

export function AgClubBars({ items, metric }: { items: AgClubBar[]; metric: string }) {
  if (items.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No clubs yet.</p>;
  const top = Math.max(...items.map((i) => i.value));
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {items.map((c, i) => (
        <li key={c.id} className="grid grid-cols-[auto_1fr] items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
          <AgClubMark name={c.name} lead={i === 0 && c.value > 0} size={28} />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex justify-between gap-2 text-body-medium">
              <span className="truncate text-text-primary" title={c.name}>{c.name}</span>
              <span className="whitespace-nowrap tabular-nums text-text-primary">{c.display}</span>
            </div>
            <AgProgress value={top > 0 ? (c.value / top) * 100 : 0} label={`${c.name}: ${metric} ${c.display}`} />
          </div>
        </li>
      ))}
    </ul>
  );
}
