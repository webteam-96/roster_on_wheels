"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { getEventMembers, sendEventReceipt, sendEventReminderEmail, bulkReminderEmail, exportEventMembers } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Badge, TableCell, TableHead } from "@/components/sa/SaUi";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Mail } from "@/components/icons";

import ProtectedRoute from "@/components/ProtectedRoute";
import { Button as BButton } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiDownloadLine, RiFileTextLine, RiMailLine } from "@remixicon/react";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaRowActions, SaSearch, SaTableCard, SaThumb, SaToolbar } from "@/components/sa/SaModuleKit";

import { currencySymbol } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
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

export default function ClubEventMembersPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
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

  useEffect(() => { if (activeTab === "paid") fetchPaid(); else fetchUnpaid(); }, [activeTab, fetchPaid, fetchUnpaid]);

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
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="m-0 text-headline-semibold text-text-primary">Access Denied</h3></div></ProtectedRoute>);
  }

  const renderTable = (members: EventMember[], loading: boolean, isPaidTab: boolean) => {
    if (loading) return <ListPageSkeleton />;
    if (members.length === 0) {
      return (
        <SaEmpty
          title={search ? "No members match" : isPaidTab ? "Nobody has paid yet" : "Nobody is waiting to pay"}
          body={search ? `Nobody on this tab matches "${search}".` : isPaidTab ? "Members who pay through this link, online or offline, are listed here with the payment date and transaction." : "Members registered on this link who still have to pay are listed here, with reminders and offline entry."}
        />
      );
    }
    return (
      <SaTableCard title={isPaidTab ? "Paid members" : "Unpaid members"} hint={`${members.length} member${members.length === 1 ? "" : "s"}`} label={isPaidTab ? "Paid members" : "Unpaid members"}>
        <thead><tr>
          <TableHead>Name</TableHead><TableHead>Mobile</TableHead><TableHead>Email</TableHead>
          <TableHead>Registration</TableHead><TableHead className="text-end!">Amount</TableHead>
          {isPaidTab && <TableHead>Payment date</TableHead>}
          {isPaidTab && <TableHead>Transaction</TableHead>}
          <TableHead className="text-end!"><span className="sr-only">Actions</span></TableHead>
        </tr></thead>
        <tbody>
          {members.map(m => (
            <tr key={m.id}>
              <TableCell>
                <div className="flex min-w-[160px] items-center gap-2.5"><SaThumb name={m.memberName || "?"} size={32} /><span className="wrap-break-word">{m.memberName || "-"}</span></div>
              </TableCell>
              <TableCell className="whitespace-nowrap text-text-secondary tabular-nums">{m.mobile || "-"}</TableCell>
              <TableCell className="max-w-[220px] truncate text-text-secondary">{m.email || "-"}</TableCell>
              <TableCell>{m.registrationType ? <Badge variant="secondary">{m.registrationType}</Badge> : "-"}</TableCell>
              <TableCell className="text-end tabular-nums">{m.amount ? `${currencySymbol()}${m.amount.toFixed(2)}` : "-"}</TableCell>
              {isPaidTab && <TableCell className="whitespace-nowrap text-text-secondary">{m.paymentDate ? new Date(m.paymentDate).toLocaleDateString() : "-"}</TableCell>}
              {isPaidTab && <TableCell><Badge variant={m.isOnline ? "default" : "secondary"}>{m.isOnline ? m.transactionId || "Online" : m.offlineTransactionType || "Offline"}</Badge></TableCell>}
              <TableCell>
                {isPaidTab ? (
                  <SaRowActions name={m.memberName || "member"}>
                    <IconButton size="small" icon={RiFileTextLine} aria-label={`Send receipt to ${m.memberName || "member"}`} onClick={async () => { try { await sendEventReceipt(m.id); setSuccessMessage("Receipt sent."); } catch { setErrorMessage("Failed."); } }} />
                  </SaRowActions>
                ) : (
                  <SaRowActions name={m.memberName || "member"}>
                    <Button size="sm" variant="outline" onClick={() => router.push(`/clubs/${clubId}/event-payment-links/${linkId}/members/${m.id}/offline-payment`)}>Offline payment</Button>
                    <IconButton size="small" icon={RiMailLine} aria-label={`Email reminder to ${m.memberName || "member"}`} onClick={async () => { try { await sendEventReminderEmail(m.id); setSuccessMessage("Email sent."); } catch { setErrorMessage("Failed."); } }} />
                  </SaRowActions>
                )}
              </TableCell>
            </tr>
          ))}
        </tbody>
      </SaTableCard>
    );
  };

  const paidTotal = paidMembers.reduce((s, m) => s + (m.amount || 0), 0);
  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        <SaBack href={`/clubs/${clubId}/event-payment-links`} label="Back to event payment links" />
        <AgHero
          chips={<><HeroChip>Event payment link</HeroChip><HeroChip>Link #{linkId}</HeroChip></>}
          title="Event members"
          lead="Who has paid for this event and who has not. Send receipts and reminders, or record an offline payment."
          action={<BButton variant="secondary" leadingIcon={RiDownloadLine} onClick={handleExport}>Export</BButton>}
        >
          <HeroTile label="Paid" value={paidLoading ? "-" : paidMembers.length} />
          <HeroTile label="Unpaid" value={unpaidLoading ? "-" : unpaidMembers.length} sub="Still to pay" />
          <HeroTile label="Collected" value={paidLoading ? "-" : `${currencySymbol()}${paidTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })}`} sub="From paid members" />
        </AgHero>
        <SaToolbar
          end={activeTab === "unpaid" ? (
            <Button variant="outline" onClick={async () => { setBulkSending(true); try { await bulkReminderEmail(linkId); setSuccessMessage("Sent."); } catch { setErrorMessage("Failed."); } setBulkSending(false); }} disabled={bulkSending}><Mail />Bulk email reminder</Button>
          ) : undefined}
        >
          <SaSearch value={search} onChange={setSearch} onSubmit={() => {}} onClear={() => setSearch("")} placeholder="Name, mobile or email" />
        </SaToolbar>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList><TabsTrigger value="paid">Paid ({paidMembers.length})</TabsTrigger><TabsTrigger value="unpaid">Unpaid ({unpaidMembers.length})</TabsTrigger></TabsList>
          <TabsContent value="paid" className="mt-4">{renderTable(paidMembers, paidLoading, true)}</TabsContent>
          <TabsContent value="unpaid" className="mt-4">{renderTable(unpaidMembers, unpaidLoading, false)}</TabsContent>
        </Tabs>
      </div>
    </ProtectedRoute>
  );
}
