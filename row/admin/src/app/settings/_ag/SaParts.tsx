"use client";

/** Super admin settings layout parts (AG design): clean page header, back link, designed empty state, sticky save bar. */

import { useRef, type ComponentType, type ReactNode } from "react";
import { Select, SelectItem } from "@/components/base/select/select";
import { RiArrowLeftLine, type RemixiconComponentType } from "@remixicon/react";
import { ButtonLink } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";

export function SaHeader({ title, lead, back = "/settings", actions }: { title: string; lead: ReactNode; back?: string | null; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        {back && <ButtonLink href={back} variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back" title="Back" className="mt-1" />}
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-1-medium text-text-primary">{title}</h1>
          <p className="m-0 mt-1 max-w-[70ch] text-body-regular text-text-secondary">{lead}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Back link for pages that open with the navy AgHero (sits above the hero). */
export function SaBack({ href = "/settings", label = "Settings" }: { href?: string; label?: string }) {
  return <ButtonLink href={href} variant="ghost" size="small" leadingIcon={RiArrowLeftLine} className="self-start">{label}</ButtonLink>;
}

export function SaEmpty({ icon: Icon, title, text, action, className }: {
  icon: RemixiconComponentType | ComponentType<{ className?: string }>; title: string; text: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center px-4 py-12 text-center", className)}>
      <Icon className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
      <p className="m-0 text-headline-medium text-text-primary">{title}</p>
      <p className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">{text}</p>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Save bar that stays at the bottom of the viewport while a long checkbox grid scrolls. */
export function SaSaveBar({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-2lg border border-border-button-default bg-background-primary-default px-4 py-3">
      <span className="text-body-regular text-text-secondary">{note}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** AgCard with a section head: drop-in for the old AppKit Panel (title, subtitle, headerRight). */
export function SaPanel({ title, subtitle, headerRight, children, className }: { title: string; subtitle?: string; headerRight?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <AgCard className={className} ariaLabel={title}>
      <AgSectionHead title={title} hint={subtitle} action={headerRight} />
      {children}
    </AgCard>
  );
}

/** Rich-text "Size" picker: keeps the editor selection while the popover has focus, then applies the size to it. */
export function FontSizeSelect({ onPick }: { onPick: (size: string) => void }) {
  const saved = useRef<Range | null>(null);
  const save = () => { const s = window.getSelection(); saved.current = s && s.rangeCount ? s.getRangeAt(0).cloneRange() : null; };
  return (
    <div onPointerDownCapture={save} onKeyDownCapture={save}>
      <Select aria-label="Text size" size="sm" placeholder="Size" selectedKey={null} className="w-28"
        onSelectionChange={(k) => {
          if (k == null) return;
          const s = window.getSelection();
          if (saved.current && s) { s.removeAllRanges(); s.addRange(saved.current); }
          onPick(String(k));
        }}>
        <SelectItem id="1">Small</SelectItem>
        <SelectItem id="3">Normal</SelectItem>
        <SelectItem id="5">Large</SelectItem>
        <SelectItem id="7">Huge</SelectItem>
      </Select>
    </div>
  );
}

/** Phone-width (< sm) replacement for a settings table: one stacked card per row, status and actions always visible. */
export function SaMobileList({ label, rows }: {
  label: string;
  rows: { key: string | number; title: ReactNode; meta?: ReactNode; status?: ReactNode; actions?: ReactNode }[];
}) {
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-col divide-y divide-separator-border rounded-2lg border border-separator-border p-0 sm:hidden">
      {rows.map((r) => (
        <li key={r.key} className="flex items-start gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="wrap-break-word text-body-medium text-text-primary">{r.title}</div>
            {r.meta && <div className="mt-0.5 text-caption-regular text-text-secondary">{r.meta}</div>}
            {r.status && <div className="mt-1.5 flex flex-wrap gap-1.5">{r.status}</div>}
          </div>
          {r.actions && <div className="flex shrink-0 items-center gap-1">{r.actions}</div>}
        </li>
      ))}
    </ul>
  );
}
