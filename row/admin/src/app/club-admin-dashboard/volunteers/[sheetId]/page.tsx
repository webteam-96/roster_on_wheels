"use client";

/**
 * Club Admin Dashboard › Volunteers › one sign-up sheet ("new" starts one): the sheet and its slots, the public link,
 * each slot's sign-ups and the hours recorded afterwards. Flagged module "volunteers".
 */

import { confirmDialog } from "@/lib/confirm";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiFileCopyLine, RiSaveLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import ErrorAlert from "@/components/ErrorAlert";
import VolunteerSheetExtras from "@/components/volunteers/VolunteerSheetExtras";
import { FieldInput, FieldSelect, FieldTextArea } from "../boardFields";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import {
  createVolunteerSheet, deleteVolunteerSheet, getRotaryYears, getVolunteerSheet, getVolunteerTargets, removeVolunteerSignup,
  saveVolunteerHours, updateVolunteerSheet,
} from "@/services/api";
import { hoursEntries, toRows, toSlots, typedTotal, type SlotRow } from "@/lib/volunteers";
import type { SheetStatus, VolunteerSheet, VolunteerTargets } from "@/types/volunteers";
import type { RotaryYear } from "@/types/rotaryYear";
import { BASE_PATH } from "@/lib/basePath";

const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const emptySlot = (): SlotRow => ({ id: null, task: "", startsAt: "", endsAt: "", capacity: "1", filled: 0 });

interface Form {
  title: string;
  description: string;
  eventId: string;
  yearId: string;
  projectId: string;
  isPublic: boolean;
  status: SheetStatus;
  slots: SlotRow[];
}

const toForm = (s: VolunteerSheet | null): Form => ({
  title: s?.title ?? "",
  description: s?.description ?? "",
  eventId: s?.eventId ? String(s.eventId) : "",
  yearId: s?.yearId ? String(s.yearId) : "",
  projectId: s?.projectId ? String(s.projectId) : "",
  isPublic: s?.isPublic ?? true,
  status: s?.status ?? "open",
  slots: s ? toRows(s.slots) : [emptySlot()],
});

export default function VolunteerSheetPage() {
  const { selectedClubId: clubId } = useAuth();
  const fmt = useFormat();
  const router = useRouter();
  const param = String(useParams().sheetId);
  const isNew = param === "new";
  const id = isNew ? 0 : Number(param);
  const [sheet, setSheet] = useState<VolunteerSheet | null>(null);
  const [form, setForm] = useState<Form | null>(isNew ? toForm(null) : null);
  const [hours, setHours] = useState<Record<number, string>>({});
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [targets, setTargets] = useState<VolunteerTargets | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const show = (s: VolunteerSheet) => {
    setSheet(s);
    setForm(toForm(s));
    setHours(Object.fromEntries(s.slots.flatMap((sl) => sl.signups.map((su) => [su.id, su.hours == null ? "" : String(su.hours)]))));
  };

  useEffect(() => {
    getRotaryYears()
      .then((ys) => setYears([...ys].sort((a, b) => b.startDate.localeCompare(a.startDate))))
      .catch(() => setError("Could not load the Rotary years."));
  }, []);

  useEffect(() => {
    if (!clubId || isNew) return;
    setSheet(null);
    getVolunteerSheet(clubId, id).then(show).catch(() => setMissing(true));
  }, [clubId, id, isNew]);

  const yearId = form?.yearId ?? "";
  useEffect(() => {
    if (!clubId) return;
    getVolunteerTargets(clubId, yearId ? Number(yearId) : null)
      .then(setTargets)
      .catch(() => setError("Could not load the club's events and projects."));
  }, [clubId, yearId]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  if (missing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body-regular text-text-primary">This sign-up sheet was not found for your club.</p>
        <Link href="/club-admin-dashboard/volunteers" className="text-body-medium text-accent-500 underline">Back to the sign-up sheets</Link>
      </div>
    );
  }
  if (!form) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full rounded-2lg" />
        <Skeleton className="h-56 w-full rounded-2lg" />
      </div>
    );
  }

  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const setSlot = (i: number, patch: Partial<SlotRow>) => set({ slots: form.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const run = async (work: () => Promise<VolunteerSheet>, done: string) => {
    setBusy(true);
    setNotice(null);
    try {
      show(await work());
      setNotice(done);
    } catch (err) {
      setError(message(err, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const body = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      eventId: form.eventId ? Number(form.eventId) : null,
      yearId: form.projectId ? Number(form.yearId) : null,
      projectId: form.projectId ? Number(form.projectId) : null,
      isPublic: form.isPublic,
      status: form.status,
      slots: toSlots(form.slots),
    };
    if (!isNew) return run(() => updateVolunteerSheet(clubId, id, body), "Sheet saved.");
    setBusy(true);
    try {
      const created = await createVolunteerSheet(clubId, body);
      router.replace(`/club-admin-dashboard/volunteers/${created.id}`);
    } catch (err) {
      setError(message(err, "Could not create the sheet."));
      setBusy(false);
    }
  };

  const removeSignup = async (signupId: number) => {
    if (!(await confirmDialog({ message: "Remove this sign-up? The place frees up and any hours come off the totals.", destructive: true }))) return;
    run(() => removeVolunteerSignup(clubId, id, signupId), "Sign-up removed.");
  };

  const removeSheet = async () => {
    if (!(await confirmDialog({ message: "Delete this sheet with its slots and sign-ups? Its hours come off the project's man-hours.", destructive: true }))) return;
    setBusy(true);
    try {
      await deleteVolunteerSheet(clubId, id);
      router.push("/club-admin-dashboard/volunteers");
    } catch (err) {
      setError(message(err, "Could not delete the sheet."));
      setBusy(false);
    }
  };

  const link = sheet ? `${window.location.origin}${BASE_PATH}/public/volunteer/${sheet.publicToken}` : "";

  return (
    <div className="flex flex-col gap-5">
      <ButtonLink href="/club-admin-dashboard/volunteers" variant="secondary" size="small" leadingIcon={RiArrowLeftLine} className="self-start">
        All sign-up sheets
      </ButtonLink>
      <div>
        <h2 className="m-0 text-title-2-semibold text-text-primary">{isNew ? "New sign-up sheet" : sheet?.title}</h2>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">
          Slots with a task, a time and a number of places. Each person gets an email reminder in the 24 hours before
          their slot; members also see it in the app.
        </p>
      </div>
      {notice && <p className="m-0 text-body-medium text-status-lime-text" role="status">{notice}</p>}

      <AgCard className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Input className="md:col-span-2" label="Title" maxLength={200} value={form.title} onChange={(v) => set({ title: v })} />
            <FieldTextArea className="md:col-span-2" label="What volunteers should know" maxLength={4000} rows={3} value={form.description} onChange={(v) => set({ description: v })} />
            <FieldSelect label="Event" value={form.eventId} onChange={(v) => set({ eventId: v })} options={[
              { value: "", label: "No event" },
              ...(targets?.events ?? []).map((e) => ({ value: String(e.id), label: `${e.title}${e.date ? `, ${fmt.date(e.date)}` : ""}` })),
            ]} />
            <FieldSelect label="Status" value={form.status} onChange={(v) => set({ status: v as SheetStatus })} options={[
              { value: "open", label: "Open for sign-ups" },
              { value: "closed", label: "Closed to new sign-ups (reminders still go out)" },
            ]} />
            <FieldSelect label="Service project: Rotary year" value={form.yearId} onChange={(v) => set({ yearId: v, projectId: "" })} options={[
              { value: "", label: "No project" },
              ...years.map((y) => ({ value: String(y.id), label: y.yearLabel })),
            ]} />
            <FieldSelect label="Service project" value={form.projectId} isDisabled={!form.yearId} onChange={(v) => set({ projectId: v })}
              hint="Hours recorded on this sheet are added to the project's man-hours."
              options={[
                { value: "", label: form.yearId ? "Choose a project" : "Choose the year first" },
                ...(form.yearId ? targets?.projects ?? [] : []).map((p) => ({ value: String(p.id), label: `${p.title}${p.date ? `, ${fmt.date(p.date)}` : ""}` })),
              ]} />
          </div>
          <Checkbox isSelected={form.isPublic} onChange={(v) => set({ isPublic: v })}>
            Public link: anyone with the link can sign up with their name and email
          </Checkbox>

          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-headline-semibold text-text-primary">Slots</h3>
            <AgTable label="Slots">
                <thead>
                  <tr>
                    <th className={agTh}>Task</th>
                    <th className={agTh}>Starts</th>
                    <th className={agTh}>Ends (optional)</th>
                    <th className={agTh}>Places</th>
                    <th className={agTh}>Taken</th>
                    <th className={agTh}><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {form.slots.map((s, i) => (
                    <tr key={s.id ?? `new-${i}`}>
                      <td className={agTd}><Input aria-label="Task" maxLength={200} value={s.task} onChange={(v) => setSlot(i, { task: v })} /></td>
                      <td className={agTd}><FieldInput aria-label="Starts" type="datetime-local" value={s.startsAt} onChange={(v) => setSlot(i, { startsAt: v })} /></td>
                      <td className={agTd}><FieldInput aria-label="Ends" type="datetime-local" value={s.endsAt} onChange={(v) => setSlot(i, { endsAt: v })} /></td>
                      <td className={`${agTd} w-24`}>
                        <FieldInput aria-label="Places" type="number" min={Math.max(1, s.filled)} max={1000} value={s.capacity}
                          onChange={(v) => setSlot(i, { capacity: v })} />
                      </td>
                      <td className={`${agTd} tabular-nums`}>{s.filled}</td>
                      <td className={agTd}>
                        <Button type="button" variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Remove slot" disabled={s.filled > 0 || form.slots.length === 1}
                          title={s.filled > 0 ? "Remove its sign-ups first" : undefined}
                          onClick={() => set({ slots: form.slots.filter((_, j) => j !== i) })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
            </AgTable>
            <Button type="button" variant="secondary" size="small" className="self-start" leadingIcon={RiAddLine} disabled={form.slots.length >= 50}
              onClick={() => set({ slots: [...form.slots, emptySlot()] })}>
              Add a slot
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={busy || !form.title.trim()} leadingIcon={busy ? undefined : RiSaveLine}>
              {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}{isNew ? "Create sheet" : "Save sheet"}
            </Button>
            {!isNew && (
              <Button variant="secondary" onClick={removeSheet} disabled={busy} leadingIcon={RiDeleteBinLine} className="text-text-destructive">
                Delete sheet
              </Button>
            )}
          </div>
      </AgCard>

      {sheet && sheet.isPublic && sheet.status === "open" && (
        <AgCard>
            <AgSectionHead title="Public sign-up link" hint="Share it by email or on your website. People give their name and email and agree to the club keeping them for this sign-up." />
            <div className="flex flex-wrap items-center gap-2">
              <FieldInput isReadOnly value={link} onChange={() => {}} className="max-w-xl" aria-label="Public sign-up link" onFocus={(e) => e.target.select()} />
              <Button variant="secondary" size="small" leadingIcon={RiFileCopyLine}
                onClick={() => navigator.clipboard.writeText(link).then(() => setNotice("Link copied."), () => setError("Could not copy the link."))}>
                Copy link
              </Button>
            </div>
        </AgCard>
      )}

      {sheet && (
        <AgCard className="flex flex-col gap-5">
            <div>
              <h3 className="m-0 text-headline-semibold text-text-primary">Sign-ups and hours</h3>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">After the event, record each person&apos;s hours and save.</p>
            </div>
            {sheet.slots.map((slot) => (
              <div key={slot.id} className="flex flex-col gap-2">
                <p className="m-0 text-body-regular">
                  <span className="text-body-semibold text-text-primary">{slot.task}</span>{" "}
                  <span className="text-text-secondary">{fmt.dateTime(slot.startsAt)}, {slot.filled} of {slot.capacity} places taken</span>
                </p>
                {slot.signups.length === 0 ? (
                  <p className="m-0 text-body-regular text-text-secondary">No sign-ups yet.</p>
                ) : (
                  <AgTable label={`Sign-ups for ${slot.task}`}>
                      <thead>
                        <tr>
                          <th className={agTh}>Name</th>
                          <th className={agTh}>Signed up as</th>
                          <th className={agTh}>Reminder</th>
                          <th className={agTh}>Hours</th>
                          <th className={agTh}><span className="sr-only">Remove</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {slot.signups.map((su) => (
                          <tr key={su.id}>
                            <td className={agTd}>{su.name}</td>
                            <td className={agTd}>{su.memberId ? "Member" : su.email}</td>
                            <td className={agTd}>{su.reminderSentAt ? fmt.dateTime(su.reminderSentAt) : "Not yet"}</td>
                            <td className={`${agTd} w-28`}>
                              <FieldInput aria-label={`Hours for ${su.name}`} type="number" min={0} max={999} step={0.25} value={hours[su.id] ?? ""}
                                onChange={(v) => setHours({ ...hours, [su.id]: v })} />
                            </td>
                            <td className={agTd}>
                              <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${su.name}`} disabled={busy} onClick={() => removeSignup(su.id)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                  </AgTable>
                )}
              </div>
            ))}
            <div className="flex flex-col items-start gap-2 border-t border-separator-border pt-4 text-body-regular text-text-primary">
              <p className="m-0">Hours on this sheet: <span className="text-body-semibold tabular-nums">{fmt.number(typedTotal(hours))}</span></p>
              <p className="m-0 text-text-secondary">
                {sheet.projectTitle
                  ? `${fmt.number(sheet.hoursApplied)} of them are in the man-hours of "${sheet.projectTitle}", which now records ${fmt.number(sheet.projectManHours ?? 0)} man-hours.`
                  : "Link a service project above to add these hours to its man-hours."}
              </p>
              <Button onClick={() => run(() => saveVolunteerHours(clubId, id, hoursEntries(hours)), "Hours saved.")}
                disabled={busy || Object.keys(hours).length === 0} leadingIcon={busy ? undefined : RiSaveLine}>
                {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Save hours
              </Button>
            </div>
        </AgCard>
      )}

      {sheet && (
        <VolunteerSheetExtras clubId={clubId} sheetId={id} onNotice={setNotice} onError={setError}
          onChanged={() => { getVolunteerSheet(clubId, id).then(show).catch(() => setError("Could not reload the sheet.")); }} />
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
