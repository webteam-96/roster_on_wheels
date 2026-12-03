"use client";

/**
 * Club Admin Dashboard › RI data: the six RI-reported officer positions in ROW next to what Rotary International
 * holds, and a transfer-in wizard for people RI lists for the club who are missing in ROW. Both read the RI data the
 * server sync stored; nothing here calls Rotary.org.
 */

import { useCallback, useEffect, useState } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { useSelectedClub } from "@/contexts/AuthContext";
import type { ReactNode } from "react";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AG, AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { FieldSelect } from "../volunteers/boardFields";
import {
  getRiOfficerCompare, getRiTransferIn, riTransferInOne,
  type RiHolder, type RiOfficerCompare, type RiOfficerStatus, type RiOnlyMember, type RiTransferIn, type RiTransferMode,
} from "@/services/api";

const STATUS: Record<RiOfficerStatus, { label: string; color: ChipColor }> = {
  match: { label: "Matches RI", color: "lime" },
  different: { label: "Differs from RI", color: "orange" },
  missing_in_row: { label: "Missing in ROW", color: "rose" },
  missing_in_ri: { label: "Missing in RI", color: "rose" },
  empty: { label: "Not set in either", color: "neutral" },
  not_synced: { label: "RI data not synced", color: "neutral" },
};

/** BoardUI panel with the old AppKit Panel's title, subtitle and header slot. */
function Panel({ title, subtitle, headerRight, children }: { title: string; subtitle: string; headerRight?: ReactNode; children: ReactNode }) {
  return (
    <AgCard>
      <AgSectionHead title={title} hint={subtitle} action={headerRight} />
      {children}
    </AgCard>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2lg bg-status-rose-background px-4 py-3 text-body-regular text-status-rose-text">
      <p className="m-0">{message}</p>
      <Button variant="secondary" size="small" onClick={onRetry}>Try again</Button>
    </div>
  );
}

const SkeletonRows = ({ rows }: { rows: number }) => (
  <div className="flex flex-col gap-2" aria-busy="true">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
  </div>
);

const note = "m-0 text-body-regular text-text-primary";
const callout = "m-0 rounded-2lg bg-background-secondary-default px-4 py-3 text-body-regular text-text-primary";
const muted = "m-0 text-body-regular text-text-secondary";

const when = (utc: string | null) => (utc ? new Date(utc).toLocaleString() : null);

function Holders({ list, other }: { list: RiHolder[]; other: RiHolder[] }) {
  if (list.length === 0) return <span className="text-text-secondary">None</span>;
  const otherIds = new Set(other.map((h) => h.rotaryId));
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {list.map((h, i) => (
        <li key={`${h.rotaryId ?? h.name}-${i}`} className={otherIds.has(h.rotaryId) && h.rotaryId ? "" : "text-body-semibold"}>
          {h.name || "Unnamed"}
          <span className="ms-2 text-caption-1-medium text-text-secondary">{h.rotaryId ? `RI ${h.rotaryId}` : "No RI member id in ROW"}</span>
        </li>
      ))}
    </ul>
  );
}

function OfficerCompare({ clubId }: { clubId: number }) {
  const [yearId, setYearId] = useState<number | undefined>();
  const [data, setData] = useState<RiOfficerCompare | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    getRiOfficerCompare(clubId, yearId)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(apiMessage(e, "Could not load the officer compare.")));
    return () => { live = false; };
  }, [clubId, yearId, tick]);

  const synced = data && (data.sync.status === "ok" || data.sync.status === "no_officers");
  const differences = data?.rows.filter((r) => r.status !== "match" && r.status !== "empty" && r.status !== "not_synced").length ?? 0;

  const matched = data?.rows.filter((r) => r.status === "match").length ?? 0;
  const inRow = data?.rows.filter((r) => r.row.length > 0).length ?? 0;

  return (
    <>
    <AgHero
      chips={<>
        <HeroChip dot="#5EEAD4">RY {data?.year.label ?? "–"}</HeroChip>
        <HeroChip dot={data?.riClubId ? "#4ADE80" : AG.gold}>{data?.riClubId ? `RI club ${data.riClubId}` : "No RI club id"}</HeroChip>
        <HeroChip dot={synced ? "#4ADE80" : AG.gold}>{synced ? "RI officers synced" : data?.sync.status === "error" ? "Last RI sync failed" : "RI officers not synced yet"}</HeroChip>
      </>}
      title="RI data"
      lead="Compare your club's officers with Rotary International's records and bring members RI has but ROW does not."
    >
      <HeroTile label="Positions matching RI" value={data ? `${matched} of ${data.rows.length}` : "–"} sub={synced ? "Same person in ROW and RI" : "Fills in after the first RI sync"} />
      <HeroTile label="Need attention" value={data ? (synced ? differences : "–") : "–"} sub="ROW and RI disagree" />
      <HeroTile label="Set in ROW" value={data ? `${inRow} of ${data.rows.length}` : "–"} sub="Officer positions with a holder" />
      <HeroTile label={synced ? "Last RI sync" : "Last RI sync attempt"} value={data?.sync.syncedAtUtc ? fmtDate(data.sync.syncedAtUtc) : "Never"} sub={data?.sync.status === "error" ? "That sync failed" : synced ? "Officers read from RI" : data?.sync.syncedAtUtc ? "No officers read for this year yet" : "Runs once a day on the server"} />
    </AgHero>
    <Panel
      title="Officers: ROW and Rotary International"
      subtitle="The six club officer positions RI records. Names in bold are not in the other list."
      headerRight={data && (
        <div className="flex items-center gap-2">
          <span id="ri-year" className="text-body-medium text-text-secondary">Rotary year</span>
          <FieldSelect aria-labelledby="ri-year" className="w-40" value={String(data.year.id)} onChange={(v) => setYearId(Number(v))}
            options={data.years.map((y) => ({ value: String(y.id), label: y.label }))} />
        </div>
      )}
    >
      {error ? (
        <ErrorState message={error} onRetry={() => setTick((n) => n + 1)} />
      ) : !data ? (
        <SkeletonRows rows={6} />
      ) : (
        <div className="flex flex-col gap-4">
          {synced ? (
            <p className={note}>
              RI officers last read {when(data.sync.syncedAtUtc)}.{" "}
              {differences === 0 ? "ROW and RI agree for this year." : `${differences} of 6 positions need attention.`}
            </p>
          ) : (
            <p role="status" className={callout}>
              {data.sync.status === "error"
                ? `The last RI officer sync failed${data.sync.syncedAtUtc ? ` (${when(data.sync.syncedAtUtc)})` : ""}. ROW shows its own officers; the RI column fills in after the next successful server sync.`
                : !data.riClubId
                  ? "This club has no RI club id in ROW, so RI officers cannot be synced. Ask your district or ROW support to add it."
                  : "RI officers for this club have not been synced yet. The server reads them once a day; the RI column fills in after the first sync."}
            </p>
          )}
          <div className={stackOnMobile}><AgTable label="Officers: ROW and Rotary International">
              <thead>
                <tr>
                  <th className={agTh}>Position</th>
                  <th className={agTh}>In ROW ({data.year.label})</th>
                  <th className={agTh}>In RI</th>
                  <th className={agTh}>Result</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.title}>
                    <td className={`${agTd} text-body-semibold`}>{r.title}</td>
                    <td className={agTd}><Holders list={r.row} other={r.ri} /></td>
                    <td className={agTd}>{synced ? <Holders list={r.ri} other={r.row} /> : <span className="text-text-secondary">Not synced</span>}</td>
                    <td className={agTd}>
                      <Chip variant="bold" color={STATUS[r.status].color}>{STATUS[r.status].label}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
          </AgTable></div>
          <p className={muted}>
            Change ROW officers under Board of Directors. Change RI&apos;s record in My Rotary (club administration).
            A ROW officer with no RI member id can never match: add the id on the member&apos;s profile.
          </p>
        </div>
      )}
    </Panel>
    </>
  );
}

type Choice = { mode: RiTransferMode | "skip"; memberId?: number };

function defaultChoice(m: RiOnlyMember): Choice {
  if (m.sameRiId) return { mode: "add", memberId: m.sameRiId.memberId };
  if (m.matches.length === 1) return { mode: "link", memberId: m.matches[0].memberId };
  return { mode: "create" };
}

function choiceLabel(m: RiOnlyMember, c: Choice): string {
  if (c.mode === "skip") return "Skip for now";
  if (c.mode === "create") return "Create a new ROW member from the RI record";
  if (c.mode === "add") return `Add ${m.sameRiId?.name ?? "the existing ROW member"} to this club`;
  const who = m.matches.find((x) => x.memberId === c.memberId);
  return `Link club member ${who?.name ?? ""} to this RI record`;
}

type Result = { rotaryMemberId: number; name: string; ok: boolean; message: string };

function TransferInWizard({ clubId }: { clubId: number }) {
  const [data, setData] = useState<RiTransferIn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);

  const load = useCallback(() => {
    setData(null);
    setError(null);
    setStep(1);
    setPicked(new Set());
    setResults([]);
    getRiTransferIn(clubId)
      .then((d) => {
        setData(d);
        setChoices(Object.fromEntries(d.missing.map((m) => [m.rotaryMemberId, defaultChoice(m)])));
      })
      .catch((e) => setError(apiMessage(e, "Could not load RI members.")));
  }, [clubId]);
  useEffect(load, [load]);

  const selected = data?.missing.filter((m) => picked.has(m.rotaryMemberId)) ?? [];
  const toRun = selected.filter((m) => choices[m.rotaryMemberId]?.mode !== "skip");

  async function run() {
    setRunning(true);
    const out: Result[] = [];
    for (const m of toRun) {
      const c = choices[m.rotaryMemberId];
      try {
        const r = await riTransferInOne(clubId, { rotaryMemberId: m.rotaryMemberId, mode: c.mode as RiTransferMode, memberId: c.memberId });
        out.push({ rotaryMemberId: m.rotaryMemberId, name: m.name, ok: true, message: r.message });
      } catch (e) {
        out.push({ rotaryMemberId: m.rotaryMemberId, name: m.name, ok: false, message: apiMessage(e, "Could not bring this person in.") });
      }
    }
    setResults(out);
    setRunning(false);
    setStep(4);
  }

  const steps = ["Review RI members", "Choose an action", "Confirm", "Done"];

  return (
    <Panel
      title="Transfer-in from Rotary International"
      subtitle="People RI lists for this club who are not members of it in ROW"
      headerRight={data && <span className="text-body-medium text-text-secondary">Step {step} of 4: {steps[step - 1]}</span>}
    >
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <SkeletonRows rows={5} />
      ) : !data.riClubId ? (
        <p className={note}>This club has no RI club id in ROW, so its RI member list cannot be read.</p>
      ) : data.riCount === 0 ? (
        <p role="status" className={callout}>
          No RI member list is stored for this club yet. It is filled by the Rotary.org member sync on the server
          (ROW support runs it). Once it has run, the people RI lists here who are missing in ROW appear in this wizard.
        </p>
      ) : step === 1 ? (
        <div className="flex flex-col gap-4">
          <p className={note}>
            RI lists {data.riCount} {data.riCount === 1 ? "member" : "members"} (read {when(data.cacheFetchedUtc)}).{" "}
            {data.missing.length === 0 ? "Every one of them is a member of this club in ROW." : `${data.missing.length} of them are not in this club in ROW. Pick who to bring in.`}
          </p>
          {data.missing.length > 0 && (
            <>
              <div className={stackOnMobile}><AgTable label="RI members missing in ROW">
                  <thead>
                    <tr>
                      <th className={agTh}>
                        <Checkbox
                          aria-label="Select everyone"
                          isSelected={picked.size === data.missing.length}
                          onChange={(on) => setPicked(new Set(on ? data.missing.map((m) => m.rotaryMemberId) : []))}
                        />
                      </th>
                      <th className={agTh}>Name in RI</th>
                      <th className={agTh}>RI member id</th>
                      <th className={agTh}>Type</th>
                      <th className={agTh}>Admitted</th>
                      <th className={agTh}>Found in ROW</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.missing.map((m) => (
                      <tr key={m.rotaryMemberId}>
                        <td className={agTd}>
                          <Checkbox
                            aria-label={`Select ${m.name}`}
                            isSelected={picked.has(m.rotaryMemberId)}
                            onChange={(on) => {
                              const next = new Set(picked);
                              if (on) next.add(m.rotaryMemberId); else next.delete(m.rotaryMemberId);
                              setPicked(next);
                            }}
                          />
                        </td>
                        <td className={`${agTd} text-body-semibold`}>{m.name}</td>
                        <td className={`${agTd} text-text-secondary`}>{m.rotaryMemberId}</td>
                        <td className={`${agTd} text-text-secondary`}>{m.memberType ?? ""}</td>
                        <td className={`${agTd} text-text-secondary`}>{m.admissionDate ? fmtDate(m.admissionDate) : ""}</td>
                        <td className={`${agTd} text-text-secondary`}>
                          {m.sameRiId ? `Yes, ${m.sameRiId.name} (another club)` : m.matches.length > 0 ? `Possible: ${m.matches.map((x) => x.name).join(", ")}` : "No"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
              </AgTable></div>
              <div className="flex justify-end">
                <Button disabled={picked.size === 0} onClick={() => setStep(2)}>Next: choose an action</Button>
              </div>
            </>
          )}
        </div>
      ) : step === 2 ? (
        <div className="flex flex-col gap-4">
          {selected.map((m) => {
            const c = choices[m.rotaryMemberId];
            const set = (v: Choice) => setChoices({ ...choices, [m.rotaryMemberId]: v });
            const name = `ri-choice-${m.rotaryMemberId}`;
            return (
              <fieldset key={m.rotaryMemberId} className="m-0 rounded-2lg border border-border-button-default px-4 py-3">
                <legend className="px-1 text-body-semibold text-text-primary">{m.name} <span className="text-body-regular text-text-secondary">RI {m.rotaryMemberId}{m.email ? `, ${m.email}` : ""}</span></legend>
                <div className="flex flex-col gap-2 text-body-regular text-text-primary">
                  {m.sameRiId && (
                    <label className="flex items-center gap-2">
                      <input type="radio" className="accent-accent-500" name={name} checked={c.mode === "add"} onChange={() => set({ mode: "add", memberId: m.sameRiId!.memberId })} />
                      Add {m.sameRiId.name} (already in ROW with this RI id) to this club
                    </label>
                  )}
                  {m.matches.map((x) => (
                    <label key={x.memberId} className="flex items-center gap-2">
                      <input type="radio" className="accent-accent-500" name={name} checked={c.mode === "link" && c.memberId === x.memberId} onChange={() => set({ mode: "link", memberId: x.memberId })} />
                      Link club member {x.name}{x.email ? ` (${x.email})` : ""}: same {x.reason === "email" ? "email" : "name"}, no RI id yet
                    </label>
                  ))}
                  {!m.sameRiId && (
                    <label className="flex items-center gap-2">
                      <input type="radio" className="accent-accent-500" name={name} checked={c.mode === "create"} onChange={() => set({ mode: "create" })} />
                      Create a new ROW member from the RI record
                    </label>
                  )}
                  <label className="flex items-center gap-2">
                    <input type="radio" className="accent-accent-500" name={name} checked={c.mode === "skip"} onChange={() => set({ mode: "skip" })} />
                    Skip for now
                  </label>
                </div>
              </fieldset>
            );
          })}
          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
            <Button disabled={toRun.length === 0} onClick={() => setStep(3)}>Next: confirm</Button>
          </div>
        </div>
      ) : step === 3 ? (
        <div className="flex flex-col gap-4">
          <p className={note}>ROW will make these changes for {data.clubName}:</p>
          <ul className="m-0 flex list-disc flex-col gap-1 ps-6 text-body-regular text-text-primary">
            {toRun.map((m) => <li key={m.rotaryMemberId}><strong>{m.name}</strong>: {choiceLabel(m, choices[m.rotaryMemberId])}</li>)}
          </ul>
          <p className={muted}>New members get the default Member role. Each change is written to the audit log.</p>
          <div className="flex justify-between">
            <Button variant="secondary" disabled={running} onClick={() => setStep(2)}>Back</Button>
            <Button disabled={running} onClick={run}>{running ? "Working" : `Bring in ${toRun.length} ${toRun.length === 1 ? "person" : "people"}`}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-4">
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-body-regular">
            {results.map((r) => (
              <li key={r.rotaryMemberId} className={r.ok ? "text-status-lime-text" : "text-status-rose-text"}>
                <strong>{r.name}</strong>: {r.ok ? "Done. " : "Not done. "}{r.message}
              </li>
            ))}
          </ul>
          <Button onClick={load}>Back to the RI list</Button>
        </div>
      )}
    </Panel>
  );
}

export default function ClubRiDataPage() {
  const club = useSelectedClub();
  if (!club) return <p className="m-0 text-body-regular text-text-secondary">No club selected.</p>;
  return (
    <div className="flex flex-col gap-6">
      <OfficerCompare clubId={club.id} />
      <TransferInWizard clubId={club.id} />
    </div>
  );
}
