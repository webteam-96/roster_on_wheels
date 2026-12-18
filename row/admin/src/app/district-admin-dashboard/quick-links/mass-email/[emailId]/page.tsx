"use client";

import DOMPurify from "dompurify";

/**
 * V2 — Mass Email detail (read-only preview) under the District Admin shell.
 * ---------------------------------------------------------------------------
 * Additive port of the V1 detail
 *   (src/app/districts/[id]/mass-emails/[emailId]/page.tsx)
 * with V2 conventions:
 *   - districtId from useAuth().selectedDistrictId (no /districts/[id] param).
 *   - Back honours ?returnTo=; falls back to the Mass Email listing.
 *   - Header actions: Edit (Draft only → compose?editId=), Send (Draft only),
 *     Delete. Draft edit/send/delete + Failed retry all funnel through send/delete.
 *   - ?yearId= is forwarded through every navigation.
 *   - Body is rendered as HTML (rich text from the quill compose editor).
 *   - Design palette: navy #17458f, gold #F7A81B, slate borders/text.
 */

import { useState, useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  getDistrictMassEmailDetail, sendDistrictMassEmail, deleteDistrictMassEmail, getDistrict,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import ProtectedRoute from "@/components/ProtectedRoute";
import CampaignTrackingCard from "@/components/comms/CampaignTrackingCard";
import ResendNonOpenersCard from "@/components/comms/ResendNonOpenersCard";
import { Send, AlertTriangle } from "@/components/icons";
import Pagination from "@/components/Pagination";
import { RiArrowLeftLine, RiDeleteBinLine, RiPencilLine, RiSendPlaneLine } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button as BButton } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";

import { appLocale } from "@/lib/appFormat";
const BASE = "/district-admin-dashboard/quick-links/mass-email";
const REC_PAGE = 25;

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

interface Recipient { memberId: number; memberName: string; email: string; status: string; sentDate: string | null; errorMessage: string | null; }
interface MassEmailDetail {
  id: number; recipientType: number; fkSubgroupId: number | null;
  subgroupName: string | null; fromName: string; replyName: string | null;
  replyEmail: string | null; subject: string; emailBody: string | null;
  status: string; totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string; recipients: Recipient[];
}

export default function DistrictAdminMassEmailDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const emailId = Number(params.emailId);
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");

  // A mass email carries no Rotary year of its own, so sending or deleting one
  // needs CURRENT-year rights — the same rule the listing uses.
  // ⚠️ Only the Send and Delete buttons hang off this. The email itself stays
  // readable in every year: this page is the only way to see who it went to.
  const { years: rotaryYears, currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(rights, dCurrentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    rotaryYears.find((y) => y.id === dCurrentYearId)?.yearLabel ?? "";

  const goBack = () => router.push(withSearch(returnTo || BASE, { yearId }));

  const [detail, setDetail] = useState<MassEmailDetail | null>(null);
  const [districtName, setDistrictName] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recPage, setRecPage] = useState(1);

  useEffect(() => {
    if (!districtId) return;
    async function load() {
      try {
        const [d, emailDetail] = await Promise.all([getDistrict(districtId), getDistrictMassEmailDetail(districtId, emailId)]);
        setDistrictName(`District ${d.districtNumber}`); setDetail(emailDetail);
      } catch { setErrorMessage("Failed to load email details."); }
      setLoading(false);
    }
    load();
  }, [districtId, emailId]);

  const handleSend = async () => {
    setProcessing(true); setConfirmSend(false);
    try {
      await sendDistrictMassEmail(districtId, emailId);
      setSuccessMessage("Email is being sent.");
      setTimeout(async () => { try { const updated = await getDistrictMassEmailDetail(districtId, emailId); setDetail(updated); } catch {} }, 2000);
    } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to send."); }
    setProcessing(false);
  };

  const handleDelete = async () => {
    setProcessing(true); setConfirmDelete(false);
    try {
      await deleteDistrictMassEmail(districtId, emailId);
      setSuccessMessage("Email deleted successfully.");
      setTimeout(goBack, 1000);
    } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to delete."); setProcessing(false); }
  };

  const statusTone = (status: string) => (status === "Sent" ? "good" : status === "Failed" ? "bad" : status === "Sending" ? "info" : "neutral") as "good" | "bad" | "info" | "neutral";
  const getRecipientTypeLabel = (type: number) => {
    switch (type) { case 1: return "All Members"; case 2: return "Clubs"; case 3: return "Subgroups"; default: return "-"; }
  };

  if (!districtId) return null;
  if (loading) return (
    <AgPage>
      <Skeleton className="h-[260px] rounded-2lg" />
      <Skeleton className="h-[320px] rounded-2lg" />
    </AgPage>
  );
  if (!detail) return (
    <AgPage>
      <AgCard>
        <div className="flex flex-col items-start gap-3 p-4">
          <p className="m-0 text-headline-semibold text-text-primary">Email not found</p>
          <p className="m-0 text-body-regular text-text-secondary">It may have been deleted. Go back to the list to pick another email.</p>
          <BButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back to mass email</BButton>
        </div>
      </AgCard>
    </AgPage>
  );

  const isDraft = detail.status === "Draft";
  const fmt = (n: number) => n.toLocaleString(appLocale());
  const notDelivered = Math.max(0, detail.totalRecipients - detail.sentCount - detail.failedCount);
  const when = new Date(detail.sentDate || detail.createdDate).toLocaleString(appLocale());
  const shown = detail.recipients.slice((recPage - 1) * REC_PAGE, recPage * REC_PAGE);
  const recPages = Math.max(1, Math.ceil(detail.recipients.length / REC_PAGE));

  return (
    <ProtectedRoute>
      {/* Only a draft has anything to act on. A sent email is read-only for
          everybody, so the badge there would explain an absence that is not
          about years at all. */}
      {!canManage && isDraft && (
        <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
      )}

      <AgPage>
        <AgHero
          chips={<>
            <HeroChip dot={detail.status === "Sent" ? "#4ADE80" : undefined}>{detail.status}</HeroChip>
            <HeroChip>{getRecipientTypeLabel(detail.recipientType)}{detail.subgroupName ? `: ${detail.subgroupName}` : ""}</HeroChip>
            {districtName && <HeroChip>{districtName}</HeroChip>}
          </>}
          title={detail.subject}
          lead={`From ${detail.fromName}. ${detail.sentDate ? "Sent" : "Created"} ${when}.`}
          action={
            <div className="flex flex-wrap gap-2">
              <BButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</BButton>
              {canManage && isDraft && (<>
                <BButton variant="secondary" leadingIcon={RiPencilLine}
                  onClick={() => router.push(withSearch(`${BASE}/compose`, { editId: String(detail.id), returnTo, yearId }))}>Edit</BButton>
                <BButton variant="secondary" leadingIcon={RiDeleteBinLine} onClick={() => setConfirmDelete(true)} disabled={processing}>Delete</BButton>
                <BButton leadingIcon={RiSendPlaneLine} onClick={() => setConfirmSend(true)} disabled={processing}>{processing ? "Working..." : "Send"}</BButton>
              </>)}
            </div>
          }
        >
          <HeroTile label="Recipients" value={fmt(detail.totalRecipients)} sub={getRecipientTypeLabel(detail.recipientType)} />
          {isDraft ? (
            <HeroTile label="Status" value="Draft" sub="Not sent yet" />
          ) : (<>
            <HeroTile label="Sent" value={fmt(detail.sentCount)} sub={detail.totalRecipients ? `${Math.round((detail.sentCount / detail.totalRecipients) * 100)}% delivered` : undefined} />
            <HeroTile label="Failed" value={fmt(detail.failedCount)} sub={notDelivered ? `${fmt(notDelivered)} not delivered yet` : "None pending"} />
          </>)}
        </AgHero>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <AgCard className="min-w-0 lg:col-span-8">
            <AgSectionHead title="Message" />
            <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              <div className="min-w-0"><dt className="text-caption-1-medium text-text-secondary">From</dt><dd className="m-0 truncate text-body-medium text-text-primary">{detail.fromName}</dd></div>
              <div className="min-w-0"><dt className="text-caption-1-medium text-text-secondary">Reply to</dt><dd className="m-0 truncate text-body-medium text-text-primary">{detail.replyEmail ? `${detail.replyName || detail.replyEmail} <${detail.replyEmail}>` : "-"}</dd></div>
              <div className="min-w-0"><dt className="text-caption-1-medium text-text-secondary">Recipients</dt><dd className="m-0 text-body-medium text-text-primary">{fmt(detail.totalRecipients)} ({getRecipientTypeLabel(detail.recipientType)}{detail.subgroupName ? `: ${detail.subgroupName}` : ""})</dd></div>
              <div className="min-w-0"><dt className="text-caption-1-medium text-text-secondary">Date</dt><dd className="m-0 text-body-medium tabular-nums text-text-primary">{when}</dd></div>
            </dl>
            {detail.emailBody && (
              <div
                className={
                  "mt-5 rounded-2lg border border-separator-border bg-background-secondary-default p-5 prose prose-sm max-w-none wrap-break-word " +
                  "wrap-anywhere **:max-w-full [&_img]:h-auto " +
                  "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:break-all"
                }
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(detail.emailBody) }}
              />
            )}
          </AgCard>

          <AgCard className="min-w-0 lg:col-span-4">
            <AgSectionHead title="Delivery" />
            {isDraft ? (
              <div className="rounded-2lg border border-dashed border-border-primary p-5">
                <p className="m-0 text-body-semibold text-text-primary">Not sent yet</p>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">Delivery figures appear here once the email is sent.</p>
              </div>
            ) : (
              <AgShareBar metric="recipients" total={fmt(detail.totalRecipients)} items={[
                { id: "sent", name: "Sent", value: detail.sentCount, display: fmt(detail.sentCount) },
                { id: "failed", name: "Failed", value: detail.failedCount, display: fmt(detail.failedCount) },
                { id: "pending", name: "Not delivered", value: notDelivered, display: fmt(notDelivered) },
              ].filter((i) => i.value > 0)} />
            )}
          </AgCard>
        </div>

        <CampaignTrackingCard scope="districts" ownerId={districtId} emailId={emailId} />

        {canManage && detail.status === "Sent" && (
          <ResendNonOpenersCard scope="districts" ownerId={districtId} emailId={emailId} subject={detail.subject} onError={setErrorMessage}
            onResent={(id) => router.push(withSearch(`${BASE}/${id}`, { returnTo, yearId }))} />
        )}

        <AgCard>
          <AgSectionHead title={`Recipients (${fmt(detail.recipients.length)})`} />
          {detail.recipients.length === 0 ? (
            <p className="m-0 rounded-2lg border border-dashed border-border-primary p-6 text-body-regular text-text-secondary">No recipients.</p>
          ) : (<>
            <AgTable label="Recipients">
              <thead><tr>
                <th className={agTh}>Name</th><th className={agTh}>Email</th><th className={agTh}>Status</th>
                <th className={agTh}>Sent date</th><th className={agTh}>Error</th>
              </tr></thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={`${r.memberId}-${i}`}>
                    <td className={agTd}>
                      <span className="flex items-center gap-2.5">
                        <Avatar size="sm" initials={(r.memberName || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("")} alt="" />
                        <span className="text-body-semibold">{r.memberName}</span>
                      </span>
                    </td>
                    <td className={cx(agTd, "max-w-[260px] truncate text-text-secondary")} title={r.email || undefined}>{r.email || "No email"}</td>
                    <td className={agTd}><AgPill tone={statusTone(r.status)}>{r.status}</AgPill></td>
                    <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{r.sentDate ? new Date(r.sentDate).toLocaleString(appLocale()) : "-"}</td>
                    <td className={cx(agTd, "max-w-[220px] truncate", r.errorMessage ? "text-text-error-primary" : "text-text-tertiary")} title={r.errorMessage || undefined}>{r.errorMessage || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
            {recPages > 1 && (
              <div className="mt-4 border-t border-separator-border pt-3">
                <Pagination page={recPage} totalPages={recPages} totalCount={detail.recipients.length} pageSize={REC_PAGE} onPageChange={setRecPage} />
              </div>
            )}
          </>)}
        </AgCard>
      </AgPage>

      <AlertModal
        open={confirmSend}
        onOpenChange={(o) => !o && setConfirmSend(false)}
        icon={Send}
        iconClassName="text-ink"
        title="Send Email"
        description="Send this email to all recipients now?"
        confirmLabel="Send"
        cancelLabel="Cancel"
        onConfirm={handleSend}
        onCancel={() => setConfirmSend(false)}
      />
      <AlertModal
        open={confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(false)}
        icon={AlertTriangle}
        iconClassName="text-red-500"
        title="Delete Email"
        description="Are you sure you want to delete this draft email? This action cannot be undone."
        confirmLabel="Delete"
        confirmClassName="bg-red-600 text-white hover:bg-red-700"
        cancelLabel="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
