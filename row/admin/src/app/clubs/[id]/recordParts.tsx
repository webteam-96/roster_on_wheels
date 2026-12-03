"use client";

// AG-design frame for the super admin club record pages (detail views and add/edit forms, 3 Dec). Built only from
// the AG kit and BoardUI; each page keeps its own data loading, handlers and permissions.
import type { ReactNode } from "react";
import Link from "next/link";
import { RiArrowLeftLine, RiExternalLinkLine, RiFileTextLine } from "@remixicon/react";
import { AgCard, AgPageSkeleton, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { cx } from "@/utils/cx";

export { HeroChip, HeroTile };

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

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

/** Navy lead for a record: back chip + status/date chips, title, one line, 3-4 HeroTile figures. */
export function RecordHero({ back, chips, title, lead, action, children }: {
  back: string; chips?: ReactNode; title: string; lead?: ReactNode; action?: ReactNode; children?: ReactNode;
}) {
  return (
    <AgHero chips={<><BackChip href={back} />{chips}</>} title={title} lead={lead} action={action ? <div className="flex flex-wrap gap-2">{action}</div> : undefined}>
      {children}
    </AgHero>
  );
}

/** 2/3 body + 1/3 details split; stacks on small screens. */
export function RecordSplit({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">{main}</div>
      <div className="flex min-w-0 flex-col gap-5">{side}</div>
    </div>
  );
}

/** Card with a section head. */
export function RecordCard({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <AgCard className={className}>
      <AgSectionHead title={title} hint={hint} action={action} />
      {children}
    </AgCard>
  );
}

/** Label / value list for the side card. Empty values are skipped. */
export function Facts({ items, cols = 1 }: { items: [label: string, value: ReactNode][]; cols?: 1 | 2 }) {
  const rows = items.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== "-");
  return (
    <dl className={cx("m-0", cols === 2 ? "grid grid-cols-1 gap-x-8 sm:grid-cols-2" : "flex flex-col")}>
      {rows.map(([label, value], i) => (
        <div key={label} className={cx("flex flex-col gap-0.5 border-t border-separator-border py-3", cols === 2 ? i < 2 && "sm:border-t-0 sm:pt-0" : "first:border-t-0 first:pt-0 last:pb-0", cols === 2 && i === 0 && "border-t-0 pt-0")}>
          <dt className="text-caption-1-regular text-text-tertiary">{label}</dt>
          <dd className="m-0 wrap-break-word text-body-medium text-text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Long free text (keeps line breaks) or a quiet line when there is none. */
export function RecordText({ text, empty = "No description was added." }: { text?: string | null; empty?: string }) {
  return text?.trim()
    ? <p className="m-0 whitespace-pre-line wrap-break-word text-body-regular text-text-primary">{text}</p>
    : <p className="m-0 text-body-regular text-text-tertiary">{empty}</p>;
}

/** Photo grid with an optional "Primary" chip and caption. `src` is already a full URL. */
export function PhotoGrid({ photos }: { photos: { key: string | number; src: string; alt: string; caption?: string | null; primary?: boolean }[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {photos.map((p) => (
        <figure key={p.key} className="m-0 overflow-hidden rounded-2lg border border-separator-border bg-background-secondary-default">
          {/* Fixed box so a missing file's alt text cannot stretch the tile. */}
          <div className="relative h-44 overflow-hidden text-caption-1-regular text-text-tertiary">
            <img src={p.src} alt={p.alt} className="h-full w-full object-cover" />
            {p.primary && <span className="absolute start-2 top-2"><Chip variant="bold" color="orange">Primary</Chip></span>}
          </div>
          {p.caption && <figcaption className="line-clamp-4 px-3 py-2 text-caption-1-regular text-text-secondary" title={p.caption}>{p.caption}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/** Link row to an uploaded file. */
export function FileLink({ href, label, sub, download }: { href: string; label: string; sub?: string; download?: boolean }) {
  return (
    <a
      href={href}
      download={download || undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-2lg border border-separator-border px-3 py-2.5 text-text-primary outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <RiFileTextLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-medium">{label}</span>
        {sub && <span className="block truncate text-caption-1-regular text-text-tertiary">{sub}</span>}
      </span>
      <RiExternalLinkLine className="size-4 shrink-0 text-foreground-icon-tertiary" aria-hidden />
    </a>
  );
}

/** Yes / No chip for flags. */
export function YesNo({ on }: { on: boolean | null | undefined }) {
  return <Chip variant="subtle" color={on ? "lime" : "neutral"}>{on ? "Yes" : "No"}</Chip>;
}

/** Loading state for detail and form pages. */
export function RecordLoading() {
  return <AgPageSkeleton />;
}

/** Designed "not found" card with the way back. */
export function RecordNotFound({ what, back, backLabel }: { what: string; back: string; backLabel: string }) {
  return (
    <AgCard className="mx-auto flex max-w-xl flex-col items-start gap-3 py-12 sm:items-center sm:text-center">
      <h1 className="m-0 text-title-3-medium text-text-primary">{what} not found</h1>
      <p className="m-0 max-w-[440px] text-body-regular text-text-secondary">
        It may have been deleted, or it belongs to another club or Rotary year. Open the list to find it again.
      </p>
      <ButtonLink href={back} variant="secondary" leadingIcon={RiArrowLeftLine}>{backLabel}</ButtonLink>
    </AgCard>
  );
}

/** Clean header for add / edit forms: back, title, one line. */
export function FormHead({ back, title, lead, action }: { back: string; title: string; lead?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <ButtonLink href={back} variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back" title="Back" />
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-1-medium text-text-primary">{title}</h1>
          {lead && <p className="m-0 mt-1 text-body-regular text-text-secondary">{lead}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Bottom-right form actions: Cancel (secondary link) then the page's own Save button. */
export function FormFoot({ cancel, children, className }: { cancel: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-center justify-end gap-2 pb-8", className)}>
      <ButtonLink href={cancel} variant="secondary">Cancel</ButtonLink>
      {children}
    </div>
  );
}

/** Shared date formats. */
export const fmtDate = (d?: string | null, locale?: string) =>
  d ? new Date(d).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }) : "";
export const fmtDateTime = (d?: string | null, locale?: string) =>
  d ? new Date(d).toLocaleString(locale, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
