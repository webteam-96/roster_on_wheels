"use client";

/**
 * Event Payment Links v2 — Members page (paid / unpaid tabs).
 *
 * Cloned from v1 src/app/clubs/[id]/event-payment-links/[linkId]/members/page.tsx
 * with identical data flow (getEventMembers, sendEventReceipt, reminders, bulk,
 * export). Visuals re-skinned to the dashboard look (ClubAdminShell, KPI tiles,
 * shadcn Tabs, slate-bordered card).
 *
 * v2 reads `?returnTo=` for the back button.
 */

import { useState, useCallback, useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import Link from "next/link";
import {
  Download, Mail, Receipt, CreditCard, Search, CheckCircle2, XCircle,
} from "@/components/icons";
import { getEventMembers, sendEventReceipt, sendEventReminderEmail, bulkReminderEmail, exportEventMembers } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import LoadingButton from "@/components/v2/LoadingButton";
import LoadingLink from "@/components/v2/LoadingLink";
import { fmtInt, fmtInr } from "@/components/dashboard/formatters";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";

import { currencySymbol } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
import { stripBase } from "@/lib/basePath";
import { V2Hero, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
interface EventMember {
  id: number;
  memberName?: string;
  mobile?: string;
  email?: string;
  registrationType?: string;
  amount?: number;
  isPaid: boolean;
  isOnline: boolean;
  paymentDate?: string;
  transactionId?: string;
  offlineTransactionType?: string;
  districtNumber?: string;
  clubName?: string;
}

export default function EventMembersV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const linkId = Number(params.linkId);
  const returnTo = searchParams.get("returnTo") || "";

  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const listingHref = `/clubs/${clubId}/event-payment-links/v2`;
  const backHref = returnTo || listingHref;

  // returnTo for outbound links from this page (offline payment route)
  const outboundReturnTo = typeof window !== "undefined"
    ? encodeURIComponent(stripBase(window.location.pathname) + window.location.search)
    : encodeURIComponent(`/clubs/${clubId}/event-payment-links/v2/${linkId}/members`);

  const [activeTab, setActiveTab] = useState("paid");
  const [paidMembers, setPaidMembers] = useState<EventMember[]>([]);
  const [unpaidMembers, setUnpaidMembers] = useState<EventMember[]>([]);
  const [paidLoading, setPaidLoading] = useState(true);
  const [unpaidLoading, setUnpaidLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bulkSending, setBulkSending] = useState(false);

  const fetchPaid = useCallback(async () => {
    try {
      setPaidLoading(true);
      setPaidMembers(await getEventMembers(linkId, true, search || undefined));
    } catch {
      setErrorMessage("Failed to load paid members");
    } finally {
      setPaidLoading(false);
    }
  }, [linkId, search]);

  const fetchUnpaid = useCallback(async () => {
    try {
      setUnpaidLoading(true);
      setUnpaidMembers(await getEventMembers(linkId, false, search || undefined));
    } catch {
      setErrorMessage("Failed to load unpaid members");
    } finally {
      setUnpaidLoading(false);
    }
  }, [linkId, search]);

  // Always fetch both lists so the KPI tiles + tab counts are accurate without
  // having to click each tab (mirrors v1, which also derives counts from the
  // currently-fetched array but only fetched the active tab — V2 is stricter).
  useEffect(() => { fetchPaid(); }, [fetchPaid]);
  useEffect(() => { fetchUnpaid(); }, [fetchUnpaid]);

  const handleExport = async () => {
    try {
      const blob = await exportEventMembers(linkId, activeTab === "paid");
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `event_members_${activeTab}_${linkId}_${fileTimestamp()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("Failed to export.");
    }
  };

  // KPI aggregates
  const totalPaid = paidMembers.length;
  const totalUnpaid = unpaidMembers.length;
  const totalRegistrations = totalPaid + totalUnpaid;
  const totalRevenue = useMemo(
    () => paidMembers.reduce((sum, m) => sum + (m.amount || 0), 0),
    [paidMembers],
  );

  if (!canManage) {
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="Event Members"
          pageSubtitle="Paid and unpaid registrations"
          activeNavHref="/club-admin-dashboard/membership-dues"
        >
          <div className="flex flex-col items-center justify-center py-20">
            <h3 className="text-title-3-medium text-text-primary">Access Denied</h3>
          </div>
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  const renderTable = (members: EventMember[], loading: boolean, isPaidTab: boolean) => {
    if (loading) {
      return (
        <SkeletonRows />
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
          <thead>
            <tr>
              <th className={agTh}>Name</th>
              <th className={agTh}>Mobile</th>
              <th className={agTh}>Email</th>
              <th className={agTh}>Registration</th>
              <th className={cx(agTh, "text-end!")}>Amount</th>
              {isPaidTab && <th className={agTh}>Payment Date</th>}
              {isPaidTab && <th className={agTh}>Transaction</th>}
              <th className={cx(agTh, "text-end! w-48")}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.length === 0 ? (
              <tr>
                <td colSpan={isPaidTab ? 8 : 6} className="border-t border-separator-border">
<V2Empty title={<>No members found.</>} />
</td>
              </tr>
            ) : members.map((m) => (
              <tr key={m.id} className="hover:bg-background-secondary-default">
                <td className={cx(agTd, "text-text-primary")}>{m.memberName || "–"}</td>
                <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{m.mobile || "–"}</td>
                <td className={cx(agTd, "text-text-primary max-w-[180px] truncate")}>{m.email || "–"}</td>
                <td className={cx(agTd, "text-text-primary")}>{m.registrationType || "–"}</td>
                <td className={cx(agTd, "text-end tabular-nums text-text-primary")}>
                  {m.amount ? `${currencySymbol()}${m.amount.toFixed(2)}` : "–"}
                </td>
                {isPaidTab && (
                  <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>
                    {m.paymentDate ? new Date(m.paymentDate).toLocaleDateString() : "–"}
                  </td>
                )}
                {isPaidTab && (
                  <td className={agTd}>
                    <span
                      className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${
                        m.isOnline
                          ? "bg-status-blue-background text-status-blue-text border-transparent"
                          : "bg-status-orange-background text-status-orange-text border-transparent"
                      }`}
                    >
                      {m.isOnline ? (m.transactionId || "Online") : (m.offlineTransactionType || "Offline")}
                    </span>
                  </td>
                )}
                <td className={cx(agTd, "text-end")}>
                  <div className="flex items-center justify-end gap-1 flex-wrap">
                    {isPaidTab ? (
                      <LoadingButton
                        onAction={async () => {
                          try {
                            await sendEventReceipt(m.id);
                            setSuccessMessage("Receipt sent.");
                          } catch {
                            setErrorMessage("Failed to send receipt.");
                          }
                        }}
                        loadingLabel="Sending…"
                        className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded border border-separator-border text-text-primary hover:bg-background-secondary-default disabled:opacity-50"
                      >
                        <Receipt size={12} /> Send Receipt
                      </LoadingButton>
                    ) : (
                      <>
                        <LoadingLink
                          href={`/clubs/${clubId}/event-payment-links/${linkId}/members/${m.id}/offline-payment?returnTo=${outboundReturnTo}`}
                          className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded border border-separator-border text-text-primary hover:bg-background-secondary-default"
                        >
                          <CreditCard size={12} /> Offline
                        </LoadingLink>
                        <LoadingButton
                          onAction={async () => {
                            try {
                              await sendEventReminderEmail(m.id);
                              setSuccessMessage("Email reminder sent.");
                            } catch {
                              setErrorMessage("Failed to send email.");
                            }
                          }}
                          loadingLabel="Sending…"
                          className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded border border-separator-border text-text-primary hover:bg-background-secondary-default disabled:opacity-50"
                        >
                          <Mail size={12} /> Email
                        </LoadingButton>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Event Members"
        pageSubtitle="Paid and unpaid registrations"
        activeNavHref="/club-admin-dashboard/membership-dues"
      >
        <div className="space-y-5">
          {/* Header */}
          <V2Hero title="Event Members" lead={<>Payment link #{linkId}</>} backHref={backHref} action={<><LoadingButton
              onAction={handleExport}
              loadingLabel="Exporting…"
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default disabled:opacity-50"
            >
              <Download size={13} /> Export {activeTab === "paid" ? "Paid" : "Unpaid"}
            </LoadingButton></>}>
<HeroTile label="Total Registrations" value={fmtInt(totalRegistrations)} sub="Paid + Unpaid" />
<HeroTile label="Paid" value={fmtInt(totalPaid)} sub="Confirmed" />
<HeroTile label="Unpaid" value={fmtInt(totalUnpaid)} sub="Pending" />
<HeroTile label="Revenue" value={fmtInr(totalRevenue)} sub="Across paid" />
</V2Hero>

          {/* Tabs + table */}
          <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <div className="px-5 py-3 border-b border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <TabsList className="bg-background-tertiary-default p-1 h-auto">
                  <TabsTrigger value="paid" className="px-3 py-1.5 text-xs gap-1.5">
                    <CheckCircle2 size={13} /> Paid ({totalPaid})
                  </TabsTrigger>
                  <TabsTrigger value="unpaid" className="px-3 py-1.5 text-xs gap-1.5">
                    <XCircle size={13} /> Unpaid ({totalUnpaid})
                  </TabsTrigger>
                </TabsList>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-auto">
                    <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                    <input
                      type="text"
                      placeholder="Search…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    />
                  </div>
                  {activeTab === "unpaid" && (
                    <>
                      <LoadingButton
                        onAction={async () => {
                          setBulkSending(true);
                          try {
                            await bulkReminderEmail(linkId);
                            setSuccessMessage("Bulk email sent.");
                          } catch {
                            setErrorMessage("Failed to send bulk email.");
                          } finally {
                            setBulkSending(false);
                          }
                        }}
                        forcePending={bulkSending}
                        loadingLabel="Sending…"
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default disabled:opacity-50"
                      >
                        <Mail size={12} /> Bulk Email
                      </LoadingButton>
                    </>
                  )}
                </div>
              </div>

              <TabsContent value="paid" className="mt-0">
                {renderTable(paidMembers, paidLoading, true)}
              </TabsContent>
              <TabsContent value="unpaid" className="mt-0">
                {renderTable(unpaidMembers, unpaidLoading, false)}
              </TabsContent>
            </Tabs>

            <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
              {activeTab === "paid"
                ? `${paidMembers.length} paid member${paidMembers.length === 1 ? "" : "s"}`
                : `${unpaidMembers.length} unpaid member${unpaidMembers.length === 1 ? "" : "s"}`}
            </div>
          </div>

          <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
          <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
