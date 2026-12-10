"use client";

import Glide from "@/components/motion/Glide";
import { cx } from "@/utils/cx";

/**
 * In-page tabs in the section-tab look (owner 10 Dec): navy bar, marigold pill that glides to the open tab. Same
 * design as AgShell's page tabs, but each tab swaps state instead of opening a URL. Scrolls sideways when narrow.
 */
export default function PillTabs<K extends string>({ tabs, active, onChange, label }: {
  tabs: { key: K; label: string }[];
  active: K;
  onChange: (k: K) => void;
  label: string;
}) {
  return (
    <div className="min-w-0 max-w-full overflow-x-auto [scrollbar-width:none]">
      <ul aria-label={label} className="relative m-0 inline-flex list-none items-center gap-1 rounded-lg bg-accent-950 p-1">
        <Glide className="rounded-md bg-marigold" />
        {tabs.map((t) => {
          const selected = t.key === active;
          return (
            <li key={t.key} className="shrink-0">
              <button
                type="button"
                aria-pressed={selected}
                data-state={selected ? "active" : undefined}
                onClick={() => !selected && onChange(t.key)}
                className={cx(
                  "relative block whitespace-nowrap rounded-md px-3.5 py-1.5 text-body-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  selected ? "text-accent-950" : "text-white hover:bg-white/10",
                )}
              >
                {t.label}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
