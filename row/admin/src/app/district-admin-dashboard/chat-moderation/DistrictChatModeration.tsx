"use client";

/**
 * District admin chat moderation (build spec 3.10, flag chat) in the AG design: messages members reported in the
 * district's group chats. Hide the message, mute its sender in that chat, resolve the report; the API audits each
 * action. Moderators see the reported message only. Message text is plain text and rendered as text.
 * Twin of club-admin-dashboard/chat-moderation/ClubChatModeration.tsx (same API calls and messages, scope "districts").
 * Logic changes must be made in BOTH places.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import { RiCheckLine, RiEyeLine, RiEyeOffLine, RiRefreshLine, RiVolumeMuteLine, RiVolumeUpLine } from "@remixicon/react";
import { getChatReports, resolveChatReport, setChatMemberMuted, setChatMessageHidden, type ChatReport } from "@/services/api";
import { useFormat } from "@/hooks/useFormat";
import ErrorAlert from "@/components/ErrorAlert";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { PersonMark } from "@/app/club-admin-dashboard/clubAvatar";

type Status = "open" | "resolved";
const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function DistrictChatModeration({ ownerId }: { ownerId: number }) {
  const scope = "districts" as const;
  const fmt = useFormat();
  const [status, setStatus] = useState<Status>("open");
  const [reports, setReports] = useState<ChatReport[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setReports(null);
    getChatReports(scope, ownerId, status)
      .then(setReports)
      .catch((err) => { setReports([]); setErrorMessage(apiMessage(err, "Could not load the reports.")); });
  }, [ownerId, status]);
  useEffect(load, [load]);

  const patch = (match: (x: ChatReport) => boolean, change: Partial<ChatReport>) =>
    setReports((list) => list?.map((x) => (match(x) ? { ...x, ...change } : x)) ?? null);

  async function run(r: ChatReport, action: () => Promise<void>, done: () => void, failure: string) {
    setBusy(r.id);
    try { await action(); done(); } catch (err) { setErrorMessage(apiMessage(err, failure)); } finally { setBusy(null); }
  }
  const toggleHidden = (r: ChatReport) => run(r, () => setChatMessageHidden(scope, ownerId, r.messageId, !r.hidden),
    () => patch((x) => x.messageId === r.messageId, { hidden: !r.hidden }), "Could not change the message.");
  const toggleMuted = (r: ChatReport) => run(r, () => setChatMemberMuted(scope, ownerId, r.conversationId, r.senderId, !r.senderMuted),
    () => patch((x) => x.conversationId === r.conversationId && x.senderId === r.senderId, { senderMuted: !r.senderMuted }), "Could not change the mute.");
  // Resolving closes every open report of the same message.
  const resolve = (r: ChatReport) => run(r, () => resolveChatReport(scope, ownerId, r.id, notes[r.id]?.trim() ?? ""),
    () => setReports((list) => list?.filter((x) => x.messageId !== r.messageId) ?? null), "Could not resolve the report.");

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>District chats</HeroChip>
          <HeroChip dot={status === "open" ? "#F7A81B" : "#4ADE80"}>{status === "open" ? "Open reports" : "Resolved reports"}</HeroChip>
        </>}
        title="Chat moderation"
        lead="Messages members reported in your district's group chats. Hide a message, mute its sender in that chat, then resolve the report. Club chats are moderated by each club's admins. Every action is written to the audit log."
        action={<Button variant="secondary" leadingIcon={RiRefreshLine} onClick={load}>Refresh</Button>}
      >
        <HeroTile label={status === "open" ? "Open" : "Resolved"} value={reports ? reports.length : "-"} sub={reports?.length === 1 ? "Report" : "Reports"} />
        <HeroTile label="Messages" value={reports ? new Set(reports.map((r) => r.messageId)).size : "-"} sub="Reported messages" />
        <HeroTile label="Hidden" value={reports ? new Set(reports.filter((r) => r.hidden).map((r) => r.messageId)).size : "-"} sub="Hidden from members" />
        <HeroTile label="Muted" value={reports ? new Set(reports.filter((r) => r.senderMuted).map((r) => `${r.conversationId}-${r.senderId}`)).size : "-"} sub="Senders muted in a chat" />
      </AgHero>

      <AgCard>
        <AgSectionHead title={status === "open" ? "Open reports" : "Resolved reports"}
          hint={reports ? `${reports.length} ${reports.length === 1 ? "report" : "reports"}` : "Loading"}
          action={
            <SegmentedControl aria-label="Reports" selectedKeys={[status]}
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setStatus(k as Status)); }}>
              <SegmentedControlItem id="open">Open</SegmentedControlItem>
              <SegmentedControlItem id="resolved">Resolved</SegmentedControlItem>
            </SegmentedControl>
          } />
        <AgTabSwap id={status}>
          {reports == null ? (
            <div className="flex flex-col gap-3" aria-busy="true">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-28 w-full rounded-lg" />)}</div>
          ) : reports.length === 0 ? (
            <div className="rounded-lg bg-background-secondary-default p-6">
              <p className="m-0 text-body-semibold text-text-primary">{status === "open" ? "Nothing to moderate" : "No resolved reports yet"}</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">
                {status === "open"
                  ? "When a member reports a message in a district group chat, it lands here with the reporter's reason."
                  : "Reports you resolve stay here with the note you wrote, for the record."}
              </p>
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {reports.map((r) => (
                <li key={r.id} className="grid grid-cols-1 gap-3 border-t border-separator-border py-4 first:border-t-0 first:pt-0 lg:grid-cols-12">
                  <div className="flex min-w-0 gap-3 lg:col-span-7">
                    <PersonMark name={r.senderName ?? "Former member"} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-body-semibold text-text-primary" data-no-translate>{r.senderName ?? "Former member"}</span>
                        <span className="text-body-regular text-text-secondary">
                          in {r.conversationKind === "group" ? <span data-no-translate>{r.conversationTitle}</span> : "a direct chat"} · {fmt.dateTime(r.messageAt)}
                        </span>
                        {r.hidden && <AgPill tone="warn">Hidden from members</AgPill>}
                        {r.senderMuted && <AgPill tone="bad">Sender muted</AgPill>}
                      </div>
                      <p className="m-0 mt-2 whitespace-pre-wrap wrap-break-word rounded-lg bg-background-secondary-default p-3 text-body-regular text-text-primary" data-no-translate>
                        {r.messageBody}
                      </p>
                      <p className="m-0 mt-2 text-body-regular text-text-secondary">
                        Reported by <span data-no-translate>{r.reporterName ?? "a former member"}</span> on {fmt.dateTime(r.reportedAt)}
                        {r.reason ? <>: <span className="text-text-primary" data-no-translate>{r.reason}</span></> : ", no reason given."}
                      </p>
                      {r.resolvedAt && (
                        <p className="m-0 mt-1 text-body-regular text-text-secondary">
                          Resolved by <span data-no-translate>{r.resolvedByName ?? "a former member"}</span> on {fmt.dateTime(r.resolvedAt)}
                          {r.resolution && <>: <span className="text-text-primary" data-no-translate>{r.resolution}</span></>}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 lg:col-span-5">
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      <Button size="small" variant="secondary" disabled={busy === r.id} leadingIcon={r.hidden ? RiEyeLine : RiEyeOffLine} onClick={() => toggleHidden(r)}>
                        {r.hidden ? "Show message again" : "Hide message"}
                      </Button>
                      <Button size="small" variant="secondary" disabled={busy === r.id} leadingIcon={r.senderMuted ? RiVolumeUpLine : RiVolumeMuteLine} onClick={() => toggleMuted(r)}>
                        {r.senderMuted ? "Unmute sender" : "Mute sender"}
                      </Button>
                    </div>
                    {status === "open" && (
                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        <Input className="min-w-0 flex-1 lg:max-w-72" maxLength={500} placeholder="Note for the record (optional)"
                          aria-label="Note for the record" value={notes[r.id] ?? ""} onChange={(v) => setNotes({ ...notes, [r.id]: v })} />
                        <Button size="small" disabled={busy === r.id} leadingIcon={RiCheckLine} onClick={() => resolve(r)}>Resolve</Button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AgTabSwap>
      </AgCard>

      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </AgPage>
  );
}
