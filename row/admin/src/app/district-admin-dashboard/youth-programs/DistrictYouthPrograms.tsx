"use client";

/**
 * District admin view of Youth programs (flag "youth_programs") in the AG design: the district youth chair, RYLA and
 * RLI participants per program year, and the Youth Protection clearance register.
 * FORK of components/youth/YouthPrograms.tsx (still used by club admin) with the district branch only. Same API calls,
 * messages and permissions (the API decides who sees records). Logic changes must be made in BOTH places.
 */

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { parseDate } from "@internationalized/date";
import { RiDeleteBinLine, RiSearchLine } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import ErrorAlert from "@/components/ErrorAlert";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import {
  addYouthOfficer, getYouthClearances, getYouthOfficers, getYouthParticipants, getYouthYears,
  removeYouthOfficer, saveYouthClearance, searchYouthMembers, setYouthParticipantStatus,
  type YouthClearance, type YouthMemberPick, type YouthOfficer, type YouthParticipant, type YouthProgram, type YouthScope, type YouthYear,
} from "@/services/api";
import { ACTION_LABEL, CLEARANCE_LABEL, PROGRAM_LABEL, STATUS_LABEL, dayInput, nextStatuses } from "@/lib/youth";
import { cx } from "@/utils/cx";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const forbidden = (err: any) => err?.response?.status === 403;

type Load<T> = { data: T | null; error: string | null; denied: boolean };
const loading = <T,>(): Load<T> => ({ data: null, error: null, denied: false });
const ROLE = "district youth chair";
const CLEAR_TONE: Record<YouthClearance["state"], AgTone> = { cleared: "good", expiring: "warn", expired: "bad", incomplete: "neutral" };

function Rows({ n = 3 }: { n?: number }) {
  return <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-11 rounded-lg" />)}</div>;
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2lg border border-dashed border-border-primary p-6">
      <p className="m-0 text-body-semibold text-text-primary">{title}</p>
      <p className="m-0 mt-1 max-w-[560px] text-body-regular text-text-secondary">{children}</p>
    </div>
  );
}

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
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <Input className="min-w-0 flex-1" label={label} value={q} placeholder="Member name" onChange={setQ} />
        <Button type="submit" variant="secondary" leadingIcon={RiSearchLine} disabled={busy}>{busy ? "Searching" : "Search"}</Button>
      </form>
      {hits && (hits.length === 0 ? <p className="m-0 text-body-regular text-text-tertiary">No active member matches.</p> : (
        <ul className="m-0 max-h-56 list-none overflow-y-auto rounded-2lg border border-border-primary p-0">
          {hits.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 border-b border-separator-border px-3 py-2 last:border-0">
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar size="sm" initials={m.name} />
                <span className="min-w-0 truncate text-body-medium text-text-primary">{m.name}{m.clubName ? <span className="text-text-tertiary">, {m.clubName}</span> : null}</span>
              </span>
              <Button type="button" size="small" variant="secondary" onClick={() => { onPick(m); setHits(null); setQ(""); }}>Choose</Button>
            </li>
          ))}
        </ul>
      ))}
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label>{label}</Label>
      <DatePicker aria-label={label} className="w-full" value={value ? parseDate(value) : null} onChange={(d) => onChange(d ? d.toString() : "")} />
    </div>
  );
}

export default function DistrictYouthPrograms({ districtId }: { districtId: number }) {
  const scope = useMemo<YouthScope>(() => ({ kind: "districts", id: districtId }), [districtId]);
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

  // The API shows records only to the appointed chair (youth_officers), the same list as `officers`: ask for them only
  // then, so an admin who is not the chair gets the locked card without 403s (ROW2-3). null = not known yet.
  const { user } = useAuth();
  const isChair = officers.data ? officers.data.some((o) => o.memberId === user?.memberId) : null;
  const lockedOut = isChair === false || (!!officers.error && !officers.data);
  useEffect(() => { loadOfficers(); }, [loadOfficers]);
  useEffect(() => { if (isChair) loadClearances(); }, [isChair, loadClearances]);
  useEffect(() => {
    getYouthYears().then((ys) => { setYears(ys); setYearId((ys.find((y) => y.isCurrent) ?? ys[0])?.id ?? null); })
      .catch((err) => setError(message(err, "Could not load the program years.")));
  }, []);
  useEffect(() => { if (isChair) loadPeople(); }, [isChair, loadPeople]);

  const act = async (work: () => Promise<unknown>, after: () => void, fallback: string) => {
    setBusy(true);
    try { await work(); after(); } catch (err) { setError(message(err, fallback)); } finally { setBusy(false); }
  };

  const peopleDenied = lockedOut || people.denied;
  const clearancesDenied = lockedOut || clearances.denied;
  const denied = peopleDenied || clearancesDenied;
  const deniedCard = (
    <Empty title="Records are locked">
      Youth records are visible only to the appointed {ROLE}. If you hold this role, appoint yourself in the card above.
    </Empty>
  );
  const chair = officers.data?.[0];
  const yearLabel = years.find((y) => y.id === yearId)?.label;
  const attention = clearances.data?.filter((c) => c.state === "expiring" || c.state === "expired").length;
  const locked = "Locked";

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#4ADE80">Youth Programs</HeroChip>
          {yearLabel && <HeroChip>{yearLabel}</HeroChip>}
          <HeroChip>Sensitive data</HeroChip>
        </>}
        title="Youth Programs"
        lead={`RYLA and RLI participants by program year, and Youth Protection clearances for volunteers. Only the appointed ${ROLE} sees these records.`}
      >
        <HeroTile label="District youth chair" value={officers.data ? (chair ? chair.memberName : "None") : "..."}
          sub={officers.data ? (chair ? (chair.clubName ?? "Appointed") : "Appoint one below") : undefined} />
        <HeroTile label="Participants" value={peopleDenied ? locked : people.data ? people.data.length : "..."} sub={yearLabel ? `Program year ${yearLabel}` : "This program year"} />
        <HeroTile label="Clearances" value={clearancesDenied ? locked : clearances.data ? clearances.data.length : "..."} sub="Volunteers recorded" />
        <HeroTile label="Need attention" value={clearancesDenied ? locked : attention ?? "..."} sub="Expired or expiring soon" />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-5">
          <AgSectionHead title="District youth chair" hint="The appointee sees and manages the youth records. Admins appoint." />
          {officers.error && !officers.data ? <p role="alert" className="m-0 text-body-medium text-text-error-primary">{officers.error}</p>
            : !officers.data ? <Rows n={1} />
            : officers.data.length === 0 ? <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">Nobody is appointed yet.</p>
            : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {officers.data.map((o) => (
                  <li key={o.memberId} className="flex items-center justify-between gap-3 rounded-2lg bg-background-secondary-default px-3 py-2.5">
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar size="md" initials={o.memberName} />
                      <span className="min-w-0">
                        <span className="block truncate text-body-semibold text-text-primary">{o.memberName}</span>
                        {o.clubName && <span className="block truncate text-body-regular text-text-tertiary">{o.clubName}</span>}
                      </span>
                    </span>
                    <Button type="button" size="small" variant="secondary" leadingIcon={RiDeleteBinLine} disabled={busy}
                      onClick={() => act(() => removeYouthOfficer(scope, o.memberId), loadOfficers, "Could not remove the appointment.")}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          <div className="mt-5 border-t border-separator-border pt-4">
            <MemberPicker scope={scope} label={`Appoint a ${ROLE}`}
              onPick={(m) => act(() => addYouthOfficer(scope, m.id), loadOfficers, "Could not appoint this member.")} />
          </div>
        </AgCard>

        <AgCard className="lg:col-span-7">
          <AgSectionHead title="How youth records work" hint="Youth data is sensitive, so access follows the appointment." />
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {[
              ["Appoint", `Choose the ${ROLE}. Only that member sees participants and clearances.`],
              ["Participants", "Clubs add RYLA and RLI participants for a program year. The district approves, marks attendance and completion."],
              ["Clearances", "Record each volunteer's Youth Protection training and background check. Volunteers get an email when theirs expires within 60 days."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-body-semibold tabular-nums text-text-primary">{i + 1}</span>
                <span className="min-w-0"><span className="block text-body-semibold text-text-primary">{t}</span><span className="block text-body-regular text-text-secondary">{d}</span></span>
              </li>
            ))}
          </ol>
          {denied && <div className="mt-4"><AgPill tone="warn">Records are locked for you</AgPill></div>}
        </AgCard>
      </div>

      <AgCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl aria-label="Youth records" selectedKeys={[tab]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setTab(k as typeof tab)); }}>
            <SegmentedControlItem id="participants">RYLA and RLI</SegmentedControlItem>
            <SegmentedControlItem id="clearances">Youth Protection</SegmentedControlItem>
          </SegmentedControl>
          {tab === "participants" && !peopleDenied && (
            <div className="flex flex-wrap items-end gap-3">
              <FieldSelect className="w-[180px]" aria-label="Program year" value={yearId ? String(yearId) : ""} onChange={(v) => setYearId(Number(v))}
                options={years.map((y) => ({ value: String(y.id), label: y.label }))} />
              <FieldSelect className="w-[180px]" aria-label="Program" value={program} onChange={(v) => setProgram(v as YouthProgram | "")}
                options={[{ value: "", label: "RYLA and RLI" }, { value: "ryla", label: "RYLA" }, { value: "rli", label: "RLI" }]} />
            </div>
          )}
        </div>

        <AgTabSwap id={tab}>
          {tab === "participants" ? (
            peopleDenied ? deniedCard
              : people.error ? <p role="alert" className="m-0 text-body-medium text-text-error-primary">{people.error}</p>
              : !people.data ? <Rows n={4} />
              : people.data.length === 0 ? (
                <Empty title="No participants for this program year yet">
                  Clubs add their RYLA and RLI participants in the club admin. They show here for the district to approve and track.
                </Empty>
              ) : (
                <AgTable label="Participants">
                  <thead><tr>
                    <th className={agTh}>Participant</th><th className={agTh}>Program</th><th className={agTh}>Sponsoring club</th>
                    <th className={agTh}>Added</th><th className={agTh}>Status</th><th className={agTh}><span className="sr-only">Actions</span></th>
                  </tr></thead>
                  <tbody>
                    {people.data.map((p) => (
                      <tr key={p.id}>
                        <td className={agTd}>
                          <span className="flex items-center gap-2.5">
                            <Avatar size="sm" initials={p.fullName} />
                            <span className="min-w-0"><span className="block text-body-semibold">{p.fullName}</span>{p.contactEmail && <span className="block text-text-tertiary">{p.contactEmail}</span>}</span>
                          </span>
                        </td>
                        <td className={agTd}>{PROGRAM_LABEL[p.program]}</td>
                        <td className={agTd}>{p.sponsorClubName}</td>
                        <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{fmt.date(p.createdDate)}</td>
                        <td className={agTd}><AgPill tone={p.status === "completed" || p.status === "approved" || p.status === "attended" ? "good" : p.status === "declined" || p.status === "withdrawn" ? "bad" : "info"}>{STATUS_LABEL[p.status]}</AgPill></td>
                        <td className={agTd}>
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {nextStatuses(p.status, true).map((s) => (
                              <Button key={s} type="button" size="small" variant="secondary" disabled={busy}
                                onClick={() => act(() => setYouthParticipantStatus(scope, p.id, s), loadPeople, "Could not change the status.")}>
                                {ACTION_LABEL[s]}
                              </Button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )
          ) : clearancesDenied ? deniedCard : (
            <div className="flex flex-col gap-4">
              {!editing ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <p className="m-0 text-body-regular text-text-secondary lg:col-span-5">
                    Record each volunteer&apos;s Youth Protection training and background check. Volunteers get an email reminder
                    when their clearance expires within 60 days.
                  </p>
                  <div className="lg:col-span-7">
                    <MemberPicker scope={scope} label="Record a volunteer"
                      onPick={(m) => setEditing({ memberId: m.id, name: m.name, trainingDate: "", checkDate: "", expiryDate: "" })} />
                  </div>
                </div>
              ) : (
                <div className="rounded-2lg border border-border-primary p-4">
                  <div className="mb-3 flex items-center gap-2.5"><Avatar size="sm" initials={editing.name} /><span className="text-body-semibold text-text-primary">{editing.name}</span></div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {([["trainingDate", "Training date"], ["checkDate", "Background check date"], ["expiryDate", "Expiry date"]] as const).map(([k, label]) => (
                      <DateField key={k} label={label} value={editing[k]} onChange={(v) => setEditing({ ...editing, [k]: v })} />
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
                    <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                    <Button type="button" disabled={busy}
                      onClick={() => act(() => saveYouthClearance(scope, editing.memberId, {
                        trainingDate: editing.trainingDate || null, checkDate: editing.checkDate || null, expiryDate: editing.expiryDate || null,
                      }), () => { setEditing(null); loadClearances(); }, "Could not save the clearance.")}>
                      Save
                    </Button>
                  </div>
                </div>
              )}
              {clearances.error ? <p role="alert" className="m-0 text-body-medium text-text-error-primary">{clearances.error}</p>
                : !clearances.data ? <Rows n={4} />
                : clearances.data.length === 0 ? <Empty title="No clearances recorded yet">Search a volunteer above and enter their training and background check dates.</Empty>
                : (
                  <AgTable label="Youth Protection clearances">
                    <thead><tr>
                      <th className={agTh}>Volunteer</th><th className={agTh}>Training</th><th className={agTh}>Background check</th>
                      <th className={agTh}>Expires</th><th className={agTh}>State</th><th className={agTh}><span className="sr-only">Actions</span></th>
                    </tr></thead>
                    <tbody>
                      {clearances.data.map((c) => (
                        <tr key={c.memberId}>
                          <td className={agTd}>
                            <span className="flex items-center gap-2.5">
                              <Avatar size="sm" initials={c.memberName} />
                              <span className="min-w-0"><span className="block text-body-semibold">{c.memberName}</span>{c.clubName && <span className="block text-text-tertiary">{c.clubName}</span>}</span>
                            </span>
                          </td>
                          <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{c.trainingDate ? fmt.date(c.trainingDate) : ""}</td>
                          <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{c.checkDate ? fmt.date(c.checkDate) : ""}</td>
                          <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{c.expiryDate ? fmt.date(c.expiryDate) : ""}</td>
                          <td className={agTd}><AgPill tone={CLEAR_TONE[c.state]}>{CLEARANCE_LABEL[c.state]}</AgPill></td>
                          <td className={cx(agTd, "text-end")}>
                            <Button type="button" size="small" variant="secondary" onClick={() => setEditing({
                              memberId: c.memberId, name: c.memberName, trainingDate: dayInput(c.trainingDate), checkDate: dayInput(c.checkDate), expiryDate: dayInput(c.expiryDate),
                            })}>Edit</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </AgTable>
                )}
            </div>
          )}
        </AgTabSwap>
      </AgCard>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
