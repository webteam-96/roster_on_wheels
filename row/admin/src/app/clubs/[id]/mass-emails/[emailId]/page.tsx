"use client";
import DOMPurify from "dompurify";

import { SaBack, SaField } from "@/components/sa/SaModuleKit";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { getMassEmailDetail, sendMassEmail, getClub, getMassEmailNonOpeners, resendMassEmailToNonOpeners } from "@/services/api";
import { Input, Label, Button, Card, CardContent, CardHeader, CardTitle, Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/sa/SaUi";
import { SkeletonRows } from "@/components/row/AppKit";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Send, RefreshCw, CheckCircle2, XCircle, Clock, Loader2 } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";
import CampaignTrackingCard from "@/components/comms/CampaignTrackingCard";

import { appLocale } from "@/lib/appFormat";
interface MassEmailDetail {
  id: number; fkClubId: number; recipientType: number; fkSubgroupId: number | null;
  subgroupName: string | null; fromName: string; replyName: string | null;
  replyEmail: string | null; subject: string; emailBody: string | null;
  status: string; totalRecipients: number; sentCount: number; failedCount: number;
  sentDate: string | null; createdDate: string;
  recipients: Recipient[];
}

interface Recipient {
  memberId: number; memberName: string; email: string; status: string;
  sentDate: string | null; errorMessage: string | null;
}

export default function MassEmailViewPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const emailId = Number(params.emailId);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [detail, setDetail] = useState<MassEmailDetail | null>(null);
  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;
  // Resend to members who did not open it (gap #6). null = still counting, -1 = count failed.
  const [nonOpeners, setNonOpeners] = useState<number | null>(null);
  const [resendSubject, setResendSubject] = useState("");
  const [confirmResend, setConfirmResend] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!canManage || detail?.status !== "Sent") return;
    getMassEmailNonOpeners(clubId, emailId).then((r) => setNonOpeners(r.count)).catch(() => setNonOpeners(-1));
  }, [canManage, detail?.status, clubId, emailId]);

  const handleResend = async () => {
    setConfirmResend(false);
    setResending(true);
    try {
      const res = await resendMassEmailToNonOpeners(clubId, emailId, resendSubject.trim() || null);
      router.push(`/clubs/${clubId}/mass-emails/${res.id}`);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "The follow-up could not be sent.");
    }
    setResending(false);
  };

  useEffect(() => {
    async function load() {
      try {
        const [club, emailDetail] = await Promise.all([
          getClub(clubId),
          getMassEmailDetail(clubId, emailId),
        ]);
        setClubName(club.clubName);
        setDetail(emailDetail);
      } catch (err: any) {
        setErrorMessage("Failed to load email details.");
      }
      setLoading(false);
    }
    load();
  }, [clubId, emailId]);

  const handleRetry = async () => {
    setRetrying(true);
    setConfirmRetry(false);
    try {
      await sendMassEmail(clubId, emailId);
      setSuccessMessage("Retrying failed emails...");
      // Reload detail after a short delay
      setTimeout(async () => {
        try {
          const updated = await getMassEmailDetail(clubId, emailId);
          setDetail(updated);
        } catch { /* ignore */ }
      }, 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to retry.");
    }
    setRetrying(false);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Sent": return <CheckCircle2 className="h-4 w-4 text-state-success-text" />;
      case "Failed": return <XCircle className="h-4 w-4 text-text-error-primary" />;
      case "Pending": return <Clock className="h-4 w-4 text-status-yellow-text" />;
      default: return <Clock className="h-4 w-4 text-text-tertiary" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Draft": return <Badge variant="secondary">Draft</Badge>;
      case "Sending": return <Badge variant="secondary">Sending</Badge>;
      case "Sent": return <Badge className="bg-state-success-base hover:bg-state-success-base">Sent</Badge>;
      case "Failed": return <Badge variant="destructive">Failed</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getRecipientTypeLabel = (type: number) => {
    switch (type) {
      case 1: return "All Members";
      case 2: return "Subgroup";
      case 3: return "Selected Members";
      case 4: return "Contact groups";
      default: return "Unknown";
    }
  };

  if (loading) return <RotaryLoader />;
  if (!detail) return <div className="text-center py-20 text-text-tertiary">Email not found.</div>;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/mass-emails`} label="Back to mass emails" />
        <AgHero
          chips={<><HeroChip>{clubName || "Club"}</HeroChip><HeroChip>{detail.status}</HeroChip><HeroChip>{getRecipientTypeLabel(detail.recipientType)}{detail.subgroupName ? `: ${detail.subgroupName}` : ""}</HeroChip></>}
          title={detail.subject}
          lead={<>Sent {detail.sentDate ? new Date(detail.sentDate).toLocaleString(appLocale()) : `drafted ${new Date(detail.createdDate).toLocaleString(appLocale())}`} by {detail.fromName}.</>}
          action={canManage && detail.status === "Failed" ? (
            <Button variant="onDark" onClick={() => setConfirmRetry(true)} disabled={retrying}>
              {retrying ? <Loader2 className="animate-spin" /> : <RefreshCw />}Retry failed
            </Button>
          ) : undefined}
        >
          <HeroTile label="Recipients" value={detail.totalRecipients} />
          {detail.status !== "Draft" && <HeroTile label="Sent" value={detail.sentCount} sub={detail.totalRecipients ? `${Math.round((detail.sentCount / detail.totalRecipients) * 100)}% of recipients` : undefined} />}
          {detail.status !== "Draft" && <HeroTile label="Failed" value={detail.failedCount} />}
          {detail.status !== "Draft" && <HeroTile label="Not delivered" value={Math.max(0, detail.totalRecipients - detail.sentCount - detail.failedCount)} sub="Neither sent nor failed" />}
        </AgHero>

        <div className="grid gap-5 lg:grid-cols-3">
          <AgCard className="lg:col-span-1">
            <AgSectionHead title="Details" action={getStatusBadge(detail.status)} />
            <dl className="m-0 grid gap-4">
              <SaField label="From">{detail.fromName} <span className="text-text-tertiary">&lt;support@example.org&gt;</span></SaField>
              {detail.replyEmail && <SaField label="Reply to">{detail.replyName || detail.replyEmail} <span className="text-text-tertiary">&lt;{detail.replyEmail}&gt;</span></SaField>}
              <SaField label="Recipients">{detail.totalRecipients} ({getRecipientTypeLabel(detail.recipientType)}{detail.subgroupName ? ` - ${detail.subgroupName}` : ""})</SaField>
              <SaField label={detail.sentDate ? "Sent" : "Created"}>
                {detail.sentDate ? new Date(detail.sentDate).toLocaleString(appLocale()) : new Date(detail.createdDate).toLocaleString(appLocale())}
              </SaField>
            </dl>
          </AgCard>
          <AgCard className="min-w-0 lg:col-span-2">
            <AgSectionHead title="Message" />
            {detail.emailBody
              ? <div
                  className="prose prose-sm max-w-none wrap-anywhere rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-primary [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
                  // The body is the HTML the email was sent with; sanitized before rendering.
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(detail.emailBody) }}
                />
              : <p className="m-0 text-body-regular text-text-tertiary">This email has no body text.</p>}
          </AgCard>
        </div>

        <CampaignTrackingCard scope="clubs" ownerId={clubId} emailId={emailId} />

        {canManage && detail.status === "Sent" && (
          <Card>
            <CardHeader><CardTitle>Resend to members who did not open it</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {nonOpeners === null ? <SkeletonRows rows={2} /> : nonOpeners < 0 ? (
                <p className="m-0 text-body-regular text-text-error-primary">The number of members who did not open it could not be counted.</p>
              ) : nonOpeners === 0 ? (
                <p className="m-0 text-body-regular text-text-tertiary">
                  Everyone it was delivered to has opened it, or nobody can be emailed again. Opens are counted only when open tracking is on.
                </p>
              ) : (
                <>
                  <p className="m-0 text-body-regular text-text-secondary">
                    {nonOpeners} {nonOpeners === 1 ? "member was" : "members were"} delivered this email and did not open it.
                    Bounced, unsubscribed and blocked addresses are left out.
                  </p>
                  <div className="space-y-1.5 max-w-xl">
                    <Label htmlFor="resend-subject">New subject (optional)</Label>
                    <Input id="resend-subject" maxLength={500} value={resendSubject} placeholder={detail.subject}
                      onChange={(e) => setResendSubject(e.target.value)} />
                  </div>
                  <Button onClick={() => setConfirmResend(true)} disabled={resending}>
                    {resending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                    Resend to {nonOpeners}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Recipients Table */}
        <Card>
          <CardHeader><CardTitle>Recipients ({detail.recipients.length})</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Sent Date</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.recipients.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-text-tertiary py-8">
                      No recipients.
                    </TableCell>
                  </TableRow>
                ) : (
                  detail.recipients.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{r.memberName}</TableCell>
                      <TableCell className="text-text-secondary">{r.email || "No email"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {getStatusIcon(r.status)}
                          <span>{r.status}</span>
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-text-secondary">
                        {r.sentDate ? new Date(r.sentDate).toLocaleString(appLocale()) : "-"}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-text-error-primary">
                        {r.errorMessage || "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <AlertModal
        open={confirmRetry}
        icon={RefreshCw}
        iconClassName="text-primary"
        title="Retry Failed Emails"
        description="This will retry sending to all failed recipients. Credits will be deducted."
        confirmLabel="Retry"
        cancelLabel="Cancel"
        onConfirm={handleRetry}
        onCancel={() => setConfirmRetry(false)}
      />

      <AlertModal
        open={confirmResend}
        icon={Send}
        iconClassName="text-primary"
        title="Resend to members who did not open it"
        description="The same email goes out again as a new mass email to these members only. Credits are used as for any mass email."
        confirmLabel="Resend"
        cancelLabel="Cancel"
        onConfirm={handleResend}
        onCancel={() => setConfirmResend(false)}
      />

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
