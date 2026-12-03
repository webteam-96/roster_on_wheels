"use client";

// Club admin view of the "Bring a guest" prompts (spec B.4 #33) in the AG design. Same API calls as the shared
// InvitePromptsPanel; only the layout differs: form on a grid, prompts in an AgTable.

import { useCallback, useEffect, useState } from "react";
import { parseDate } from "@internationalized/date";
import { cancelInvitePrompt, createInvitePrompt, getInvitePrompts, sendInvitePromptNow, type InvitePrompt } from "@/services/api";
import { errorText, label } from "@/lib/contacts";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Label } from "@/components/base/input/label";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldInput, FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { cx } from "@/utils/cx";

const SEND_OPTIONS = [0, 1, 2, 3, 5, 7];
// Dates arrive as "YYYY-MM-DDT00:00:00": show the calendar day without a time-zone shift.
const day = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined,
  { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default function ClubInvitePrompts({ clubId }: { clubId: number }) {
  const [prompts, setPrompts] = useState<InvitePrompt[] | null>(null);
  const [meetingDate, setMeetingDate] = useState("");
  const [daysBefore, setDaysBefore] = useState(3);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    getInvitePrompts(clubId).then(setPrompts).catch(() => setPrompts([]));
  }, [clubId]);
  useEffect(() => { load(); }, [load]);

  const act = async (work: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMessage(null);
    try { await work(); setMessage({ ok: true, text: ok }); load(); }
    catch (e) { setMessage({ ok: false, text: errorText(e, "That did not work. Please try again.") }); }
    finally { setBusy(false); }
  };

  return (
    <AgCard>
      <AgSectionHead title="Guest invite prompts"
        hint="Before a meeting, every member gets an email and an app notice asking them to bring a guest, with their personal invite link. Guests who reply appear in Contacts, or in Prospects when they want to join." />
      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[12rem_12rem_minmax(0,1fr)_auto] lg:items-end" onSubmit={(e) => {
        e.preventDefault();
        // the old native date input had min=today; BoardUI's DatePicker has no min, so the same rule is checked here
        if (meetingDate < new Date().toLocaleDateString("en-CA")) { setMessage({ ok: false, text: "Pick today or a later meeting date." }); return; }
        act(() => createInvitePrompt(clubId, { meetingDate, daysBefore, note: note.trim() || null })
          .then(() => { setMeetingDate(""); setNote(""); }), "Prompt scheduled.");
      }}>
        <div className="flex flex-col gap-1.5">
          <Label>Meeting date</Label>
          <DatePicker aria-label="Meeting date" className="w-full"
            value={meetingDate ? parseDate(meetingDate) : null} onChange={(d) => setMeetingDate(d ? d.toString() : "")} />
        </div>
        <FieldSelect label="Send" value={String(daysBefore)} onChange={(v) => setDaysBefore(Number(v))}
          options={SEND_OPTIONS.map((d) => ({ value: String(d), label: d === 0 ? "On the day" : `${d} day${d > 1 ? "s" : ""} before` }))} />
        <FieldInput className="sm:col-span-2 lg:col-span-1" label="Note for members (optional)" value={note} maxLength={500} onChange={setNote} placeholder="Our speaker is the city mayor" />
        <Button type="submit" disabled={busy || !meetingDate}>Schedule</Button>
      </form>
      {message && <p className={cx("m-0 mt-3 text-body-medium", message.ok ? "text-status-lime-text" : "text-status-rose-text")} role="status">{message.text}</p>}

      <div className="mt-5 border-t border-separator-border pt-4">
        {prompts === null ? <div className="flex flex-col gap-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
          : prompts.length === 0 ? (
            <p className="m-0 text-body-regular text-text-tertiary">No prompts yet. Pick your next meeting date above and members get the nudge on the send day.</p>
          ) : (
            <AgTable label="Guest invite prompts">
              <thead><tr><th className={agTh}>Meeting</th><th className={agTh}>Sends on</th><th className={agTh}>Status</th><th className={agTh}>Note</th><th className={agTh}><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {prompts.map((p) => (
                  <tr key={p.id}>
                    <td className={cx(agTd, "whitespace-nowrap")}>{day(p.meetingDate)}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{day(p.sendOn)}</td>
                    <td className={agTd}>
                      <Chip variant="caption" color={p.status === "sent" ? "lime" : p.status === "scheduled" ? "blue" : "neutral"}>
                        {label(p.status)}{p.status === "sent" ? ` to ${p.sentCount} members` : ""}
                      </Chip>
                    </td>
                    <td className={cx(agTd, "max-w-xs truncate text-text-secondary")} title={p.note ?? ""}>{p.note || "-"}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-end")}>
                      {p.status === "scheduled" && (
                        <>
                          <Button size="small" variant="secondary" disabled={busy}
                            onClick={() => act(() => sendInvitePromptNow(clubId, p.id), "The prompt is on its way to the members.")}>Send now</Button>
                          <Button size="small" variant="ghost" disabled={busy} className="ms-1"
                            onClick={() => act(() => cancelInvitePrompt(clubId, p.id), "Prompt cancelled.")}>Cancel</Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
      </div>
    </AgCard>
  );
}
