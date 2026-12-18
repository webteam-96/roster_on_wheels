"use client";

/**
 * Club Admin · Communication → Mass Email (V2, inside the club-admin shell).
 * Rendered inline as a tab of the Communication page. Compose / Edit / View route
 * to the sibling pages under /club-admin-dashboard/communication/mass-email/*.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { useRouter } from "@/lib/curtainRouter";
import { getMassEmailList, deleteMassEmail, sendMassEmail } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useSearchParams } from "next/navigation";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiAddLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { RowMenu } from "./commsUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Send, AlertTriangle } from "@/components/icons";

import { appLocale } from "@/lib/appFormat";
const BASE = "/club-admin-dashboard/communication/mass-email";
const RETURN_TO = "/club-admin-dashboard/communication?tab=massemail";
// Last loaded page per filter, so revisiting the tab shows the table at once and refreshes quietly.
const listCache = new Map<string, { items: MassEmailItem[]; total: number }>();

interface MassEmailItem {
  id: number; subject: string; status: string; recipientType: number;
  totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string;
}

export default function MassEmailSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const router = useRouter();
  // Mass emails carry NO Rotary year — sending one is a current-year action.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule alone
  // kept Add and Edit on screen while a past year was selected, which reads as
  // the year rule having failed. The list is not year-filtered — nothing else
  // on the screen changes, only the buttons.
  // Both hooks are called unconditionally: folding them into the || would skip
  // one whenever the URL carries a year, which React counts as a hook-order
  // change and crashes on.
  const yearParams = useSearchParams();
  const yearCache = useClubAdminCache();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || yearCache.yearId || 0;
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = isClubAdmin
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [items, setItems] = useState<MassEmailItem[]>(() => listCache.get(`${clubId}:1::`)?.items ?? []);
  const [totalCount, setTotalCount] = useState(() => listCache.get(`${clubId}:1::`)?.total ?? 0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(() => !listCache.has(`${clubId}:1::`));
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [sendId, setSendId] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const pageSize = 20;

  const go = (path: string) => router.push(`${path}?returnTo=${encodeURIComponent(RETURN_TO)}`);

  const fetchList = useCallback(async () => {
    if (!clubId) { setLoading(false); return; }
    const ck = `${clubId}:${page}:${statusFilter}:${searchQuery}`;
    const hit = listCache.get(ck);
    if (hit) { setItems(hit.items); setTotalCount(hit.total); }
    setLoading(!hit);
    try {
      const p: Record<string, any> = { page, pageSize };
      if (statusFilter) p.status = statusFilter;
      if (searchQuery) p.search = searchQuery;
      const res = await getMassEmailList(clubId, p);
      setItems(res.items); setTotalCount(res.totalCount); listCache.set(ck, { items: res.items, total: res.totalCount });
    } catch { setErrorMessage("Failed to load mass emails."); }
    setLoading(false);
  }, [clubId, page, statusFilter, searchQuery]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteId) return; setProcessing(true);
    try { await deleteMassEmail(clubId, deleteId); setSuccessMessage("Email deleted successfully."); setDeleteId(null); fetchList(); }
    catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to delete."); setDeleteId(null); }
    setProcessing(false);
  };
  const handleSend = async () => {
    if (!sendId) return; setProcessing(true);
    try { await sendMassEmail(clubId, sendId); setSuccessMessage("Email is being sent."); setSendId(null); fetchList(); }
    catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to send."); setSendId(null); }
    setProcessing(false);
  };

  const statusBadge = (status: string) => {
    const map: Record<string, ChipColor> = { Draft: "neutral", Sending: "blue", Sent: "lime", Failed: "rose" };
    return <Chip variant="bold" color={map[status] || map.Draft}>{status}</Chip>;
  };
  const recipientLabel = (t: number) => (t === 1 ? "All Members" : t === 2 ? "Subgroup" : t === 3 ? "Selected" : t === 4 ? "Contact groups" : "–");
  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-separator-border px-6 pb-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 text-headline-semibold text-text-primary">Mass email</h2>
              <Chip variant="bold" color="neutral" className="tabular-nums">{totalCount}</Chip>
            </div>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Bulk emails to members, subgroups or picked people. Drafts can be edited and sent later.</p>
          </div>
          {canManage && (
            <Button size="small" onClick={() => go(`${BASE}/compose`)} leadingIcon={RiAddLine}>New email</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField aria-label="Search by subject" size="small" className="min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-auto" value={searchQuery} onChange={(v) => { setSearchQuery(v); setPage(1); }} placeholder="Search by subject" />
          <Select
            aria-label="Filter by status"
            size="sm"
            className="w-40"
            selectedKey={statusFilter || "all"}
            onSelectionChange={(k) => { if (k == null) return; const v = String(k); setStatusFilter(v === "all" ? "" : v); setPage(1); }}
          >
            <SelectItem id="all">All statuses</SelectItem>
            <SelectItem id="Draft">Draft</SelectItem>
            <SelectItem id="Sending">Sending</SelectItem>
            <SelectItem id="Sent">Sent</SelectItem>
            <SelectItem id="Failed">Failed</SelectItem>
          </Select>
        </div>
      </div>

      {!canManage && (
        <ViewOnlyBadge currentYearOnly={currentYearLabel} className="mx-6 mt-4" />
      )}

      <div className="p-6">
      {loading ? (
        <SkeletonText lines={6} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="m-0 text-headline-semibold text-text-primary">{statusFilter || searchQuery ? "Nothing matches this filter" : "No mass emails yet"}</p>
          <p className="m-0 max-w-md text-body-regular text-text-secondary">
            {statusFilter || searchQuery ? "Try another status or clear the search." : "Write one email and send it to all members, a subgroup or the people you pick. Each recipient uses one email credit."}
          </p>
          {canManage && !statusFilter && !searchQuery && (
            <Button size="small" variant="secondary" onClick={() => go(`${BASE}/compose`)} leadingIcon={RiAddLine}>Compose the first email</Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className={stackOnMobile}><AgTable label="Mass emails">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Subject</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Recipients</th>
                <th scope="col" className={cx(agTh, "text-end")}>Sent</th>
                <th scope="col" className={cx(agTh, "text-end")}>Failed</th>
                <th scope="col" className={agTh}>Created</th>
                {canManage && <th scope="col" className={cx(agTh, "text-end")}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className={cx(agTd, "max-w-[320px] truncate font-medium")} title={item.subject}>{item.subject}</td>
                  <td className={agTd}>{statusBadge(item.status)}</td>
                  <td className={cx(agTd, "whitespace-nowrap")}><span className="tabular-nums">{item.totalRecipients}</span> <span className="text-text-tertiary">{recipientLabel(item.recipientType)}</span></td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{item.status !== "Draft" ? item.sentCount : <span className="text-text-tertiary">–</span>}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{item.status !== "Draft" ? (item.failedCount > 0 ? <span className="text-text-error-primary">{item.failedCount}</span> : <span className="text-text-secondary">0</span>) : <span className="text-text-tertiary">–</span>}</td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{new Date(item.createdDate).toLocaleDateString(appLocale())}</td>
                  {canManage && (
                    <td className={cx(agTd, "text-end")}>
                      <RowMenu items={[
                        { label: "View", onSelect: () => go(`${BASE}/${item.id}`) },
                        item.status === "Draft" && { label: "Edit", onSelect: () => router.push(`${BASE}/compose?editId=${item.id}&returnTo=${encodeURIComponent(RETURN_TO)}`) },
                        item.status === "Draft" && { label: "Send", onSelect: () => setSendId(item.id) },
                        item.status === "Draft" && { label: "Delete", onSelect: () => setDeleteId(item.id), danger: true },
                      ]} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </AgTable></div>
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="m-0 text-body-medium text-text-secondary">
                Showing {(page - 1) * pageSize + 1}-{Math.min(page * pageSize, totalCount)} of {totalCount}
              </p>
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </div>
          )}
        </div>
      )}
      </div>

      <AlertModal open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)} icon={AlertTriangle} iconClassName="text-red-500"
        title="Delete Email" description="Delete this draft email? This cannot be undone."
        confirmLabel={processing ? "Deleting..." : "Delete"} confirmClassName="bg-red-600 text-white hover:bg-red-700"
        cancelLabel="Cancel" onConfirm={handleDelete} onCancel={() => setDeleteId(null)} />
      <AlertModal open={!!sendId} onOpenChange={(o) => !o && setSendId(null)} icon={Send} iconClassName="text-ink"
        title="Send Email" description="Send this email to all recipients now?"
        confirmLabel={processing ? "Sending..." : "Send"} cancelLabel="Cancel" onConfirm={handleSend} onCancel={() => setSendId(null)} />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </AgCard>
  );
}
