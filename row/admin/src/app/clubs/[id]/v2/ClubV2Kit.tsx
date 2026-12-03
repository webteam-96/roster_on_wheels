"use client";

// Shared AG-design parts for the club /v2 list, view and form pages (3 Dec redesign). Built only from the AG kit and
// BoardUI parts; the pages keep their own data, handlers and permissions.
import { Children, isValidElement, type ChangeEvent, type ComponentType, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { RiArrowLeftLine, RiInboxLine } from "@remixicon/react";
import { AgCard } from "@/components/ag/AgUi";
import { AgHero, HeroChip } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Pagination } from "@/components/base/pagination/pagination";
import { Select, SelectItem } from "@/components/base/select/select";
import { cx } from "@/utils/cx";

type Icon = ComponentType<{ className?: string; size?: number | string; "aria-hidden"?: boolean | "true" | "false" }>;

/** Back link styled as a chip so it sits in the hero's chip row. */
function BackChip({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-1 text-body-medium text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white"
    >
      <RiArrowLeftLine className="size-4" aria-hidden /> Back
    </Link>
  );
}

/** Navy lead for a club data page: back chip, scope chips, title, one line, figure tiles (HeroTile children). */
export function V2Hero({ title, lead, backHref, chips, action, children }: {
  title: string; lead?: ReactNode; backHref?: string; chips?: ReactNode; action?: ReactNode; children?: ReactNode;
}) {
  return (
    <AgHero
      chips={<>{backHref && <BackChip href={backHref} />}<HeroChip>Club admin</HeroChip>{chips}</>}
      title={title}
      lead={lead}
      action={action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : undefined}
    >
      {children}
    </AgHero>
  );
}

/** Clean page header for pages that are mainly a form or a tool. */
export function V2Header({ title, lead, backHref, action }: { title: string; lead?: ReactNode; backHref?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        {backHref && (
          <Link
            href={backHref}
            aria-label="Back"
            className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-2lg border border-border-button-default bg-background-primary-default text-foreground-icon-primary outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiArrowLeftLine className="size-4" aria-hidden />
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-2-medium text-text-primary">{title}</h1>
          {lead && <p className="m-0 mt-1 text-body-regular text-text-secondary">{lead}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** One card with figures divided by hairlines (used where a page is embedded and has no hero). */
export function V2Stats({ children }: { children: ReactNode }) {
  return (
    <AgCard padded={false} className="grid grid-cols-2 overflow-hidden sm:grid-cols-3 xl:[grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
      {children}
    </AgCard>
  );
}

export function V2Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="-mb-px -mr-px min-w-0 border-b border-r border-separator-border p-5">
      <div className="text-body-medium text-text-secondary">{label}</div>
      <div className="mt-1 text-title-1-medium tabular-nums text-text-primary">{value}</div>
      {sub && <div className="mt-1 text-caption-1-medium text-text-tertiary">{sub}</div>}
    </div>
  );
}

type OptionEl = ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;

function collectOptions(children: ReactNode, out: OptionEl[] = []): OptionEl[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === "option") out.push(c as OptionEl);
    else collectOptions((c.props as { children?: ReactNode }).children, out);
  });
  return out;
}

const EMPTY = "__v2_empty__";
const textOf = (n: ReactNode): string =>
  Children.toArray(n).map((x) => (typeof x === "string" || typeof x === "number" ? String(x) : "")).join("");

/** Drop-in for a native <select> with <option> children: renders the BoardUI Select and calls onChange with an
 *  event-shaped object, so existing `e.target.value` handlers keep working unchanged. */
export function V2Select({ value, onChange, children, className, disabled, id, required, "aria-label": ariaLabel, title }: {
  value?: string | number | null; onChange?: (e: ChangeEvent<HTMLSelectElement>) => void; children: ReactNode;
  className?: string; disabled?: boolean; id?: string; required?: boolean; "aria-label"?: string; title?: string;
  name?: string;
}) {
  const opts = collectOptions(children);
  const keyOf = (v: unknown) => (v === undefined || v === null || v === "" ? EMPTY : String(v));
  const width = (className ?? "").split(/\s+/).filter((c) => /^(w-|sm:w-|md:w-|lg:w-|min-w-|max-w-|flex-1|shrink-0)/.test(c)).join(" ");
  return (
    <Select
      id={id}
      aria-label={ariaLabel ?? title ?? (opts[0] ? textOf(opts[0].props.children) || "Select" : "Select")}
      isDisabled={disabled}
      isRequired={required}
      className={cx("min-w-[140px]", width)}
      selectedKey={keyOf(value)}
      onSelectionChange={(k) => {
        if (k == null) return;
        const v = k === EMPTY ? "" : String(k);
        onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as ChangeEvent<HTMLSelectElement>);
      }}
    >
      {opts.map((o, i) => {
        const k = keyOf(o.props.value ?? textOf(o.props.children));
        const label = textOf(o.props.children);
        return <SelectItem key={`${k}-${i}`} id={k} textValue={label || " "} isDisabled={o.props.disabled}>{label || " "}</SelectItem>;
      })}
    </Select>
  );
}

/** Old Pagination props, BoardUI Pagination look: range text on the left, pages on the right. */
export function V2Pager({ page, totalPages, totalCount, pageSize, onPageChange }: {
  page: number; totalPages: number; totalCount?: number; pageSize?: number; onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  const from = totalCount != null && pageSize ? (page - 1) * pageSize + 1 : null;
  const to = totalCount != null && pageSize ? Math.min(page * pageSize, totalCount) : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
      <p className="m-0 text-body-regular tabular-nums text-text-secondary">
        {from != null && to != null ? `${from} to ${to} of ${totalCount!.toLocaleString()}` : `Page ${page} of ${totalPages}`}
      </p>
      <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
    </div>
  );
}

/** Designed empty state: what will show here and how to fill it. */
export function V2Empty({ title, children, action, icon: IconC = RiInboxLine as Icon }: {
  title?: ReactNode; children?: ReactNode; action?: ReactNode; icon?: Icon;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-background-tertiary-default text-foreground-icon-secondary">
        <IconC className="size-5" aria-hidden />
      </span>
      <h3 className="m-0 mt-3 text-headline-semibold text-text-primary">{title ?? "Nothing here yet"}</h3>
      {children && <div className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Small icon action for a table row. */
export function V2Action({ icon: IconC, label, onClick, href, danger, disabled }: {
  icon: Icon; label: string; onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean;
}) {
  const cls = cx(
    "inline-flex size-8 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-40",
    danger ? "text-destructive hover:bg-status-rose-background" : "text-foreground-icon-secondary hover:bg-background-secondary-default hover:text-text-primary",
  );
  if (href) return <Link href={href} aria-label={label} title={label} className={cls}><IconC className="size-4" aria-hidden /></Link>;
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} className={cls} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      <IconC className="size-4" aria-hidden />
    </button>
  );
}

export function V2Actions({ children }: { children: ReactNode }) {
  return <div className="inline-flex items-center justify-end gap-0.5">{children}</div>;
}

/** Person cell: photo, or initials on a tinted circle, beside the name and an optional caption. */
export function V2Person({ name, src, sub }: { name?: string | null; src?: string | null; sub?: ReactNode }) {
  const initials = (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar size="md" color="blue" src={src || undefined} alt="" initials={initials} />
      <div className="min-w-0">
        <div className="truncate text-body-medium text-text-primary">{name || "-"}</div>
        {sub && <div className="truncate text-caption-1-medium text-text-tertiary">{sub}</div>}
      </div>
    </div>
  );
}

/** Status text to a Chip colour, by common words. */
export function v2Tone(status: string | null | undefined): "lime" | "orange" | "rose" | "blue" | "neutral" {
  const s = (status || "").toLowerCase();
  if (/(publish|active|paid|approved|complete|success|sent|live|yes|current|open|present)/.test(s) && !/(un|in)active|unpaid|unpublish/.test(s)) return "lime";
  if (/(pending|draft|unpublish|partial|due|scheduled|upcoming|review)/.test(s)) return "orange";
  if (/(expired|reject|fail|cancel|inactive|unpaid|overdue|closed|absent|deleted|terminated)/.test(s)) return "rose";
  if (/(new|info|ongoing|repeat)/.test(s)) return "blue";
  return "neutral";
}
