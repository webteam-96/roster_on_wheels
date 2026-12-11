"use client";

/**
 * Club Admin Dashboard › Speakers and meeting duties (flagged module "volunteers"). Speakers are scheduled to a
 * meeting date: the coming ones marked for the website show on the club website, and the bulletin reads the list.
 * Meeting duties go to members, who get a reminder two days before the meeting.
 * AG layout (3 Dec): lead with the coming figures, 2/3 speaker schedule + 1/3 form, then 1/3 duty form + 2/3 duties.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useRef, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiPencilLine, RiSaveLine, RiShareForwardLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { AgCard, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import ErrorAlert from "@/components/ErrorAlert";
import { FieldInput, FieldSelect, FieldTextArea } from "../volunteers/boardFields";
import { DateTile, PersonMark } from "../clubAvatar";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat, useToday } from "@/hooks/useFormat";
import {
  addMeetingDuty, deleteMeetingDuty, deleteSpeaker, getClubMembersForAttendance, getMeetingDuties, getSpeakers, saveSpeaker,
  shareSpeakerToBureau, updateMeetingDuty, uploadSpeakerPhoto,
} from "@/services/api";
import type { ClubMemberSimple } from "@/types/attendance";
import type { MeetingDuty, SaveSpeaker, Speaker } from "@/types/volunteers";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const DUTIES = ["Greeter", "Sergeant at arms", "Grace", "Thought for the day", "Vote of thanks", "Introducing the speaker"];
const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const orNull = (v: string | null) => v?.trim() || null;
const blank = (): SaveSpeaker => ({ meetingDate: "", name: "", topic: null, bio: null, email: null, phone: null, showOnWebsite: true });

export default function SpeakersPage() {
  const { selectedClubId: clubId } = useAuth();
  const fmt = useFormat();
  const today = useToday();
  const [error, setError] = useState<string | null>(null);
  const [speakers, setSpeakers] = useState<Speaker[] | null>(null);
  const [duties, setDuties] = useState<MeetingDuty[] | null>(null);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  const coming = (speakers ?? []).filter((s) => s.meetingDate.slice(0, 10) >= today).sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
  const next = coming[0];
  const dash = (v: number | string | undefined) => (speakers ? v ?? "-" : "-");

  return (
    <div className="flex flex-col gap-6">
      <AgHero
        chips={<><HeroChip dot="#4ADE80">Volunteers module</HeroChip><HeroChip>Reminders 2 days before</HeroChip></>}
        title="Speakers and duties"
        lead="Schedule the speakers for your meetings and give members their meeting duties. Coming speakers marked for the website show on your club website."
      >
        <HeroTile label="Coming speakers" value={dash(coming.length)} sub="From today on" />
        <HeroTile label="Next speaker" value={next ? fmt.date(next.meetingDate.slice(0, 10)) : "-"} sub={next ? next.name : "Nobody scheduled"} />
        <HeroTile label="On the website" value={dash(coming.filter((s) => s.showOnWebsite).length)} sub="Coming and shown" />
        <HeroTile label="Duties assigned" value={duties ? duties.length : "-"} sub="Coming meetings" />
      </AgHero>
      <SpeakersSection clubId={clubId} onError={setError} onLoaded={setSpeakers} />
      <DutiesSection clubId={clubId} onError={setError} onLoaded={setDuties} />
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function SpeakersSection({ clubId, onError, onLoaded }: { clubId: number; onError: (m: string) => void; onLoaded: (l: Speaker[]) => void }) {
  const today = useToday();
  const [list, setList] = useState<Speaker[] | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<SaveSpeaker>(blank);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setList(null);
    getSpeakers(clubId, showPast ? {} : { from: today })
      .then((l) => { setList(l); onLoaded(l); })
      .catch((err) => onError(message(err, "Could not load the speakers.")));
  }, [clubId, showPast, today, onError, onLoaded]);
  useEffect(() => { load(); }, [load]);

  const reset = () => {
    setEditing(null);
    setForm(blank());
    setPhoto(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const body = { ...form, name: form.name.trim(), topic: orNull(form.topic), bio: orNull(form.bio), email: orNull(form.email), phone: orNull(form.phone) };
      const saved = await saveSpeaker(clubId, body, editing ?? undefined);
      if (photo) await uploadSpeakerPhoto(clubId, saved.id, photo);
      reset();
      setNotice("Speaker saved.");
      load();
    } catch (err) {
      onError(message(err, "Could not save the speaker."));
    } finally {
      setBusy(false);
    }
  };

  const edit = (s: Speaker) => {
    setEditing(s.id);
    setForm({ meetingDate: s.meetingDate.slice(0, 10), name: s.name, topic: s.topic, bio: s.bio, email: s.email, phone: s.phone, showOnWebsite: s.showOnWebsite });
    setPhoto(null);
  };

  const remove = async (s: Speaker) => {
    if (!(await confirmDialog({ message: `Remove ${s.name} from the speakers?`, destructive: true }))) return;
    try {
      await deleteSpeaker(clubId, s.id);
      if (editing === s.id) reset();
      load();
    } catch (err) {
      onError(message(err, "Could not remove the speaker."));
    }
  };

  const share = async (s: Speaker) => {
    if (!(await confirmDialog({ message: `Propose ${s.name} to your district's speaker bureau?` }))) return;
    try {
      await shareSpeakerToBureau(clubId, s.id);
      setNotice(`${s.name} is proposed to the district's speaker bureau.`);
    } catch (err) {
      onError(message(err, "Could not share the speaker."));
    }
  };

  const set = (patch: Partial<SaveSpeaker>) => setForm({ ...form, ...patch });

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <AgCard className="lg:col-span-8">
        <AgSectionHead title="Speaker schedule" hint={showPast ? "Every speaker, latest first" : "Coming meetings"}
          action={<Checkbox isSelected={showPast} onChange={setShowPast}>Show past speakers</Checkbox>} />
        {notice && <p className="m-0 mb-3 text-body-medium text-status-lime-text" role="status">{notice}</p>}
        {!list ? (
          <div aria-busy="true" className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
        ) : list.length === 0 ? (
          <div className="rounded-lg bg-background-secondary-default p-6">
            <p className="m-0 text-body-semibold text-text-primary">No speakers scheduled</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">
              Add a speaker with the form beside this list, or book one from the district&apos;s speaker bureau. Coming speakers
              marked for the website appear on your club website.
            </p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {list.map((s) => {
              const past = s.meetingDate.slice(0, 10) < today;
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0 sm:flex-nowrap">
                  <DateTile iso={s.meetingDate} muted={past} />
                  <PersonMark name={s.name} src={s.photoPath ? `${API}${s.photoPath}` : null} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-body-semibold text-text-primary">{s.name}</p>
                    <p className="m-0 truncate text-body-regular text-text-secondary">
                      {s.topic || "No topic yet"}{[s.email, s.phone].some(Boolean) ? ` · ${[s.email, s.phone].filter(Boolean).join(", ")}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {past ? <AgPill>Past</AgPill> : <AgPill tone={s.showOnWebsite ? "good" : "neutral"}>{s.showOnWebsite ? "On website" : "Hidden"}</AgPill>}
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiShareForwardLine} aria-label={`Share ${s.name} to the speaker bureau`} onClick={() => share(s)} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${s.name}`} onClick={() => edit(s)} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${s.name}`} onClick={() => remove(s)} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AgCard>

      <AgCard className="lg:col-span-4">
        <AgSectionHead title={editing ? "Edit speaker" : "Add a speaker"} hint="Email and phone never show on the website." />
        <form className="grid grid-cols-1 gap-4" onSubmit={save}>
          <FieldInput label="Meeting date" type="date" isRequired value={form.meetingDate} onChange={(v) => set({ meetingDate: v })} />
          <Input label="Name" isRequired maxLength={150} value={form.name} onChange={(v) => set({ name: v })} />
          <Input label="Topic" maxLength={250} value={form.topic ?? ""} onChange={(v) => set({ topic: v })} />
          <FieldTextArea label="Bio" rows={3} maxLength={4000} value={form.bio ?? ""} onChange={(v) => set({ bio: v })} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Input label="Email" type="email" maxLength={254} value={form.email ?? ""} onChange={(v) => set({ email: v })} />
            <Input label="Phone" type="tel" maxLength={40} value={form.phone ?? ""} onChange={(v) => set({ phone: v })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sp-photo" className="text-body-medium text-text-primary">Photo</label>
            <input id="sp-photo" ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp"
              className="w-full min-w-0 text-body-regular text-text-primary file:me-3 file:rounded-lg file:border file:border-border-button-default file:bg-background-primary-default file:px-2 file:py-1 file:text-body-medium file:text-text-primary"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            <span className="text-caption-1-medium text-text-secondary">JPG, PNG or WebP, up to 5 MB</span>
          </div>
          <Checkbox isSelected={form.showOnWebsite} onChange={(v) => set({ showOnWebsite: v })}>Show on the club website</Checkbox>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator-border pt-4">
            {editing && <Button type="button" variant="secondary" onClick={reset}>Cancel</Button>}
            <Button type="submit" disabled={busy} leadingIcon={busy ? undefined : editing ? RiSaveLine : RiAddLine}>
              {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}
              {editing ? "Save speaker" : "Add speaker"}
            </Button>
          </div>
        </form>
      </AgCard>
    </div>
  );
}

function DutiesSection({ clubId, onError, onLoaded }: { clubId: number; onError: (m: string) => void; onLoaded: (l: MeetingDuty[]) => void }) {
  const fmt = useFormat();
  const today = useToday();
  const [list, setList] = useState<MeetingDuty[] | null>(null);
  const [members, setMembers] = useState<ClubMemberSimple[]>([]);
  const [form, setForm] = useState({ meetingDate: "", duty: "", memberId: "", note: "" });
  const [busy, setBusy] = useState(false);
  // The duty being changed in the form; null while the form adds a new one.
  const [editingId, setEditingId] = useState<number | null>(null);

  const load = useCallback(() => {
    getMeetingDuties(clubId, { from: today })
      .then((l) => { setList(l); onLoaded(l); })
      .catch((err) => onError(message(err, "Could not load the meeting duties.")));
  }, [clubId, today, onError, onLoaded]);
  useEffect(() => { setList(null); load(); }, [load]);
  useEffect(() => {
    getClubMembersForAttendance(clubId).then(setMembers).catch(() => onError("Could not load the club's members."));
  }, [clubId, onError]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { meetingDate: form.meetingDate, duty: form.duty.trim(), memberId: Number(form.memberId), note: orNull(form.note) };
      if (editingId) await updateMeetingDuty(clubId, editingId, body);
      else await addMeetingDuty(clubId, body);
      setForm({ ...form, duty: "", memberId: "", note: "" });
      setEditingId(null);
      load();
    } catch (err) {
      onError(message(err, editingId ? "Could not save the duty." : "Could not add the duty."));
    } finally {
      setBusy(false);
    }
  };

  const edit = (d: MeetingDuty) => {
    setEditingId(d.id);
    setForm({ meetingDate: d.meetingDate.slice(0, 10), duty: d.duty, memberId: String(d.memberId), note: d.note ?? "" });
  };
  const cancelEdit = () => {
    setEditingId(null);
    setForm({ meetingDate: "", duty: "", memberId: "", note: "" });
  };

  const remove = async (d: MeetingDuty) => {
    if (!(await confirmDialog({ message: `Remove ${d.memberName ?? "this member"} as ${d.duty}?`, destructive: true }))) return;
    try {
      await deleteMeetingDuty(clubId, d.id);
      if (editingId === d.id) cancelEdit();
      load();
    } catch (err) {
      onError(message(err, "Could not remove the duty."));
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <AgCard className="lg:col-span-4">
        <AgSectionHead title={editingId ? "Change the duty" : "Assign a duty"} hint="The member gets a reminder two days before." />
        <form className="grid grid-cols-1 gap-4" onSubmit={add}>
          <FieldInput label="Meeting date" type="date" isRequired min={today} value={form.meetingDate} onChange={(v) => setForm({ ...form, meetingDate: v })} />
          <div>
            <FieldInput label="Duty" isRequired maxLength={100} list="du-suggestions" value={form.duty} onChange={(v) => setForm({ ...form, duty: v })}
              hint="Pick a suggestion or type your own" />
            <datalist id="du-suggestions">{DUTIES.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <FieldSelect label="Member" isRequired value={form.memberId} onChange={(v) => setForm({ ...form, memberId: v })} options={[
            { value: "", label: "Choose a member" },
            ...members.map((m) => ({ value: String(m.id), label: m.memberName })),
          ]} />
          <Input label="Note (optional)" maxLength={300} value={form.note} onChange={(v) => setForm({ ...form, note: v })} />
          <div className="flex justify-end gap-2 border-t border-separator-border pt-4">
            {editingId && <Button type="button" variant="secondary" disabled={busy} onClick={cancelEdit}>Cancel</Button>}
            <Button type="submit" disabled={busy} leadingIcon={busy ? undefined : editingId ? RiSaveLine : RiAddLine}>
              {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}{editingId ? "Save duty" : "Assign duty"}
            </Button>
          </div>
        </form>
      </AgCard>

      <AgCard className="lg:col-span-8">
        <AgSectionHead title="Meeting duties" hint="Duties for coming meetings" />
        {!list ? (
          <div aria-busy="true"><Skeleton className="h-48 w-full rounded-lg" /></div>
        ) : list.length === 0 ? (
          <div className="rounded-lg bg-background-secondary-default p-6">
            <p className="m-0 text-body-semibold text-text-primary">No duties for coming meetings</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Greeter, grace, vote of thanks and the rest: assign them with the form, and each member gets a reminder.</p>
          </div>
        ) : (
          <AgTable label="Meeting duties">
            <thead>
              <tr>
                <th className={agTh}>Meeting</th>
                <th className={agTh}>Duty</th>
                <th className={agTh}>Member</th>
                <th className={agTh}>Reminder</th>
                <th className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id}>
                  <td className={`${agTd} whitespace-nowrap tabular-nums`}>{fmt.date(d.meetingDate.slice(0, 10))}</td>
                  <td className={agTd}>{d.duty}{d.note && <span className="block text-text-secondary">{d.note}</span>}</td>
                  <td className={agTd}>
                    <span className="flex items-center gap-2"><PersonMark name={d.memberName ?? "?"} className="size-7" /><span className="whitespace-nowrap">{d.memberName}</span></span>
                  </td>
                  <td className={agTd}>{d.reminderSentAt ? <AgPill tone="good">Sent {fmt.date(d.reminderSentAt.slice(0, 10))}</AgPill> : <AgPill>Not yet</AgPill>}</td>
                  <td className={`${agTd} whitespace-nowrap text-end`}>
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${d.duty}`} onClick={() => edit(d)} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${d.duty}`} onClick={() => remove(d)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>
    </div>
  );
}
