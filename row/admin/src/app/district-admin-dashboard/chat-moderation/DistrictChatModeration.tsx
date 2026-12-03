"use client";

/**
 * District admin chat moderation (build spec 3.10, flag chat) in the AG design: messages members reported in the
 * district's group chats. Hide the message, mute its sender in that chat, resolve the report; the API audits each
 * action. Moderators see the reported message only. Message text is plain text and rendered as text.
 * FORK of components/ChatModerationQueue.tsx (still used by club admin). Same API calls and messages. Logic changes
 * must be made in BOTH places.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import { RiRefreshLine } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { getChatReports, resolveChatReport, setChatMemberMuted, setChatMessageHidden, type ChatReport } from "@/services/api";
import { useFormat } from "@/hooks/useFormat";
import ErrorAlert from "@/components/ErrorAlert";

type Status = "open" | "resolved";
const SCOPE = "districts" as const;

const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function DistrictChatModeration({ ownerId }: { ownerId: number }) {
  const fmt = useFormat();
  const [status, setStatus] = useState<Status>("open");
  const [reports, setReports] = useState<ChatReport[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setReports(null);
    getChatReports(SCOPE, ownerId, status)
      .then(setReports)
      .catch((err) => {
        setReports([]);
        setErrorMessage(apiMessage(err, "Could not load the reports."));
      });
  }, [ownerId, status]);

  useEffect(load, [load]);

  const patch = (match: (x: ChatReport) => boolean, change: Partial<ChatReport>) =>
    setReports((list) => list?.map((x) => (match(x) ? { ...x, ...change } : x)) ?? null);

  async function run(r: ChatReport, action: () => Promise<void>, done: () => void, failure: string) {
    setBusy(r.id);
    try {
      await action();
      done();
    } catch (err) {
      setErrorMessage(apiMessage(err, failure));
    } finally {
      setBusy(null);
    }
  }

  const toggleHidden = (r: ChatReport) => run(r,
    () => setChatMessageHidden(SCOPE, ownerId, r.messageId, !r.hidden),
    () => patch((x) => x.messageId === r.messageId, { hidden: !r.hidden }),
    "Could not change the message.");

  const toggleMuted = (r: ChatReport) => run(r,
    () => setChatMemberMuted(SCOPE, ownerId, r.conversationId, r.senderId, !r.senderMuted),
    () => patch((x) => x.conversationId === r.conversationId && x.senderId === r.senderId, { senderMuted: !r.senderMuted }),
    "Could not change the mute.");

  // Resolving closes every open report of the same message.
  const resolve = (r: ChatReport) => run(r,
    () => resolveChatReport(SCOPE, ownerId, r.id, notes[r.id]?.trim() ?? ""),
    () => setReports((list) => list?.filter((x) => x.messageId !== r.messageId) ?? null),
    "Could not resolve the report.");

  return (
    <AgPage>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-title-1-medium text-text-primary">Chat moderation</h1>
          <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">
            Messages that members reported in your district&apos;s chats. Club chats are moderated by each club&apos;s admins.
          </p>
        </div>
        <Button variant="secondary" leadingIcon={RiRefreshLine} onClick={load}>Refresh</Button>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title={status === "open" ? "Open reports" : "Resolved reports"}
            hint={reports ? `${reports.length} report${reports.length === 1 ? "" : "s"}` : undefined}
            action={
              <SegmentedControl aria-label="Reports" selectedKeys={[status]}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setStatus(k as Status)); }}>
                <SegmentedControlItem id="open">Open</SegmentedControlItem>
                <SegmentedControlItem id="resolved">Resolved</SegmentedControlItem>
              </SegmentedControl>
            } />
          <AgTabSwap id={status}>
            {reports == null ? (
              <div className="flex flex-col gap-3" aria-busy="true">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-28 w-full rounded-2lg" />)}</div>
            ) : reports.length === 0 ? (
              <div className="rounded-2lg border border-dashed border-border-primary p-6">
                <p className="m-0 text-body-semibold text-text-primary">{status === "open" ? "No open reports" : "No resolved reports yet"}</p>
                <p className="m-0 mt-1 max-w-[520px] text-body-regular text-text-secondary">
                  {status === "open"
                    ? "When a member reports a message in a district group chat it shows here for you to review."
                    : "Reports you resolve stay here with who resolved them and the note for the record."}
                </p>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {reports.map((r) => (
                  <li key={r.id} className="rounded-2lg border border-border-primary p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar size="sm" initials={r.senderName ?? "?"} />
                        <span className="min-w-0">
                          <span className="block truncate text-body-semibold text-text-primary" data-no-translate>{r.senderName ?? "Former member"}</span>
                          <span className="block text-body-regular text-text-tertiary">
                            in {r.conversationKind === "group" ? <span data-no-translate>{r.conversationTitle}</span> : "a direct chat"}, {fmt.dateTime(r.messageAt)}
                          </span>
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        {r.hidden && <AgPill tone="warn">Hidden from members</AgPill>}
                        {r.senderMuted && <AgPill tone="warn">Sender muted in this chat</AgPill>}
                      </span>
                    </div>
                    <p className="m-0 mt-3 whitespace-pre-wrap wrap-break-word rounded-2lg bg-background-secondary-default p-3 text-body-regular text-text-primary" data-no-translate>
                      {r.messageBody}
                    </p>
                    <p className="m-0 mt-3 text-body-regular text-text-secondary">
                      Reported by <span data-no-translate>{r.reporterName ?? "a former member"}</span> on {fmt.dateTime(r.reportedAt)}
                      {r.reason ? <>: <span className="text-text-primary" data-no-translate>{r.reason}</span></> : ", no reason given."}
                    </p>
                    {r.resolvedAt && (
                      <p className="m-0 mt-1 text-body-regular text-text-secondary">
                        Resolved by <span data-no-translate>{r.resolvedByName ?? "a former member"}</span> on {fmt.dateTime(r.resolvedAt)}
                        {r.resolution && <>: <span className="text-text-primary" data-no-translate>{r.resolution}</span></>}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-separator-border pt-3">
                      <Button size="small" variant="secondary" disabled={busy === r.id} onClick={() => toggleHidden(r)}>
                        {r.hidden ? "Show message again" : "Hide message"}
                      </Button>
                      <Button size="small" variant="secondary" disabled={busy === r.id} onClick={() => toggleMuted(r)}>
                        {r.senderMuted ? "Unmute sender" : "Mute sender in this chat"}
                      </Button>
                      {status === "open" && (
                        <>
                          <Input className="min-w-[200px] flex-1" maxLength={500} placeholder="Note for the record (optional)"
                            aria-label="Note for the record" value={notes[r.id] ?? ""} onChange={(v) => setNotes({ ...notes, [r.id]: v })} />
                          <Button size="small" disabled={busy === r.id} onClick={() => resolve(r)}>Resolve</Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AgTabSwap>
        </AgCard>

        <AgCard className="lg:col-span-4">
          <AgSectionHead title="How moderation works" />
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {[
              ["Review", "You see the reported message only, never the whole chat."],
              ["Act", "Hide the message from members, or mute its sender in that chat. Both can be undone."],
              ["Resolve", "Add a note for the record if useful. Resolving closes every open report of the same message."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-body-semibold tabular-nums text-text-primary">{i + 1}</span>
                <span className="min-w-0"><span className="block text-body-semibold text-text-primary">{t}</span><span className="block text-body-regular text-text-secondary">{d}</span></span>
              </li>
            ))}
          </ol>
          <p className="m-0 mt-4 border-t border-separator-border pt-3 text-body-regular text-text-tertiary">Every action is written to the audit log.</p>
        </AgCard>
      </div>

      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </AgPage>
  );
}
