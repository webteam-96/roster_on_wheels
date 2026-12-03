// Page frame pieces for the super admin district / zone pages (AG design, 3 Dec): a clean page header for tool and
// form pages, a designed empty card, a list skeleton and a form section. Built only from the AG kit and BoardUI.
import type { ReactNode } from "react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { ButtonLink } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { ArrowLeft } from "@/components/icons";

/** Title row for pages that are mainly a list tool or a form: back, title, one line, primary action on the right. */
export function PageHead({ title, lead, back, action }: { title: string; lead?: ReactNode; back?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {back && <ButtonLink href={back} variant="secondary" iconOnly leadingIcon={ArrowLeft} aria-label="Back" title="Back" />}
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-1-medium text-text-primary">{title}</h1>
          {lead && <p className="m-0 mt-1 text-body-regular text-text-secondary">{lead}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Empty or not-yet-searched state: what the page shows, why it is empty, and the action that fills it. */
export function EmptyCard({ title, text, action }: { title: string; text: ReactNode; action?: ReactNode }) {
  return (
    <AgCard className="flex flex-col items-start gap-3 py-10 sm:items-center sm:text-center">
      <h2 className="m-0 text-headline-semibold text-text-primary">{title}</h2>
      <p className="m-0 max-w-[520px] text-body-regular text-text-secondary">{text}</p>
      {action}
    </AgCard>
  );
}

/** Loading rows for a list card (FRONTEND-RULES #25). */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <AgCard ariaLabel="Loading">
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-6 w-48 rounded-md" />
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
      </div>
    </AgCard>
  );
}

/** A form section: card, section head, fields on a two-column grid. */
export function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <AgCard>
      <AgSectionHead title={title} hint={hint} />
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </AgCard>
  );
}

/** Counts rows that are live now (published, not expired) and that expire within 30 days, from their date fields. */
export function liveCounts<T>(rows: T[], publish: (r: T) => string | null | undefined, expiry: (r: T) => string | null | undefined) {
  const now = Date.now(), soon = now + 30 * 86400e3;
  let live = 0, expiring = 0;
  for (const r of rows) {
    const p = publish(r) ? Date.parse(publish(r) as string) : NaN, e = expiry(r) ? Date.parse(expiry(r) as string) : NaN;
    if ((isNaN(p) || p <= now) && (isNaN(e) || e >= now)) { live++; if (!isNaN(e) && e <= soon) expiring++; }
  }
  return { live, expiring };
}
