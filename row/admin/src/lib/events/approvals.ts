// Events 46fcdf23 / af54549d (14 Dec): a draft event goes live only by a super admin, directly or by approving the event
// manager's go-live request. Events decides every rule; ROW only reads and sends. The Approvals page shows the kinds ROW
// uses: go-live requests, and refunds while Events payments are on (ROW has no transfers or payout accounts).
import { EventsApiError, eventsErrorMessage, eventsFetch } from "./http";
import { setupLabel } from "./setup";
import { enc, ev } from "./shared";

export type ApprovalKind = "go_live" | "refund";
export const APPROVAL_LABEL: Record<ApprovalKind, string> = { go_live: "Go-live", refund: "Refund" };

interface AnyApproval {
  kind: string;
  id: string;
  eventId: string | null;
  eventName: string | null;
  organizationName: string | null;
  amountPaise: number | null;
  requestedByName: string | null;
  requestedAt: string;
  summary: string;
  note: string | null;
}
export type ApprovalItem = AnyApproval & { kind: ApprovalKind };

export interface GoLiveRequest {
  id: string;
  status: "pending" | "approved" | "rejected";
  requestedByName: string | null;
  requestedAt: string;
  decidedByName: string | null;
  decisionReason: string | null;
}

export const isRowApproval = (i: { kind: string }): boolean => i.kind in APPROVAL_LABEL;

/** Waiting requests, oldest first. */
export const listApprovals = async () =>
  (await eventsFetch<{ items: AnyApproval[] }>("approvals")).items.filter(isRowApproval) as ApprovalItem[];

/** Without a reason: approve. With one: reject. */
export const decideApproval = (kind: ApprovalKind, id: string, reason?: string) =>
  eventsFetch(`approvals/${kind}/${enc(id)}/${reason === undefined ? "approve" : "reject"}`,
    { method: "POST", body: reason === undefined ? undefined : { reason } });

export const getGoLive = async (eventId: string) =>
  (await eventsFetch<{ latest: GoLiveRequest | null }>(`${ev(eventId)}/go-live-request`)).latest;
export const requestGoLive = (eventId: string) =>
  eventsFetch<GoLiveRequest>(`${ev(eventId)}/go-live-request`, { method: "POST", body: {} });

/** A refusal in plain words. */
export function approvalError(e: unknown): string {
  if (e instanceof EventsApiError) {
    if (e.code === "SETUP_NOT_READY" && e.fields?.items?.length) return `These setup items are still open: ${e.fields.items.map(setupLabel).join(", ")}.`;
    if (e.code === "APPROVAL_DECIDED") return "Someone already decided this request. The list is up to date again.";
    if (e.fields?.reason?.[0]) return e.fields.reason[0];
  }
  return eventsErrorMessage(e);
}
