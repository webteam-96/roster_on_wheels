"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getEventMembers, sendEventReceipt, sendEventReminderEmail, bulkReminderEmail, exportEventMembers } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Download, Mail, MoreHorizontal, Receipt, CreditCard } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import SearchBox from "@/components/SearchBox";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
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

export default function DistrictEventMembersPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const linkId = Number(params.linkId);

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
    try { setPaidLoading(true); setPaidMembers(await getEventMembers(linkId, true, search || undefined)); }
    catch { setErrorMessage("Failed to load paid members"); }
    finally { setPaidLoading(false); }
  }, [linkId, search]);

  const fetchUnpaid = useCallback(async () => {
    try { setUnpaidLoading(true); setUnpaidMembers(await getEventMembers(linkId, false, search || undefined)); }
    catch { setErrorMessage("Failed to load unpaid members"); }
    finally { setUnpaidLoading(false); }
  }, [linkId, search]);

  // Both lists load together (hero shows both counts); a tab switch keeps the loaded data (owner 3 Dec: no reload on tab switch).
  useEffect(() => { fetchPaid(); fetchUnpaid(); }, [fetchPaid, fetchUnpaid]);

  const handleExport = async () => {
    try {
      const blob = await exportEventMembers(linkId, activeTab === "paid");
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement("a"); a.href = url;
      a.download = `event_members_${activeTab}_${linkId}_${fileTimestamp()}.csv`;
      a.click(); window.URL.revokeObjectURL(url);
    } catch { setErrorMessage("Failed to export."); }
  };

  if (!isSuperAdmin && !isAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="text-lg font-semibold">Access Denied</h3></div></ProtectedRoute>);
  }

  const renderTable = (members: EventMember[], loading: boolean, isPaidTab: boolean) => {
    if (loading) return <ListSkeleton />;
    if (members.length === 0) return <EmptyCard title={isPaidTab ? "No paid registrations yet" : "No unpaid registrations"} text={isPaidTab ? "Members who pay through this link, online or recorded offline, show here with their receipt." : "Everyone who registered on this link has paid."} />;
    return (
      <AgTable label={isPaidTab ? "Paid members" : "Unpaid members"}>
        <thead><tr>
          <th className={agTh}>Name</th><th className={agTh}>Mobile</th><th className={agTh}>Email</th><th className={agTh}>Registration</th><th className={`${agTh} text-end`}>Amount</th>
          {isPaidTab && <th className={agTh}>Payment date</th>}
          {isPaidTab && <th className={agTh}>Transaction</th>}
          <th className={`${agTh} w-12`}><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>
          {members.map(m => (
            <tr key={m.id}>
              <td className={`${agTd} font-medium`}>{m.memberName || "-"}</td>
              <td className={`${agTd} whitespace-nowrap tabular-nums`}>{m.mobile || "-"}</td>
              <td className={`${agTd} max-w-[200px] truncate`}>{m.email || "-"}</td>
              <td className={agTd}>{m.registrationType || "-"}</td>
              <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{m.amount ? `${currencySymbol()}${m.amount.toFixed(2)}` : "-"}</td>
              {isPaidTab && <td className={`${agTd} whitespace-nowrap tabular-nums`}>{m.paymentDate ? new Date(m.paymentDate).toLocaleDateString(appLocale()) : "-"}</td>}
              {isPaidTab && <td className={agTd}><Chip variant="caption" color={m.isOnline ? "blue" : "gray"}>{m.isOnline ? m.transactionId || "Online" : m.offlineTransactionType || "Offline"}</Chip></td>}
              <td className={agTd}>
                <DropdownMenu><DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {isPaidTab ? (
                      <DropdownMenuItem onClick={async () => { try { await sendEventReceipt(m.id); setSuccessMessage("Receipt sent."); } catch { setErrorMessage("Failed."); } }}><Receipt className="h-4 w-4 mr-2" />Send Receipt</DropdownMenuItem>
                    ) : (<>
                      <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/event-payment-links/${linkId}/members/${m.id}/offline-payment`)}><CreditCard className="h-4 w-4 mr-2" />Offline Payment</DropdownMenuItem>
                      <DropdownMenuItem onClick={async () => { try { await sendEventReminderEmail(m.id); setSuccessMessage("Email sent."); } catch { setErrorMessage("Failed."); } }}><Mail className="h-4 w-4 mr-2" />Email Reminder</DropdownMenuItem>
                    </>)}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </AgTable>
    );
  };

  return (
    <ProtectedRoute>
      <AgPage>
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        <AgHero
          chips={<HeroChip>Payment link #{linkId}</HeroChip>}
          title="Event members"
          lead="Who registered on this payment link, who has paid and who still has to. Send receipts, reminders or record an offline payment."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/event-payment-links`} variant="secondary" size="small">Back</AgButtonLink><AgButton size="small" variant="secondary" leadingIcon={Download} onClick={handleExport}>Export</AgButton></div>}
        >
          <HeroTile label="Paid" value={paidLoading ? "..." : paidMembers.length.toLocaleString()} sub="registrations" />
          <HeroTile label="Unpaid" value={unpaidLoading ? "..." : unpaidMembers.length.toLocaleString()} sub="still to pay" />
          <HeroTile label="Collected" value={paidLoading ? "..." : `${currencySymbol()}${paidMembers.reduce((t, m) => t + (m.amount || 0), 0).toLocaleString(appLocale(), { maximumFractionDigits: 2 })}`} sub="from paid members" />
        </AgHero>
        <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:items-center">
          <SearchBox value={search} onChange={setSearch} placeholder="Search by name, mobile or email..." className="w-full sm:max-w-sm" />
        </div>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <TabsList><TabsTrigger value="paid">Paid ({paidMembers.length})</TabsTrigger><TabsTrigger value="unpaid">Unpaid ({unpaidMembers.length})</TabsTrigger></TabsList>
            {activeTab === "unpaid" && <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={async () => { setBulkSending(true); try { await bulkReminderEmail(linkId); setSuccessMessage("Sent."); } catch { setErrorMessage("Failed."); } setBulkSending(false); }} disabled={bulkSending}><Mail className="h-4 w-4 mr-1" />Bulk Email</Button>
            </div>}
          </div>
          <TabsContent value="paid">{renderTable(paidMembers, paidLoading, true)}</TabsContent>
          <TabsContent value="unpaid">{renderTable(unpaidMembers, unpaidLoading, false)}</TabsContent>
        </Tabs>
      </AgPage>
    </ProtectedRoute>
  );
}
