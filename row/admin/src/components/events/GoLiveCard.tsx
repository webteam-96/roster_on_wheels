"use client";

// A draft event goes live only by a super admin (Events 46fcdf23, 14 Dec). The event manager asks here once every
// required setup item is done; a super admin publishes directly or decides the request on the Approvals page.

import { useState } from "react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { approvalError, getGoLive, requestGoLive } from "@/lib/events/approvals";
import { eventsErrorMessage } from "@/lib/events/http";
import { getEventSetup, setupLabel } from "@/lib/events/setup";

export function GoLiveCard({ eventId, name, isSuperAdmin }: { eventId: string; name: string; isSuperAdmin: boolean }) {
  const request = useEventsData(() => getGoLive(eventId), [eventId]);
  const setup = useEventsData(isSuperAdmin ? null : () => getEventSetup(eventId), [eventId, isSuperAdmin]);
  const fmt = useFormat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = request.data;

  async function ask() {
    if (!(await confirmDialog({ title: "Request go-live", message: `Ask a super admin to publish "${name}"? It stays a draft until they approve.`, confirmLabel: "Send request" }))) return;
    setBusy(true);
    setError(null);
    try {
      await requestGoLive(eventId);
    } catch (e) {
      setError(approvalError(e));
    } finally {
      setBusy(false);
      request.reload();
      setup.reload();
    }
  }

  if (latest?.status === "pending")
    return (
      <AgCard ariaLabel="Go live">
        <AgSectionHead
          title="Waiting for a super admin"
          action={isSuperAdmin ? <ButtonLink size="small" variant="secondary" href="/events/approvals">Open approvals</ButtonLink> : undefined}
        />
        <p className="m-0 text-body-regular text-text-secondary">
          {`${latest.requestedByName ?? "An event manager"} asked to publish this event on ${fmt.dateTime(latest.requestedAt)}. It stays a draft until a super admin approves.`}
        </p>
      </AgCard>
    );
  if (isSuperAdmin) return null;

  const open = setup.data?.items.filter((i) => i.required && i.status !== "done") ?? [];
  const loadError = request.error ?? setup.error;
  const problem = error ?? (loadError ? eventsErrorMessage(loadError) : null);
  return (
    <AgCard ariaLabel="Go live">
      <AgSectionHead
        title="Go live"
        action={<Button size="small" disabled={busy || request.loading || !setup.data?.ready} onClick={ask}>Request go-live</Button>}
      />
      {latest?.status === "rejected" && (
        <p role="status" className="m-0 text-body-medium text-text-error-primary">
          {`${latest.decidedByName ?? "A super admin"} rejected the last request: ${latest.decisionReason ?? ""}`}
        </p>
      )}
      {open.length > 0 && <p className="m-0 mt-2 text-body-regular text-text-secondary">{`Still to do: ${open.map((i) => setupLabel(i.key)).join(", ")}.`}</p>}
      {problem && <p role="alert" className="m-0 mt-2 text-body-medium text-text-error-primary">{problem}</p>}
    </AgCard>
  );
}
