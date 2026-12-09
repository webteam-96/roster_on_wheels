// Phase 6 money (plan 2026-12-01, E8): event finance statement and reports, manual transactions, wallets and the
// platform fee rules. Shapes from Kaizen web/src/modules/{finance,wallet,payments}/types.ts. Payout accounts, letters,
// transfers, settlements sync and reconciliation are not part of ROW and are never read.
import { eventsDownload, eventsFetch } from "./http";
import { enc, ev, qs, type Paged } from "./shared";
import { PAGE_SIZE } from "./money";

// ---- Finance summary and statement -----------------------------------------------------------------------------------

export interface FinanceSummary {
  eventId: string;
  collectedPaise: number;
  refundedPaise: number;
  platformFeePaise: number | null;
  platformGstPaise: number | null;
  netPayablePaise: number;
  pendingPaise: number;
  paymentCount: number;
  provisional: boolean;
}

export interface StatementLine {
  date: string;
  at: string;
  type: "credit" | "refund" | "fee" | "payout" | string;
  reference: string;
  creditPaise: number;
  debitPaise: number;
  balancePaise: number | null;
}
export interface Statement {
  fyStartYear: number;
  label: string;
  from: string;
  to: string;
  openingPaise: number;
  creditsPaise: number;
  refundsPaise: number;
  feesPaise: number | null;
  payoutsPaise: number;
  netPaise: number;
  closingPaise: number;
  lines: StatementLine[];
  provisional: boolean;
}
export const LINE_LABEL: Record<string, string> = { credit: "Payment", refund: "Refund", fee: "Fee", payout: "Paid out" };

const fin = (eventId: string) => `${ev(eventId)}/finance`;
export const getFinanceSummary = (eventId: string, signal?: AbortSignal) => eventsFetch<FinanceSummary>(`${fin(eventId)}/summary`, { signal });
export const getStatement = (eventId: string, fyStartYear: number | undefined, signal?: AbortSignal) =>
  eventsFetch<Statement>(`${fin(eventId)}/statement${qs({ fyStartYear })}`, { signal });
export const exportStatement = (eventId: string, fyStartYear: number | undefined) =>
  eventsDownload(`${fin(eventId)}/statement/export${qs({ fyStartYear })}`, "statement.xlsx");
/** Completed transactions as XLSX; from / to are yyyy-MM-dd, inclusive, both optional. */
export const exportTransactions = (eventId: string, from?: string, to?: string) =>
  eventsDownload(`${fin(eventId)}/reports/transactions${qs({ from, to })}`, "transactions.xlsx");

// ---- Manual transactions -----------------------------------------------------------------------------------------------

export const RECEIVED_VIA: Record<string, string> = {
  bank_transfer: "Bank transfer", upi: "UPI", cheque: "Cheque", demand_draft: "Demand draft", other: "Other",
};
export interface ManualTransaction {
  paymentId: string;
  registrationId?: string;
  registrationReference?: string;
  amountPaise: number;
  receivedVia?: string;
  reference?: string;
  receivedAt?: string;
  note?: string;
  status: string;
  enteredBy?: { id: string; name: string };
  voidedAt?: string;
  voidReason?: string;
}
export interface ManualExpected {
  registrationId: string;
  reference: string;
  registrantName?: string;
  status: string;
  expectedPaise: number;
  payable: boolean;
  reason?: string;
}
export interface ManualOption { id: string; reference: string | null; status: string; name?: string; total: number }
export interface AddManualBody {
  registrationId: string;
  amountPaise: number;
  receivedVia: string;
  reference: string;
  receivedAt: string;
  note?: string;
  idempotencyKey: string;
}

const tx = (eventId: string) => `${fin(eventId)}/transactions`;
export const listManual = (eventId: string, page: number, signal?: AbortSignal) =>
  eventsFetch<Paged<ManualTransaction>>(`${tx(eventId)}${qs({ kind: "manual", page, pageSize: PAGE_SIZE })}`, { signal });
export const searchManualRegistrations = (eventId: string, search: string, signal?: AbortSignal) =>
  eventsFetch<Paged<ManualOption>>(`${tx(eventId)}/manual/registrations${qs({ search: search.trim() })}`, { signal });
export const getManualExpected = (eventId: string, registrationId: string, signal?: AbortSignal) =>
  eventsFetch<ManualExpected>(`${tx(eventId)}/manual/expected${qs({ registrationId })}`, { signal });
export const addManual = (eventId: string, body: AddManualBody) => eventsFetch<ManualTransaction>(`${tx(eventId)}/manual`, { method: "POST", body });
/** Emails a one-time void code to the signed-in accountant. */
export const sendVoidCode = (eventId: string, paymentId: string) =>
  eventsFetch<{ sentTo: string; expiresAt: string }>(`${tx(eventId)}/${enc(paymentId)}/void-code`, { method: "POST" });
export const voidManual = (eventId: string, paymentId: string, code: string, reason: string) =>
  eventsFetch<ManualTransaction>(`${tx(eventId)}/${enc(paymentId)}/void`, { method: "POST", body: { code, reason } });

/** Events' rules for a manual reference and a void reason (the server checks again). */
export function manualReferenceError(reference: string): string | null {
  const r = reference.trim();
  if (r.length < 4 || r.length > 100) return "Use 4 to 100 characters.";
  return /^[A-Za-z0-9/-]+$/.test(r) ? null : "Use letters, digits, - and / only.";
}
export const voidReasonError = (reason: string) => (reason.trim().length < 5 || reason.trim().length > 500 ? "Use 5 to 500 characters." : null);

// ---- Wallets ---------------------------------------------------------------------------------------------------------

export const TX_TYPE_LABEL: Record<string, string> = { top_up: "Top-up", purchase: "Purchase", adjustment: "Adjustment" };
export interface WalletTransaction {
  id: string;
  number: number;
  type: string;
  direction: "credit" | "debit";
  amountPaise: number;
  balanceAfterPaise: number;
  boothName?: string | null;
  itemsDescription?: string | null;
  at: string;
  reason?: string | null;
  actorName?: string | null;
}
export interface VendorSales { boothId: string; boothName: string; totalPaise: number; count: number; firstAt?: string | null; lastAt?: string | null }
export interface WalletSummary {
  wallets: number;
  balancePaise: number;
  toppedUpPaise: number;
  spentPaise: number;
  todayTopUpPaise: number;
  todaySpentPaise: number;
  topVendors: VendorSales[];
  scopeType: "group" | "event";
  scopeName?: string | null;
}
export interface GroupWalletSummary {
  groupId: string;
  groupName: string;
  groupWalletEnabled: boolean;
  wallets: number;
  balancePaise: number;
  toppedUpPaise: number;
  spentPaise: number;
  events: { eventId: string; eventName: string; toppedUpPaise: number; spentPaise: number; adjustedNetPaise: number; transactions: number }[];
}

const wallet = (eventId: string) => `${ev(eventId)}/wallet`;
export const getWalletSummary = (eventId: string, signal?: AbortSignal) => eventsFetch<WalletSummary>(`${wallet(eventId)}/summary`, { signal });
export const listTopUps = (eventId: string, page: number, signal?: AbortSignal) =>
  eventsFetch<Paged<WalletTransaction>>(`${wallet(eventId)}/transactions${qs({ type: "top_up", page, pageSize: PAGE_SIZE })}`, { signal });
/** Sales per booth vendor for this event. */
export const listVendorSales = (eventId: string, signal?: AbortSignal) => eventsFetch<VendorSales[]>(`${wallet(eventId)}/settlements`, { signal });
export const exportWallet = (eventId: string) => eventsDownload(`${wallet(eventId)}/export`, "wallet-transactions.xlsx");
export const getGroupWallet = (orgId: string, groupId: string, signal?: AbortSignal) =>
  eventsFetch<GroupWalletSummary>(`orgs/${enc(orgId)}/event-groups/${enc(groupId)}/wallet/summary`, { signal });

// ---- Fee rules (read only) -------------------------------------------------------------------------------------------

export interface FeeRule {
  id: string;
  eventKind?: string;
  minVolumePaise?: number;
  maxVolumePaise?: number;
  rateBasisPoints: number;
  gstBasisPoints: number;
  priority: number;
  isActive: boolean;
  catchAll: boolean;
  note?: string;
}
export const listFeeRules = (signal?: AbortSignal) => eventsFetch<FeeRule[]>("platform/fee-rules", { signal });
/** 250 basis points as "2.5%". */
export const percent = (bp: number) => `${(bp / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
