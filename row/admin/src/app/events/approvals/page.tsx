"use client";

// Super Admin: event go-live requests (and refunds, while Events payments are on) waiting for a decision.

import { useState } from "react";
import Link from "next/link";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import DataState, { EventsEmptyCard } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { toast } from "@/hooks/use-toast";
import { confirmDialog } from "@/lib/confirm";
import { APPROVAL_LABEL, approvalError, decideApproval, listApprovals, type ApprovalItem } from "@/lib/events/approvals";
import { orgName } from "@/lib/events/orgs";
import { money } from "@/lib/events/money";
import { cx } from "@/utils/cx";

export default function EventApprovalsPage() {
  const { isSuperAdmin } = useAuth();
  const list = useEventsData(isSuperAdmin ? () => listApprovals() : null, [isSuperAdmin]);
  const fmt = useFormat();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState<ApprovalItem | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const items = list.data ?? [];

  async function approve(i: ApprovalItem) {
    const name = i.eventName ?? "this event";
    const message = i.kind === "go_live"
      ? `Publish "${name}"? Its page and registration open to the public.`
      : `Send back ${money(i.amountPaise)} for "${name}"? This cannot be undone.`;
    if (!(await confirmDialog({ title: `Approve ${APPROVAL_LABEL[i.kind].toLowerCase()}`, message, confirmLabel: "Approve" }))) return;
    setBusy(true);
    try {
      await decideApproval(i.kind, i.id);
      toast({ title: `${APPROVAL_LABEL[i.kind]} approved` });
    } catch (e) {
      toast({ variant: "destructive", title: "Not approved", description: approvalError(e) });
    } finally {
      setBusy(false);
      list.reload();
    }
  }

  async function reject() {
    if (!rejecting) return;
    setBusy(true);
    setError(null);
    try {
      await decideApproval(rejecting.kind, rejecting.id, reason.trim());
      toast({ title: `${APPROVAL_LABEL[rejecting.kind]} rejected` });
      setRejecting(null);
    } catch (e) {
      setError(approvalError(e));
    } finally {
      setBusy(false);
      list.reload();
    }
  }

  if (!isSuperAdmin) return <AgPage><EventsEmptyCard>Only a super admin decides event requests.</EventsEmptyCard></AgPage>;
  return (
    <AgPage>
      <AgHero title="Event approvals">
        <HeroTile label="Waiting" value={list.data ? fmt.number(items.length) : "-"} />
      </AgHero>
      <DataState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={items.length === 0} emptyText="Nothing is waiting for a decision.">
        <AgCard>
          <AgSectionHead title="Waiting for a decision" />
          <AgTable label="Waiting for a decision">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Event</th>
                <th scope="col" className={agTh}>Request</th>
                <th scope="col" className={agTh}>Asked by</th>
                <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={`${i.kind}-${i.id}`}>
                  <td className={agTd}>
                    {i.eventId ? <Link href={`/events/${i.eventId}`} className="text-body-semibold hover:underline">{i.eventName ?? "Event"}</Link> : i.eventName}
                    <div className="text-caption-1-medium text-text-secondary">{orgName(i.organizationName)}</div>
                  </td>
                  <td className={agTd}>
                    {APPROVAL_LABEL[i.kind]}{i.amountPaise != null && `: ${money(i.amountPaise)}`}
                    <div className="break-words text-caption-1-medium text-text-secondary">{i.kind === "refund" ? i.summary : i.note}</div>
                  </td>
                  <td className={agTd}>
                    {i.requestedByName ?? "Someone"}
                    <div className="text-caption-1-medium text-text-secondary">{fmt.dateTime(i.requestedAt)}</div>
                  </td>
                  <td className={agTd}>
                    <div className="flex justify-end gap-2">
                      <Button size="small" variant="secondary" disabled={busy} onClick={() => { setReason(""); setError(null); setRejecting(i); }}>Reject</Button>
                      <Button size="small" disabled={busy} onClick={() => approve(i)}>Approve</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      </DataState>
      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{`Reject ${rejecting ? APPROVAL_LABEL[rejecting.kind].toLowerCase() : ""}`}</DialogTitle>
            <DialogDescription>{`${rejecting?.eventName ?? "The event"}: the person who asked sees your reason.`}</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Reason" placeholder="Reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          {error && <p role="alert" className="m-0 text-body-medium text-text-error-primary">{error}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy || !reason.trim()} onClick={reject}>Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AgPage>
  );
}
