"use client";

import DOMPurify from "dompurify";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrictMassEmailDetail, sendDistrictMassEmail, getDistrict } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { RefreshCw, CheckCircle2, XCircle, Clock } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import CampaignTrackingCard from "@/components/comms/CampaignTrackingCard";
import ResendNonOpenersCard from "@/components/comms/ResendNonOpenersCard";
import { AgPage, AgCard, AgSectionHead, AgProgress, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

import { appLocale } from "@/lib/appFormat";
interface MassEmailDetail {
  id: number; recipientType: number; fkSubgroupId: number | null;
  subgroupName: string | null; fromName: string; replyName: string | null;
  replyEmail: string | null; subject: string; emailBody: string | null;
  status: string; totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string; recipients: Recipient[];
}
interface Recipient { memberId: number; memberName: string; email: string; status: string; sentDate: string | null; errorMessage: string | null; }

export default function DistrictMassEmailViewPage() {
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const emailId = Number(params.emailId);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [detail, setDetail] = useState<MassEmailDetail | null>(null);
  const [districtName, setDistrictName] = useState("");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function load() {
      try {
        const [d, emailDetail] = await Promise.all([getDistrict(districtId), getDistrictMassEmailDetail(districtId, emailId)]);
        setDistrictName(`District ${d.districtNumber}`); setDetail(emailDetail);
      } catch { setErrorMessage("Failed to load email details."); }
      setLoading(false);
    }
    load();
  }, [districtId, emailId]);

  const handleRetry = async () => {
    setRetrying(true); setConfirmRetry(false);
    try { await sendDistrictMassEmail(districtId, emailId); setSuccessMessage("Retrying failed emails...");
      setTimeout(async () => { try { const updated = await getDistrictMassEmailDetail(districtId, emailId); setDetail(updated); } catch {} }, 2000);
    } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to retry."); }
    setRetrying(false);
  };

  const getStatusIcon = (status: string) => { switch (status) { case "Sent": return <CheckCircle2 className="h-4 w-4 text-status-lime-text" />; case "Failed": return <XCircle className="h-4 w-4 text-status-rose-text" />; default: return <Clock className="h-4 w-4 text-status-yellow-text" />; } };
  const getRecipientTypeLabel = (type: number) => { switch (type) { case 1: return "All Members"; case 2: return "Subgroup"; case 3: return "Selected Members"; case 4: return "Contact groups"; default: return "Unknown"; } };

  if (loading) return <AgPage><ListSkeleton /></AgPage>;
  if (!detail) return <AgPage><EmptyCard title="Email not found" text="It may have been deleted. Go back to the mass email list." action={<AgButtonLink href={`/districts/${districtId}/mass-emails`} size="small">Back to mass emails</AgButtonLink>} /></AgPage>;

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip><HeroChip>{detail.status}</HeroChip></>}
          title={detail.subject || "Mass email"}
          lead={`Sent to ${getRecipientTypeLabel(detail.recipientType).toLowerCase()}${detail.subgroupName ? ` (${detail.subgroupName})` : ""} on ${detail.sentDate ? new Date(detail.sentDate).toLocaleString(appLocale()) : new Date(detail.createdDate).toLocaleString(appLocale())}.`}
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/mass-emails`} variant="secondary" size="small">Back</AgButtonLink>{canManage && detail.status === "Failed" && <AgButton size="small" leadingIcon={RefreshCw} onClick={() => setConfirmRetry(true)} disabled={retrying}>{retrying ? "Retrying" : "Retry failed"}</AgButton>}</div>}
        >
          <HeroTile label="Recipients" value={detail.totalRecipients.toLocaleString()} sub={getRecipientTypeLabel(detail.recipientType)} />
          <HeroTile label="Sent" value={detail.status !== "Draft" ? detail.sentCount.toLocaleString() : "-"} sub={detail.status === "Draft" ? "not sent yet" : "delivered"} />
          <HeroTile label="Failed" value={detail.status !== "Draft" ? detail.failedCount.toLocaleString() : "-"} sub={detail.status !== "Draft" ? `${Math.max(0, detail.totalRecipients - detail.sentCount - detail.failedCount)} not delivered` : "not sent yet"} />
        </AgHero>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <AgCard className="lg:col-span-2">
            <AgSectionHead title="Message" hint={`From ${detail.fromName}${detail.replyEmail ? `, replies to ${detail.replyName || detail.replyEmail} <${detail.replyEmail}>` : ""}`} />
            {detail.emailBody ? <div
              className="prose prose-sm max-w-none wrap-anywhere rounded-lg bg-background-secondary-default p-4 text-body-regular text-text-primary [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
              // The body is the HTML the email was sent with; sanitized before rendering.
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(detail.emailBody) }}
            /> : <p className="m-0 text-body-regular text-text-secondary">This email has no body text.</p>}
          </AgCard>
          <AgCard>
            <AgSectionHead title="Delivery" hint={detail.status === "Draft" ? "Shown once the email is sent" : "Share of recipients reached"} />
            {detail.status !== "Draft" && detail.totalRecipients > 0 ? (
              <div className="flex flex-col gap-4">
                {([["Sent", detail.sentCount, "blue"], ["Failed", detail.failedCount, "navy"], ["Not delivered", Math.max(0, detail.totalRecipients - detail.sentCount - detail.failedCount), "gold"]] as const).map(([label, n, tone]) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between text-body-medium"><span className="text-text-secondary">{label}</span><span className="tabular-nums text-text-primary">{n.toLocaleString()} <span className="text-text-tertiary">({Math.round((n / detail.totalRecipients) * 100)}%)</span></span></div>
                    <AgProgress label={label} value={(n / detail.totalRecipients) * 100} tone={tone} />
                  </div>
                ))}
              </div>
            ) : <p className="m-0 text-body-regular text-text-secondary">No delivery numbers yet.</p>}
          </AgCard>
        </div>

        <CampaignTrackingCard scope="districts" ownerId={districtId} emailId={emailId} />

        {canManage && detail.status === "Sent" && (
          <ResendNonOpenersCard scope="districts" ownerId={districtId} emailId={emailId} subject={detail.subject} onError={setErrorMessage}
            onResent={(id) => router.push(`/districts/${districtId}/mass-emails/${id}`)} />
        )}

        <AgCard>
          <AgSectionHead title="Recipients" hint={`${detail.recipients.length.toLocaleString()} people`} />
          {detail.recipients.length === 0 ? <p className="m-0 py-6 text-center text-body-regular text-text-secondary">No recipients.</p> : (
            <AgTable label="Recipients">
              <thead><tr><th className={agTh}>Name</th><th className={agTh}>Email</th><th className={agTh}>Status</th><th className={agTh}>Sent date</th><th className={agTh}>Error</th></tr></thead>
              <tbody>
                {detail.recipients.map((r, i) => (
                  <tr key={i}>
                    <td className={`${agTd} font-medium`}>{r.memberName}</td>
                    <td className={`${agTd} wrap-anywhere`}>{r.email || <span className="text-text-tertiary">No email</span>}</td>
                    <td className={agTd}><div className="flex items-center gap-1.5">{getStatusIcon(r.status)}<span>{r.status}</span></div></td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{r.sentDate ? new Date(r.sentDate).toLocaleString(appLocale()) : "-"}</td>
                    <td className={`${agTd} max-w-[220px] truncate text-status-rose-text`}>{r.errorMessage || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      </AgPage>

      <AlertModal open={confirmRetry} icon={RefreshCw} iconClassName="text-primary" title="Retry Failed Emails" description="This will retry sending to all failed recipients. Credits will be deducted." confirmLabel="Retry" cancelLabel="Cancel" onConfirm={handleRetry} onCancel={() => setConfirmRetry(false)} />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
