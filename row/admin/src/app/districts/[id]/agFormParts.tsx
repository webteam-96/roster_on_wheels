"use client";

// Form pieces for the super admin / district admin district add + edit pages (AG design, 3 Dec). They replace the
// numbered, dot-accented section cards each page defined locally; props keep the old shapes (icon, number, dot are
// accepted and ignored) so the pages only swap the import. State, validation and API calls stay in each page.
import type { ElementType, ReactNode } from "react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";

/** BoardUI field look for the raw <input>/<textarea>/<select> and DateField the forms still render. */
export const agField = cx(
  "w-full min-w-0 rounded-2lg bg-background-primary-default px-2.5 py-2 text-body-regular text-text-primary",
  "ring-1 ring-inset ring-border-button-default outline-none placeholder:text-text-tertiary",
  "hover:ring-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
  "disabled:cursor-not-allowed disabled:bg-background-primary-disabled disabled:text-text-tertiary",
);

/** Native checkbox in the brand colour (keeps each page's onChange(e) handler unchanged). */
export const agCheck = "size-4 shrink-0 cursor-pointer rounded accent-button-primary";

type SectionProps = { icon?: ElementType; number?: number; dot?: string; title: ReactNode; hint?: string; action?: ReactNode; children: ReactNode; className?: string };

/** Stand-alone form card: AgCard with a section head (v1 pages). */
export function Section({ title, hint, action, children, className }: SectionProps) {
  return (
    <AgCard className={className}>
      <AgSectionHead title={title as string} hint={hint} action={action} />
      {children}
    </AgCard>
  );
}

/** v2 name: V2FormShell stacks each section as its own AgCard, so this is the same card as Section. */
export function SectionCard({ className, ...p }: SectionProps) {
  // v2 pages often nest sections in wrapper divs, so the card keeps its own bottom gap.
  return <Section {...p} className={cx("mb-5 last:mb-0", className)} />;
}

function LabelText({ children, hint, required }: { children: ReactNode; hint?: string; required?: boolean }) {
  return (
    <span className="mb-1.5 inline-flex flex-wrap items-baseline gap-x-1 text-body-medium text-text-primary">
      <span>{children}{required && <span className="text-text-error-primary" aria-hidden> *</span>}</span>
      {hint && <span className="text-caption-1-regular text-text-tertiary">{hint}</span>}
    </span>
  );
}

/** Required field label (v1 name). */
export function Req({ children, hint }: { children: ReactNode; hint?: string }) {
  return <LabelText hint={hint} required>{children}</LabelText>;
}

/** Optional field label (v1 name). */
export function OptLabel({ children, hint }: { children: ReactNode; hint?: string }) {
  return <LabelText hint={hint}>{children}</LabelText>;
}

/** Field label (v2 name; `dot` is ignored). */
export function FieldLabel({ children, hint, required = false }: { children: ReactNode; hint?: string; dot?: string; required?: boolean }) {
  return <div><LabelText hint={hint} required={required}>{children}</LabelText></div>;
}

/** Bottom-right action row: secondary first, primary last. */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-2 pb-8">{children}</div>;
}
