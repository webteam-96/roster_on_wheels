// Phase 6 money (plan 2026-12-01, E8: Stripe only): payments, review, refunds, receipts, invoices, cash desk, kiosk.
// Shapes from Kaizen web/src/modules/{payments,kiosk}/types.ts. Gateway-neutral: no gateway names, accounts, route
// accounts, payouts or settlements are read or shown. Events keeps every amount as integer paise.
import { formatMoney } from "@/lib/currency";
import { eventsDownload, eventsFetch } from "./http";
import { enc, ev, qs, type Paged } from "./shared";

/** The one switch for every money screen. Off: tabs hidden, pages show "coming soon", no money call is made. The
 * bridge also refuses these routes unless the server has Events:PaymentsEnabled=true. */
export const PAYMENTS_ENABLED = process.env.NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED === "true";

/** The platform/** money actions (refund create, review resolve, fee rules): ROW SuperAdmins only, with payments on. */
export const platformMoneyAllowed = (isSuperAdmin: boolean, paymentsEnabled: boolean = PAYMENTS_ENABLED): boolean =>
  paymentsEnabled && isSuperAdmin;

// shortcut: Events stores amounts in INR paise with no currency field on most rows; pass the row's currency when it
// has one, and revisit when the Stripe integration (A8) brings a currency per event.
export const money = (paise: number | null | undefined, currency = "INR") => formatMoney((Number(paise) || 0) / 100, currency);

/** "12.50" typed by a person to integer paise; NaN for anything that is not a positive amount. */
export function toPaise(text: string): number {
  const t = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}

/** One key per write attempt (refund, cash, manual payment): a retry of the same attempt reuses it. */
export const newKey = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

export const PAGE_SIZE = 20;

// ---- Payments -------------------------------------------------------------------------------------------------------

export const PAYMENT_STATUSES = ["created", "pending", "paid", "failed", "abandoned", "voided"] as const;
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  created: "Started", pending: "Pending", paid: "Paid", failed: "Failed", abandoned: "Abandoned", voided: "Voided",
};
export const REVIEW_REASON_LABEL: Record<string, string> = {
  registration_cancelled: "Registration was cancelled",
  registration_expired: "Registration had expired",
  already_paid: "Already paid",
  amount_mismatch: "Amount does not match",
  attempt_closed: "Attempt was closed",
};

export interface PaymentRow {
  id: string;
  registrationId?: string;
  reference?: string;
  registrantName?: string;
  amountPaise: number;
  status: string;
  method?: string;
  feePaise?: number;
  taxPaise?: number;
  reviewReason?: string;
  confirmedVia?: string;
  createdAt: string;
  paidAt?: string;
  refundedPaise?: number;
  refundState?: string;
  reviewResolvedAt?: string;
  reviewNote?: string;
  manualReference?: string;
  voidedAt?: string;
  invoiceNumber?: string;
  purpose?: string;
}

export const listPayments = (eventId: string, f: { status?: string; reviewOnly?: boolean; page: number }, signal?: AbortSignal) =>
  eventsFetch<Paged<PaymentRow>>(`${ev(eventId)}/payments${qs({ status: f.status, reviewOnly: f.reviewOnly || undefined, page: f.page, pageSize: PAGE_SIZE })}`, { signal });

/** Money left to refund on a paid payment (0 when none). */
export const refundable = (p: PaymentRow) => (p.status === "paid" ? Math.max(0, p.amountPaise - (p.refundedPaise ?? 0)) : 0);

/** Keep: the payment stays as it is. Apply: it is applied to the registration (only for an expired or closed attempt). */
export const APPLY_REASONS = ["registration_expired", "attempt_closed"];
export const resolveReview = (paymentId: string, body: { action: "keep" | "apply"; note: string }) =>
  eventsFetch<PaymentRow>(`platform/payments/${enc(paymentId)}/review/resolve`, { method: "POST", body });

// ---- Refunds ---------------------------------------------------------------------------------------------------------

export interface Refund {
  id: string;
  paymentId?: string;
  registrationId?: string;
  amountPaise: number;
  kind: string;
  status: string;
  reason: string;
  note?: string;
  cancelRegistration: boolean;
  failureMessage?: string;
  createdAt: string;
  processedAt?: string;
  needsReview?: boolean;
}
export const REFUND_STATUS_LABEL: Record<string, string> = {
  requested: "Requested", pending: "Pending", processed: "Refunded", failed: "Failed", awaiting_approval: "Awaiting approval",
};
export interface RefundBody {
  amountPaise: number;
  idempotencyKey: string;
  reason: string;
  kind: "gateway" | "manual";
  cancelRegistration?: boolean;
  note?: string;
}

export const listRefunds = (eventId: string, page: number, signal?: AbortSignal) =>
  eventsFetch<Paged<Refund>>(`${ev(eventId)}/refunds${qs({ page, pageSize: PAGE_SIZE })}`, { signal });
export const createRefund = (paymentId: string, body: RefundBody) =>
  eventsFetch<Refund>(`platform/payments/${enc(paymentId)}/refunds`, { method: "POST", body });

// ---- Receipts and invoices -------------------------------------------------------------------------------------------

/** Sends the registration's receipt to the registrant again. */
export const resendReceipt = (eventId: string, registrationId: string) =>
  eventsFetch<unknown>(`${ev(eventId)}/registrations/${enc(registrationId)}/receipt`, { method: "POST" });
export const downloadInvoice = (eventId: string, p: PaymentRow) =>
  eventsDownload(`${ev(eventId)}/registrations/${enc(p.registrationId ?? "")}/payments/${enc(p.id)}/invoice.pdf`, `${p.invoiceNumber || p.reference || "invoice"}.pdf`);

// ---- Cash desk -------------------------------------------------------------------------------------------------------

export interface CashPendingRow {
  registrationId: string;
  /** Null until confirmed (Events D-61): a venue hold has none yet. */
  reference: string | null;
  name?: string;
  email?: string;
  phone?: string;
  amountPaise: number;
  holdUntil: string;
  codeSentAt?: string;
  createdAt: string;
}
export interface CashReceipt {
  paymentId: string;
  registrationId: string;
  reference: string;
  receiptNumber: string;
  amountPaise: number;
  collectedAt: string;
  collectedBy: { id: string; name: string };
  checkedIn: boolean;
  replayed: boolean;
}

export const listCashPending = (eventId: string, q: string, page: number, signal?: AbortSignal) =>
  eventsFetch<Paged<CashPendingRow>>(`${ev(eventId)}/cash/pending${qs({ q: q.trim(), page, pageSize: PAGE_SIZE })}`, { signal });
/** The exact amount due, in paise; the key makes a retry return the same receipt. */
export const takeCash = (eventId: string, registrationId: string, body: { amountPaise: number; idempotencyKey: string; checkIn?: boolean }) =>
  eventsFetch<CashReceipt>(`${ev(eventId)}/registrations/${enc(registrationId)}/cash`, { method: "POST", body });
export const markNoShow = (eventId: string, registrationId: string, reason?: string) =>
  eventsFetch<unknown>(`${ev(eventId)}/registrations/${enc(registrationId)}/no-show`, { method: "POST", body: { reason: reason?.trim() || undefined } });
/** A fresh venue code by email (ROW has no WhatsApp). */
export const resendVenueCode = (eventId: string, registrationId: string) =>
  eventsFetch<{ sent: boolean }>(`${ev(eventId)}/registrations/${enc(registrationId)}/venue-code/resend`, { method: "POST", body: {} });

// ---- Kiosk -----------------------------------------------------------------------------------------------------------

export interface KioskStats {
  holding: number;
  confirmed: number;
  checkedIn: number;
  notCheckedIn: number;
  pendingVenue: number;
  pendingOnline: number;
  walkInsToday: number;
  revenuePaise?: number;
  cashCollectedPaise?: number;
  cashPendingPaise?: number;
  myCashTodayPaise: number;
}
export interface KioskInfo {
  eventId: string;
  name: string;
  status: string;
  cashOpen: boolean;
  canWalkIn: boolean;
  walkInBlockedReason?: string;
  stats: KioskStats;
}
export interface KioskPerson {
  registrationId?: string;
  memberId?: string;
  reference?: string;
  name: string;
  email?: string;
  phone?: string;
  status: string;
  payAt?: "online" | "venue";
  amountDuePaise: number;
  checkedInAt?: string;
  isMemberOnly: boolean;
}
export interface KioskVolunteer {
  membershipId: string;
  userId: string;
  name: string;
  phone?: string;
  addedAt: string;
  addedBy?: { id: string; name: string };
}

const kiosk = (eventId: string) => `${ev(eventId)}/kiosk`;
export const getKiosk = (eventId: string, signal?: AbortSignal) => eventsFetch<KioskInfo>(kiosk(eventId), { signal });
export const searchKiosk = (eventId: string, q: string, signal?: AbortSignal) =>
  eventsFetch<KioskPerson[]>(`${kiosk(eventId)}/search${qs({ q: q.trim() })}`, { signal });
export const kioskCheckIn = (eventId: string, registrationId: string) =>
  eventsFetch<{ checkedInAt: string; already: boolean }>(`${kiosk(eventId)}/registrations/${enc(registrationId)}/check-in`, { method: "POST", body: {} });
export const listVolunteers = (eventId: string, signal?: AbortSignal) => eventsFetch<KioskVolunteer[]>(`${kiosk(eventId)}/volunteers`, { signal });
export const addVolunteer = (eventId: string, body: { phone: string; fullName: string }) =>
  eventsFetch<KioskVolunteer>(`${kiosk(eventId)}/volunteers`, { method: "POST", body });
export const removeVolunteer = (eventId: string, membershipId: string) =>
  eventsFetch<{ removed: boolean }>(`${kiosk(eventId)}/volunteers/${enc(membershipId)}`, { method: "DELETE" });
