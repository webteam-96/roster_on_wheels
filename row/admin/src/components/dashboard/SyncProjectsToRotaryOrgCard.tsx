"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "@/components/icons";
import { useExtensionStatus } from "@/hooks/useExtensionStatus";
import { isFlowBotEnabled, ADD_TO_ORG_WEBSTORE_URL } from "@/lib/addToOrg";
import { getClubRotaryOrgCredentials } from "@/services/api";
import AddToOrgInstallDialog from "@/components/AddToOrgInstallDialog";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button, ButtonLink } from "@/components/base/buttons/button";

/** Tri-state of the club's saved rotary.org login (club_rotary_org_credentials). */
type CredState = "loading" | "yes" | "no" | "unknown";

/**
 * One status line: coloured dot + label, matching the overview hero strip's
 * chips (Rotary.org Sync / Club Website) so the card speaks the same language.
 * "todo" pulses like the hero's amber chips — it's the state that wants action.
 */
function StatusChip({ tone, label }: { tone: "ok" | "todo" | "pending"; label: string }) {
  // BoardUI status dot, no pulse (owner: nothing moves on its own).
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {tone === "pending"
        ? <span aria-hidden className="size-2 shrink-0 rounded-full bg-border-button-default" />
        : <StatusDot color={tone === "ok" ? "green" : "yellow"} aria-hidden />}
      <span className="whitespace-nowrap text-body-2-medium text-text-primary">{label}</span>
    </span>
  );
}

/**
 * Dashboard entry point for the RI Flow-Bot setup dialog (extension install +
 * per-club rotary.org credentials), now showing the two things a club admin
 * actually needs to know before the sync can work:
 *
 *   1. Is the browser extension installed?  → useExtensionStatus() (postMessage
 *      PING/PONG + the `data-add-to-org-ext` marker the content script sets).
 *   2. Has the club's rotary.org username/password been saved?  → the same
 *      GET /api/clubs/{id}/rotary-org-credentials the setup dialog already reads.
 *      Only `hasCredentials` is kept — the response's plaintext username/password
 *      are deliberately dropped on the floor here; the dialog owns those.
 *
 * Both states start as "checking" (grey, no claim) so the card never flashes a
 * false "not installed" before the ~700 ms handshake resolves. Clicking anywhere
 * on the card opens AddToOrgInstallDialog, which is where both problems get fixed;
 * the credential state is re-read when that dialog closes so a just-saved login
 * flips the chip without a reload (the extension chip already re-checks on focus).
 */
// compact: a "Sync projects" button in the page header (owner 10 Dec) that opens the same setup dialog.
export default function SyncProjectsToRotaryOrgCard({ clubId, compact = false }: { clubId: number; compact?: boolean }) {
  const installed = useExtensionStatus();
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<CredState>("loading");
  const enabled = isFlowBotEnabled(clubId);

  const loadCreds = useCallback(() => {
    if (!enabled || !clubId) return;
    getClubRotaryOrgCredentials(clubId)
      .then((r) => setCreds(r.hasCredentials ? "yes" : "no"))
      .catch(() => setCreds("unknown"));
  }, [clubId, enabled]);

  useEffect(() => { loadCreds(); }, [loadCreds]);

  if (!enabled) return null;

  const extTone = installed === null ? "pending" : installed ? "ok" : "todo";
  const extLabel =
    installed === null ? "Checking extension…" : installed ? "Extension installed" : "Extension not installed";

  const credTone = creds === "yes" ? "ok" : creds === "no" ? "todo" : "pending";
  const credLabel =
    creds === "yes"
      ? "Rotary.org account connected"
      : creds === "no"
        ? "Add your Rotary.org login"
        : creds === "unknown"
          ? "Rotary.org login: unknown"
          : "Checking Rotary.org login…";

  const dialog = (
    <AddToOrgInstallDialog
      clubId={clubId}
      open={open}
      onClose={() => { setOpen(false); loadCreds(); }}
      installed={installed}
    />
  );

  // compact (owner 10 Dec): just a "Sync projects" button for the page's blue header; the popup shows the statuses.
  if (compact)
    return (
      <>
        <Button size="small" variant="secondary" onClick={() => setOpen(true)}>Sync projects</Button>
        {dialog}
      </>
    );

  // Full card on the club Overview, AG design (3 Dec): hairline card, no shadow or hover lift, BoardUI status dots.
  return (
    <>
      <section className="rounded-2lg border border-border-button-default bg-background-primary-default">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-headline-semibold text-text-primary">Sync Projects to Rotary.org</h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <StatusChip tone={extTone} label={extLabel} />
            <StatusChip tone={credTone} label={credLabel} />
          </div>
          <div className="flex flex-wrap gap-2">
            {installed === false && (
              <ButtonLink href={ADD_TO_ORG_WEBSTORE_URL} target="_blank" rel="noopener noreferrer" trailingIcon={ExternalLink}>
                Install extension
              </ButtonLink>
            )}
            {installed === true && creds === "no" && (
              <Button onClick={() => setOpen(true)}>Add Rotary.org login</Button>
            )}
            <Button variant="secondary" onClick={() => setOpen(true)}>Manage setup</Button>
          </div>
        </div>
      </section>

      {dialog}
    </>
  );
}
