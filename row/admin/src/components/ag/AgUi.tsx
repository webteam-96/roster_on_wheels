// AG dashboard design kit, BoardUI edition (2026-12-02). Every AG page builds from these pieces, not its own card
// styles. Look: BoardUI's semantic recipe (hairline-bordered rounded-2lg cards, composite type scale, Chip, Meter,
// table tokens) on the ROW palette (Fellowship blues, marigold accent, ink text, cream ground). No drop shadows
// (FRONTEND-RULES #18); motion is one-time entrances plus feedback only (owner, 1 Dec: nothing moves on hover).
import type { ReactNode } from "react";
import { Meter as AriaMeter } from "react-aria-components";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { ProgressTrack } from "@/components/base/progress/progress";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import m from "./agMotion.module.css";

/** Hex values of the BoardUI semantic tokens as they resolve on the ROW palette. Plain hex, not CSS variables,
 *  because pages also hand them to Recharts as SVG attributes. */
export const AG = {
  ground: "#F7F9FC", // background/full on ROW cream
  ink: "#0B1422", // text/primary
  navy: "#0A2547", // accent-950: lead card, active states
  sidebar: "#0A2547",
  muted: "#64748B", // text/secondary
  faint: "#A9C6EA", // secondary text on navy
  line: "#D5DEE8", // border/button/default, separator
  lineStrong: "#B7C3D2",
  soft: "#F7F9FC", // background/secondary on cards
  softer: "#EDF4FB", // background/tertiary
  blue: "#0067C8", // accent-500 (Rotary Royal Blue)
  blueDark: "#17458F", // accent-700 (azure)
  gold: "#F7A81B", // ROW marigold, the one accent
  goodBg: "#D9F99D", goodFg: "#3F6212", // status/lime
  warnBg: "#FFE0A0", warnFg: "#8A5B08", // status/orange on the marigold ramp
  badBg: "#FECDD3", badFg: "#9F1239", // status/rose
  infoBg: "#CFE2F6", infoFg: "#0B3F7A", // status/blue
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
        dark ? "border-accent-950 bg-accent-950 text-white" : "border-border-button-default bg-background-primary-default text-text-primary",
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
        <h2 className={cx("m-0 text-headline-semibold", dark ? "text-white" : "text-text-primary")}>{title}</h2>
        {hint && <p className={cx("m-0 mt-1 text-body-regular", dark ? "text-accent-300" : "text-text-secondary")}>{hint}</p>}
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
      {sub && <div className={cx("mt-1 text-caption-1-medium", dark ? "text-accent-300" : "text-text-secondary")}>{sub}</div>}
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
export function AgPage({ children }: { children: ReactNode }) {
  return <div className={`flex w-full flex-col gap-6 ${m.page}`}>{children}</div>;
}

/** 12-column bento grid; children set their own `lg:col-span-*`. Stacks on narrow screens. */
export function AgBento({ children }: { children: ReactNode }) {
  return <div className={`grid grid-cols-1 gap-4 lg:grid-cols-12 ${m.bento}`}>{children}</div>;
}

/** BoardUI table frame: hairline box that scrolls sideways on narrow screens. */
export function AgTable({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      className={cx("relative overflow-x-auto rounded-2lg border border-separator-border outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", m.rows)}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="w-full border-collapse text-body-medium text-text-primary">{children}</table>
    </div>
  );
}

export const agTh = "whitespace-nowrap px-4 py-2.5 text-start align-middle text-body-medium font-normal text-text-tertiary bg-background-secondary-default";
export const agTd = "px-4 py-3 border-t border-separator-border align-middle text-body-medium text-text-primary";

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
