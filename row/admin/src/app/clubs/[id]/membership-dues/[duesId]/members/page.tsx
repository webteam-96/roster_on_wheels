"use client";

import { confirmDialog } from "@/lib/confirm";
import { useState, useCallback, useEffect, useRef } from "react";
import DateField from "@/components/DateField";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getMembershipDuesMembers, getMembershipDuesDetail, recordMembershipDuesOffline, approveMembershipDuesPayment, getMembershipDuesOfflineDetails, updateMembershipDuesOffline, deleteMembershipDuesPayment, sendMembershipDuesReceipt, sendMembershipDuesReminder, bulkMembershipDuesReminderEmail } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { getCurrencySymbol } from "@/lib/currency";
import { Button, Badge, Checkbox, TableCell, TableHead, Input, Label, Textarea, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileText, Globe, Banknote } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";

import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { Button as BButton } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { CHIP_COLORS } from "@/components/base/badges/chip";
import { RiFileTextLine, RiMailLine } from "@remixicon/react";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaSearch, SaSelect, SaTableCard, SaThumb, SaToolbar } from "@/components/sa/SaModuleKit";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

// Read-only preview of the member's submitted offline payment — shown inside
// the Approve / Reject dialogs so admin sees the data the member filled in
// from /pay/dues/{id} before deciding. Hidden when no pending details exist
// (e.g. legacy data without a row reference).
function PendingDetailsPanel({ details, currency }: { details: any; currency?: string }) {
  if (!details) return null;
  const Row = ({ label, value }: { label: string; value: any }) => {
    if (value === null || value === undefined || value === "") return null;
    return (
      <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
        <div className="text-text-tertiary">{label}</div>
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
    <div className="rounded-md border border-separator-border bg-status-yellow-background p-3 space-y-1.5">
      <p className="text-xs font-semibold text-status-yellow-text uppercase tracking-wide mb-1">Member&apos;s submitted details</p>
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
          <div className="text-text-tertiary">Attachment</div>
          <a href={attachUrl} target="_blank" rel="noopener noreferrer" className="text-status-blue-text hover:underline break-all font-medium">View attachment</a>
        </div>
      )}
    </div>
  );
}

export default function ClubMembershipDuesMembersPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const duesId = Number(params.duesId);

  const [members, setMembers] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Offline dialog — same state as SuperAdmin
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
  // When set, save → PUT update endpoint instead of POST. Also tracks if the
  // row is already Paid/Approved so we can offer "Send updated receipt".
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

  // Approve dialog — optional remark, mirrors reject layout
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [approvePaymentId, setApprovePaymentId] = useState(0);
  const [approveRemark, setApproveRemark] = useState("");

  // Reject dialog — same as SuperAdmin
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectPaymentId, setRejectPaymentId] = useState(0);
  const [rejectReason, setRejectReason] = useState("");

  // Snapshot of the member's submitted offline details — shown inside both
  // dialogs so admin sees WHAT they're approving/rejecting before deciding.
  // Pulled directly from the members row (it already has PendingTransactionType,
  // PendingAmount, etc.); no extra fetch needed.
  const [pendingDetails, setPendingDetails] = useState<any>(null);

  // Bulk email remark dialog — same as SuperAdmin
  const [bulkRemarkDialogOpen, setBulkRemarkDialogOpen] = useState(false);
  const [bulkRemark, setBulkRemark] = useState("");

  // Individual email remark dialog — same as SuperAdmin
  const [emailRemarkDialogOpen, setEmailRemarkDialogOpen] = useState(false);
  const [emailRemarkMemberFeeId, setEmailRemarkMemberFeeId] = useState(0);
  const [emailRemark, setEmailRemark] = useState("");

  // ── Fetch ──
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [membersData, detailData] = await Promise.all([
        getMembershipDuesMembers(duesId, { search: search || undefined, filter: filter || undefined }),
        getMembershipDuesDetail(duesId),
      ]);
      setMembers(Array.isArray(membersData) ? membersData : membersData.members || membersData.Members || []);
      setDetail(detailData);
      setCurrentPage(1);
    } catch { setErrorMessage("Failed to load members"); }
    finally { setLoading(false); }
  }, [duesId, search, filter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Super Admin settings (user 2026-11-09): currency sign + send channels. Old API = "INR" / on.
  const cur = getCurrencySymbol(detail?.currency);
  const emailOn = detail?.notifyEmail ?? true;

  // ── Fee type helpers — same as SuperAdmin ──
  const enabledFeeTypes: { type: number; label: string }[] = [];
  if (detail?.isFees1) enabledFeeTypes.push({ type: 1, label: detail.fees1Text || "Annual" });
  if (detail?.isFees2) enabledFeeTypes.push({ type: 2, label: detail.fees2Text || "Semi 1" });
  if (detail?.isFees3) enabledFeeTypes.push({ type: 3, label: detail.fees3Text || "Semi 2" });

  // Smart fee filter for the Offline Entry dropdown.
  //   Paid fee types STAY in the dropdown so admin can pick and view the
  //   saved details (offline → editable update; online → read-only panel).
  //   Annual is hidden when any Semi is paid (mixing whole + half is invalid).
  //   Semi1 / Semi2 are hidden when Annual is paid (same reason).
  //   Nothing paid → all enabled fee types.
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

  const getEditFeeAmount = (m: any, ft: number) => ft === 1 ? (m.annualAmount ?? 0) : ft === 2 ? (m.semi1Amount ?? 0) : (m.semi2Amount ?? 0);
  const getEditFeePaid = (m: any, ft: number) => ft === 1 ? (m.annualPaid ?? 0) : ft === 2 ? (m.semi1Paid ?? 0) : (m.semi2Paid ?? 0);

  // Displayed amount is the MEMBER'S OWN fee (per-member row in
  // membership_dues_member_fees), NOT the campaign default — each member can
  // carry a different due (category-based, new-member, custom), and the listing
  // must reflect that member-wise amount rather than one flat figure for all.
  const getDisplayFeeAmount = (m: any, ft: number) =>
    Math.round(getEditFeeAmount(m, ft));

  const isNotAllocated = (m: any): boolean => enabledFeeTypes.every(ft => getEditFeeAmount(m, ft.type) === 0);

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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Paid": return <Badge className="bg-notification-success-background text-state-success-text hover:bg-notification-success-background">Paid</Badge>;
      case "Pending": return <Badge className="bg-status-yellow-background text-status-yellow-text hover:bg-status-yellow-background">Pending</Badge>;
      case "Unpaid": return <Badge className="bg-background-tertiary-error text-text-error-primary hover:bg-background-tertiary-error">Unpaid</Badge>;
      case "N/A": return <span className="text-text-tertiary">N/A</span>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  // Small Online/Offline indicator shown under the Paid badge. Uses the
  // payment-mode column from the members payload — "Payment Gateway" means
  // online, anything else is an offline mode (Cash/Cheque/NEFT/...).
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
              className="mt-0.5 inline-flex items-center gap-0.5 text-[14px] text-status-blue-text">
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

  const getRowColor = (m: any) => {
    if (m.hasPendingApproval) return "bg-status-yellow-background";
    // New members carry the "New" chip; only pending rows are tinted, so the table is not a wall of green.
    return "";
  };

  const getUnpaidFeeTypes = (m: any) => enabledFeeTypes.filter(ft => {
    const s = getEditFeeStatus(m, ft.type);
    return s === "Unpaid" || s === "Pending";
  });
  const hasAnyPaidFee = (m: any) => enabledFeeTypes.some(ft => getEditFeeStatus(m, ft.type) === "Paid");

  // ── Offline — SAME as SuperAdmin ──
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

  // Single "Offline Entry" entry point. Pass a member row to pre-select that
  // member; pass null (from the top-level "+ Add Offline Entry" button) to
  // open the dialog with the member dropdown blank so admin can pick anyone.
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

  // Called when admin picks a fee type inside the offline dialog. Looks at the
  // member row for an existing pending / paid-offline payment for that fee
  // type. If found, fetches the full payment detail (for paid-offline) or uses
  // the row's pendingX fields (for pending) and switches the dialog into UPDATE
  // mode. If the fee type is paid ONLINE (gateway), blocks editing.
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
    // also resets the editable form fields so a stale Save can't fire.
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

    // Unpaid / no existing offline payment — reset to a blank NEW entry.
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

  // Open the Update Offline dialog for an already-Paid offline payment. Fetches
  // the existing payment details and pre-fills the form. Status stays as-is
  // when admin saves; if the payment is Approved, a "Send updated receipt"
  // checkbox is offered.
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
      const isApproved = String(det.offlineStatus || "").toLowerCase() === "approved";
      setOfflineUpdateIsApproved(isApproved);
      setOfflineSendReceiptOnUpdate(false);
      setOfflineSendEmail(false);
      setOfflineDialogOpen(true);
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to load payment details.");
    }
  };

  const handleOfflineSave = async () => {
    if (!offlineMember || !offlineFeeType || !offlineDate) {
      setErrorMessage("Fee Type and Date are required."); return;
    }
    if ((offlinePaymentMode === "Cash" || offlinePaymentMode === "Cheque") && !offlineGivenTo.trim()) {
      setErrorMessage("'Given To' is required for Cash and Cheque payments."); return;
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
        // Update mode — PUT to update-offline endpoint. Status is preserved
        // unless the row was Pending (server auto-approves on save).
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
    } finally { setOfflineSaving(false); }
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

  // ── Approve — opens the dialog so admin can OPTIONALLY add a remark. ──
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
  const handleApprove = (paymentId: number) => {
    // Deep-link path (?action=approve&paymentId=…). We don't have the full row
    // here, so fall back to fetching from the loaded members list by pending
    // payment id; the dialog renders whatever we found (or nothing).
    setApprovePaymentId(paymentId);
    setPendingDetails(extractPendingDetails(findMemberByPendingPaymentId(paymentId)));
    setApproveRemark("");
    setApproveDialogOpen(true);
  };

  const findMemberByPendingPaymentId = (pid: number) =>
    members.find((m: any) => Number(m.pendingPaymentId ?? m.PendingPaymentId) === Number(pid));

  // Pull the offline-payment details the member submitted from the row. Keys
  // come from MembershipDuesService.GetMembersAsync (Pending* columns).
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

  const handleApproveSubmit = async () => {
    try {
      const res: any = await approveMembershipDuesPayment(approvePaymentId, {
        isApproved: true,
        approvalRemark: approveRemark.trim() || undefined,
      });
      // Backend returns 200 { alreadyHandled: true, message } when the payment
      // was already approved/rejected — surface that as a notice, not an error.
      setSuccessMessage(res?.message || "Payment approved!");
      setApproveDialogOpen(false);
      setApproveRemark("");
      fetchData();
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to approve."); }
  };

  // ── Reject — REMARK IS MANDATORY ──
  const handleRejectSubmit = async () => {
    if (!rejectReason.trim()) {
      setErrorMessage("Rejection reason is required.");
      return;
    }
    try {
      const res: any = await approveMembershipDuesPayment(rejectPaymentId, { isApproved: false, rejectionReason: rejectReason.trim() });
      setSuccessMessage(res?.message || "Payment rejected.");
      setRejectDialogOpen(false);
      setRejectReason("");
      fetchData();
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to reject."); }
  };

  // ── Auto-action from email deep link (?action=approve|reject&paymentId=…) ──
  // Runs once after the page hydrates. Approves directly, or opens the reject
  // dialog with the paymentId pre-filled. Clears the URL so a refresh doesn't
  // re-trigger the action.
  const autoActionRan = useRef(false);
  useEffect(() => {
    if (autoActionRan.current) return;
    const action = searchParams.get("action");
    const pidStr = searchParams.get("paymentId");
    if (!action || !pidStr) return;
    const pid = Number(pidStr);
    if (!pid) return;
    autoActionRan.current = true;
    // strip the action params from the URL so a manual refresh is idempotent
    const cleanUrl = `/clubs/${clubId}/membership-dues/${duesId}/members`;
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

  // ── Reminder — SAME as SuperAdmin ──
  const handleEmailReminder = async (memberFeeId: number, feeType: number) => {
    try {
      await sendMembershipDuesReminder(duesId, memberFeeId, { feeType, remark: emailRemark || undefined });
      setSuccessMessage("Email reminder sent!");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to send reminder."); }
  };

  // ── Receipt — SAME as SuperAdmin ──
  const handleReceipt = async (memberFeeId: number) => {
    try {
      await sendMembershipDuesReceipt(memberFeeId);
      setSuccessMessage("Receipt sent!");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to send receipt."); }
  };

  // ── Bulk — SAME as SuperAdmin ──
  const handleBulkEmailReminder = async () => {
    try {
      await bulkMembershipDuesReminderEmail(duesId, { remark: bulkRemark || undefined });
      setSuccessMessage("Bulk email reminders sent!");
      setBulkRemarkDialogOpen(false);
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
  };

  // ── Pagination ──
  const totalPages = Math.ceil(members.length / pageSize);
  const paged = members.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (!isSuperAdmin && !isAdmin) {
    return <ProtectedRoute><div className="flex justify-center py-20"><h3>Access Denied</h3></div></ProtectedRoute>;
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <SaBack href={`/clubs/${clubId}/membership-dues`} label="Back to club dues" />
        <AgHero
          chips={<><HeroChip>{detail?.clubName || "Club dues"}</HeroChip>{detail?.rotaryYear && <HeroChip>{detail.rotaryYear}</HeroChip>}</>}
          title={`${detail?.purpose || "Club dues"}: members`}
          lead="Who has paid, who is due and which offline payments wait for approval. Record offline payments, send reminders and receipts from each row."
          action={emailOn ? (
            <BButton variant="secondary" leadingIcon={RiMailLine} onClick={() => { setBulkRemark(""); setBulkRemarkDialogOpen(true); }}>Bulk email reminder</BButton>
          ) : undefined}
        >
          <HeroTile label="Members listed" value={loading ? "-" : members.length} sub={filter ? `Filter: ${filter}` : "All members"} />
          <HeroTile label="Paid at least one fee" value={loading ? "-" : members.filter((m) => hasAnyPaidFee(m)).length} />
          <HeroTile label="Pending approval" value={loading ? "-" : members.filter((m) => isPendingMember(m)).length} sub="Offline payments to review" />
        </AgHero>

        <SaToolbar
          end={
            <div className="flex flex-wrap items-center gap-4 text-body-regular text-text-secondary">
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-3 rounded-sm bg-status-yellow-background ring-1 ring-inset ring-border-button-default" />Pending approval</span>

            </div>
          }
        >
          <SaSearch label="Search" value={search} onChange={setSearch} onSubmit={() => {}} onClear={() => setSearch("")} placeholder="Search by name" />
          <SaSelect
            label="Show"
            value={filter || "all"}
            onChange={(v) => setFilter(v === "all" ? "" : v)}
            options={[{ id: "all", label: "All members" }, { id: "paid", label: "Paid" }, { id: "unpaid", label: "Unpaid" }, { id: "pending", label: "Pending approval" }]}
          />
        </SaToolbar>

        {loading ? (
          <ListPageSkeleton />
        ) : members.length === 0 ? (
          <SaEmpty
            title={search || filter ? "No members match" : "No members on this dues sheet yet"}
            body={search || filter ? "Nobody matches this search or filter. Clear them to see every member." : "Members allocated to these dues appear here with each fee, its status and the payment channel."}
            action={search || filter ? <Button variant="outline" onClick={() => { setSearch(""); setFilter(""); }}>Clear search and filter</Button> : undefined}
          />
        ) : (
          <SaTableCard
            title="Member fees"
            hint={`${members.length} member${members.length !== 1 ? "s" : ""}`}
            label="Member fees"
            footer={totalPages > 1 ? <SaPager page={currentPage} pageSize={pageSize} totalCount={members.length} onChange={setCurrentPage} /> : undefined}
          >
            <thead>
              <tr>
                <TableHead className="w-[56px] text-end!">Sr.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                {enabledFeeTypes.map(ft => (
                  <TableHead key={ft.type} className="text-center!">{ft.label}</TableHead>
                ))}
                <TableHead className="text-end!">Actions</TableHead>
              </tr>
            </thead>
            <tbody>
              {paged.map((m, idx) => {
                const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                const isNew = isNotAllocated(m);
                const isPending = m.hasPendingApproval || m.HasPendingApproval;
                return (
                  <tr key={m.memberFeeId || idx} className={getRowColor(m)}>
                    <TableCell className="text-end tabular-nums text-text-tertiary">{globalIdx}</TableCell>
                    <TableCell>
                      <div className="flex min-w-[180px] items-center gap-2.5">
                        <SaThumb name={m.memberName || "?"} size={32} />
                        <span className="wrap-break-word">{m.memberName || "-"}</span>
                        {m.isNewMember && <Badge variant="secondary">New</Badge>}
                        {isPending && <Badge className={CHIP_COLORS.yellow}>Pending</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-text-secondary">{m.categoryType || "-"}</TableCell>
                    {enabledFeeTypes.map(ft => {
                      const status = getEditFeeStatus(m, ft.type);
                      return (
                        <TableCell key={ft.type} className="text-center">
                          {status === "N/A" ? (
                            <span className="text-text-tertiary">N/A</span>
                          ) : (
                            <div className="flex flex-col items-center gap-1">
                              <span className="tabular-nums">{cur}{getDisplayFeeAmount(m, ft.type).toFixed(0)}</span>
                              {getStatusBadge(status)}
                              {status === "Paid" && getPaymentChannelIcon(m, ft.type)}
                            </div>
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell>
                      {!isNew && (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openOfflineEntry(m)}>Offline entry</Button>
                          {emailOn && getUnpaidFeeTypes(m).length > 0 && (
                            <IconButton size="small" icon={RiMailLine} aria-label={`Send email reminder to ${m.memberName}`} onClick={() => { setEmailRemarkMemberFeeId(m.memberFeeId); setEmailRemark(""); setEmailRemarkDialogOpen(true); }} />
                          )}
                          {emailOn && hasAnyPaidFee(m) && (
                            <IconButton size="small" icon={RiFileTextLine} aria-label={`Send receipt to ${m.memberName}`} onClick={() => handleReceipt(m.memberFeeId)} />
                          )}
                          {isPending && (
                            <>
                              <Button size="sm" onClick={() => openApprovePopup(m)}>Approve</Button>
                              <Button size="sm" variant="destructive" onClick={() => openRejectPopup(m)}>Reject</Button>
                            </>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </tr>
                );
              })}
            </tbody>
          </SaTableCard>
        )}

        {/* Offline Payment Dialog — record / update */}
        <Dialog open={offlineDialogOpen} onOpenChange={setOfflineDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {offlineUpdatePaymentId > 0
                  ? (offlineUpdateIsApproved ? "Update Paid Offline Payment" : "Review & Approve Offline Payment")
                  : "Record Offline Payment"}
              </DialogTitle>
            </DialogHeader>
            {offlineMember && isPendingMember(offlineMember) && (
              <div className="bg-status-yellow-background border border-separator-border rounded-lg p-3 space-y-1">
                <p className="text-sm font-medium text-status-yellow-text">Pending Payment Details:</p>
                {(offlineMember.pendingTransactionType || offlineMember.PendingTransactionType) && (
                  <p className="text-sm"><strong>Mode:</strong> {offlineMember.pendingTransactionType || offlineMember.PendingTransactionType}</p>
                )}
                {(offlineMember.pendingAmount || offlineMember.PendingAmount) && (
                  <p className="text-sm"><strong>Amount:</strong> {cur}{offlineMember.pendingAmount || offlineMember.PendingAmount}</p>
                )}
                {(offlineMember.pendingTransactionId || offlineMember.PendingTransactionId) && (
                  <p className="text-sm"><strong>Transaction ID:</strong> {offlineMember.pendingTransactionId || offlineMember.PendingTransactionId}</p>
                )}
                {(offlineMember.pendingGivenTo || offlineMember.PendingGivenTo) && (
                  <p className="text-sm"><strong>Given To:</strong> {offlineMember.pendingGivenTo || offlineMember.PendingGivenTo}</p>
                )}
                {(offlineMember.pendingPaymentDate || offlineMember.PendingPaymentDate) && (
                  <p className="text-sm"><strong>Date:</strong> {new Date(offlineMember.pendingPaymentDate || offlineMember.PendingPaymentDate).toLocaleDateString(appLocale())}</p>
                )}
                {(offlineMember.pendingRemark || offlineMember.PendingRemark) && (
                  <p className="text-sm"><strong>Remark:</strong> {offlineMember.pendingRemark || offlineMember.PendingRemark}</p>
                )}
                {(offlineMember.pendingAttachment || offlineMember.PendingAttachment) && (
                  <a href={`${API_BASE_URL}${offlineMember.pendingAttachment || offlineMember.PendingAttachment}`}
                    target="_blank" className="text-sm text-status-blue-text hover:underline inline-flex items-center gap-1">
                    <FileText className="h-3 w-3" /> View Attachment
                  </a>
                )}
              </div>
            )}
            <div className="space-y-3">
              {offlineMember && (
                <div className="text-sm text-text-tertiary">
                  <strong>Member:</strong> {offlineMember.memberName}
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label>Fee Type <span className="text-text-error-primary">*</span></Label>
                <Select value={offlineFeeType} onValueChange={handleOfflineFeeTypeChange}>
                  <SelectTrigger><SelectValue placeholder="Select fee type" /></SelectTrigger>
                  <SelectContent>
                    {getAvailableFeeTypes(offlineMember).map(ft => (
                      <SelectItem key={ft.type} value={String(ft.type)}>{ft.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {offlineUpdatePaymentId > 0 && (
                  <p className="text-xs text-status-yellow-text mt-1">
                    {offlineUpdateIsApproved
                      ? "Editing a paid offline payment: status stays Approved."
                      : "Saving will approve this payment and email the receipt to the member. If CP/Secretary later clicks Approve/Reject from their email, they'll see “already approved”."}
                  </p>
                )}
              </div>
              {offlineOnlineView ? (
                // Gateway-paid fee type → read-only summary. No editable fields,
                // no Save button. Admin can still pick a different fee type from
                // the dropdown above to switch back to editing.
                <div className="rounded-md border border-separator-border bg-notification-success-background p-3 space-y-1.5">
                  <p className="text-sm font-medium text-state-success-text">Paid via Payment Gateway (online)</p>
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
                  <p className="text-xs text-state-success-text mt-1">Gateway payments can&apos;t be edited offline: viewing only.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label>Payment Mode</Label>
                    <div className="flex gap-3 mt-1">
                      {["NEFT/IMPS/RTGS", "Cash", "Cheque"].map(mode => (
                        <label key={mode} className="flex items-center gap-1.5 text-sm">
                          <input type="radio" name="offlineMode" value={mode} checked={offlinePaymentMode === mode} onChange={e => setOfflinePaymentMode(e.target.value)} className="accent-primary" />
                          {mode}
                        </label>
                      ))}
                    </div>
                  </div>
                  {offlinePaymentMode === "NEFT/IMPS/RTGS" && (
                    <div className="flex flex-col gap-1.5"><Label>Transaction ID</Label><Input value={offlineTxnId} onChange={e => setOfflineTxnId(e.target.value)} placeholder="Enter transaction ID" /></div>
                  )}
                  {(offlinePaymentMode === "Cash" || offlinePaymentMode === "Cheque") && (
                    <div className="flex flex-col gap-1.5"><Label>Given To <span className="text-text-error-primary">*</span></Label><Input value={offlineGivenTo} onChange={e => setOfflineGivenTo(e.target.value)} placeholder="Enter name" /></div>
                  )}
                  <div className="flex flex-col gap-1.5"><Label>Date <span className="text-text-error-primary">*</span></Label><DateField value={offlineDate} onChange={setOfflineDate} /></div>
                  <div className="sm:col-span-2"><Label>Remark</Label><Input value={offlineRemark} onChange={e => setOfflineRemark(e.target.value)} placeholder="Optional remark" /></div>
                  <div className="sm:col-span-2">
                    <Label>Attachment</Label>
                    <Input type="file" className="pt-1.5" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" onChange={e => setOfflineAttachment(e.target.files?.[0] || null)} />
                    <p className="text-xs text-text-tertiary mt-1.5">Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX</p>
                    {offlineMember && (offlineMember.pendingAttachment || offlineMember.PendingAttachment) && (
                      <a href={`${API_BASE_URL}${offlineMember.pendingAttachment || offlineMember.PendingAttachment}`}
                        target="_blank" className="text-xs text-status-blue-text hover:underline mt-1 inline-block">View existing attachment</a>
                    )}
                  </div>
                  {offlineUpdatePaymentId > 0 && offlineExistingAttachment && (
                    <div className="rounded-md border border-separator-border bg-status-yellow-background p-2 text-xs">
                      Existing attachment: <a href={`${API_BASE_URL}${offlineExistingAttachment}`} target="_blank" rel="noopener noreferrer" className="text-status-blue-text hover:underline">view</a> (uploading a new one replaces it)
                    </div>
                  )}
                  {/* Approval remark — only when updating a Pending row (auto-approve on save) */}
                  {offlineUpdatePaymentId > 0 && !offlineUpdateIsApproved && (
                    <div className="flex flex-col gap-1.5">
                      <Label>Approval Remark <span className="text-text-tertiary text-xs">(optional)</span></Label>
                      <Input value={offlineApprovalRemark} onChange={e => setOfflineApprovalRemark(e.target.value)} placeholder="Optional: appears on receipt email" />
                    </div>
                  )}
                  {/* Send Email Receipt — only for new entries (not for updates) */}
                  {offlineUpdatePaymentId === 0 && emailOn && (
                    <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                      <Checkbox checked={offlineSendEmail} onCheckedChange={c => setOfflineSendEmail(!!c)} id="offlineSendEmail" />
                      <Label htmlFor="offlineSendEmail">Send Email Receipt</Label>
                    </div>
                  )}
                  {/* Send updated receipt — only when updating an already-Approved row */}
                  {offlineUpdatePaymentId > 0 && offlineUpdateIsApproved && emailOn && (
                    <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                      <Checkbox checked={offlineSendReceiptOnUpdate} onCheckedChange={c => setOfflineSendReceiptOnUpdate(!!c)} id="offlineSendReceiptOnUpdate" />
                      <Label htmlFor="offlineSendReceiptOnUpdate">Send updated receipt to member</Label>
                    </div>
                  )}
                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                  {isSuperAdmin && offlineUpdatePaymentId > 0 && offlineUpdateIsApproved && (
                    <Button variant="destructive" onClick={handleRemovePayment} disabled={removingPayment}>
                      {removingPayment ? <span className="mr-1"><RotaryLoader size="sm" /></span> : null}
                      Remove payment (Super Admin)
                    </Button>
                  )}
                  <Button onClick={handleOfflineSave} disabled={offlineSaving}>
                    {offlineSaving ? <span className="mr-1"><RotaryLoader size="sm" /></span> : null}
                    {offlineUpdatePaymentId > 0
                      ? (offlineUpdateIsApproved ? "Save Changes" : "Save & Approve")
                      : "Save"}
                  </Button>
                  </div>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Approve Dialog — shows what the member submitted + optional remark */}
        <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Approve Payment</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <PendingDetailsPanel details={pendingDetails} currency={detail?.currency} />
              <div className="flex flex-col gap-1.5">
                <Label>Approval Remark <span className="text-text-tertiary text-xs">(optional)</span></Label>
                <Textarea
                  value={approveRemark}
                  onChange={e => setApproveRemark(e.target.value)}
                  placeholder="Optional remark: will appear on the receipt email if provided"
                />
              </div>
              <div className="flex justify-end"><Button onClick={handleApproveSubmit}>Approve payment</Button></div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Reject Dialog — shows what the member submitted + required reason */}
        <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Reject Payment</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <PendingDetailsPanel details={pendingDetails} currency={detail?.currency} />
              <div className="flex flex-col gap-1.5">
                <Label>Rejection Reason <span className="text-text-error-primary">*</span></Label>
                <Textarea
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                  placeholder="Enter reason for rejection (required)"
                  required
                />
              </div>
              <div className="flex justify-end"><Button variant="destructive" onClick={handleRejectSubmit} disabled={!rejectReason.trim()}>Reject payment</Button></div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Bulk Email Remark Dialog — EXACT COPY from SuperAdmin */}
        <Dialog open={bulkRemarkDialogOpen} onOpenChange={setBulkRemarkDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Send Bulk Email Reminders</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="flex flex-col gap-1.5"><Label>Remark (optional)</Label><Input value={bulkRemark} onChange={e => setBulkRemark(e.target.value)} placeholder="Optional remark" /></div>
              <div className="flex justify-end"><Button onClick={handleBulkEmailReminder}>Send reminders</Button></div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Individual Email Reminder Remark Dialog — EXACT COPY from SuperAdmin */}
        <Dialog open={emailRemarkDialogOpen} onOpenChange={setEmailRemarkDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Send Email Reminder</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="flex flex-col gap-1.5"><Label>Remark (optional)</Label><Input value={emailRemark} onChange={e => setEmailRemark(e.target.value)} placeholder="Add a remark to the reminder email" /></div>
              <div className="flex justify-end"><Button onClick={async () => {
                await handleEmailReminder(emailRemarkMemberFeeId, 0);
                setEmailRemarkDialogOpen(false);
                setEmailRemark("");
              }}>Send reminder</Button></div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}

function isPendingMember(m: any): boolean {
  return !!(m.hasPendingApproval || m.HasPendingApproval);
}
