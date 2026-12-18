"use client";

/**
 * Club Dues v2 — Members listing (Club Admin).
 *
 * Same data semantics as v1: identical API calls, identical fee-type
 * resolution, identical offline-payment dialog, identical reject /
 * approve / receipt / reminder flows, identical bulk-email
 * handlers.
 *
 * Only the presentation differs (ClubAdminShell chrome, KPI tiles, dense
 * slate table). All shadcn/ui dialogs are preserved verbatim from v1
 * because they carry intricate state.
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import DateField from "@/components/DateField";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  Mail, FileText, Search, X, Globe, Banknote,
} from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import { getMembershipDuesMembers, getMembershipDuesDetail, recordMembershipDuesOffline, approveMembershipDuesPayment, getMembershipDuesOfflineDetails, updateMembershipDuesOffline, deleteMembershipDuesPayment, sendMembershipDuesReceipt, sendMembershipDuesReminder, bulkMembershipDuesReminderEmail } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { getCurrencySymbol } from "@/lib/currency";
import { clubYearRights, canEditYear, yearIdForLabel, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtInt } from "@/components/dashboard/formatters";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";


function statusChip(status: string): React.ReactElement {
  switch (status) {
    case "Paid":
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap bg-status-lime-background text-status-lime-text border border-transparent">
          Paid
        </span>
      );
    case "Pending":
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap bg-status-orange-background text-status-orange-text border border-transparent">
          Pending
        </span>
      );
    case "Unpaid":
      return (
        <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap bg-status-rose-background text-status-rose-text border border-transparent">
          Unpaid
        </span>
      );
    case "N/A":
      return <span className="text-xs text-text-tertiary">N/A</span>;
    default:
      return (
        <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap bg-background-secondary-default text-text-secondary border border-separator-border">
          {status}
        </span>
      );
  }
}

function isPendingMember(m: { hasPendingApproval?: boolean; HasPendingApproval?: boolean }): boolean {
  return !!(m.hasPendingApproval || m.HasPendingApproval);
}

// Read-only preview of the member's submitted offline payment, shown inside
// the Approve / Reject dialogs.
function PendingDetailsPanel({ details, currency }: { details: any; currency?: string }) {
  if (!details) return null;
  const Row = ({ label, value }: { label: string; value: any }) => {
    if (value === null || value === undefined || value === "") return null;
    return (
      <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
        <div className="text-muted-foreground">{label}</div>
        <div className="font-medium wrap-break-word">{value}</div>
      </div>
    );
  };
  const dateStr = details.paymentDate
    ? new Date(details.paymentDate).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" })
    : null;
  const amountStr = details.amount != null
    ? `${getCurrencySymbol(currency)}${Number(details.amount).toLocaleString(appLocale(), { maximumFractionDigits: 2 })}`
    : null;
  const attachUrl = details.attachment
    ? (String(details.attachment).startsWith("/") ? `${API_BASE_URL}${details.attachment}` : `${API_BASE_URL}/${details.attachment}`)
    : null;
  return (
    <div className="rounded-md border border-transparent bg-status-orange-background/60 p-3 space-y-1.5">
      <p className="text-xs font-semibold text-status-orange-text uppercase tracking-wide mb-1">Member&apos;s submitted details</p>
      <Row label="Member" value={details.memberName} />
      <Row label="Fee Type" value={details.feeTypeLabel} />
      <Row label="Amount" value={amountStr} />
      <Row label="Date" value={dateStr} />
      <Row label="Payment Mode" value={details.transactionType} />
      <Row label="Transaction ID" value={details.transactionId} />
      <Row label="Given To" value={details.givenTo} />
      <Row label="Member Remark" value={details.remark} />
      {attachUrl && (
        <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
          <div className="text-muted-foreground">Attachment</div>
          <a href={attachUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline break-all font-medium">View attachment</a>
        </div>
      )}
    </div>
  );
}

export default function ClubMembershipDuesV2MembersPage() {
  useSyncClubIdFromUrl();
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const duesId = Number(params.duesId);
  const returnTo = searchParams.get("returnTo") || `/clubs/${clubId}/membership-dues/v2`;

  const [members, setMembers] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);

  // Reachable by direct URL, so it re-checks rather than trusting the caller.
  // The setup's year arrives on the detail response as a LABEL ("2026-27").
  const { years } = useRotaryYears();
  const duesRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYear(duesRights, yearIdForLabel(detail?.rotaryYear, years), isSuperAdmin);
  const editableYears = heldYearLabels(duesRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Offline dialog state (same as v1)
  const [offlineDialogOpen, setOfflineDialogOpen] = useState(false);
  const [offlineMember, setOfflineMember] = useState<any>(null);
  const [offlineFeeType, setOfflineFeeType] = useState("");
  const [offlinePaymentMode, setOfflinePaymentMode] = useState("Cash");
  const [offlineTxnId, setOfflineTxnId] = useState("");
  const [offlineGivenTo, setOfflineGivenTo] = useState("");
  const [offlineRemark, setOfflineRemark] = useState("");
  const [offlineDate, setOfflineDate] = useState("");
  const [offlineAttachment, setOfflineAttachment] = useState<File | null>(null);
  const [offlineSendEmail, setOfflineSendEmail] = useState(false);
  const [offlineSaving, setOfflineSaving] = useState(false);
  const [removingPayment, setRemovingPayment] = useState(false);
  const [offlineUpdatePaymentId, setOfflineUpdatePaymentId] = useState(0);
  const [offlineUpdateIsApproved, setOfflineUpdateIsApproved] = useState(false);
  const [offlineSendReceiptOnUpdate, setOfflineSendReceiptOnUpdate] = useState(false);
  const [offlineExistingAttachment, setOfflineExistingAttachment] = useState<string | null>(null);
  // Optional approver remark — surfaced only when admin is saving an update on
  // a Pending row (the save auto-approves the payment server-side).
  const [offlineApprovalRemark, setOfflineApprovalRemark] = useState("");
  // Read-only snapshot of an online (gateway) payment. When the admin picks a
  // fee type that was paid via Payment Gateway, we show this info instead of
  // an editable form — gateway payments can't be edited offline.
  const [offlineOnlineView, setOfflineOnlineView] = useState<{
    mode: string; txnId: string; amount: number; date: string | null;
  } | null>(null);

  // Reject dialog state (same as v1)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [approvePaymentId, setApprovePaymentId] = useState(0);
  const [approveRemark, setApproveRemark] = useState("");

  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectPaymentId, setRejectPaymentId] = useState(0);
  const [rejectReason, setRejectReason] = useState("");

  // Snapshot of the member's submitted offline details — shown inside the
  // approve/reject dialogs so admin sees what they're approving.
  const [pendingDetails, setPendingDetails] = useState<any>(null);
  const findMemberByPendingPaymentId = (pid: number) =>
    members.find((m: any) => Number(m.pendingPaymentId ?? m.PendingPaymentId) === Number(pid));
  const extractPendingDetails = (m: any) => {
    if (!m) return null;
    const ft = m.pendingFeeType ?? m.PendingFeeType;
    const feeTypeLabel = ft === 1
      ? (detail?.fees1Text || "Annual")
      : ft === 2 ? (detail?.fees2Text || "Semi 1")
      : ft === 3 ? (detail?.fees3Text || "Semi 2")
      : "–";
    return {
      memberName: m.memberName ?? m.MemberName,
      feeTypeLabel,
      amount: m.pendingAmount ?? m.PendingAmount,
      transactionType: m.pendingTransactionType ?? m.PendingTransactionType,
      transactionId: m.pendingTransactionId ?? m.PendingTransactionId,
      givenTo: m.pendingGivenTo ?? m.PendingGivenTo,
      paymentDate: m.pendingPaymentDate ?? m.PendingPaymentDate,
      remark: m.pendingRemark ?? m.PendingRemark,
      attachment: m.pendingAttachment ?? m.PendingAttachment,
    };
  };
  const openApprovePopup = (m: any) => {
    setApprovePaymentId(m.pendingPaymentId ?? m.PendingPaymentId ?? m.memberFeeId);
    setPendingDetails(extractPendingDetails(m));
    setApproveRemark("");
    setApproveDialogOpen(true);
  };
  const openRejectPopup = (m: any) => {
    setRejectPaymentId(m.pendingPaymentId ?? m.PendingPaymentId ?? m.memberFeeId);
    setPendingDetails(extractPendingDetails(m));
    setRejectReason("");
    setRejectDialogOpen(true);
  };

  // Individual email remark dialog state (same as v1)
  const [emailRemarkDialogOpen, setEmailRemarkDialogOpen] = useState(false);
  const [emailRemarkMemberFeeId, setEmailRemarkMemberFeeId] = useState(0);
  const [emailRemark, setEmailRemark] = useState("");

  // Debounce search input → committed search (400ms)
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  // ── Fetch ──
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [membersData, detailData] = await Promise.all([
        getMembershipDuesMembers(duesId, {
          search: search || undefined,
          filter: filter || undefined,
        }),
        getMembershipDuesDetail(duesId),
      ]);
      setMembers(
        Array.isArray(membersData)
          ? membersData
          : membersData.members || membersData.Members || []
      );
      setDetail(detailData);
      setCurrentPage(1);
    } catch {
      setErrorMessage("Failed to load members");
    } finally {
      setLoading(false);
    }
  }, [duesId, search, filter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Super Admin settings (user 2026-11-09): currency sign + send channels. Old API = "INR" / on.
  const cur = getCurrencySymbol(detail?.currency);
  const emailOn = detail?.notifyEmail ?? true;

  // ── Fee type helpers — same as v1 ──
  const enabledFeeTypes: { type: number; label: string }[] = [];
  if (detail?.isFees1) enabledFeeTypes.push({ type: 1, label: detail.fees1Text || "Annual" });
  if (detail?.isFees2) enabledFeeTypes.push({ type: 2, label: detail.fees2Text || "Semi 1" });
  if (detail?.isFees3) enabledFeeTypes.push({ type: 3, label: detail.fees3Text || "Semi 2" });

  // Smart fee filter — paid types stay so admin can pick & view details.
  // Annual hidden when Semi paid; Semi hidden when Annual paid (incompatible).
  const getAvailableFeeTypes = (m: any) => {
    if (!m) return enabledFeeTypes;
    const annualPaid = (m.annualPaid ?? 0) > 0;
    const semi1Paid  = (m.semi1Paid  ?? 0) > 0;
    const semi2Paid  = (m.semi2Paid  ?? 0) > 0;
    return enabledFeeTypes.filter(ft => {
      if (ft.type === 1 && (semi1Paid || semi2Paid)) return false;
      if (annualPaid && (ft.type === 2 || ft.type === 3)) return false;
      return true;
    });
  };

  // Small Online/Offline icon shown below the Paid badge on the listing.
  const getPaymentChannelIcon = (m: any, ft: number) => {
    const mode = ft === 1 ? (m.annualPaymentMode ?? m.AnnualPaymentMode)
      : ft === 2 ? (m.semi1PaymentMode ?? m.Semi1PaymentMode)
      : ft === 3 ? (m.semi2PaymentMode ?? m.Semi2PaymentMode)
      : null;
    const date = ft === 1 ? (m.annualPaymentDate ?? m.AnnualPaymentDate)
      : ft === 2 ? (m.semi1PaymentDate ?? m.Semi1PaymentDate)
      : ft === 3 ? (m.semi2PaymentDate ?? m.Semi2PaymentDate)
      : null;
    if (!mode) return null;
    const dateStr = date ? new Date(date).toLocaleDateString(appLocale()) : "";
    if (mode === "Payment Gateway") {
      return (
        <span title={`Online${dateStr ? " · " + dateStr : ""}`}
              className="mt-0.5 inline-flex items-center gap-0.5 text-[14px] text-blue-600">
          <Globe className="h-3 w-3" />Online
        </span>
      );
    }
    return (
      <span title={`Offline · ${mode}${dateStr ? " · " + dateStr : ""}`}
            className="mt-0.5 inline-flex items-center gap-0.5 text-[14px] text-text-secondary">
        <Banknote className="h-3 w-3" />Offline
      </span>
    );
  };

  // annualAmount/semi1Amount/semi2Amount are the ONE true (base) amount — what
  // the club nets regardless of payment channel (the online surcharge exists
  // specifically to cover the gateway fee on top of this), so this matches the
  // dashboard's Total Amount tile with no further deduction needed.
  const getEditFeeAmount = (m: any, ft: number) =>
    ft === 1 ? (m.annualAmount ?? 0) : ft === 2 ? (m.semi1Amount ?? 0) : (m.semi2Amount ?? 0);

  // Displayed amount is the MEMBER'S OWN fee (the per-member row in
  // membership_dues_member_fees), NOT the campaign default — each member can
  // carry a different due (category-based, new-member, custom), and the listing
  // must reflect that member-wise amount rather than one flat figure for all.
  const getDisplayFeeAmount = (m: any, ft: number) =>
    Math.round(getEditFeeAmount(m, ft));
  const getEditFeePaid = (m: any, ft: number) =>
    ft === 1 ? (m.annualPaid ?? 0) : ft === 2 ? (m.semi1Paid ?? 0) : (m.semi2Paid ?? 0);

  const isNotAllocated = (m: any): boolean =>
    enabledFeeTypes.every((ft) => getEditFeeAmount(m, ft.type) === 0);

  const getEditFeeStatus = (m: any, ft: number): string => {
    if (isNotAllocated(m)) return "N/A";
    // Annual paid → Semi1/Semi2 = N/A
    if ((ft === 2 || ft === 3) && getEditFeePaid(m, 1) > 0) return "N/A";
    // Semi1 paid → Annual = N/A
    if (ft === 1 && getEditFeePaid(m, 2) > 0) return "N/A";
    // Semi2 paid → Annual = N/A
    if (ft === 1 && getEditFeePaid(m, 3) > 0) return "N/A";
    if (getEditFeePaid(m, ft) > 0) return "Paid";
    const status = ft === 1 ? m.annualStatus : ft === 2 ? m.semi1Status : m.semi2Status;
    if (status === "PendingApproval" || status === "Pending") return "Pending";
    if (m.hasPendingApproval && m.pendingFeeType === ft) return "Pending";
    return "Unpaid";
  };

  // Whole-row tint: pending-approval = light yellow, new-member = light green.
  // Hover gets a slightly darker shade of the same colour so the status doesn't
  // get washed away by a generic blue hover when the user mouses over the row.
  const getRowBgClass = (m: any) => {
    if (m.hasPendingApproval) return "bg-status-orange-background hover:bg-amber-200";
    if (m.isNewMember) return "bg-status-lime-background hover:bg-emerald-200";
    return "hover:bg-background-secondary-default";
  };

  const getUnpaidFeeTypes = (m: any) =>
    enabledFeeTypes.filter((ft) => {
      const s = getEditFeeStatus(m, ft.type);
      return s === "Unpaid" || s === "Pending";
    });
  const hasAnyPaidFee = (m: any) =>
    enabledFeeTypes.some((ft) => getEditFeeStatus(m, ft.type) === "Paid");

  // ── Offline — same as v1 ──
  const resetOfflineDialog = () => {
    setOfflineDialogOpen(false);
    setOfflineMember(null);
    setOfflineFeeType("");
    setOfflinePaymentMode("Cash");
    setOfflineTxnId("");
    setOfflineGivenTo("");
    setOfflineRemark("");
    setOfflineDate("");
    setOfflineAttachment(null);
    setOfflineSendEmail(false);
    setOfflineUpdatePaymentId(0);
    setOfflineUpdateIsApproved(false);
    setOfflineSendReceiptOnUpdate(false);
    setOfflineExistingAttachment(null);
    setOfflineApprovalRemark("");
    setOfflineOnlineView(null);
  };

  const openOfflineEntry = (m: any | null) => {
    setOfflineMember(m);
    setOfflineFeeType("");
    setOfflinePaymentMode("Cash");
    setOfflineTxnId("");
    setOfflineGivenTo("");
    setOfflineRemark("");
    setOfflineDate("");
    setOfflineAttachment(null);
    setOfflineExistingAttachment(null);
    setOfflineSendEmail(false);
    setOfflineSendReceiptOnUpdate(false);
    setOfflineUpdatePaymentId(0);
    setOfflineUpdateIsApproved(false);
    setOfflineApprovalRemark("");
    setOfflineOnlineView(null);
    setOfflineDialogOpen(true);
  };

  const handleOfflineFeeTypeChange = async (newFeeType: string) => {
    setOfflineFeeType(newFeeType);
    // Always clear the online view on a fresh fee-type change — the next
    // branch decides whether to repopulate it.
    setOfflineOnlineView(null);
    if (!offlineMember || !newFeeType) {
      setOfflineUpdatePaymentId(0);
      setOfflineUpdateIsApproved(false);
      setOfflineExistingAttachment(null);
      return;
    }
    const m = offlineMember;
    const ft = Number(newFeeType);
    const pendingFt = Number(m.pendingFeeType ?? m.PendingFeeType ?? 0);
    const paidOfflineIdForFt = ft === 1 ? (m.annualPaidOfflineId ?? m.AnnualPaidOfflineId)
      : ft === 2 ? (m.semi1PaidOfflineId ?? m.Semi1PaidOfflineId)
      : ft === 3 ? (m.semi2PaidOfflineId ?? m.Semi2PaidOfflineId)
      : 0;
    const paymentModeForFt = ft === 1 ? (m.annualPaymentMode ?? m.AnnualPaymentMode)
      : ft === 2 ? (m.semi1PaymentMode ?? m.Semi1PaymentMode)
      : ft === 3 ? (m.semi2PaymentMode ?? m.Semi2PaymentMode)
      : null;
    const onlineTxnIdForFt = ft === 1 ? (m.annualOnlineTransactionId ?? m.AnnualOnlineTransactionId)
      : ft === 2 ? (m.semi1OnlineTransactionId ?? m.Semi1OnlineTransactionId)
      : ft === 3 ? (m.semi2OnlineTransactionId ?? m.Semi2OnlineTransactionId)
      : null;
    const paidAmountForFt = ft === 1 ? Number(m.annualPaid ?? 0)
      : ft === 2 ? Number(m.semi1Paid ?? 0)
      : ft === 3 ? Number(m.semi2Paid ?? 0)
      : 0;
    const paidDateForFt = ft === 1 ? (m.annualPaymentDate ?? m.AnnualPaymentDate)
      : ft === 2 ? (m.semi1PaymentDate ?? m.Semi1PaymentDate)
      : ft === 3 ? (m.semi2PaymentDate ?? m.Semi2PaymentDate)
      : null;

    // Gateway-paid → show a read-only summary instead of letting admin edit;
    // also resets editable form fields so a stale Save can't fire.
    if (paymentModeForFt === "Payment Gateway") {
      setOfflineOnlineView({
        mode: "Payment Gateway",
        txnId: String(onlineTxnIdForFt ?? ""),
        amount: paidAmountForFt,
        date: paidDateForFt ? new Date(paidDateForFt).toISOString() : null,
      });
      setOfflinePaymentMode("Cash");
      setOfflineTxnId("");
      setOfflineGivenTo("");
      setOfflineRemark("");
      setOfflineDate("");
      setOfflineAttachment(null);
      setOfflineExistingAttachment(null);
      setOfflineUpdatePaymentId(0);
      setOfflineUpdateIsApproved(false);
      return;
    }

    if (pendingFt === ft) {
      setOfflinePaymentMode(m.pendingTransactionType ?? m.PendingTransactionType ?? "Cash");
      setOfflineTxnId(m.pendingTransactionId ?? m.PendingTransactionId ?? "");
      setOfflineGivenTo(m.pendingGivenTo ?? m.PendingGivenTo ?? "");
      setOfflineDate(
        m.pendingPaymentDate ?? m.PendingPaymentDate
          ? new Date(m.pendingPaymentDate || m.PendingPaymentDate).toISOString().split("T")[0]
          : ""
      );
      setOfflineRemark(m.pendingRemark ?? m.PendingRemark ?? "");
      setOfflineExistingAttachment(m.pendingAttachment ?? m.PendingAttachment ?? null);
      setOfflineAttachment(null);
      setOfflineUpdatePaymentId(Number(m.pendingPaymentId ?? m.PendingPaymentId ?? 0));
      setOfflineUpdateIsApproved(false);
      return;
    }

    if (paidOfflineIdForFt && Number(paidOfflineIdForFt) > 0) {
      try {
        const det = await getMembershipDuesOfflineDetails(Number(paidOfflineIdForFt));
        setOfflinePaymentMode(det.transactionType || "Cash");
        setOfflineTxnId(det.transactionId || "");
        setOfflineGivenTo(det.givenTo || "");
        setOfflineRemark(det.remark || "");
        setOfflineDate(det.paymentDate ? new Date(det.paymentDate).toISOString().split("T")[0] : "");
        setOfflineAttachment(null);
        setOfflineExistingAttachment(det.attachment || null);
        setOfflineUpdatePaymentId(Number(paidOfflineIdForFt));
        setOfflineUpdateIsApproved(String(det.offlineStatus || "").toLowerCase() === "approved");
      } catch (e: any) {
        setErrorMessage(e?.response?.data?.message || "Failed to load existing offline payment.");
      }
      return;
    }

    setOfflinePaymentMode("Cash");
    setOfflineTxnId("");
    setOfflineGivenTo("");
    setOfflineRemark("");
    setOfflineDate("");
    setOfflineAttachment(null);
    setOfflineExistingAttachment(null);
    setOfflineUpdatePaymentId(0);
    setOfflineUpdateIsApproved(false);
  };

  const openUpdatePaidOffline = async (m: any, paidOfflineId: number) => {
    try {
      const det = await getMembershipDuesOfflineDetails(paidOfflineId);
      setOfflineMember(m);
      setOfflineFeeType(String(det.feeType ?? ""));
      setOfflinePaymentMode(det.transactionType || "Cash");
      setOfflineTxnId(det.transactionId || "");
      setOfflineGivenTo(det.givenTo || "");
      setOfflineRemark(det.remark || "");
      setOfflineDate(det.paymentDate ? new Date(det.paymentDate).toISOString().split("T")[0] : "");
      setOfflineAttachment(null);
      setOfflineExistingAttachment(det.attachment || null);
      setOfflineUpdatePaymentId(paidOfflineId);
      setOfflineUpdateIsApproved(String(det.offlineStatus || "").toLowerCase() === "approved");
      setOfflineSendReceiptOnUpdate(false);
      setOfflineSendEmail(false);
      setOfflineDialogOpen(true);
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to load payment details.");
    }
  };

  const handleOfflineSave = async () => {
    if (!offlineMember || !offlineFeeType || !offlineDate) {
      setErrorMessage("Fee Type and Date are required.");
      return;
    }
    if (
      (offlinePaymentMode === "Cash" || offlinePaymentMode === "Cheque") &&
      !offlineGivenTo.trim()
    ) {
      setErrorMessage("'Given To' is required for Cash and Cheque payments.");
      return;
    }
    setOfflineSaving(true);
    try {
      const fd = new FormData();
      fd.append("feeType", offlineFeeType);
      fd.append("fkMemberProfileId", String(offlineMember.memberId));
      fd.append("transactionType", offlinePaymentMode);
      fd.append("transactionId", offlineTxnId);
      fd.append("givenTo", offlineGivenTo);
      fd.append("paymentDate", offlineDate);
      fd.append("remark", offlineRemark);
      if (offlineAttachment) fd.append("attachment", offlineAttachment);

      if (offlineUpdatePaymentId > 0) {
        // Update mode — PUT. Status is preserved unless the row was Pending
        // (server auto-approves on save).
        fd.append("sendReceiptOnUpdate", String(offlineSendReceiptOnUpdate));
        if (!offlineUpdateIsApproved && offlineApprovalRemark.trim()) {
          fd.append("approvalRemark", offlineApprovalRemark.trim());
        }
        await updateMembershipDuesOffline(offlineUpdatePaymentId, fd);
        setSuccessMessage(offlineUpdateIsApproved
          ? "Offline payment updated."
          : "Offline payment updated and approved. Receipt emailed to member.");
      } else {
        fd.append("sendReceiptEmail", String(offlineSendEmail));
        await recordMembershipDuesOffline(duesId, offlineMember.memberFeeId, fd);
        setSuccessMessage("Offline payment recorded!");
      }
      resetOfflineDialog();
      fetchData();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to save offline payment.");
    } finally {
      setOfflineSaving(false);
    }
  };

  // SuperAdmin-only — undoes a mistakenly-recorded offline payment (e.g. entered
  // against the wrong member). Server also enforces the role check.
  const handleRemovePayment = async () => {
    if (!offlineUpdatePaymentId) return;
    if (!(await confirmDialog({ message: "Remove this payment entry? The member will go back to Unpaid for this fee type.", destructive: true }))) return;
    setRemovingPayment(true);
    try {
      await deleteMembershipDuesPayment(offlineUpdatePaymentId);
      setSuccessMessage("Payment removed.");
      resetOfflineDialog();
      fetchData();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to remove payment.");
    } finally {
      setRemovingPayment(false);
    }
  };

  // ── Approve — opens dialog so admin can add an OPTIONAL remark. ──
  const handleApprove = (paymentId: number) => {
    setApprovePaymentId(paymentId);
    setPendingDetails(extractPendingDetails(findMemberByPendingPaymentId(paymentId)));
    setApproveRemark("");
    setApproveDialogOpen(true);
  };

  const handleApproveSubmit = async () => {
    try {
      const res: any = await approveMembershipDuesPayment(approvePaymentId, {
        isApproved: true,
        approvalRemark: approveRemark.trim() || undefined,
      });
      setSuccessMessage(res?.message || "Payment approved!");
      setApproveDialogOpen(false);
      setApproveRemark("");
      fetchData();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to approve.");
    }
  };

  // ── Reject — REMARK IS MANDATORY ──
  const handleRejectSubmit = async () => {
    if (!rejectReason.trim()) {
      setErrorMessage("Rejection reason is required.");
      return;
    }
    try {
      const res: any = await approveMembershipDuesPayment(rejectPaymentId, {
        isApproved: false,
        rejectionReason: rejectReason.trim(),
      });
      setSuccessMessage(res?.message || "Payment rejected.");
      setRejectDialogOpen(false);
      setRejectReason("");
      fetchData();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to reject.");
    }
  };

  // ── Auto-action from email deep link (?action=approve|reject&paymentId=…) ──
  const autoActionRan = useRef(false);
  useEffect(() => {
    if (autoActionRan.current) return;
    const action = searchParams.get("action");
    const pidStr = searchParams.get("paymentId");
    if (!action || !pidStr) return;
    const pid = Number(pidStr);
    if (!pid) return;
    autoActionRan.current = true;
    const cleanUrl = `/clubs/${clubId}/membership-dues/v2/${duesId}/members`;
    router.replace(cleanUrl);
    if (action === "approve") {
      handleApprove(pid);
    } else if (action === "reject") {
      setRejectPaymentId(pid);
      setPendingDetails(extractPendingDetails(findMemberByPendingPaymentId(pid)));
      setRejectReason("");
      setRejectDialogOpen(true);
    }
  }, [searchParams, clubId, duesId, router]);

  // ── Reminder — same as v1 ──
  const handleEmailReminder = async (memberFeeId: number, feeType: number) => {
    try {
      await sendMembershipDuesReminder(duesId, memberFeeId, {
        feeType,
        remark: emailRemark || undefined,
      });
      setSuccessMessage("Email reminder sent!");
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to send reminder.");
    }
  };


  // ── Receipt — same as v1, with per-row loading state ──
  // Tracks which memberFeeId is currently sending so we can show a Rotary
  // loader on that row's button instead of letting the user think the click
  // did nothing (Brevo dispatch can take a few seconds).
  const [receiptSendingId, setReceiptSendingId] = useState<number | null>(null);

  const handleReceipt = async (memberFeeId: number) => {
    if (receiptSendingId !== null) return; // prevent double-fire
    setReceiptSendingId(memberFeeId);
    try {
      await sendMembershipDuesReceipt(memberFeeId);
      setSuccessMessage("Receipt sent!");
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to send receipt.");
    } finally {
      setReceiptSendingId(null);
    }
  };

  // ── Bulk reminders — confirm-then-send (no remark UI; user requested simple OK/Cancel) ──
  const [bulkEmailConfirmOpen, setBulkEmailConfirmOpen] = useState(false);

  const handleBulkEmailReminder = async () => {
    try {
      await bulkMembershipDuesReminderEmail(duesId, {});
      setSuccessMessage("Bulk email reminders sent!");
      setBulkEmailConfirmOpen(false);
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed.");
    }
  };


  // ── KPI aggregates (across all members for visible filter set) ──
  const totalMembers = members.length;
  const totalPaid = members.filter((m) => hasAnyPaidFee(m)).length;
  const totalPending = members.filter((m) => isPendingMember(m)).length;
  const totalUnpaid = members.filter(
    (m) => !isNotAllocated(m) && !hasAnyPaidFee(m) && !isPendingMember(m)
  ).length;

  // ── Pagination ──
  const totalPages = Math.ceil(members.length / pageSize);
  const paged = members.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (!isSuperAdmin && !isAdmin) {
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="Members – Dues"
          pageSubtitle="View and manage member payments"
          activeNavHref="/club-admin-dashboard/membership-dues"
          hideYearSelector
        >
          <div className="flex flex-col items-center justify-center py-20">
            <h3 className="text-title-3-medium text-text-primary">Access Denied</h3>
          </div>
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  const pageTitle = detail?.purpose ? `${detail.purpose} – Members` : "Members – Dues";
  const pageSubtitle = [detail?.rotaryYear, detail?.clubName].filter(Boolean).join(" · ");

  return (
    <ProtectedRoute>
      {!canManage && detail && (
        <ViewOnlyBadge yearLabel={detail?.rotaryYear} editableYears={editableYears} className="mb-4" />
      )}

      <ClubAdminShell
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle || "View and manage member payments"}
        activeNavHref="/club-admin-dashboard/membership-dues"
        hideYearSelector   // one dues = one fixed year; its year is in the subtitle (user 2026-11-10)
      >
        <div className="space-y-5">
          {/* Header */}
          <V2Hero title="Members – Dues" lead={<>{pageSubtitle || "–"}</>} backHref={returnTo}>
<HeroTile label="Total Members" value={fmtInt(totalMembers)} sub="In listing" />
<HeroTile label="Paid" value={fmtInt(totalPaid)} sub="Any fee settled" />
<HeroTile label="Pending Approval" value={fmtInt(totalPending)} sub="Awaiting approval" />
<HeroTile label="Unpaid" value={fmtInt(totalUnpaid)} sub="No payment yet" />
</V2Hero>

          {/* Toolbar */}
          <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
            <div className="px-5 py-3 border-b border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-headline-semibold text-text-primary">Member Payments</h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Manage offline entries, reminders &amp; receipts · {members.length} member
                  {members.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <V2Select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <option value="">All Members</option>
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="pending">Pending Approval</option>
                </V2Select>
                <div className="relative w-full sm:w-auto">
                  <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  <input
                    type="text"
                    placeholder="Search by name…"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="pl-7 pr-7 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-56 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput("")}
                      aria-label="Clear search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                {emailOn && (
                <button
                  type="button"
                  onClick={() => setBulkEmailConfirmOpen(true)}
                  title="Click here to send Email reminders to all unpaid members"
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-transparent text-status-blue-text bg-status-blue-background hover:bg-status-blue-background"
                >
                  <Mail size={13} /> Click here to send Email reminders to all unpaid members
                </button>
                )}
              </div>
            </div>

            {/* Legend */}
            <div className="px-5 py-2 border-b border-separator-border flex gap-4 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-status-orange-background border border-transparent" /> Pending Approval
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-status-lime-background border border-transparent" /> New Member
              </span>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <RotaryLoader size="md" label="Loading members…" />
                </div>
              ) : (
                <table className="w-full border-collapse text-body-medium text-text-primary min-w-full">
                  <thead>
                    <tr>
                      <th className={cx(agTh, "w-10")}>Sr</th>
                      <th className={agTh}>Name</th>
                      <th className={agTh}>Category</th>
                      {enabledFeeTypes.map((ft) => (
                        <th key={`f-${ft.type}`} className={cx(agTh, "text-center!")}>
                          {ft.label}
                        </th>
                      ))}
                      {canManage && (<>
                        <th className={cx(agTh, "text-center!")}>Offline Entry</th>
                        <th className={cx(agTh, "text-center!")}>Reminder</th>
                        <th className={cx(agTh, "text-center!")}>Receipt</th>
                        <th className={cx(agTh, "text-center!")}>Approve / Reject</th>
                      </>)}
                    </tr>
                  </thead>
                  <tbody>
                    {paged.length === 0 ? (
                      <tr>
                        <td colSpan={20} className="border-t border-separator-border">
<V2Empty title={<>No members found.</>} />
</td>
                      </tr>
                    ) : paged.map((m, idx) => {
                      const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                      const isNew = isNotAllocated(m);
                      const isPending = isPendingMember(m);
                      return (
                        <tr key={m.memberFeeId || idx} className={getRowBgClass(m)}>
                          <td className={cx(agTd, "text-text-secondary")}>{globalIdx}</td>
                          <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{m.memberName || "–"}</span>
                              {m.isNewMember && (
                                <span className="inline-flex items-center text-[14px] font-semibold px-1.5 py-0.5 rounded-md whitespace-nowrap bg-status-lime-background text-status-lime-text border border-transparent">
                                  New
                                </span>
                              )}
                              {isPending && (
                                <span className="inline-flex items-center text-[14px] font-semibold px-1.5 py-0.5 rounded-md whitespace-nowrap bg-status-orange-background text-status-orange-text border border-transparent">
                                  Pending
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={cx(agTd, "text-text-secondary")}>{m.categoryType || "–"}</td>

                          {/* Fee Amount (the ONE true base amount,
                              comma-formatted — sum matches the dashboard's
                              Total Amount tile) + Status merged into one
                              column per fee type. */}
                          {enabledFeeTypes.map((ft) => {
                            const st = getEditFeeStatus(m, ft.type);
                            return (
                              <td key={`f-${ft.type}`} className={cx(agTd, "text-center")}>
                                {st === "N/A" ? (
                                  <span className="text-text-tertiary">N/A</span>
                                ) : (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-text-primary">{cur}{getDisplayFeeAmount(m, ft.type).toLocaleString(appLocale())}</span>
                                    {statusChip(st)}
                                    {st === "Paid" && getPaymentChannelIcon(m, ft.type)}
                                  </div>
                                )}
                              </td>
                            );
                          })}

                          {/* Offline Entry / Reminder / Receipt / Approve are all
                              management actions on a year this member may not
                              administer — the header columns hide with them so the
                              table does not shear. */}
                          {canManage && (<>
                          {/* Offline Entry — single button, smart fee-type pre-fill */}
                          <td className={cx(agTd, "text-center")}>
                            {!isNew && (
                              <button
                                type="button"
                                className="text-xs font-medium text-blue-600 hover:text-status-blue-text hover:underline whitespace-nowrap"
                                onClick={() => openOfflineEntry(m)}
                              >
                                Offline Entry
                              </button>
                            )}
                          </td>

                          {/* Reminder */}
                          <td className={cx(agTd, "text-center")}>
                            {!isNew && getUnpaidFeeTypes(m).length > 0 && (
                              <div className="inline-flex items-center gap-2">
                                {emailOn && (
                                <button aria-label="Send Email Reminder"
                                  type="button"
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-full text-status-orange-text hover:bg-status-orange-background"
                                  title="Send Email Reminder"
                                  onClick={async () => {
                                    if ((await confirmDialog({ message: `Send email reminder to ${m.memberName || "this member"}?` }))) {
                                      handleEmailReminder(m.memberFeeId, 0);
                                    }
                                  }}
                                >
                                  <Mail size={14} />
                                </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Receipt */}
                          <td className={cx(agTd, "text-center")}>
                            {!isNew && hasAnyPaidFee(m) && emailOn && (
                              receiptSendingId === m.memberFeeId ? (
                                <RotaryLoader size="sm" label="Sending…" />
                              ) : (
                                <button
                                  type="button"
                                  disabled={receiptSendingId !== null}
                                  className="text-xs font-medium text-text-secondary hover:text-text-primary hover:underline whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                                  onClick={async () => {
                                    if ((await confirmDialog({ message: `Send receipt to ${m.memberName || "this member"}?` }))) {
                                      handleReceipt(m.memberFeeId);
                                    }
                                  }}
                                >
                                  Send
                                </button>
                              )
                            )}
                          </td>

                          {/* Approve / Reject */}
                          <td className={cx(agTd, "text-center")}>
                            {!isNew && isPending && (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  className="text-xs font-medium text-status-lime-text hover:text-status-lime-text hover:underline"
                                  onClick={() => openApprovePopup(m)}
                                >
                                  Approve
                                </button>
                                <span className="text-text-tertiary">|</span>
                                <button
                                  type="button"
                                  className="text-xs font-medium text-status-rose-text hover:text-status-rose-text hover:underline"
                                  onClick={() => openRejectPopup(m)}
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                          </>)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
              {members.length} member{members.length === 1 ? "" : "s"}
            </div>
          </div>

          {/* Pagination */}
          {!loading && totalPages > 1 && (
            <Pagination page={currentPage} totalPages={totalPages} totalCount={members.length} pageSize={pageSize} onPageChange={setCurrentPage} />
          )}

          {/* Offline Payment Dialog — EXACT logic from v1 */}
          <Dialog open={offlineDialogOpen} onOpenChange={setOfflineDialogOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {offlineUpdatePaymentId > 0
                    ? (offlineUpdateIsApproved ? "Update Paid Offline Payment" : "Review & Approve Offline Payment")
                    : "Record Offline Payment"}
                </DialogTitle>
              </DialogHeader>
              {offlineMember && isPendingMember(offlineMember) && (
                <div className="bg-status-orange-background border border-transparent rounded-lg p-3 space-y-1">
                  <p className="text-sm font-medium text-status-orange-text">Pending Payment Details:</p>
                  {(offlineMember.pendingTransactionType || offlineMember.PendingTransactionType) && (
                    <p className="text-sm">
                      <strong>Mode:</strong>{" "}
                      {offlineMember.pendingTransactionType || offlineMember.PendingTransactionType}
                    </p>
                  )}
                  {(offlineMember.pendingAmount || offlineMember.PendingAmount) && (
                    <p className="text-sm">
                      <strong>Amount:</strong> {cur}
                      {offlineMember.pendingAmount || offlineMember.PendingAmount}
                    </p>
                  )}
                  {(offlineMember.pendingTransactionId || offlineMember.PendingTransactionId) && (
                    <p className="text-sm">
                      <strong>Transaction ID:</strong>{" "}
                      {offlineMember.pendingTransactionId || offlineMember.PendingTransactionId}
                    </p>
                  )}
                  {(offlineMember.pendingGivenTo || offlineMember.PendingGivenTo) && (
                    <p className="text-sm">
                      <strong>Given To:</strong>{" "}
                      {offlineMember.pendingGivenTo || offlineMember.PendingGivenTo}
                    </p>
                  )}
                  {(offlineMember.pendingPaymentDate || offlineMember.PendingPaymentDate) && (
                    <p className="text-sm">
                      <strong>Date:</strong>{" "}
                      {new Date(
                        offlineMember.pendingPaymentDate || offlineMember.PendingPaymentDate
                      ).toLocaleDateString(appLocale())}
                    </p>
                  )}
                  {(offlineMember.pendingRemark || offlineMember.PendingRemark) && (
                    <p className="text-sm">
                      <strong>Remark:</strong>{" "}
                      {offlineMember.pendingRemark || offlineMember.PendingRemark}
                    </p>
                  )}
                  {(offlineMember.pendingAttachment || offlineMember.PendingAttachment) && (
                    <a
                      href={`${API_BASE_URL}${
                        offlineMember.pendingAttachment || offlineMember.PendingAttachment
                      }`}
                      target="_blank"
                      className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                      <FileText className="h-3 w-3" /> View Attachment
                    </a>
                  )}
                </div>
              )}
              <div className="space-y-3">
                {offlineMember && (
                  <div className="text-sm text-text-secondary">
                    <strong>Member:</strong> {offlineMember.memberName}
                  </div>
                )}
                <div>
                  <Label>
                    Fee Type <span className="text-destructive">*</span>
                  </Label>
                  <Select value={offlineFeeType} onValueChange={handleOfflineFeeTypeChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select fee type" />
                    </SelectTrigger>
                    <SelectContent>
                      {getAvailableFeeTypes(offlineMember).map((ft) => (
                        <SelectItem key={ft.type} value={String(ft.type)}>
                          {ft.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {offlineUpdatePaymentId > 0 && (
                    <p className="text-xs text-status-orange-text mt-1">
                      {offlineUpdateIsApproved
                        ? "Editing a paid offline payment: status stays Approved."
                        : "Saving will approve this payment and email the receipt to the member. If CP/Secretary later clicks Approve/Reject from their email, they'll see “already approved”."}
                    </p>
                  )}
                </div>
                {offlineOnlineView ? (
                  <div className="rounded-md border border-transparent bg-status-lime-background p-3 space-y-1.5">
                    <p className="text-sm font-medium text-status-lime-text">Paid via Payment Gateway (online)</p>
                    <p className="text-sm"><strong>Mode:</strong> {offlineOnlineView.mode}</p>
                    {offlineOnlineView.txnId && (
                      <p className="text-sm"><strong>Transaction ID:</strong> {offlineOnlineView.txnId}</p>
                    )}
                    {offlineOnlineView.amount > 0 && (
                      <p className="text-sm"><strong>Amount:</strong> {cur}{offlineOnlineView.amount.toLocaleString(appLocale())}</p>
                    )}
                    {offlineOnlineView.date && (
                      <p className="text-sm"><strong>Date:</strong> {new Date(offlineOnlineView.date).toLocaleDateString(appLocale())}</p>
                    )}
                    <p className="text-sm"><strong>Status:</strong> Paid (Online)</p>
                    <p className="text-xs text-status-lime-text mt-1">Gateway payments can&apos;t be edited offline: viewing only.</p>
                  </div>
                ) : (
                  <>
                    <div>
                      <Label>Payment Mode</Label>
                      <div className="flex gap-3 mt-1">
                        {["NEFT/IMPS/RTGS", "Cash", "Cheque"].map((mode) => (
                          <label key={mode} className="flex items-center gap-1.5 text-sm">
                            <input
                              type="radio"
                              name="offlineMode"
                              value={mode}
                              checked={offlinePaymentMode === mode}
                              onChange={(e) => setOfflinePaymentMode(e.target.value)}
                              className="accent-primary"
                            />
                            {mode}
                          </label>
                        ))}
                      </div>
                    </div>
                    {offlinePaymentMode === "NEFT/IMPS/RTGS" && (
                      <div>
                        <Label>Transaction ID</Label>
                        <Input
                          value={offlineTxnId}
                          onChange={(e) => setOfflineTxnId(e.target.value)}
                          placeholder="Enter transaction ID"
                        />
                      </div>
                    )}
                    {(offlinePaymentMode === "Cash" || offlinePaymentMode === "Cheque") && (
                      <div>
                        <Label>
                          Given To <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          value={offlineGivenTo}
                          onChange={(e) => setOfflineGivenTo(e.target.value)}
                          placeholder="Enter name"
                        />
                      </div>
                    )}
                    <div>
                      <Label>
                        Date <span className="text-destructive">*</span>
                      </Label>
                      <DateField value={offlineDate} onChange={setOfflineDate} />
                    </div>
                    <div>
                      <Label>Remark</Label>
                      <Input
                        value={offlineRemark}
                        onChange={(e) => setOfflineRemark(e.target.value)}
                        placeholder="Optional remark"
                      />
                    </div>
                    <div>
                      <Label>Attachment</Label>
                      <Input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                        onChange={(e) => setOfflineAttachment(e.target.files?.[0] || null)}
                      />
                      <p className="text-xs text-muted-foreground mt-1.5">
                        Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX
                      </p>
                      {offlineMember &&
                        (offlineMember.pendingAttachment || offlineMember.PendingAttachment) && (
                          <a
                            href={`${API_BASE_URL}${
                              offlineMember.pendingAttachment || offlineMember.PendingAttachment
                            }`}
                            target="_blank"
                            className="text-xs text-blue-600 hover:underline mt-1 inline-block"
                          >
                            View existing attachment
                          </a>
                        )}
                    </div>
                    {offlineUpdatePaymentId > 0 && offlineExistingAttachment && (
                      <div className="rounded-md border border-transparent bg-status-orange-background/60 p-2 text-xs">
                        Existing attachment:{" "}
                        <a href={`${API_BASE_URL}${offlineExistingAttachment}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">view</a>{" "}
                        (uploading a new one replaces it)
                      </div>
                    )}
                    {offlineUpdatePaymentId > 0 && !offlineUpdateIsApproved && (
                      <div>
                        <Label>
                          Approval Remark <span className="text-muted-foreground text-xs">(optional)</span>
                        </Label>
                        <Input
                          value={offlineApprovalRemark}
                          onChange={(e) => setOfflineApprovalRemark(e.target.value)}
                          placeholder="Optional: appears on receipt email"
                        />
                      </div>
                    )}
                    {offlineUpdatePaymentId === 0 && emailOn && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Checkbox
                          checked={offlineSendEmail}
                          onCheckedChange={(c) => setOfflineSendEmail(!!c)}
                          id="offlineSendEmail"
                        />
                        <Label htmlFor="offlineSendEmail">Send Email Receipt</Label>
                      </div>
                    )}
                    {offlineUpdatePaymentId > 0 && offlineUpdateIsApproved && emailOn && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Checkbox
                          checked={offlineSendReceiptOnUpdate}
                          onCheckedChange={(c) => setOfflineSendReceiptOnUpdate(!!c)}
                          id="offlineSendReceiptOnUpdate"
                        />
                        <Label htmlFor="offlineSendReceiptOnUpdate">Send updated receipt to member</Label>
                      </div>
                    )}
                    <Button
                      onClick={handleOfflineSave}
                      disabled={offlineSaving}
                      className="w-full"
                    >
                      {offlineSaving ? <span className="mr-1"><RotaryLoader size="sm" /></span> : null}
                      {offlineUpdatePaymentId > 0
                        ? (offlineUpdateIsApproved ? "Save Changes" : "Save & Approve")
                        : "Save"}
                    </Button>
                    {isSuperAdmin && offlineUpdatePaymentId > 0 && offlineUpdateIsApproved && (
                      <Button
                        variant="outline"
                        onClick={handleRemovePayment}
                        disabled={removingPayment}
                        className="w-full text-status-rose-text border-transparent hover:bg-status-rose-background hover:text-status-rose-text"
                      >
                        {removingPayment ? <span className="mr-1"><RotaryLoader size="sm" /></span> : null}
                        Remove Payment (SuperAdmin)
                      </Button>
                    )}
                  </>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {/* Approve Dialog — shows submitted details + optional remark */}
          <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Approve Payment</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <PendingDetailsPanel details={pendingDetails} currency={detail?.currency} />
                <div>
                  <Label>Approval Remark <span className="text-muted-foreground text-xs">(optional)</span></Label>
                  <Textarea
                    value={approveRemark}
                    onChange={(e) => setApproveRemark(e.target.value)}
                    placeholder="Optional remark: will appear on the receipt email if provided"
                  />
                </div>
                <Button onClick={handleApproveSubmit} className="w-full bg-green-600 hover:bg-green-700">
                  Approve Payment
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Reject Dialog — shows submitted details + required reason */}
          <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Reject Payment</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <PendingDetailsPanel details={pendingDetails} currency={detail?.currency} />
                <div>
                  <Label>Rejection Reason <span className="text-status-rose-text">*</span></Label>
                  <Textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Enter reason for rejection (required)"
                    required
                  />
                </div>
                <Button variant="destructive" onClick={handleRejectSubmit} disabled={!rejectReason.trim()} className="w-full">
                  Reject Payment
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Bulk Email confirm — simple OK/Cancel (user requested no remark) */}
          <Dialog open={bulkEmailConfirmOpen} onOpenChange={setBulkEmailConfirmOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send Bulk Email Reminders</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <p className="text-sm text-text-primary">Do you want to send Mail to all unpaid members?</p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => setBulkEmailConfirmOpen(false)}>Cancel</Button>
                  <Button onClick={handleBulkEmailReminder}>Send</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>


          {/* Individual Email Reminder Remark Dialog — EXACT logic from v1 */}
          <Dialog open={emailRemarkDialogOpen} onOpenChange={setEmailRemarkDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send Email Reminder</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Remark (optional)</Label>
                  <Input
                    value={emailRemark}
                    onChange={(e) => setEmailRemark(e.target.value)}
                    placeholder="Add a remark to the reminder email"
                  />
                </div>
                <Button
                  onClick={async () => {
                    await handleEmailReminder(emailRemarkMemberFeeId, 0);
                    setEmailRemarkDialogOpen(false);
                    setEmailRemark("");
                  }}
                  className="w-full"
                >
                  Send Reminder
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <SuccessAlert
            open={!!successMessage}
            title="Success"
            description={successMessage || ""}
            onOk={() => setSuccessMessage(null)}
          />
          <ErrorAlert
            open={!!errorMessage}
            title="Error"
            description={errorMessage || ""}
            onOk={() => setErrorMessage(null)}
          />
        </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
