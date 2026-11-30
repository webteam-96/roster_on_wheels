"use client";

import { useState } from "react";
import type { ChoiceItem } from "@/components/pages/projects/ChoiceBrowser";
import { fmt } from "@/components/pages/projects/shared";

const COLLAPSED = 8;

/**
 * One filter dimension in the desktop rail: a heading, then each value with its
 * project count. Click a value to filter by it, click the active one to clear it.
 * Long lists (clubs, districts) collapse to the busiest 8 and get a type-to-filter box,
 * so 300+ clubs stay usable. The active value always stays visible.
 */
export function FacetList({
  title,
  items,
  onPick,
  empty,
}: {
  title: string;
  /** null = not answered yet (renders placeholder rows). */
  items: ChoiceItem[] | null;
  onPick: (value: string, active: boolean) => void;
  /** Shown when the list is answered but empty. */
  empty?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("");

  let body: React.ReactNode;
  if (items === null) {
    body = (
      <div className="mt-3 space-y-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-7 animate-pulse rounded-md bg-navy-950/[0.06]" />
        ))}
      </div>
    );
  } else if (items.length === 0) {
    body = empty ? <p className="mt-3 text-[13px] text-muted">{empty}</p> : null;
  } else {
    const f = filter.trim().toLowerCase();
    const matching = f ? items.filter((i) => i.label.toLowerCase().includes(f)) : items;
    let shown = expanded || f ? matching : matching.slice(0, COLLAPSED);
    const active = items.find((i) => i.active);
    if (active && !shown.includes(active)) shown = [active, ...shown];
    body = (
      <>
        {items.length > 12 && (
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`Find ${title.toLowerCase()}`}
            aria-label={`Find in ${title}`}
            className="mt-3 h-8 w-full rounded-md border border-navy-950/15 bg-white px-2.5 text-[12px] text-navy-950 placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-gold-dark"
          />
        )}
        <ul className="mt-2 space-y-0.5">
          {shown.map((i) => (
            <li key={i.value}>
              <button
                type="button"
                aria-pressed={Boolean(i.active)}
                onClick={() => onPick(i.value, Boolean(i.active))}
                className={
                  "flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-dark " +
                  (i.active
                    ? "bg-navy-950 font-semibold text-cream"
                    : "text-navy-950 hover:bg-navy-950/[0.05]")
                }
              >
                <span className="truncate">{i.label}</span>
                <span className={"figure shrink-0 text-[11px] " + (i.active ? "text-cream/70" : "text-ink/45")}>
                  {fmt(i.count)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {f && matching.length === 0 && <p className="mt-2 text-[12px] text-muted">No match.</p>}
        {!f && matching.length > COLLAPSED && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1.5 px-2.5 text-[12px] font-semibold text-gold-deep hover:underline"
          >
            {expanded ? "Show fewer" : `Show all ${fmt(matching.length)}`}
          </button>
        )}
      </>
    );
  }

  return (
    <section aria-label={title}>
      <h3 className="microlabel">{title}</h3>
      {body}
    </section>
  );
}
