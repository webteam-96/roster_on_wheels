"use client";

// Resend a sent mass email to the people who did not open it (club MAS-26, district DME-08).
// The parent shows it only for a Sent email the user may manage.
import { useEffect, useState } from "react";
import {
  getMassEmailNonOpeners, resendMassEmailToNonOpeners,
  getDistrictMassEmailNonOpeners, resendDistrictMassEmailToNonOpeners,
} from "@/services/api";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/base/buttons/button";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SkeletonRows } from "@/components/row/AppKit";
import AlertModal from "@/components/AlertModal";
import { RefreshCw } from "@/components/icons";

type Props = {
  scope: "clubs" | "districts";
  ownerId: number;
  emailId: number;
  /** Subject of the sent email, shown as the placeholder of the new subject box. */
  subject: string;
  /** Called with the id of the follow-up mass email. */
  onResent: (newEmailId: number) => void;
  onError: (message: string) => void;
};

export default function ResendNonOpenersCard({ scope, ownerId, emailId, subject, onResent, onError }: Props) {
  // null = still counting, -1 = count failed.
  const [nonOpeners, setNonOpeners] = useState<number | null>(null);
  const [resendSubject, setResendSubject] = useState("");
  const [confirmResend, setConfirmResend] = useState(false);
  const [resending, setResending] = useState(false);
  const isDistrict = scope === "districts";

  useEffect(() => {
    if (!ownerId) return;
    (isDistrict ? getDistrictMassEmailNonOpeners : getMassEmailNonOpeners)(ownerId, emailId)
      .then((r) => setNonOpeners(r.count)).catch(() => setNonOpeners(-1));
  }, [isDistrict, ownerId, emailId]);

  const handleResend = async () => {
    setConfirmResend(false);
    setResending(true);
    try {
      const res = await (isDistrict ? resendDistrictMassEmailToNonOpeners : resendMassEmailToNonOpeners)(ownerId, emailId, resendSubject.trim() || null);
      onResent(res.id);
    } catch (err: any) {
      onError(err?.response?.data?.message || "The follow-up could not be sent.");
    }
    setResending(false);
  };

  return (
    <>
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
              <Input label="New subject (optional)" maxLength={500} value={resendSubject} placeholder={subject} onChange={setResendSubject} />
            </div>
            <div>
              <Button size="small" onClick={() => setConfirmResend(true)} disabled={resending}>
                {resending ? "Sending..." : `Resend to ${nonOpeners}`}
              </Button>
            </div>
          </div>
        )}
      </AgCard>
      <AlertModal open={confirmResend} icon={RefreshCw} iconClassName="text-ink" title="Resend to members who did not open it"
        description="The same email goes out again as a new mass email to these members only. Credits are used as for any mass email."
        confirmLabel="Resend" cancelLabel="Cancel" onConfirm={handleResend} onCancel={() => setConfirmResend(false)} />
    </>
  );
}
