// AG dashboard design kit, BoardUI edition (2026-12-02). Every AG page builds from these pieces, not its own card
// styles. Look: BoardUI's semantic recipe (hairline-bordered rounded-2lg cards, composite type scale, Chip, Meter,
// table tokens) on the ROW palette (Fellowship blues, marigold accent, ink text, cream ground). No drop shadows
// (FRONTEND-RULES #18); motion is one-time entrances plus feedback only (owner, 1 Dec: nothing moves on hover).
import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { Meter as AriaMeter } from "react-aria-components";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { ProgressTrack } from "@/components/base/progress/progress";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import m from "./agMotion.module.css";

/** Hex values of the BoardUI semantic tokens as they resolve on the ROW palette. Plain hex, not CSS variables,
 *  because pages also hand them to Recharts as SVG attributes. */
export const AG = {
  ground: "#F3F5F9", // background/full on ROW cream
  ink: "#1E293B", // text/primary
  navy: "#0B2A5E", // accent-950: lead card, active states
  sidebar: "#0B2A5E",
  muted: "#64748B", // text/secondary
  faint: "#8FB0E0", // secondary text on navy
  line: "#E2E8F0", // border/button/default, separator
  lineStrong: "#CBD5E1",
  soft: "#F8FAFC", // background/secondary on cards
  softer: "#F1F5F9", // background/tertiary
  blue: "#1D4FA8", // navy-600 (RIZones go-navy-700)
  blueDark: "#17458F", // accent-700 (azure)
  gold: "#F7A81B", // ROW marigold, the one accent
  goodBg: "#DCFCE7", goodFg: "#166534", // status/green (lime ramp now green)
  warnBg: "#FFE0A0", warnFg: "#8A5B08", // status/orange on the marigold ramp
  badBg: "#FECDD3", badFg: "#9F1239", // status/rose
  infoBg: "#DCE7F7", infoFg: "#0F3169", // status/blue
} as const;

export type AgTone = "good" | "warn" | "bad" | "info" | "neutral";

const chipColor: Record<AgTone, ChipColor> = { good: "lime", warn: "orange", bad: "rose", info: "blue", neutral: "neutral" };

interface AgCardProps {
  children: ReactNode;
  className?: string;
  dark?: boolean;
  padded?: boolean;
  as?: "section" | "div" | "article";
  ariaLabel?: string;
}

/** BoardUI panel: rounded-2lg, 1px hairline, no shadow. `dark` is the navy lead tile. */
export function AgCard({ children, className = "", dark = false, padded = true, as: Tag = "section", ariaLabel }: AgCardProps) {
  return (
    <Tag
      aria-label={ariaLabel}
      className={cx(
        "min-w-0 rounded-2lg border",
        padded && "p-6",
        dark ? "border-accent-950 bg-accent-950 text-white" : "border-border-button-default bg-background-primary-default text-text-primary shadow-[var(--row-card-shadow)]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

interface AgSectionHeadProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  dark?: boolean;
}

export function AgSectionHead({ title, hint, action, dark = false }: AgSectionHeadProps) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className={cx("m-0 text-title-3-semibold", dark ? "text-white" : "text-accent-950")}>{title}</h2>
        {/* `hint` is no longer shown: owner 7 Dec, no sub text under headings anywhere. */}
      </div>
      {action}
    </div>
  );
}

interface AgKpiProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  dark?: boolean;
  big?: boolean;
}

/** BoardUI stat: label over a large tabular figure, optional caption. The figure fades in once when data lands. */
export function AgKpi({ label, value, sub, dark = false, big = false }: AgKpiProps) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className={cx("text-caption-1-medium sm:text-body-medium", dark ? "text-accent-300" : "text-text-secondary")}>{label}</div>
      <div className={cx("tabular-nums", big ? "text-title-3-medium [overflow-wrap:normal] sm:text-display-4-medium" : "text-title-1-medium", dark ? "text-white" : "text-text-primary")}>
        {value}
      </div>
      {/* `sub` is no longer shown: owner 7 Dec, no sub text under figures anywhere. */}
    </div>
  );
}

/** Status pill: BoardUI Chip in the tone's status colour. */
export function AgPill({ tone = "neutral", children }: { tone?: AgTone; children: ReactNode }) {
  return <Chip variant="bold" color={chipColor[tone]}>{children}</Chip>;
}

interface AgProgressProps {
  value: number; // 0..100
  label: string; // accessible name
  dark?: boolean;
  tone?: "blue" | "gold" | "navy";
}

/** A level against a target: React Aria meter on BoardUI's track, the fill eases in from zero. */
export function AgProgress({ value, label, dark = false, tone = "blue" }: AgProgressProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <AriaMeter aria-label={label} value={pct} className={cx("w-full", m.wipe)}>
      {({ percentage }) => (
        <ProgressTrack
          percentage={percentage}
          size="md"
          className={cx(tone === "gold" ? "text-marigold" : tone === "navy" ? "text-accent-950" : dark ? "text-white" : "text-accent-500", dark && "bg-white/15")}
        />
      )}
    </AriaMeter>
  );
}

/** Page frame inside the AG shell: full width beside the sidebar; blocks rise in once. */
/** Set when a page is shown inside another page (AG My Clubs, owner 9 Dec): its AgPage becomes a titled section. */
export const AgEmbedded = createContext<{ id: string; title: string } | null>(null);

export function AgPage({ children }: { children: ReactNode }) {
  const embedded = useContext(AgEmbedded);
  if (embedded) {
    return (
      <section id={embedded.id} aria-labelledby={`${embedded.id}-title`} className="flex w-full scroll-mt-28 flex-col gap-6 border-t border-separator-border pt-10">
        <h2 id={`${embedded.id}-title`} className="m-0 text-title-1-medium text-text-primary">{embedded.title}</h2>
        {children}
      </section>
    );
  }
  return <div className={`flex w-full flex-col gap-6 ${m.page}`}>{children}</div>;
}

/** 12-column bento grid; children set their own `lg:col-span-*`. Stacks on narrow screens. */
export function AgBento({ children }: { children: ReactNode }) {
  return <div className={`grid grid-cols-1 gap-4 lg:grid-cols-12 ${m.bento}`}>{children}</div>;
}

/** BoardUI table frame: hairline box that scrolls sideways on narrow screens. */
/** flush: no frame of its own, for a table inside a card that already has one (search bar + table as one card). */
export function AgTable({ children, label, flush = false }: { children: ReactNode; label: string; flush?: boolean }) {
  return (
    <div
      className={cx("relative overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", !flush && "rounded-2lg border border-separator-border", m.rows)}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="w-full border-collapse text-body-medium text-text-primary">{children}</table>
    </div>
  );
}

// Navy header row with a gold rule, white small caps (owner 7 Dec: same as the RIZones tables).
export const agTh = "whitespace-nowrap px-4 py-3 text-start align-middle text-[14px] font-semibold uppercase tracking-[0.05em] text-white bg-accent-950 border-b-2 border-marigold border-l border-l-white/15 first:border-l-0"; // column dividers: owner 8 Dec
export const agTd = "px-4 py-3 border-t border-l border-separator-border first:border-l-0 align-middle text-body-medium text-text-primary";

/** Page placeholder while AG data loads: BoardUI Skeleton blocks in the bento shape (FRONTEND-RULES #25). */
export function AgPageSkeleton() {
  return (
    <div className="flex w-full flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-[300px] rounded-2lg lg:col-span-8" />
        <div className="flex flex-col gap-4 lg:col-span-4">
          <Skeleton className="h-[142px] rounded-2lg" />
          <Skeleton className="h-[142px] rounded-2lg" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[150px] rounded-2lg" />)}
      </div>
      <Skeleton className="h-[320px] rounded-2lg" />
    </div>
  );
}

/** Load failure: a BoardUI card with the rose status chip; the message says what failed. */
export function AgError({ message }: { message: string }) {
  return (
    <AgCard className="flex items-center gap-3" ariaLabel="Error">
      <Chip variant="bold" color="rose">Error</Chip>
      <p role="alert" className="m-0 text-body-medium text-text-primary">{message}</p>
    </AgCard>
  );
}

/** Figure cards in a row (owner 7 Dec, RIZones layout): tinted icon tile, small caps label, the number. No sub text. */
const STAT_TONE = {
  navy: "bg-accent-50 text-accent-800",
  green: "bg-go-success-50 text-go-success-600",
  red: "bg-go-danger-50 text-go-danger-600",
  gold: "bg-go-warning-50 text-go-warning-600",
} as const;
export function AgStatRow({ items }: { items: { label: string; value: ReactNode; icon?: ComponentType<{ className?: string }>; tone?: keyof typeof STAT_TONE }[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:[grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
      {items.map(({ label, value, icon: Icon, tone = "navy" }) => (
        <div key={label} className="flex items-center gap-3.5 rounded-2lg border border-border-button-default bg-background-primary-default px-4 py-3.5">
          {Icon && (
            <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-lg", STAT_TONE[tone])}>
              <Icon className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <p className="m-0 text-[14px] font-semibold uppercase tracking-[0.06em] text-text-secondary">{label}</p>
            <p className="m-0 mt-0.5 text-title-2-semibold tabular-nums text-accent-950">{value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

const TAG_TONE = {
  neutral: "border-border-button-default bg-background-secondary-default text-text-secondary",
  green: "border-go-success-600/30 bg-go-success-50 text-go-success-600",
  red: "border-go-danger-600/30 bg-go-danger-50 text-go-danger-600",
  amber: "border-go-warning-600/30 bg-go-warning-50 text-go-warning-600",
  blue: "border-accent-200 bg-accent-50 text-accent-800",
} as const;
export type AgTagTone = keyof typeof TAG_TONE;
/** Small outlined tag (roles, clubs, statuses) as on the RIZones tables. */
export function AgTag({ children, title, tone = "neutral" }: { children: ReactNode; title?: string; tone?: AgTagTone }) {
  return (
    <span title={title} className={cx("inline-flex max-w-[220px] items-center truncate whitespace-nowrap rounded-md border px-2 py-0.5 text-[14px] font-medium", TAG_TONE[tone])}>
      {children}
    </span>
  );
}
