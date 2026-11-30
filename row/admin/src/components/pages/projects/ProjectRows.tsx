import Link from "next/link";
import {
  areaColor,
  fmt,
  Highlight,
  moneyCompact,
  titleCase,
  type CardData,
} from "@/components/pages/projects/shared";

/**
 * List view: one dense row per project (no photo). Easier to scan than cards when
 * comparing many results, and the same data: cause, title, place, date, cost, reach.
 */
export function ProjectRows({ cards }: { cards: CardData[] }) {
  return (
    <ul className="mt-5 divide-y divide-navy-950/10 overflow-hidden rounded-2xl bg-white ring-1 ring-navy-950/[0.08]">
      {cards.map((p) => (
        <li key={p.key}>
          <Link
            href={p.href}
            className="grid gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-porcelain focus-visible:bg-porcelain focus-visible:outline-none sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                {p.area && (
                  <>
                    <span
                      aria-hidden
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: areaColor(p.area) }}
                    />
                    <span className="microlabel truncate">{titleCase(p.area)}</span>
                  </>
                )}
                {p.date && <span className="figure ml-auto text-[11px] text-ink/45 sm:ml-0">{p.date}</span>}
              </div>
              <p className="mt-1 font-display text-[1.05rem] font-[450] leading-snug text-navy-950">
                <Highlight text={titleCase(p.title)} words={p.highlight} />
              </p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{p.where}</p>
            </div>
            <div className="flex items-center gap-5 sm:justify-end">
              {p.cost != null && p.cost > 0 && (
                <span className="figure text-[14px] text-navy-950">{moneyCompact(p.cost, p.currency)}</span>
              )}
              {p.beneficiaries != null && p.beneficiaries > 0 && (
                <span className="text-[12px] text-muted">
                  <span className="figure text-[14px] text-navy-950">{fmt(p.beneficiaries)}</span> served
                </span>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
