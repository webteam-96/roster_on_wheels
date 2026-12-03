"use client";
// Super admin club module pages in the AG design (3 Dec): back link, toolbar, empty state, table card, row actions,
// pager and form header. Presentational only; each page keeps its own data, handlers and permission checks.
import { useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { RiArrowLeftLine, RiDeleteBinLine, RiEyeLine, RiFolderOpenLine, RiPencilLine } from "@remixicon/react";
import { AgCard, AgSectionHead, AgTable } from "@/components/ag/AgUi";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { cx } from "@/utils/cx";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** Quiet "Back to ..." link that sits above the lead card. */
export function SaBack({ href, label = "Back to club" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1.5 rounded-sm text-body-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <RiArrowLeftLine className="size-4" aria-hidden />
      {label}
    </Link>
  );
}

/** Page header for form and tool pages: title, one line, actions on the right. */
export function SaFormHeader({ back, title, lead, actions }: { back?: ReactNode; title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-1-medium text-text-primary">{title}</h1>
          {lead && <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">{lead}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** One aligned filter row: year select, search, extra selects. Wraps cleanly on small screens. */
export function SaToolbar({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <AgCard className="p-4!">
      <div className="flex flex-wrap items-end gap-3">
        {children}
        {end && <div className="ms-auto flex flex-wrap items-center gap-2">{end}</div>}
      </div>
    </AgCard>
  );
}

export interface SaYear { id: number; yearLabel: string; isCurrent?: boolean }

/** Rotary year picker (BoardUI Select). */
export function SaYearSelect({ years, value, onChange, label = "Rotary year" }: { years: SaYear[]; value: number | null; onChange: (id: number) => void; label?: string }) {
  return (
    <Select
      label={label}
      className="w-full sm:w-[200px]"
      placeholder="Select year"
      selectedKey={value != null ? String(value) : null}
      onSelectionChange={(k) => { if (k != null) onChange(Number(k)); }}
    >
      {years.map((y) => <SelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (current)" : ""}`}</SelectItem>)}
    </Select>
  );
}

/** Generic labelled select over string options. */
export function SaSelect({ label, value, onChange, options, className = "w-full sm:w-[180px]" }: {
  label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; className?: string;
}) {
  return (
    <Select label={label} className={className} selectedKey={value} onSelectionChange={(k) => { if (k != null) onChange(String(k)); }}>
      {options.map((o) => <SelectItem key={o.id} id={o.id}>{o.label}</SelectItem>)}
    </Select>
  );
}

/** Search box. Submits on Enter; clearing it (x or Escape) calls onClear. */
export function SaSearch({ value, onChange, onSubmit, onClear, placeholder, label = "Search" }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; onClear?: () => void; placeholder: string; label?: string;
}) {
  return (
    <SearchField
      label={label}
      placeholder={placeholder}
      value={value}
      onChange={(v) => { onChange(v); if (v === "" && onClear) onClear(); }}
      onSubmit={onSubmit}
      onClear={onClear}
      className="min-w-0 flex-1 sm:max-w-[360px]"
    />
  );
}

/** Designed empty state: what the page shows, why it is empty, and the action that fills it. */
export function SaEmpty({ title, body, action, icon: I = RiFolderOpenLine }: { title: string; body: ReactNode; action?: ReactNode; icon?: Icon }) {
  return (
    <AgCard className="flex flex-col items-center px-6 py-14 text-center">
      <I className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
      <h2 className="m-0 text-headline-semibold text-text-primary">{title}</h2>
      <p className="m-0 mt-1.5 max-w-[460px] text-body-regular text-text-secondary">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </AgCard>
  );
}

/** Table inside a card with a section head; horizontal scroll on narrow screens. */
export function SaTableCard({ title, hint, action, label, children, footer }: {
  title: string; hint?: string; action?: ReactNode; label: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <AgCard>
      <AgSectionHead title={title} hint={hint} action={action} />
      <AgTable label={label}>{children}</AgTable>
      {footer && <div className="mt-4">{footer}</div>}
    </AgCard>
  );
}

/** Small icon buttons for a table row. Pass only the actions the user may take. */
export function SaRowActions({ name, onView, onEdit, onDelete, children }: {
  name: string; onView?: () => void; onEdit?: () => void; onDelete?: () => void; children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {children}
      {onView && <IconButton size="small" icon={RiEyeLine} aria-label={`View ${name}`} onClick={onView} />}
      {onEdit && <IconButton size="small" icon={RiPencilLine} aria-label={`Edit ${name}`} onClick={onEdit} />}
      {onDelete && <IconButton size="small" icon={RiDeleteBinLine} aria-label={`Delete ${name}`} onClick={onDelete} />}
    </div>
  );
}

/** "Showing 1 to 20 of 54" plus BoardUI Pagination; hidden when there is one page. */
export function SaPager({ page, pageSize, totalCount, onChange }: { page: number; pageSize: number; totalCount: number; onChange: (p: number) => void }) {
  const totalPages = Math.ceil(totalCount / pageSize);
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-body-regular tabular-nums text-text-secondary">Showing {from} to {to} of {totalCount}</span>
      <Pagination page={page} totalPages={totalPages} onChange={onChange} />
    </div>
  );
}

/** Photo thumbnail, or the title's initials on a tinted square when there is no photo. */
export function SaThumb({ src, name, size = 40 }: { src?: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (src && failed !== src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} onError={() => setFailed(src)} className="shrink-0 rounded-lg object-cover" style={{ width: size, height: size }} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-background-tertiary-default text-caption-1-semibold text-text-secondary"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}

/** Form section: AgCard with a numbered head. Children go on a 2-column grid. */
export function SaFormSection({ title, hint, children, className }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <AgCard>
      <AgSectionHead title={title} hint={hint} />
      <div className={cx("grid gap-4 sm:grid-cols-2", className)}>{children}</div>
    </AgCard>
  );
}

/** Label + value pair for detail pages. */
export function SaField({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cx("min-w-0", wide && "sm:col-span-2")}>
      <dt className="text-caption-1-medium text-text-tertiary">{label}</dt>
      <dd className="m-0 mt-1 wrap-break-word text-body-medium text-text-primary">{children ?? "-"}</dd>
    </div>
  );
}

export const saApi = (path: string | null | undefined) =>
  path ? (path.startsWith("http") ? path : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}${path}`) : null;

/** Detail page section: AgCard with a plain head, content below. */
export function SaSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AgCard>
      <AgSectionHead title={title} />
      {children}
    </AgCard>
  );
}

/** Detail label over value; renders nothing for an empty value. */
export function SaDetailRow({ label, value }: { label: string; value: ReactNode }) {
  if (!value || value === "-") return null;
  return (
    <div className="min-w-0">
      <div className="text-caption-1-medium text-text-tertiary">{label}</div>
      <div className="mt-1 wrap-break-word whitespace-pre-line text-body-medium text-text-primary">{value}</div>
    </div>
  );
}
