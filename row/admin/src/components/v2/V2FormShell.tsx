"use client";

/**
 * V2FormShell — shared scaffolding for every v2 Add / Edit page.
 *
 * Responsibilities:
 *   - Read `?returnTo=` once via useSearchParams.
 *   - Render a consistent page header (title, subtitle, back button).
 *   - Render a sticky-bottom action row with Cancel + primary button.
 *   - Expose `navigateAfterSave()` that the form's submit handler calls on
 *     success. If `returnTo` is present → push it. Otherwise push the
 *     `defaultBack` fallback (the v2 listing for that module).
 *
 * Used by every v2 form. Single source of truth so changes (icon, label,
 * disabled state) propagate everywhere.
 */

import { useCallback, useMemo, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { RiArrowLeftLine, RiCloseLine, RiSave3Line, RiSendPlaneLine } from "@remixicon/react";
import { Button, ButtonLink, buttonStyles } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import LoadingButton from "./LoadingButton";

export interface V2FormShellProps {
  title: string;
  subtitle?: string;
  defaultBack: string;
  children: ReactNode;
  banner?: ReactNode;
  saving?: boolean;
  saveLabel?: string;
  onSave: () => void;
  secondaryAction?: { label: string; onClick: () => void; disabled?: boolean };
  /** Optional content rendered left-aligned at the start of the sticky footer. */
  footerStart?: ReactNode;
  /** Hide the footer Cancel link (e.g. Add pages that confirm via a dialog and keep
   *  only a single Save action; the header back arrow still lets users leave). */
  hideCancel?: boolean;
  /** Hide the entire sticky footer (Save/Cancel bar). Use when a nested editor renders
   *  its own action buttons, so the page doesn't show two competing Save bars. */
  hideFooter?: boolean;
  /** Color classes for the primary Save button. Defaults to the generic blue used
   *  across most v2 forms; pass brand classes to match a section's theme (e.g. the
   *  Foundation pages use the gold #F7A81B / navy #17458f dashboard accent). */
  saveTone?: string;
}

// Default primary-button tone — generic v2 blue. Overridable per-page via `saveTone`.
const SAVE_TONE_DEFAULT = "bg-button-primary text-text-white hover:bg-accent-800";

export function useV2ReturnTo(defaultBack: string) {
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = useMemo(() => params.get("returnTo") || "", [params]);

  const navigateAfterSave = useCallback(() => {
    // Show the global navigation overlay for this programmatic push (no anchor click to detect).
    if (typeof window !== "undefined") window.dispatchEvent(new Event("nav-loader:show"));
    // The back arrow / Cancel link visible on every add/edit page points at this
    // same URL, so Next.js has usually already prefetched it into the Router
    // Cache before the user finishes the form. Without refresh(), push() reuses
    // that stale pre-save render and the listing below doesn't show what was
    // just saved until a hard reload.
    router.refresh();
    if (returnTo) router.push(returnTo);
    else router.push(defaultBack);
  }, [router, returnTo, defaultBack]);

  const navigateAfterCancel = useCallback(() => {
    if (typeof window !== "undefined") window.dispatchEvent(new Event("nav-loader:show"));
    if (returnTo) router.push(returnTo);
    else router.push(defaultBack);
  }, [router, returnTo, defaultBack]);

  return { returnTo, navigateAfterSave, navigateAfterCancel };
}

export default function V2FormShell({
  title,
  subtitle,
  defaultBack,
  children,
  banner,
  saving = false,
  saveLabel = "Save",
  onSave,
  secondaryAction,
  footerStart,
  hideCancel = false,
  hideFooter = false,
  saveTone = SAVE_TONE_DEFAULT,
}: V2FormShellProps) {
  const params = useSearchParams();
  const returnTo = params.get("returnTo") || "";
  const cancelHref = returnTo || defaultBack;

  return (
    <div className="flex w-full flex-col gap-5">
      {/* Page header: back, title, one line (AG design, 3 Dec). */}
      <div className="flex items-start gap-3">
        <ButtonLink href={cancelHref} variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back" className="mt-1 shrink-0" />
        <div className="min-w-0">
          <h1 className="m-0 wrap-break-word text-title-1-medium text-text-primary">{title}</h1>
          {subtitle && <p className="m-0 mt-1 text-body-regular text-text-secondary">{subtitle}</p>}
        </div>
      </div>

      {banner && (
        <div className="rounded-2lg border border-separator-border bg-background-secondary-default px-4 py-3 text-body-regular text-text-secondary">
          {banner}
        </div>
      )}

      {/* No frame here: every form section is its own AgCard (a frame around them drew two borders). */}
      <section className="flex min-w-0 flex-col gap-5 pb-8 text-text-primary">
        {children}
      </section>

      {!hideFooter && (
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-separator-border bg-background-primary-default px-4 py-3 md:-mx-8 md:px-8">
        {footerStart && (
          <div className="flex flex-wrap items-center gap-2">{footerStart}</div>
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {!hideCancel && (
            <ButtonLink href={cancelHref} variant="secondary" leadingIcon={RiCloseLine}>Cancel</ButtonLink>
          )}
          {secondaryAction && (
            <Button
              type="button"
              variant="secondary"
              leadingIcon={RiSendPlaneLine}
              onClick={secondaryAction.onClick}
              disabled={secondaryAction.disabled || saving}
              title={secondaryAction.disabled ? "Install the Add-to-Org extension to use this" : undefined}
            >
              {secondaryAction.label}
            </Button>
          )}
          <LoadingButton
            type="button"
            onAction={onSave}
            forcePending={saving}
            loadingLabel="Saving…"
            spinnerSize={17}
            className={cx(buttonStyles.base, buttonStyles.size.medium, "gap-1.5 px-3 disabled:opacity-50", saveTone)}
          >
            {!saving && <RiSave3Line className="size-5 shrink-0" aria-hidden />}
            {saveLabel}
          </LoadingButton>
        </div>
      </div>
      )}
    </div>
  );
}
