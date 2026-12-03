"use client";

// District Admin › Targets in the AG design: a fork of components/targets/TargetDashboard + DistrictTargetProposals
// (same API calls, same filters, same propose logic). The shared originals stay as they are for AG and club admin.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  getDistrictClubs, getDistrictTargetProposals, getDistrictTargets, proposeClubTarget,
  type ProposalMetric, type TargetClubRow, type TargetDashboardData, type TargetMetric, type TargetProposal, type TargetStatus,
} from "@/services/api";
import { useFeatureOn } from "@/components/FeatureGate";
import { METRICS, STATUS, TARGETS_FEATURE, filterClubs, formatMetric } from "@/lib/targets";
import { errorText } from "@/components/targets/ClubTargets";
import { PROPOSAL_METRICS } from "@/components/targets/TargetProposals";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, ClubAvatar, FilterInput, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";

const COLUMNS = METRICS.filter((m) => m.key !== "meetings");
const TONE: Record<TargetStatus, AgTone> = { green: "good", amber: "warn", red: "bad", none: "neutral" };
const BAR: Record<TargetStatus, "blue" | "gold" | "navy"> = { green: "blue", amber: "gold", red: "navy", none: "blue" };

function StatusPill({ status }: { status: TargetStatus }) {
  return <AgPill tone={TONE[status]}>{STATUS[status].label}</AgPill>;
}

/** Every metric against its target: label, figure, status and a progress bar where there is a target. */
function MetricRows({ metrics }: { metrics: TargetClubRow["metrics"] }) {
  return (
    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {METRICS.map((def) => {
        const v: TargetMetric = metrics[def.key];
        return (
          <div key={def.key} title={def.hint} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body-medium text-text-secondary">{def.label}</span>
              <StatusPill status={v.status} />
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <span className="text-title-3-medium tabular-nums text-text-primary">{formatMetric(def.key, v, metrics.meetings.actual)}</span>
              {v.percent !== null && <span className="text-body-medium tabular-nums text-text-secondary">{v.percent}%</span>}
            </div>
            {v.percent !== null
              ? <div className="mt-2"><AgProgress value={v.percent} label={`${def.label}: ${v.percent}% of target`} tone={BAR[v.status]} /></div>
              : <p className="m-0 mt-2 text-caption-1-medium text-text-tertiary">No target set</p>}
          </div>
        );
      })}
    </div>
  );
}

export default function DistrictTargets({ districtId, yearId, clubPageHref }: {
  districtId: number | null;
  yearId: number | null;
  clubPageHref?: (clubId: number) => string;
}) {
  const on = useFeatureOn(TARGETS_FEATURE);
  const [data, setData] = useState<TargetDashboardData | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [openClub, setOpenClub] = useState<number | null>(null);

  useEffect(() => {
    if (!on || !districtId) return;
    setData(undefined);
    setError(null);
    setOpenClub(null);
    getDistrictTargets(districtId, yearId).then(setData).catch((e) => setError(errorText(e)));
  }, [on, districtId, yearId]);

  const rows = useMemo(() => (data ? filterClubs(data.clubs, { group, status, search }) : []), [data, group, status, search]);
  const counts = useMemo(() => {
    const c: Record<TargetStatus, number> = { green: 0, amber: 0, red: 0, none: 0 };
    for (const r of data?.clubs ?? []) c[r.status]++;
    return c;
  }, [data]);

  if (!on) return null;
  if (!districtId) return <AgCard><p className="m-0 text-body-regular text-text-secondary">Select a district first.</p></AgCard>;
  if (error) return <AgError message={error} />;
  if (!data) return <AgPageSkeleton />;

  const club = openClub === null ? undefined : data.clubs.find((c) => c.clubId === openClub);
  const total = data.clubs.length;
  const t = data.totals;

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#4ADE80">RY {data.yearLabel}</HeroChip><HeroChip>{data.wholeDistrict ? "Whole district" : "Your clubs"}</HeroChip><HeroChip>{data.yearElapsedPercent}% of the year passed</HeroChip></>}
        title="Targets"
        lead="Live target against actual for every club. A figure is on track when it has reached at least the share of the year that has passed."
      >
        <HeroTile label="Clubs" value={total} sub={`${counts.none} with no target yet`} />
        <HeroTile label="On track" value={counts.green} sub={`${counts.amber} slightly behind`} />
        <HeroTile label="Behind" value={counts.red} sub="Below a quarter of the pace" />
        <HeroTile label="Members" value={formatMetric("members", t.members)} sub={STATUS[t.members.status].label} />
      </AgHero>

      {total === 0 ? (
        <AgCard>
          <AgSectionHead title="No clubs yet" hint="Targets show here once the district has active clubs." />
        </AgCard>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <AgCard className="lg:col-span-2">
              <AgSectionHead
                title={data.wholeDistrict ? "District total" : total === 1 ? "Your club" : "Your clubs together"}
                hint={data.wholeDistrict
                  ? "Uses the district's own goal where Goal Setting has one, otherwise the sum of the club targets."
                  : `RY ${data.yearLabel}`}
              />
              <MetricRows metrics={t} />
            </AgCard>
            <AgCard>
              <AgSectionHead title="Clubs by status" hint="Each club's overall status" />
              <ul className="m-0 flex list-none flex-col gap-4 p-0">
                {(["green", "amber", "red", "none"] as const).map((s) => (
                  <li key={s}>
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <StatusPill status={s} />
                      <span className="text-body-medium tabular-nums text-text-primary">{counts[s]} of {total}</span>
                    </div>
                    <AgProgress value={(counts[s] / total) * 100} label={`${STATUS[s].label}: ${counts[s]} of ${total}`} tone={BAR[s]} />
                  </li>
                ))}
              </ul>
              <p className="m-0 mt-5 text-caption-1-medium text-text-secondary">
                {data.yearElapsedPercent}% of the Rotary year has passed. Slightly behind means within a quarter of that pace.
              </p>
            </AgCard>
          </div>

          {club ? (
            <AgCard>
              <AgSectionHead
                title={club.clubName}
                hint={`RY ${data.yearLabel}${club.agName ? `, Assistant Governor ${club.agName}` : ""}`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={club.status} />
                    {clubPageHref && <Link href={clubPageHref(club.clubId)} className="text-body-medium text-accent-700 hover:underline">Open the club page</Link>}
                    <Button variant="secondary" size="small" onClick={() => setOpenClub(null)}>Back to all clubs</Button>
                  </div>
                }
              />
              <MetricRows metrics={club.metrics} />
            </AgCard>
          ) : (
            <AgCard>
              <AgSectionHead title="Clubs" hint={`${rows.length} of ${total} clubs. Choose a club for every figure against its target.`} />
              <div className="mb-4 flex flex-wrap items-center gap-3">
                {/* Phones: every filter full width (search, group, status), so nothing is cut off. */}
                <div className="w-full *:w-full *:max-w-none! *:flex-none! sm:w-auto sm:*:w-[260px]">
                  <FilterInput label="Search clubs" value={search} onChange={setSearch} />
                </div>
                {data.agGroups.length > 0 && (
                  <div className="w-full *:w-full *:max-w-none! sm:w-auto sm:*:w-auto sm:*:max-w-[240px]!">
                  <FilterSelect label="Assistant Governor group" value={group} onChange={setGroup} options={[
                    { value: "all", label: "All Assistant Governor groups" },
                    ...data.agGroups.map((g) => ({ value: String(g.memberId), label: `${g.name} (${g.clubs})` })),
                    { value: "none", label: "No Assistant Governor" },
                  ]} />
                  </div>
                )}
                <div className="w-full *:w-full *:max-w-none! sm:w-auto sm:*:w-auto sm:*:max-w-[240px]!">
                  <FilterSelect label="Status" value={status} onChange={setStatus} options={[
                    { value: "all", label: "All statuses" },
                    ...(["red", "amber", "green", "none"] as const).map((s) => ({ value: s, label: STATUS[s].label })),
                  ]} />
                </div>
              </div>
              <AgTable label="Club targets">
                <thead>
                  <tr>
                    <th className={agTh}>Club</th><th className={agTh}>Status</th><th className={agTh}>Assistant Governor</th>
                    {COLUMNS.map((m) => <th key={m.key} className={`${agTh} text-end`} title={m.hint}>{m.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.clubId}>
                      <td className={agTd}>
                        <button type="button" onClick={() => setOpenClub(r.clubId)} className="flex items-center gap-3 text-start text-body-medium text-text-primary hover:underline">
                          <ClubAvatar name={r.clubName} index={i} size={28} />
                          <span className="whitespace-nowrap">{r.clubName}</span>
                        </button>
                      </td>
                      <td className={agTd}><StatusPill status={r.status} /></td>
                      <td className={`${agTd} whitespace-nowrap text-text-secondary`}>{r.agName ?? "-"}</td>
                      {COLUMNS.map((m) => {
                        const v = r.metrics[m.key];
                        return (
                          <td key={m.key} className={`${agTd} whitespace-nowrap text-end tabular-nums ${v.status === "red" ? "text-text-error-primary" : ""}`} title={STATUS[v.status].label}>
                            {formatMetric(m.key, v, r.metrics.meetings.actual)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr><td colSpan={3 + COLUMNS.length} className={`${agTd} py-8 text-center text-text-secondary`}>No clubs match.</td></tr>
                  )}
                </tbody>
              </AgTable>
            </AgCard>
          )}
        </>
      )}

      <Proposals districtId={districtId} yearId={yearId} />
    </AgPage>
  );
}

const proposalLabel = (m: ProposalMetric) => PROPOSAL_METRICS.find((x) => x.key === m)?.label ?? m;
const PROPOSAL_TONE: Record<TargetProposal["status"], AgTone> = { proposed: "info", accepted: "good", countered: "warn" };
const PROPOSAL_TEXT: Record<TargetProposal["status"], string> = { proposed: "Waiting for the club", accepted: "Accepted", countered: "Countered" };

function Proposals({ districtId, yearId }: { districtId: number; yearId: number | null }) {
  const [rows, setRows] = useState<TargetProposal[] | null>(null);
  const [clubs, setClubs] = useState<{ id: number; name: string }[]>([]);
  const [form, setForm] = useState<{ clubId: number; metric: ProposalMetric; value: string }>({ clubId: 0, metric: "membership_growth", value: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getDistrictTargetProposals(districtId, yearId).then(setRows).catch((e) => { setError(errorText(e)); setRows([]); });
  }, [districtId, yearId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    getDistrictClubs(districtId).then((c) => setClubs(c.map((x) => ({ id: x.id, name: x.clubName })))).catch(() => {});
  }, [districtId]);

  const propose = async (clubId: number, metric: ProposalMetric, value: number) => {
    setBusy(true);
    setError(null);
    try {
      await proposeClubTarget(districtId, { clubId, yearId, metric, value });
      setForm((f) => ({ ...f, value: "" }));
      load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <AgCard>
        <AgSectionHead title="Propose a target" hint="The club accepts it or counters. A new value asks the club again." />
        <div className="flex flex-col gap-4">
          <FieldSelect label="Club" value={form.clubId ? String(form.clubId) : ""} onChange={(v) => setForm({ ...form, clubId: Number(v) || 0 })}
            options={[{ value: "", label: "Pick a club" }, ...clubs.map((c) => ({ value: String(c.id), label: c.name }))]} />
          <FieldSelect label="Target" value={form.metric} onChange={(v) => setForm({ ...form, metric: v as ProposalMetric })}
            options={PROPOSAL_METRICS.map((m) => ({ value: m.key, label: m.label }))} />
          <Input label="Value" type="number" inputMode="numeric" value={form.value} onChange={(v) => setForm({ ...form, value: v })} />
        </div>
        {error && <div className="mt-4"><AgError message={error} /></div>}
        <div className="mt-6 flex justify-end border-t border-separator-border pt-4">
          <Button disabled={busy || !form.clubId || form.value === "" || Number(form.value) < 0} onClick={() => propose(form.clubId, form.metric, Number(form.value))}>Propose</Button>
        </div>
      </AgCard>
      <AgCard className="lg:col-span-2">
        <AgSectionHead title="Target proposals to clubs" hint={rows ? `${rows.length} for this Rotary year` : undefined} />
        {rows === null ? (
          <div className="flex flex-col gap-2">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
            <p className="m-0 text-headline-medium text-text-primary">No proposals yet</p>
            <p className="m-0 mx-auto mt-1 max-w-md text-body-regular text-text-secondary">Propose a target to a club with the form. Its answer shows here.</p>
          </div>
        ) : (
          <AgTable label="Target proposals">
            <thead>
              <tr><th className={agTh}>Club</th><th className={agTh}>Target</th><th className={`${agTh} text-end`}>Proposed</th><th className={agTh}>Status</th><th className={agTh}><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className={`${agTd} whitespace-nowrap`}>{p.clubName}</td>
                  <td className={`${agTd} text-text-secondary`}>{proposalLabel(p.metric)}</td>
                  <td className={`${agTd} text-end tabular-nums`}>{p.proposedValue}</td>
                  <td className={agTd}>
                    <div className="flex flex-col items-start gap-1">
                      <AgPill tone={PROPOSAL_TONE[p.status]}>{PROPOSAL_TEXT[p.status]}{p.status === "countered" && ` with ${p.counterValue}`}</AgPill>
                      {p.status === "countered" && p.clubNote && <span className="text-caption-1-medium text-text-secondary">&ldquo;{p.clubNote}&rdquo;</span>}
                    </div>
                  </td>
                  <td className={`${agTd} text-end`}>
                    {p.status === "countered" && p.counterValue != null && (
                      <Button size="small" variant="secondary" disabled={busy} onClick={() => propose(p.clubId, p.metric, p.counterValue!)}>
                        Take {p.counterValue}
                      </Button>
                    )}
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
