"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrictMassEmailList, deleteDistrictMassEmail, sendDistrictMassEmail, getDistrict } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/base/badges/chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SearchBox from "@/components/SearchBox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { MoreHorizontal, Eye, Pencil, Trash2, Send, AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import Pagination from "@/components/Pagination";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
interface MassEmailItem {
  id: number; subject: string; status: string; recipientType: number;
  totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string;
}

export default function DistrictMassEmailsPage() {
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [districtName, setDistrictName] = useState("");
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

  useEffect(() => { async function f() { try { const d = await getDistrict(districtId); setDistrictName(`District ${d.districtNumber}`); } catch {} } f(); }, [districtId]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const p: Record<string, any> = { page, pageSize };
      if (statusFilter) p.status = statusFilter;
      if (searchQuery) p.search = searchQuery;
      const res = await getDistrictMassEmailList(districtId, p);
      setItems(res.items); setTotalCount(res.totalCount);
    } catch {}
    setLoading(false);
  }, [districtId, page, statusFilter, searchQuery]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteId) return; setProcessing(true);
    try { await deleteDistrictMassEmail(districtId, deleteId); setSuccessMessage("Email deleted successfully."); setDeleteId(null); fetchList(); }
    catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to delete."); setDeleteId(null); }
    setProcessing(false);
  };

  const handleSend = async () => {
    if (!sendId) return; setProcessing(true);
    try { await sendDistrictMassEmail(districtId, sendId); setSuccessMessage("Email is being sent."); setSendId(null); fetchList(); }
    catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to send."); setSendId(null); }
    setProcessing(false);
  };

  const getStatusBadge = (status: string) => {
    const color = ({ Draft: "gray", Sending: "blue", Sent: "lime", Failed: "rose" } as const)[status as "Draft"] ?? "gray";
    return <Chip variant="caption" color={color}>{status}</Chip>;
  };

  const getRecipientTypeLabel = (type: number) => { switch (type) { case 1: return "All Members"; case 2: return "Subgroup"; case 3: return "Selected"; case 4: return "Contact groups"; default: return "Unknown"; } };
  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip><HeroChip>{statusFilter || "All statuses"}</HeroChip></>}
          title="Mass emails"
          lead="Bulk emails the district sends to its members, with delivery counts for each send."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</AgButtonLink>{canManage && <AgButtonLink href={`/districts/${districtId}/mass-emails/compose`} size="small">Compose email</AgButtonLink>}</div>}
        >
          <HeroTile label="Emails" value={loading ? "..." : totalCount.toLocaleString()} sub={statusFilter ? `with status ${statusFilter}` : "drafts and sends"} />
          <HeroTile label="Delivered" value={loading ? "..." : items.reduce((t, i) => t + (i.status !== "Draft" ? i.sentCount : 0), 0).toLocaleString()} sub={totalPages > 1 ? "on this page" : "messages sent"} />
          <HeroTile label="Failed" value={loading ? "..." : items.reduce((t, i) => t + (i.status !== "Draft" ? i.failedCount : 0), 0).toLocaleString()} sub={totalPages > 1 ? "on this page" : "need a retry"} />
        </AgHero>

        <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-48">
            <Select value={statusFilter || "all"} onValueChange={(v) => { setStatusFilter(v === "all" ? "" : v); setPage(1); }}>
              <SelectTrigger aria-label="Status"><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All Statuses</SelectItem><SelectItem value="Draft">Draft</SelectItem><SelectItem value="Sending">Sending</SelectItem><SelectItem value="Sent">Sent</SelectItem><SelectItem value="Failed">Failed</SelectItem></SelectContent>
            </Select>
          </div>
          <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Search by subject..." className="w-full sm:max-w-sm" />
        </div>

        {loading ? <ListSkeleton /> : items.length === 0 ? (
          <EmptyCard title={searchQuery || statusFilter ? "No email matches" : "No mass emails yet"} text={searchQuery || statusFilter ? "Clear the search or status to see every email." : "Compose an email, choose who gets it (all members, club officers or a sub group), then send it or keep it as a draft."} action={canManage && !searchQuery && !statusFilter ? <AgButtonLink href={`/districts/${districtId}/mass-emails/compose`} size="small">Compose email</AgButtonLink> : undefined} />
        ) : (
          <>
            <AgTable label="Mass emails">
              <thead><tr>
                <th className={agTh}>Subject</th><th className={agTh}>Status</th><th className={agTh}>Recipients</th><th className={`${agTh} text-end`}>Sent</th><th className={`${agTh} text-end`}>Failed</th><th className={`${agTh} text-end`}>Not delivered</th><th className={agTh}>Date</th>
                {canManage && <th className={`${agTh} w-12`}><span className="sr-only">Actions</span></th>}
              </tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className={`${agTd} min-w-[220px] max-w-[320px] truncate font-medium`}>{item.subject}</td>
                    <td className={agTd}>{getStatusBadge(item.status)}</td>
                    <td className={`${agTd} whitespace-nowrap`}><span className="tabular-nums">{item.totalRecipients}</span> <span className="text-text-secondary">({getRecipientTypeLabel(item.recipientType)})</span></td>
                    <td className={`${agTd} text-end tabular-nums`}>{item.status !== "Draft" ? <span className="text-status-lime-text">{item.sentCount}</span> : "–"}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{item.status !== "Draft" ? (item.failedCount > 0 ? <span className="text-status-rose-text">{item.failedCount}</span> : "0") : "–"}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{item.status !== "Draft" ? <span className="text-status-yellow-text">{Math.max(0, item.totalRecipients - item.sentCount - item.failedCount)}</span> : "–"}</td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{item.sentDate ? new Date(item.sentDate).toLocaleDateString(appLocale()) : new Date(item.createdDate).toLocaleDateString(appLocale())}</td>
                    {canManage && (
                      <td className={agTd}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/mass-emails/${item.id}`)}><Eye className="mr-2 h-4 w-4" /> View</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/mass-emails/compose?editId=${item.id}`)}><Pencil className="mr-2 h-4 w-4" /> Edit & Resend</DropdownMenuItem>
                            {item.status === "Draft" && <>
                              <DropdownMenuItem onClick={() => setSendId(item.id)}><Send className="mr-2 h-4 w-4" /> Send</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setDeleteId(item.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </>}
                            {item.status === "Failed" && <DropdownMenuItem onClick={() => setSendId(item.id)}><Send className="mr-2 h-4 w-4" /> Retry</DropdownMenuItem>}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </AgTable>
            {totalPages > 1 && <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setPage} />}
          </>
        )}
      </AgPage>

      <AlertModal open={!!deleteId} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Email" description="Are you sure you want to delete this draft email?" confirmLabel={processing ? "Deleting..." : "Delete"} cancelLabel="Cancel" onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
      <AlertModal open={!!sendId} icon={Send} iconClassName="text-primary" title="Send Email" description="Are you sure you want to send this email to all recipients?" confirmLabel={processing ? "Sending..." : "Send"} cancelLabel="Cancel" onConfirm={handleSend} onCancel={() => setSendId(null)} />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
