"use client";

import DOMPurify from "dompurify";

/**
 * Club Admin · Communication → Mass Email → View (V2, inside the club-admin shell).
 * clubId from useAuth().selectedClubId; emailId from the route; Back returns to ?returnTo=.
 */

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { getMassEmailDetail, sendMassEmail, getClub, getMassEmailNonOpeners, resendMassEmailToNonOpeners } from "@/services/api";
import { Input } from "@/components/base/input/input";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { AgBento, AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { Avatar } from "@/components/base/avatar/avatar";
import { fmtInt } from "@/components/dashboard/formatters";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { RiArrowLeftLine, RiRefreshLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { SkeletonRows } from "@/components/row/AppKit";
import { Busy } from "../../commsUi";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { RefreshCw } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import CampaignTrackingCard from "@/components/comms/CampaignTrackingCard";

import { appLocale } from "@/lib/appFormat";
interface Recipient { memberId: number; memberName: string; email: string; status: string; sentDate: string | null; errorMessage: string | null; }
interface MassEmailDetail {
  id: number; recipientType: number; subgroupName: string | null; fromName: string;
  replyName: string | null; replyEmail: string | null; subject: string; emailBody: string | null;
  status: string; totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string; recipients: Recipient[];
}

export default function ClubAdminMassEmailViewPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedClubId, isSuperAdmin, isAdmin, user } = useAuth();
  const clubId = selectedClubId ?? 0;
  const emailId = Number(params.emailId);
  const returnTo = searchParams.get("returnTo") || "/club-admin-dashboard/communication?tab=massemail";
  // A mass email carries no Rotary year of its own, so retrying a failed send
  // needs CURRENT-year rights — the same rule the list uses (MassEmailSection).
  // ⚠️ Only Retry hangs off this. The email itself stays readable in every
  // year: this page is the only way to see who it went to and what failed.
  const { years: rotaryYears, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(yearRights, currentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    rotaryYears.find((y) => y.id === currentYearId)?.yearLabel ?? "";

  const [detail, setDetail] = useState<MassEmailDetail | null>(null);
  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Resend to members who did not open it, as on the club page (gap #6). null = still counting, -1 = count failed.
  const [nonOpeners, setNonOpeners] = useState<number | null>(null);
  const [resendSubject, setResendSubject] = useState("");
  const [confirmResend, setConfirmResend] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!canManage || !clubId || detail?.status !== "Sent") return;
    getMassEmailNonOpeners(clubId, emailId).then((r) => setNonOpeners(r.count)).catch(() => setNonOpeners(-1));
  }, [canManage, detail?.status, clubId, emailId]);

  const handleResend = async () => {
    setConfirmResend(false);
    setResending(true);
    try {
      const res = await resendMassEmailToNonOpeners(clubId, emailId, resendSubject.trim() || null);
      router.push(`/club-admin-dashboard/communication/mass-email/${res.id}?returnTo=${encodeURIComponent(returnTo)}`);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "The follow-up could not be sent.");
    }
    setResending(false);
  };

  useEffect(() => {
    if (!clubId) { setLoading(false); return; }
    Promise.all([getClub(clubId), getMassEmailDetail(clubId, emailId)])
      .then(([club, d]) => { setClubName(club.clubName); setDetail(d); })
      .catch(() => setErrorMessage("Failed to load email details."))
      .finally(() => setLoading(false));
  }, [clubId, emailId]);

  const handleRetry = async () => {
    setRetrying(true); setConfirmRetry(false);
    try {
      await sendMassEmail(clubId, emailId);
      setSuccessMessage("Retrying failed emails...");
      setTimeout(() => getMassEmailDetail(clubId, emailId).then(setDetail).catch(() => {}), 2000);
    } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to retry."); }
    setRetrying(false);
  };

  const statusBadge = (s: string) => {
    if (s === "Sent") return <Chip variant="bold" color="lime">Sent</Chip>;
    if (s === "Sending") return <Chip variant="bold" color="blue">Sending</Chip>;
    if (s === "Failed") return <Chip variant="bold" color="rose">Failed</Chip>;
    return <Chip variant="bold" color="neutral">{s}</Chip>;
  };
  const recipientLabel = (t: number) => (t === 1 ? "All Members" : t === 2 ? "Subgroup" : t === 3 ? "Selected Members" : t === 4 ? "Contact groups" : "Unknown");

  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  if (!clubId) return null;
  if (loading) return <SkeletonRows />;
  if (!detail) return <div className="py-20 text-center text-body-medium text-text-secondary">Email not found.</div>;

  const notDelivered = Math.max(0, detail.totalRecipients - detail.sentCount - detail.failedCount);

  return (
    <ProtectedRoute>
      {/* Only a FAILED send has anything to act on. On any other status the
          Retry button is absent for everyone, so the badge would be explaining
          an absence that has nothing to do with years. */}
      {!canManage && detail.status === "Failed" && (
        <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
      )}

      <AgPage>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} onClick={() => router.push(returnTo)} aria-label="Back" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-2-semibold text-text-primary">Mass email</h1>
              <p className="m-0 mt-0.5 truncate text-body-regular text-text-secondary">{clubName}</p>
            </div>
          </div>
          {canManage && detail.status === "Failed" && (
            <Button onClick={() => setConfirmRetry(true)} disabled={retrying} leadingIcon={retrying ? Busy : RiRefreshLine}>Retry Failed</Button>
          )}
        </div>

        <AgBento>
          <AgCard className="lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="m-0 min-w-0 text-title-3-semibold text-text-primary wrap-break-word">{detail.subject}</h2>
              {statusBadge(detail.status)}
            </div>
            <dl className="m-0 mt-5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-caption-1-medium text-text-secondary">From</dt>
                <dd className="m-0 truncate text-body-medium text-text-primary">{detail.fromName} <span className="text-text-secondary">&lt;support@example.org&gt;</span></dd>
              </div>
              {detail.replyEmail && (
                <div className="min-w-0">
                  <dt className="text-caption-1-medium text-text-secondary">Reply to</dt>
                  <dd className="m-0 truncate text-body-medium text-text-primary">{detail.replyName || detail.replyEmail} <span className="text-text-secondary">&lt;{detail.replyEmail}&gt;</span></dd>
                </div>
              )}
              <div className="min-w-0">
                <dt className="text-caption-1-medium text-text-secondary">Recipients</dt>
                <dd className="m-0 text-body-medium text-text-primary">{detail.totalRecipients} ({recipientLabel(detail.recipientType)}{detail.subgroupName ? `: ${detail.subgroupName}` : ""})</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-caption-1-medium text-text-secondary">{detail.sentDate ? "Sent" : "Created"}</dt>
                <dd className="m-0 text-body-medium tabular-nums text-text-primary">{detail.sentDate ? new Date(detail.sentDate).toLocaleString(appLocale()) : new Date(detail.createdDate).toLocaleString(appLocale())}</dd>
              </div>
            </dl>
            {detail.emailBody && (
              <div className="mt-5 border-t border-separator-border pt-5">
                <p className="m-0 mb-2 text-body-medium text-text-secondary">Email body</p>
                <div className="bg-background-secondary-default rounded-2lg p-4 prose prose-sm max-w-none wrap-break-word wrap-anywhere **:max-w-full [&_img]:h-auto [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:break-all" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(detail.emailBody) }} />
              </div>
            )}
          </AgCard>

          <AgCard className="lg:col-span-4">
            <AgSectionHead title="Delivery" hint={detail.status === "Draft" ? "Not sent yet" : "Result per recipient"} />
            {detail.status === "Draft" ? (
              <p className="m-0 text-body-regular text-text-secondary">This is a draft. Delivery figures appear once it is sent from the mass email list.</p>
            ) : (
              <div className="flex flex-col gap-6">
              <AgDonut
                metric="recipients"
                total={fmtInt(detail.totalRecipients)}
                items={[
                  { id: "s", name: "Sent", value: detail.sentCount, display: fmtInt(detail.sentCount) },
                  { id: "f", name: "Failed", value: detail.failedCount, display: fmtInt(detail.failedCount) },
                  { id: "n", name: "Not delivered", value: notDelivered, display: fmtInt(notDelivered) },
                ]}
              />
              {detail.totalRecipients > 0 && (
                <div className="flex flex-col gap-1.5 border-t border-separator-border pt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-body-medium text-text-secondary">Delivery rate</span>
                    <span className="text-body-semibold tabular-nums text-text-primary">{Math.round((detail.sentCount / detail.totalRecipients) * 100)}%</span>
                  </div>
                  <AgProgress value={(detail.sentCount / detail.totalRecipients) * 100} label="Delivery rate" />
                </div>
              )}
              </div>
            )}
          </AgCard>
        </AgBento>

        <CampaignTrackingCard scope="clubs" ownerId={clubId} emailId={emailId} />

        {canManage && detail.status === "Sent" && (
          <AgCard>
            <AgSectionHead title="Resend to members who did not open it" />
            {nonOpeners === null ? <SkeletonRows rows={2} /> : nonOpeners < 0 ? (
              <p className="m-0 text-body-regular text-text-error-primary">The number of members who did not open it could not be counted.</p>
            ) : nonOpeners === 0 ? (
              <p className="m-0 text-body-regular text-text-tertiary">
                Everyone it was delivered to has opened it, or nobody can be emailed again. Opens are counted only when open tracking is on.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <p className="m-0 text-body-regular text-text-secondary">
                  {nonOpeners} {nonOpeners === 1 ? "member was" : "members were"} delivered this email and did not open it.
                  Bounced, unsubscribed and blocked addresses are left out.
                </p>
                <div className="max-w-xl">
                  <Input label="New subject (optional)" maxLength={500} value={resendSubject} placeholder={detail.subject} onChange={setResendSubject} />
                </div>
                <div>
                  <Button size="small" onClick={() => setConfirmResend(true)} disabled={resending}>
                    {resending ? "Sending..." : `Resend to ${nonOpeners}`}
                  </Button>
                </div>
              </div>
            )}
          </AgCard>
        )}

        <AgCard>
          <AgSectionHead title="Recipients" hint={`${fmtInt(detail.recipients.length)} people`} />
          <AgTable label="Recipients">
            <thead><tr><th scope="col" className={agTh}>Name</th><th scope="col" className={agTh}>Email</th><th scope="col" className={agTh}>Status</th><th scope="col" className={agTh}>Sent date</th><th scope="col" className={agTh}>Error</th></tr></thead>
            <tbody>
              {detail.recipients.length === 0 ? (
                <tr><td colSpan={5} className={cx(agTd, "py-8 text-center text-text-secondary")}>No recipients.</td></tr>
              ) : detail.recipients.map((r, i) => (
                <tr key={i}>
                  <td className={cx(agTd, "whitespace-nowrap")}>
                    <span className="flex items-center gap-3">
                      <Avatar size="sm" initials={initials(r.memberName)} />
                      {r.memberName}
                    </span>
                  </td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.email || "No email"}</td>
                  <td className={agTd}><Chip variant="bold" color={r.status === "Sent" ? "lime" : r.status === "Failed" ? "rose" : "yellow"}>{r.status}</Chip></td>
                  <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{r.sentDate ? new Date(r.sentDate).toLocaleString(appLocale()) : "-"}</td>
                  <td className={cx(agTd, "max-w-[220px] truncate", r.errorMessage ? "text-text-error-primary" : "text-text-tertiary")} title={r.errorMessage || undefined}>{r.errorMessage || "-"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      </AgPage>

      <AlertModal open={confirmRetry} icon={RefreshCw} iconClassName="text-ink" title="Retry Failed Emails"
        description="This will retry sending to all failed recipients. Credits will be deducted." confirmLabel="Retry" cancelLabel="Cancel"
        onConfirm={handleRetry} onCancel={() => setConfirmRetry(false)} />
      <AlertModal open={confirmResend} icon={RefreshCw} iconClassName="text-ink" title="Resend to members who did not open it"
        description="The same email goes out again as a new mass email to these members only. Credits are used as for any mass email."
        confirmLabel="Resend" cancelLabel="Cancel" onConfirm={handleResend} onCancel={() => setConfirmResend(false)} />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
