"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  getClub, getClubMembers, getClubPasswordResets, sendClubMemberPasswordReset, type ClubPasswordResetRow,
} from "@/services/api";
import { Button } from "@/components/sa/SaUi";
import SearchableCombo from "@/components/SearchableCombo";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton, SkeletonRows } from "@/components/row/AppKit";
import { KeyRound } from "@/components/icons";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { SaBack, SaEmpty, SaFormHeader } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";

function apiMessage(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: string } | string } })?.response?.data;
  return (typeof data === "string" ? data : data?.message) || fallback;
}

// Club leaders email a member of their club the standard reset link. The link goes to the member's own address;
// nobody here sees or sets the password. The API checks the club, the daily limits, and audits every send.
export default function ClubPasswordResetsPage() {
  useSyncClubIdFromUrl();
  const clubId = Number(useParams().id);
  const [clubName, setClubName] = useState("");
  const [members, setMembers] = useState<{ value: string; label: string }[]>([]);
  const [rows, setRows] = useState<ClubPasswordResetRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [memberId, setMemberId] = useState("");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setRows(null);
    try {
      const [club, list, history] = await Promise.all([
        getClub(clubId), getClubMembers(clubId, 1, 500), getClubPasswordResets(clubId),
      ]);
      setClubName(club?.clubName ?? "");
      setMembers(list.items.map((m) => ({
        value: String(m.id),
        label: m.emailId ? `${m.memberName} (${m.emailId})` : `${m.memberName} (no email)`,
      })));
      setRows(history);
    } catch (err) {
      setLoadError(apiMessage(err, "Could not load this page."));
    }
  }, [clubId]);

  useEffect(() => { load(); }, [load]);

  const handleSend = async () => {
    if (!memberId) return;
    setSending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await sendClubMemberPasswordReset(clubId, Number(memberId));
      setSuccess(res.message);
      setMemberId("");
      setRows(await getClubPasswordResets(clubId));
    } catch (err) {
      setError(apiMessage(err, "Could not send the reset link."));
    } finally {
      setSending(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader
          back={<SaBack href={`/clubs/${clubId}/members`} label="Back to members" />}
          title="Password resets"
          lead={clubName ? `Send a member of ${clubName} a link to set a new password, and see the links sent so far.` : "Send a member a link to set a new password."}
        />

        <SuccessAlert open={!!success} title="Reset link sent" description={success ?? ""} onOk={() => setSuccess(null)} />
        <ErrorAlert open={!!error} title="Not sent" description={error ?? ""} onOk={() => setError(null)} />

        {loadError ? (
          <SaEmpty title="Password resets did not load" body={loadError} action={<Button variant="outline" onClick={load}>Try again</Button>} />
        ) : rows === null ? (
          <ListPageSkeleton tiles={0} rows={6} />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <AgCard className="lg:col-span-5 lg:self-start">
              <AgSectionHead
                title="Send a reset link"
                hint="The member gets an email with a link to set a new password. You will not see their password. A member can get 3 of these a day, and you can send 20 a day."
              />
              <div className="flex flex-col gap-3">
                <SearchableCombo
                  value={memberId}
                  onChange={setMemberId}
                  options={members}
                  placeholder="Choose a member"
                  searchPlaceholder="Search members"
                  emptyText="No member found"
                />
                <div className="flex justify-end">
                  <Button onClick={handleSend} disabled={!memberId || sending}>
                    <KeyRound className="h-4 w-4" />{sending ? "Sending" : "Send reset link"}
                  </Button>
                </div>
              </div>
            </AgCard>

            <AgCard className="lg:col-span-7">
              <AgSectionHead title="Sent in this club" hint={rows.length ? `${rows.length} link${rows.length === 1 ? "" : "s"} sent` : undefined} />
              {sending ? <SkeletonRows rows={3} /> : rows.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <KeyRound className="mb-2 size-6 text-foreground-icon-tertiary" aria-hidden />
                  <p className="m-0 text-body-medium text-text-primary">No reset links sent yet</p>
                  <p className="m-0 mt-1 max-w-[360px] text-body-regular text-text-secondary">Each link you send appears here with who sent it and when.</p>
                </div>
              ) : (
                <AgTable label="Reset links sent">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Member</th>
                      <th scope="col" className={agTh}>Sent by</th>
                      <th scope="col" className={agTh}>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className={cx(agTd, "text-body-semibold")}>{r.memberName ?? `Member ${r.memberId}`}</td>
                        <td className={agTd}>{r.sentByName ?? `Member ${r.sentById}`}</td>
                        <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{new Date(r.sentAtUtc).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
