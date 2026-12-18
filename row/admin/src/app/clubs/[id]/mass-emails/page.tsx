"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  getMassEmailList, deleteMassEmail, sendMassEmail, getClub,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiMailAddLine, RiPencilLine, RiSendPlaneLine } from "@remixicon/react";
import { AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaSelect, SaTableCard, SaToolbar } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { Badge } from "@/components/sa/SaUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Send, AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
interface MassEmailItem {
  id: number; subject: string; status: string; recipientType: number;
  totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string;
}

export default function MassEmailsPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [items, setItems] = useState<MassEmailItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [sendId, setSendId] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);

  const pageSize = 20;
  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function loadClub() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch { /* ignore */ }
    }
    loadClub();
  }, [clubId]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const p: Record<string, any> = { page, pageSize };
      if (statusFilter) p.status = statusFilter;
      if (searchQuery) p.search = searchQuery;
      const res = await getMassEmailList(clubId, p);
      setItems(res.items);
      setTotalCount(res.totalCount);
    } catch { /* ignore */ }
    setLoading(false);
  }, [clubId, page, statusFilter, searchQuery]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteId) return;
    setProcessing(true);
    try {
      await deleteMassEmail(clubId, deleteId);
      setSuccessMessage("Email deleted successfully.");
      setDeleteId(null);
      fetchList();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to delete.");
      setDeleteId(null);
    }
    setProcessing(false);
  };

  const handleSend = async () => {
    if (!sendId) return;
    setProcessing(true);
    try {
      await sendMassEmail(clubId, sendId);
      setSuccessMessage("Email is being sent.");
      setSendId(null);
      fetchList();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to send.");
      setSendId(null);
    }
    setProcessing(false);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Draft": return <Badge variant="secondary">Draft</Badge>;
      case "Sending": return <Badge className="bg-text-primary hover:bg-text-primary">Sending</Badge>;
      case "Sent": return <Badge className="bg-state-success-base hover:bg-state-success-base">Sent</Badge>;
      case "Failed": return <Badge variant="destructive">Failed</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getRecipientTypeLabel = (type: number) => {
    switch (type) {
      case 1: return "All Members";
      case 2: return "Subgroup";
      case 3: return "Selected";
      case 4: return "Contact groups";
      default: return "Unknown";
    }
  };


  const sentOnPage = items.filter((i) => i.status === "Sent").length;
  const draftsOnPage = items.filter((i) => i.status === "Draft").length;
  const deliveredOnPage = items.reduce((n, i) => n + (i.status !== "Draft" ? i.sentCount : 0), 0);
  const tone = (st: string) => (st === "Sent" ? "good" : st === "Failed" ? "bad" : st === "Sending" ? "info" : "neutral") as "good" | "bad" | "info" | "neutral";

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<HeroChip>{clubName || "Club"}</HeroChip>}
          title="Mass Emails"
          lead="Bulk emails sent to club members, with delivery counts for each send."
          action={canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => router.push(`/clubs/${clubId}/bulletins`)}>Bulletins</Button>
              <Button variant="secondary" leadingIcon={RiMailAddLine} onClick={() => router.push(`/clubs/${clubId}/mass-emails/compose`)}>Compose email</Button>
            </div>
          ) : undefined}
        >
          <HeroTile label="Emails" value={loading ? "-" : totalCount} sub={statusFilter ? `Status: ${statusFilter}` : "All statuses"} />
          <HeroTile label="Sent" value={loading ? "-" : sentOnPage} sub={`${draftsOnPage} draft${draftsOnPage === 1 ? "" : "s"} on this page`} />
          <HeroTile label="Delivered" value={loading ? "-" : deliveredOnPage} sub="Recipient emails sent, this page" />
        </AgHero>

        <SaToolbar>
          <SaSelect
            label="Status"
            value={statusFilter || "all"}
            onChange={(v) => { setStatusFilter(v === "all" ? "" : v); setPage(1); }}
            options={[{ id: "all", label: "All statuses" }, { id: "Draft", label: "Draft" }, { id: "Sending", label: "Sending" }, { id: "Sent", label: "Sent" }, { id: "Failed", label: "Failed" }]}
          />
          <SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Subject" />
        </SaToolbar>

        {loading ? (
          <ListPageSkeleton />
        ) : items.length === 0 ? (
          <SaEmpty
            title={searchQuery || statusFilter ? "No emails match the filters" : "No mass emails yet"}
            body={searchQuery || statusFilter ? "Try another subject or status." : "Bulk emails the club sends to members will be listed here with how many were delivered."}
            action={canManage && !searchQuery && !statusFilter ? <Button leadingIcon={RiMailAddLine} onClick={() => router.push(`/clubs/${clubId}/mass-emails/compose`)}>Compose the first email</Button> : undefined}
          />
        ) : (
          <SaTableCard
            title="Emails"
            hint={`${totalCount} in total`}
            label="Mass emails"
            footer={<SaPager page={page} pageSize={pageSize} totalCount={totalCount} onChange={setPage} />}
          >
            <thead>
              <tr>
                <th scope="col" className={agTh}>Subject</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Recipients</th>
                <th scope="col" className={cx(agTh, "text-end")}>Sent</th>
                <th scope="col" className={cx(agTh, "text-end")}>Failed</th>
                <th scope="col" className={cx(agTh, "text-end")}>Not delivered</th>
                <th scope="col" className={agTh}>Date</th>
                {canManage && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const draft = item.status === "Draft";
                const pending = Math.max(0, item.totalRecipients - item.sentCount - item.failedCount);
                return (
                  <tr key={item.id}>
                    <td className={agTd}><div className="max-w-[280px] min-w-[180px] truncate text-body-semibold text-text-primary">{item.subject}</div></td>
                    <td className={agTd}><AgPill tone={tone(item.status)}>{item.status}</AgPill></td>
                    <td className={cx(agTd, "whitespace-nowrap")}><span className="tabular-nums">{item.totalRecipients}</span> <span className="text-text-secondary">{getRecipientTypeLabel(item.recipientType)}</span></td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{draft ? "-" : item.sentCount}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{draft ? "-" : item.failedCount}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{draft ? "-" : pending}</td>
                    <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{new Date(item.sentDate || item.createdDate).toLocaleDateString(appLocale())}</td>
                    {canManage && (
                      <td className={agTd}>
                        <SaRowActions
                          name={item.subject}
                          onView={() => router.push(`/clubs/${clubId}/mass-emails/${item.id}`)}
                          onDelete={draft ? () => setDeleteId(item.id) : undefined}
                        >
                          <IconButton size="small" icon={RiPencilLine} aria-label={`Edit and resend ${item.subject}`} onClick={() => router.push(`/clubs/${clubId}/mass-emails/compose?editId=${item.id}`)} />
                          {(draft || item.status === "Failed") && (
                            <IconButton size="small" icon={RiSendPlaneLine} aria-label={`${draft ? "Send" : "Retry"} ${item.subject}`} onClick={() => setSendId(item.id)} />
                          )}
                        </SaRowActions>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </SaTableCard>
        )}
      </div>

      <AlertModal
        open={!!deleteId}
        icon={AlertTriangle}
        iconClassName="text-text-error-primary"
        title="Delete Email"
        description="Are you sure you want to delete this draft email?"
        confirmLabel={processing ? "Deleting..." : "Delete"}
        cancelLabel="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />

      <AlertModal
        open={!!sendId}
        icon={Send}
        iconClassName="text-primary"
        title="Send Email"
        description="Are you sure you want to send this email to all recipients?"
        confirmLabel={processing ? "Sending..." : "Send"}
        cancelLabel="Cancel"
        onConfirm={handleSend}
        onCancel={() => setSendId(null)}
      />

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
