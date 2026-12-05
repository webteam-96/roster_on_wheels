// Shared pieces for the AG pages, BoardUI edition (2026-12-02): the lead card with figure tiles, club avatar, sortable
// table header and filters, all built from BoardUI parts (Chip, StatusDot, Avatar, SearchField, Select, sort chevron).
// Props match the earlier hand-made versions (FilterSelect now takes an options list).
import { useSyncExternalStore, type ReactNode } from "react";
import { AG, AgCard, AgKpi, agTd, agTh } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { StatusDot } from "@/components/base/badges/status-dot";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { ChevronSortDown } from "@/components/foundations/icons/chevrons";
import { Chip } from "@/components/base/badges/chip";
import { cx } from "@/utils/cx";
import AgTabSwap from "@/components/ag/AgTabSwap";

/** Club colours in a fixed order, for chart series that need one colour per club. */
// Validated with the dataviz palette checks (2 Dec): lightness band, chroma, CVD and normal-vision separation all pass.
const CLUB_COLORS = [AG.blue, "#D4900A", "#0E8A6A", "#6E59D9", "#C2387A", "#2397C9", "#B5530F", "#4A5FC1"];
export const clubColor = (i: number) => CLUB_COLORS[((i % CLUB_COLORS.length) + CLUB_COLORS.length) % CLUB_COLORS.length];

/** BoardUI Avatar with the club's initials; the first club gets the accent colour. */
export function ClubAvatar({ name, index, size = 34 }: { name: string; index: number; size?: number }) {
  return <AgClubMark name={name} lead={index === 0} size={size} />;
}

/** BoardUI Chip on the navy lead card; `dot` adds a status dot. */
export function HeroChip({ children, dot }: { children: ReactNode; dot?: string }) {
  return (
    <Chip variant="subtle" color="blue">
      <span className="inline-flex items-center gap-1.5">
        {dot && (dot === AG.gold || dot.toUpperCase() === "#F7A81B"
          ? <StatusDot color="yellow" aria-hidden />
          : /^#(4ADE80|5EEAD4)$/i.test(dot)
            ? <StatusDot color="green" aria-hidden />
            : <span aria-hidden className="size-2 rounded-full" style={{ background: dot }} />)}
        {children}
      </span>
    </Chip>
  );
}

/** Figure tile on the navy lead card: BoardUI stat type on a hairline panel. */
export function HeroTile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2lg border border-white/10 bg-white/5 p-3 sm:p-4">
      <AgKpi dark big label={label} value={value} sub={sub} />
    </div>
  );
}

/** Navy lead card: chips, title, one line, and a grid of figure tiles. */
/**
 * The page header for every Super Admin, AG, club and district page (owner 6 Dec: one header design everywhere):
 * the navy box with the title, a lead line, optional chips above the title, an action on the right and optional
 * figure tiles below. Pages with nothing to count leave out chips and tiles.
 */
export function AgHero({ chips, title, lead, action, children, tabs, swapKey }: {
  chips?: ReactNode; title: string; lead?: ReactNode; action?: ReactNode; children?: ReactNode;
  /** Tabs cut into the top-left corner (components/ag/HeroTabs). */
  tabs?: ReactNode;
  /** With tabs: the hero's text and tiles crossfade when this changes; the box and the tabs stay still. */
  swapKey?: string;
}) {
  const body = (
    <>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          {chips && <div className="mb-5 flex flex-wrap gap-2">{chips}</div>}
          <h1 className="m-0 wrap-break-word text-title-1-medium text-white sm:text-display-3-medium">{title}</h1>
          {lead && <p className="m-0 mt-2 max-w-[620px] text-body-regular text-accent-200">{lead}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      {/* Two tiles a row on phones (one a row made heroes very long), auto-fit from sm up. */}
      {children && <div className="mt-6 grid grid-cols-2 gap-3 sm:[grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">{children}</div>}
    </>
  );
  return (
    <AgCard dark className={cx("p-7", tabs && "relative pt-[68px]")}>
      {tabs}
      {swapKey !== undefined ? <AgTabSwap id={swapKey}>{body}</AgTabSwap> : body}
    </AgCard>
  );
}

/** Column header with a real sort button, aria-sort and BoardUI's data-table chevron. */
export function SortTh<K extends string>({
  label, colKey, sortKey, sortDir, onSort, align = "left",
}: {
  label: string; colKey: K; sortKey: K; sortDir: "asc" | "desc"; onSort: (k: K) => void; align?: "left" | "right";
}) {
  const active = sortKey === colKey;
  return (
    <th scope="col" aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className={cx(agTh, align === "right" && "text-end!")}>
      <button
        type="button"
        onClick={() => onSort(colKey)}
        className={cx(
          "inline-flex cursor-pointer items-center gap-0.5 rounded-sm outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring",
          align === "right" && "flex-row-reverse",
        )}
      >
        {label}
        <ChevronSortDown
          aria-hidden
          className={cx("size-5 shrink-0 transition-[transform,color] duration-150", active && sortDir === "asc" && "rotate-180", active ? "text-text-secondary" : "text-text-tertiary")}
        />
      </button>
    </th>
  );
}

export const thPlain = agTh;
export const tdCell = cx(agTd, "whitespace-nowrap");

/** BoardUI SearchField; the label doubles as placeholder and accessible name. `icon` is ignored (kept for callers). */
export function FilterInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void; icon?: ReactNode }) {
  return <SearchField aria-label={label} placeholder={label} value={value} onChange={onChange} className="min-w-[200px] flex-[0_1_260px]" />;
}

/** BoardUI Select over a plain options list. */
export function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  return (
    <Select aria-label={label} className="min-w-[150px] max-w-[240px]" selectedKey={value} onSelectionChange={(k) => { if (k != null) onChange(String(k)); }}>
      {options.map((o) => <SelectItem key={o.value} id={o.value} textValue={o.label}>{o.label}</SelectItem>)}
    </Select>
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
/** True when the viewer asks for reduced motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia?.(REDUCED);
      mq?.addEventListener("change", cb);
      return () => mq?.removeEventListener("change", cb);
    },
    () => window.matchMedia?.(REDUCED).matches === true,
    () => false,
  );
}
