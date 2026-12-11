"use client";

/**
 * Club admin Youth programs in the AG design (flagged module "youth_programs"). Same API calls and rules as
 * components/youth/YouthPrograms.tsx for the club scope (the district admin keeps that one): the appointed club youth
 * officer, RYLA and RLI participants per program year, and the Youth Protection clearance register. Only appointees
 * see the records (the API enforces it).
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiPencilLine, RiSaveLine, RiSearchLine, RiShieldUserLine } from "@remixicon/react";
import ErrorAlert from "@/components/ErrorAlert";
import { confirmDialog } from "@/lib/confirm";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgError, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { FieldInput, FieldSelect } from "../volunteers/boardFields";
import { PersonMark } from "../clubAvatar";
import { useFormat } from "@/hooks/useFormat";
import { useAuth } from "@/contexts/AuthContext";
import {
  addYouthOfficer, addYouthParticipant, deleteYouthParticipant, getYouthClearances, getYouthOfficers, getYouthParticipants, getYouthYears,
  removeYouthOfficer, saveYouthClearance, searchYouthMembers, setYouthParticipantStatus,
  type YouthClearance, type YouthMemberPick, type YouthOfficer, type YouthParticipant, type YouthProgram, type YouthScope, type YouthYear,
} from "@/services/api";
import { ACTION_LABEL, CLEARANCE_LABEL, PROGRAM_LABEL, STATUS_LABEL, dayInput, nextStatuses } from "@/lib/youth";

const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const forbidden = (err: any) => err?.response?.status === 403;
type Load<T> = { data: T | null; error: string | null; denied: boolean };
const loading = <T,>(): Load<T> => ({ data: null, error: null, denied: false });
const clearanceTone = (s: YouthClearance["state"]): AgTone => (s === "expired" ? "bad" : s === "expiring" ? "warn" : s === "cleared" ? "good" : "neutral");

function MemberPicker({ scope, label, onPick }: { scope: YouthScope; label: string; onPick: (m: YouthMemberPick) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<YouthMemberPick[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = async () => {
    setBusy(true);
    try { setHits(await searchYouthMembers(scope, q)); } catch (err) { setError(message(err, "Could not search the members.")); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <Input className="min-w-0 flex-1" label={label} value={q} placeholder="Member name" onChange={setQ}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
        <Button type="button" variant="secondary" iconOnly leadingIcon={RiSearchLine} aria-label="Search" onClick={search} disabled={busy} />
      </div>
      {hits && (hits.length === 0 ? <p className="m-0 text-body-regular text-text-secondary">No active member matches.</p> : (
        <ul className="m-0 max-h-56 list-none overflow-y-auto rounded-lg border border-separator-border p-0">
          {hits.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 border-t border-separator-border px-3 py-2 first:border-t-0">
              <span className="flex min-w-0 items-center gap-2"><PersonMark name={m.name} className="size-7" /><span className="truncate text-body-medium">{m.name}</span></span>
              <Button type="button" size="small" variant="secondary" onClick={() => { onPick(m); setHits(null); setQ(""); }}>Choose</Button>
            </li>
          ))}
        </ul>
      ))}
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

export default function ClubYouthPrograms({ clubId }: { clubId: number }) {
  const [scope] = useState<YouthScope>(() => ({ kind: "clubs", id: clubId }));
  const fmt = useFormat();
  const [officers, setOfficers] = useState<Load<YouthOfficer[]>>(loading);
  const [years, setYears] = useState<YouthYear[]>([]);
  const [yearId, setYearId] = useState<number | null>(null);
  const [program, setProgram] = useState<YouthProgram | "">("");
  const [tab, setTab] = useState<"participants" | "clearances">("participants");
  const [people, setPeople] = useState<Load<YouthParticipant[]>>(loading);
  const [clearances, setClearances] = useState<Load<YouthClearance[]>>(loading);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ program: YouthProgram; fullName: string; contactEmail: string } | null>(null);
  const [editing, setEditing] = useState<{ memberId: number; name: string; trainingDate: string; checkDate: string; expiryDate: string } | null>(null);

  const loadOfficers = useCallback(() => {
    setOfficers(loading());
    getYouthOfficers(scope).then((data) => setOfficers({ data, error: null, denied: false }))
      .catch((err) => setOfficers({ data: null, error: message(err, "Could not load the appointments."), denied: forbidden(err) }));
  }, [scope]);
  const loadPeople = useCallback(() => {
    if (!yearId) return;
    setPeople(loading());
    getYouthParticipants(scope, yearId, program).then((data) => setPeople({ data, error: null, denied: false }))
      .catch((err) => setPeople({ data: null, error: message(err, "Could not load the participants."), denied: forbidden(err) }));
  }, [scope, yearId, program]);
  const loadClearances = useCallback(() => {
    setClearances(loading());
    getYouthClearances(scope).then((data) => setClearances({ data, error: null, denied: false }))
      .catch((err) => setClearances({ data: null, error: message(err, "Could not load the clearances."), denied: forbidden(err) }));
  }, [scope]);

  // The API shows records only to the appointed youth officer (the `officers` list): ask for them only then, so an
  // admin who is not the officer gets the locked card without 403s (ROW2-3, as DistrictYouthPrograms). null = not known yet.
  const { user } = useAuth();
  const isOfficer = officers.data ? officers.data.some((o) => o.memberId === user?.memberId) : null;
  const lockedOut = isOfficer === false || (!!officers.error && !officers.data);
  useEffect(() => { loadOfficers(); }, [loadOfficers]);
  useEffect(() => { if (isOfficer) loadClearances(); }, [isOfficer, loadClearances]);
  useEffect(() => {
    getYouthYears().then((ys) => { setYears(ys); setYearId((ys.find((y) => y.isCurrent) ?? ys[0])?.id ?? null); })
      .catch((err) => setError(message(err, "Could not load the program years.")));
  }, []);
  useEffect(() => { if (isOfficer) loadPeople(); }, [isOfficer, loadPeople]);

  const act = async (work: () => Promise<unknown>, after: () => void, fallback: string) => {
    setBusy(true);
    try { await work(); after(); } catch (err) { setError(message(err, fallback)); } finally { setBusy(false); }
  };
  // A wrong entry can be removed until it is approved (the API refuses after that: Withdraw is the way then).
  const removeParticipant = async (p: YouthParticipant) => {
    if (!(await confirmDialog({ title: "Remove participant?", message: `${p.fullName} is removed from this program year.`, confirmLabel: "Remove", destructive: true }))) return;
    await act(() => deleteYouthParticipant(scope.id, p.id), loadPeople, "Could not remove the participant.");
  };
  const reloadAll = () => { loadOfficers(); loadPeople(); loadClearances(); };

  const denied = (
    <div className="flex items-start gap-4 rounded-lg bg-background-secondary-default p-6">
      <RiShieldUserLine aria-hidden className="size-6 shrink-0 text-foreground-icon-secondary" />
      <div>
        <p className="m-0 text-body-semibold text-text-primary">Only the club youth officer sees these records</p>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">
          Youth data is sensitive. If you hold this role, appoint yourself in the Club youth officer card, and the RYLA,
          RLI and Youth Protection records open here.
        </p>
      </div>
    </div>
  );
  const officerNames = officers.data?.map((o) => o.memberName) ?? [];
  const expiring = clearances.data?.filter((c) => c.state === "expired" || c.state === "expiring").length;
  const yearLabel = years.find((y) => y.id === yearId)?.label;
  const lockedOr = (v: number | undefined, l: Load<unknown>) => (lockedOut || l.denied ? "Locked" : v ?? "-");

  return (
    <div className="flex flex-col gap-6">
      <AgHero
        chips={<>{yearLabel && <HeroChip dot="#4ADE80">Program year {yearLabel}</HeroChip>}<HeroChip>RYLA · RLI · Youth Protection</HeroChip></>}
        title="Youth Programs"
        lead="RYLA and RLI participants by program year, and Youth Protection clearances for volunteers. Only the appointed club youth officer sees these records."
      >
        <HeroTile label="Youth officer" value={officers.data ? (officerNames.length || "None") : "-"} sub={officerNames[0] ?? "Nobody appointed yet"} />
        <HeroTile label="Participants" value={lockedOr(people.data?.length, people)} sub={yearLabel ? `RYLA and RLI, ${yearLabel}` : "This program year"} />
        <HeroTile label="Clearances" value={lockedOr(clearances.data?.length, clearances)} sub="Volunteers on record" />
        <HeroTile label="Expiring or expired" value={lockedOr(expiring, clearances)} sub="Need renewal" />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Club youth officer" hint="The only person who sees the youth records" />
          {officers.error && !officers.data ? <AgError message={officers.error} />
            : !officers.data ? <Skeleton className="h-16 w-full rounded-lg" />
            : officers.data.length === 0 ? <p className="m-0 mb-4 text-body-regular text-text-secondary">Nobody is appointed yet.</p>
            : (
              <ul className="m-0 mb-4 flex list-none flex-col p-0">
                {officers.data.map((o) => (
                  <li key={o.memberId} className="flex items-center justify-between gap-2 border-t border-separator-border py-2.5 first:border-t-0 first:pt-0">
                    <span className="flex min-w-0 items-center gap-3"><PersonMark name={o.memberName} className="size-9" /><span className="truncate text-body-semibold">{o.memberName}</span></span>
                    <Button type="button" size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${o.memberName}`} disabled={busy}
                      onClick={() => act(() => removeYouthOfficer(scope, o.memberId), reloadAll, "Could not remove the appointment.")} />
                  </li>
                ))}
              </ul>
            )}
          <div className="border-t border-separator-border pt-4">
            <MemberPicker scope={scope} label="Appoint a club youth officer"
              onPick={(m) => act(() => addYouthOfficer(scope, m.id), reloadAll, "Could not appoint this member.")} />
          </div>
        </AgCard>

        <AgCard className="lg:col-span-8">
          <Tabs selectedKey={tab} onSelectionChange={(k) => startTransition(() => setTab(k as typeof tab))}>
            <TabList aria-label="Youth records" className="mb-4">
              <Tab id="participants">RYLA and RLI</Tab>
              <Tab id="clearances">Youth Protection</Tab>
            </TabList>

            <TabPanel id="participants">
              <AgTabSwap id="participants">
                {lockedOut || people.denied ? denied : (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <FieldSelect label="Program year" className="w-full sm:w-44" value={yearId ? String(yearId) : ""} onChange={(v) => setYearId(Number(v))}
                        options={years.map((y) => ({ value: String(y.id), label: y.label }))} />
                      <FieldSelect label="Program" className="w-full sm:w-44" value={program} onChange={(v) => setProgram(v as YouthProgram | "")}
                        options={[{ value: "", label: "RYLA and RLI" }, { value: "ryla", label: "RYLA" }, { value: "rli", label: "RLI" }]} />
                      {!draft && (
                        <Button type="button" className="sm:ms-auto" leadingIcon={RiAddLine} onClick={() => setDraft({ program: "ryla", fullName: "", contactEmail: "" })}>Add participant</Button>
                      )}
                    </div>
                    {draft && yearId && (
                      <div className="grid grid-cols-1 gap-4 rounded-lg bg-background-secondary-default p-4 sm:grid-cols-3">
                        <FieldSelect label="Program" value={draft.program} onChange={(v) => setDraft({ ...draft, program: v as YouthProgram })}
                          options={[{ value: "ryla", label: "RYLA" }, { value: "rli", label: "RLI" }]} />
                        <Input label="Full name" maxLength={150} value={draft.fullName} onChange={(v) => setDraft({ ...draft, fullName: v })} />
                        <Input label="Contact email (optional)" type="email" maxLength={254} value={draft.contactEmail} onChange={(v) => setDraft({ ...draft, contactEmail: v })} />
                        <div className="flex justify-end gap-2 sm:col-span-3">
                          <Button type="button" variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
                          <Button type="button" disabled={busy} leadingIcon={RiSaveLine}
                            onClick={() => act(() => addYouthParticipant(scope.id, { program: draft.program, yearId, fullName: draft.fullName, contactEmail: draft.contactEmail || null }),
                              () => { setDraft(null); loadPeople(); }, "Could not add the participant.")}>Save</Button>
                        </div>
                      </div>
                    )}
                    {people.error ? <AgError message={people.error} />
                      : !people.data ? <Skeleton className="h-40 w-full rounded-lg" />
                      : people.data.length === 0 ? (
                        <div className="rounded-lg bg-background-secondary-default p-6">
                          <p className="m-0 text-body-semibold text-text-primary">No participants for this program year yet</p>
                          <p className="m-0 mt-1 text-body-regular text-text-secondary">Add the young people your club sponsors for RYLA or RLI; the district confirms them.</p>
                        </div>
                      ) : (
                        <AgTable label="Participants">
                          <thead>
                            <tr>
                              <th className={agTh}>Participant</th>
                              <th className={agTh}>Program</th>
                              <th className={agTh}>Added</th>
                              <th className={agTh}>Status</th>
                              <th className={agTh}><span className="sr-only">Actions</span></th>
                            </tr>
                          </thead>
                          <tbody>
                            {people.data.map((p) => (
                              <tr key={p.id}>
                                <td className={agTd}>
                                  <span className="flex items-center gap-3"><PersonMark name={p.fullName} className="size-8" />
                                    <span><span className="block text-body-semibold">{p.fullName}</span>{p.contactEmail && <span className="block text-text-secondary">{p.contactEmail}</span>}</span>
                                  </span>
                                </td>
                                <td className={agTd}><AgPill tone="info">{PROGRAM_LABEL[p.program]}</AgPill></td>
                                <td className={`${agTd} whitespace-nowrap`}>{fmt.date(p.createdDate)}</td>
                                <td className={agTd}><AgPill>{STATUS_LABEL[p.status]}</AgPill></td>
                                <td className={`${agTd} text-end`}>
                                  <div className="flex flex-wrap justify-end gap-1.5">
                                    {nextStatuses(p.status, false).map((s) => (
                                      <Button key={s} type="button" size="small" variant="secondary" disabled={busy}
                                        onClick={() => act(() => setYouthParticipantStatus(scope, p.id, s), loadPeople, "Could not change the status.")}>{ACTION_LABEL[s]}</Button>
                                    ))}
                                    {["applied", "withdrawn", "declined"].includes(p.status) && (
                                      <Button type="button" size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy}
                                        aria-label={`Remove ${p.fullName}`} onClick={() => removeParticipant(p)} />
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </AgTable>
                      )}
                  </div>
                )}
              </AgTabSwap>
            </TabPanel>

            <TabPanel id="clearances">
              <AgTabSwap id="clearances">
                {lockedOut || clearances.denied ? denied : (
                  <div className="flex flex-col gap-4">
                    <p className="m-0 text-body-regular text-text-secondary">
                      Each volunteer&apos;s Youth Protection training and background check. Volunteers get an email reminder when
                      their clearance expires within 60 days.
                    </p>
                    {editing && (
                      <div className="grid grid-cols-1 gap-4 rounded-lg bg-background-secondary-default p-4 sm:grid-cols-3">
                        <p className="m-0 text-body-semibold text-text-primary sm:col-span-3">{editing.name}</p>
                        {([["trainingDate", "Training date"], ["checkDate", "Background check date"], ["expiryDate", "Expiry date"]] as const).map(([k, label]) => (
                          <FieldInput key={k} label={label} type="date" value={editing[k]} onChange={(v) => setEditing({ ...editing, [k]: v })} />
                        ))}
                        <div className="flex justify-end gap-2 sm:col-span-3">
                          <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                          <Button type="button" disabled={busy} leadingIcon={RiSaveLine}
                            onClick={() => act(() => saveYouthClearance(scope, editing.memberId, {
                              trainingDate: editing.trainingDate || null, checkDate: editing.checkDate || null, expiryDate: editing.expiryDate || null,
                            }), () => { setEditing(null); loadClearances(); }, "Could not save the clearance.")}>Save</Button>
                        </div>
                      </div>
                    )}
                    {clearances.error ? <AgError message={clearances.error} />
                      : !clearances.data ? <Skeleton className="h-40 w-full rounded-lg" />
                      : clearances.data.length === 0 ? (
                        <div className="rounded-lg bg-background-secondary-default p-6">
                          <p className="m-0 text-body-semibold text-text-primary">No clearances recorded yet</p>
                          <p className="m-0 mt-1 text-body-regular text-text-secondary">Volunteers who work with young people appear here once their training and background check are recorded.</p>
                        </div>
                      ) : (
                        <AgTable label="Youth Protection clearances">
                          <thead>
                            <tr>
                              <th className={agTh}>Volunteer</th>
                              <th className={agTh}>Training</th>
                              <th className={agTh}>Background check</th>
                              <th className={agTh}>Expires</th>
                              <th className={agTh}>State</th>
                              <th className={agTh}><span className="sr-only">Actions</span></th>
                            </tr>
                          </thead>
                          <tbody>
                            {clearances.data.map((c) => (
                              <tr key={c.memberId}>
                                <td className={agTd}><span className="flex items-center gap-3"><PersonMark name={c.memberName} className="size-8" /><span className="text-body-semibold">{c.memberName}</span></span></td>
                                <td className={`${agTd} whitespace-nowrap`}>{c.trainingDate ? fmt.date(c.trainingDate) : ""}</td>
                                <td className={`${agTd} whitespace-nowrap`}>{c.checkDate ? fmt.date(c.checkDate) : ""}</td>
                                <td className={`${agTd} whitespace-nowrap`}>{c.expiryDate ? fmt.date(c.expiryDate) : ""}</td>
                                <td className={agTd}><AgPill tone={clearanceTone(c.state)}>{CLEARANCE_LABEL[c.state]}</AgPill></td>
                                <td className={`${agTd} text-end`}>
                                  <Button type="button" size="small" variant="ghost" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${c.memberName}`} onClick={() => setEditing({
                                    memberId: c.memberId, name: c.memberName, trainingDate: dayInput(c.trainingDate), checkDate: dayInput(c.checkDate), expiryDate: dayInput(c.expiryDate),
                                  })} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </AgTable>
                      )}
                  </div>
                )}
              </AgTabSwap>
            </TabPanel>
          </Tabs>
        </AgCard>
      </div>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
