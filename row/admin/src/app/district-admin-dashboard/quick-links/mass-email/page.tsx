"use client";

/**
 * V2 — Mass Email listing under the District Admin dashboard shell.
 * ---------------------------------------------------------------------------
 * Additive port of the V1 listing
 *   (src/app/districts/[id]/mass-emails/page.tsx)
 * with V2 conventions:
 *   - districtId from useAuth().selectedDistrictId (no /districts/[id] param).
 *   - Back honours ?returnTo=; falls back to the quick-links landing.
 *   - Compose / View / Edit carry returnTo = THIS listing URL (with its live
 *     status/search/page filters) so Save/Cancel/Back/Send land back here with
 *     the same filters applied.
 *   - ?yearId= (top-bar year) is forwarded through every navigation even
 *     though mass emails are NOT year-scoped.
 *   - Design palette: navy #17458f, gold #F7A81B, slate borders/text,
 *     rounded-2lg white cards, navy table header w/ gold underline.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  getDistrictMassEmailList, deleteDistrictMassEmail, sendDistrictMassEmail, getDistrict,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AlertTriangle, Send } from "@/components/icons";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiEyeLine, RiPencilLine, RiSendPlaneLine } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import { appLocale } from "@/lib/appFormat";
import Pagination from "@/components/Pagination";
const BASE = "/district-admin-dashboard/quick-links/mass-email";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

interface MassEmailItem {
  id: number; subject: string; status: string; recipientType: number;
  totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string;
}

export default function DistrictAdminMassEmailListPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");

  const [districtNumber, setDistrictNumber] = useState("");
  const [items, setItems] = useState<MassEmailItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(searchParams.get("page") ? Number(searchParams.get("page")) : 1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [sendId, setSendId] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const pageSize = 20;
  // A mass email carries no Rotary year; sending one is a current-year action.
  const { years: rotaryYears, currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule
  // alone kept Add and Edit on screen while a past year was selected, which
  // reads as the year rule having failed. The list is not year-filtered —
  // nothing else on the screen changes, only the buttons.
  // `yearId` above is the picker, already read from the URL on this page.
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = rotaryYears.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYearless(rights, dCurrentYearId, isSuperAdmin)
    && isCurrentYearSelected(Number(yearId ?? "") || 0, dCurrentYearId, rights);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  // Current listing URL (with live filters) — passed to child pages as
  // returnTo so Save/Cancel/Back/Send return here with the same filters.
  const selfReturn = withSearch(BASE, {
    status: statusFilter || null,
    search: searchQuery || null,
    page: page > 1 ? String(page) : null,
    yearId,
  });

  const goBack = () => router.push(withSearch(returnTo || "/district-admin-dashboard/quick-links", { yearId }));

  useEffect(() => {
    if (!districtId) return;
    getDistrict(districtId).then((d) => setDistrictNumber(d.districtNumber)).catch(() => {});
  }, [districtId]);

  const fetchList = useCallback(async () => {
    if (!districtId) { setLoading(false); return; }
    setLoading(true);
    try {
      const p: Record<string, any> = { page, pageSize };
      if (statusFilter) p.status = statusFilter;
      if (searchQuery) p.search = searchQuery;
      const res = await getDistrictMassEmailList(districtId, p);
      setItems(res.items); setTotalCount(res.totalCount);
    } catch { setErrorMessage("Failed to load mass emails."); }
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

  const getStatusBadge = (status: string) => (
    <AgPill tone={status === "Sent" ? "good" : status === "Failed" ? "bad" : status === "Sending" ? "info" : "neutral"}>{status}</AgPill>
  );

  const getRecipientTypeLabel = (type: number) => {
    switch (type) { case 1: return "All Members"; case 2: return "Clubs"; case 3: return "Subgroups"; default: return "–"; }
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  if (!districtId) return null;

  const sentOnPage = items.filter((x) => x.status !== "Draft");
  const delivered = sentOnPage.reduce((n, x) => n + x.sentCount, 0);
  const failed = sentOnPage.reduce((n, x) => n + x.failedCount, 0);
  const drafts = items.filter((x) => x.status === "Draft").length;
  const compose = () => router.push(withSearch(`${BASE}/compose`, { returnTo: selfReturn, yearId }));
  const view = (id: number) => router.push(withSearch(`${BASE}/${id}`, { returnTo: selfReturn, yearId }));

  return (
    <ProtectedRoute>
      <AgPage>
        {!canManage && <ViewOnlyBadge currentYearOnly={currentYearLabel} />}

        <AgHero
          chips={<>
            <HeroChip dot="#4ADE80">Quick Links</HeroChip>
            {districtNumber && <HeroChip>District {districtNumber}</HeroChip>}
            {statusFilter && <HeroChip>{statusFilter}</HeroChip>}
          </>}
          title="Mass Email"
          lead="Bulk emails to all district members, chosen clubs or sub groups. Drafts can be edited and sent later."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</Button>
              {canManage && <Button leadingIcon={RiAddLine} onClick={compose}>New email</Button>}
            </div>
          }
        >
          <HeroTile label="Emails" value={loading ? "..." : totalCount.toLocaleString(appLocale())} sub={statusFilter ? `${statusFilter} only` : "All statuses"} />
          <HeroTile label="Delivered" value={loading ? "..." : delivered.toLocaleString(appLocale())} sub="Emails on this page" />
          <HeroTile label="Failed" value={loading ? "..." : failed.toLocaleString(appLocale())} sub="Emails on this page" />
          <HeroTile label="Drafts" value={loading ? "..." : drafts} sub="Not sent yet, on this page" />
        </AgHero>

        <AgCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl aria-label="Status" selectedKeys={[statusFilter || "all"]}
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) { setStatusFilter(k === "all" ? "" : String(k)); setPage(1); } }}>
              {["all", "Draft", "Sending", "Sent", "Failed"].map((k) => <SegmentedControlItem key={k} id={k}>{k === "all" ? "All" : k}</SegmentedControlItem>)}
            </SegmentedControl>
            <SearchField aria-label="Search by subject" placeholder="Search by subject" className="w-full sm:w-[280px]"
              value={searchQuery} onChange={(v) => { setSearchQuery(v); setPage(1); }} />
          </div>

          {loading ? (
            <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: 6 }, (_, n) => <Skeleton key={n} className="h-11 rounded-lg" />)}</div>
          ) : items.length === 0 ? (
            <div className="rounded-2lg border border-dashed border-border-primary p-8">
              <p className="m-0 text-headline-semibold text-text-primary">{statusFilter || searchQuery ? "No emails match" : "No mass emails yet"}</p>
              <p className="m-0 mt-1 max-w-[520px] text-body-regular text-text-secondary">
                {statusFilter || searchQuery ? "Try another status or search." : "Write one to all district members, to chosen clubs or to a sub group."}
              </p>
              {canManage && !statusFilter && !searchQuery && <div className="mt-4"><Button leadingIcon={RiAddLine} onClick={compose}>New email</Button></div>}
            </div>
          ) : (
            <AgTable label="Mass emails">
              <thead><tr>
                <th className={agTh}>Subject</th>
                <th className={agTh}>Status</th>
                <th className={agTh}>Recipients</th>
                <th className={cx(agTh, "text-end")}>Sent</th>
                <th className={cx(agTh, "text-end")}>Failed</th>
                <th className={agTh}>Created</th>
                <th className={agTh}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {items.map((item) => {
                  const draft = item.status === "Draft";
                  return (
                    <tr key={item.id}>
                      <td className={cx(agTd, "max-w-[280px]")}>
                        <button type="button" onClick={() => view(item.id)} title={item.subject}
                          className="block max-w-full truncate text-start text-body-semibold text-text-primary hover:underline">{item.subject}</button>
                      </td>
                      <td className={agTd}>{getStatusBadge(item.status)}</td>
                      <td className={cx(agTd, "whitespace-nowrap")}><span className="tabular-nums">{item.totalRecipients}</span> <span className="text-text-tertiary">{getRecipientTypeLabel(item.recipientType)}</span></td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{draft ? <span className="text-text-tertiary">-</span> : item.sentCount}</td>
                      <td className={cx(agTd, "text-end tabular-nums", !draft && item.failedCount > 0 && "text-text-error-primary")}>{draft ? <span className="text-text-tertiary">-</span> : item.failedCount}</td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{new Date(item.createdDate).toLocaleDateString(appLocale())}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <span className="inline-flex gap-1">
                          <Button size="small" variant="secondary" iconOnly leadingIcon={RiEyeLine} aria-label={`View ${item.subject}`} onClick={() => view(item.id)} />
                          {canManage && draft && (
                            <>
                              <Button size="small" variant="secondary" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${item.subject}`}
                                onClick={() => router.push(withSearch(`${BASE}/compose`, { editId: String(item.id), returnTo: selfReturn, yearId }))} />
                              <Button size="small" variant="secondary" iconOnly leadingIcon={RiSendPlaneLine} aria-label={`Send ${item.subject}`} onClick={() => setSendId(item.id)} />
                              <Button size="small" variant="secondary" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${item.subject}`} onClick={() => setDeleteId(item.id)} />
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          )}

          {totalPages > 1 && (
            <div className="mt-4 border-t border-separator-border pt-3"><Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setPage} /></div>
          )}
        </AgCard>
      </AgPage>

      <AlertModal
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        icon={AlertTriangle}
        iconClassName="text-text-error-primary"
        title="Delete Email"
        description="Are you sure you want to delete this draft email? This action cannot be undone."
        confirmLabel={processing ? "Deleting..." : "Delete"}
        confirmClassName="bg-button-danger text-text-white"
        cancelLabel="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
      <AlertModal
        open={!!sendId}
        onOpenChange={(o) => !o && setSendId(null)}
        icon={Send}
        iconClassName="text-text-primary"
        title="Send Email"
        description="Send this email to all recipients now?"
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
