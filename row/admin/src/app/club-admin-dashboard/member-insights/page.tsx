"use client";

/**
 * Club Admin Dashboard › Member Insights: the active members' age distribution and their login activity (last web
 * sign-in, last app visit). api/Services/MemberInsightsService.cs. Times are stored in UTC and shown in the viewer's zone.
 */

import { startTransition, useEffect, useMemo, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getMemberAges, getMemberLogins } from "@/services/api";
import type { AgeDistribution, LoginActivityRow } from "@/types/clubGaps";

const DAY = 24 * 60 * 60 * 1000;
const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** The stored UTC time; the API sends it without a zone. */
const utc = (value: string | null): Date | null => (value ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`) : null);
/** Latest of the web sign-in and the app visit, 0 when neither. */
const lastSeen = (r: LoginActivityRow) => Math.max(utc(r.lastWebLogin)?.getTime() ?? 0, utc(r.lastAppVisit)?.getTime() ?? 0);

type Tab = "ages" | "logins";
type LoginFilter = "all" | "never" | "90";
const FILTERS: { value: LoginFilter; label: string }[] = [
  { value: "all", label: "All active members" },
  { value: "never", label: "Never signed in" },
  { value: "90", label: "Not signed in for 90 days" },
];

function Rows({ n }: { n: number }) {
  return <div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>;
}

export default function MemberInsightsPage() {
  const { selectedClubId: clubId } = useAuth();
  const fmt = useFormat();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("ages");
  const [ages, setAges] = useState<AgeDistribution | null>(null);
  const [rows, setRows] = useState<LoginActivityRow[] | null>(null);

  useEffect(() => {
    if (!clubId) return;
    setAges(null);
    setRows(null);
    getMemberAges(clubId).then(setAges).catch((err) => setError(message(err, "Could not load the ages.")));
    getMemberLogins(clubId).then(setRows).catch((err) => { setRows([]); setError(message(err, "Could not load the login activity.")); });
  }, [clubId]);

  const counts = useMemo(() => {
    if (!rows) return null;
    const cutoff = Date.now() - 90 * DAY;
    return { never: rows.filter((r) => lastSeen(r) === 0).length, stale: rows.filter((r) => lastSeen(r) < cutoff).length };
  }, [rows]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip>Club</HeroChip><HeroChip>Active members</HeroChip></>}
        title="Member Insights"
        lead="The ages of your active members, and who has signed in to ROW on the web or in the app."
      >
        <HeroTile label="Active members" value={ages ? fmt.number(ages.members) : rows ? fmt.number(rows.length) : "-"} sub="Counted in these figures" />
        <HeroTile label="Average age" value={ages ? (ages.averageAge == null ? "Not known" : fmt.number(ages.averageAge)) : "-"} sub="Members with a birth date" />
        <HeroTile label="Never signed in" value={counts ? fmt.number(counts.never) : "-"} sub="Not on the web, not in the app" />
        <HeroTile label="Away 90 days" value={counts ? fmt.number(counts.stale) : "-"} sub="No sign-in for 90 days or more" />
      </AgHero>

      <AgCard>
        <AgSectionHead title={tab === "ages" ? "Age distribution" : "Login activity"}
          hint={tab === "ages" ? "Active members by age band." : "Last web sign-in and last app visit, in your time zone."}
          action={
            <SegmentedControl aria-label="Insight" selectedKeys={[tab]}
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setTab(k as Tab)); }}>
              <SegmentedControlItem id="ages">Age distribution</SegmentedControlItem>
              <SegmentedControlItem id="logins">Login activity</SegmentedControlItem>
            </SegmentedControl>
          } />
        <AgTabSwap id={tab}>
          {tab === "ages" ? <Ages data={ages} /> : <Logins rows={rows} />}
        </AgTabSwap>
      </AgCard>
      <ErrorAlert open={!!error} title="Could not load" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}

function Ages({ data }: { data: AgeDistribution | null }) {
  if (!data) return <Rows n={6} />;
  const max = Math.max(1, ...data.bands.map((b) => b.count));
  return (
    <div className="flex flex-col gap-4">
      <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label="Members by age">
        {data.bands.map((b) => (
          <li key={b.label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[6.5rem_1fr_5.5rem] text-body-medium text-text-primary">
            <span>{b.label}</span>
            <AgProgress value={(b.count / max) * 100} label={`${b.label}: ${b.count}`} tone={b.label === "Not given" ? "gold" : "blue"} />
            <span className="text-end tabular-nums">
              {b.count}{data.members > 0 && <span className="text-text-secondary"> ({Math.round((b.count / data.members) * 100)}%)</span>}
            </span>
          </li>
        ))}
      </ul>
      {data.bands.find((b) => b.label === "Not given")?.count ? (
        <p className="m-0 text-body-regular text-text-secondary">&quot;Not given&quot; members have no usable birth date in their profile.</p>
      ) : null}
    </div>
  );
}

function Logins({ rows }: { rows: LoginActivityRow[] | null }) {
  const fmt = useFormat();
  const [filter, setFilter] = useState<LoginFilter>("all");

  const shown = useMemo(() => {
    if (!rows) return null;
    const cutoff = Date.now() - 90 * DAY;
    return rows.filter((r) => filter === "all" || (filter === "never" ? lastSeen(r) === 0 : lastSeen(r) < cutoff));
  }, [rows, filter]);

  const when = (value: string | null) => {
    const d = utc(value);
    return d ? fmt.dateTime(d) : <span className="text-text-tertiary">Never</span>;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect label="Show" value={filter} onChange={(v) => setFilter(v as LoginFilter)} options={FILTERS} />
        {shown && rows && <span className="text-body-regular text-text-secondary">{shown.length} of {rows.length}</span>}
      </div>
      {!shown ? (
        <Rows n={6} />
      ) : shown.length === 0 ? (
        <div className="rounded-lg bg-background-secondary-default p-6">
          <p className="m-0 text-body-semibold text-text-primary">No members match</p>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Pick another option under Show.</p>
        </div>
      ) : (
        <AgTable label="Login activity">
          <thead>
            <tr><th scope="col" className={agTh}>Member</th><th scope="col" className={agTh}>Last web sign-in</th><th scope="col" className={agTh}>Last app visit</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.memberId}>
                <td className={agTd}>
                  <div className="text-body-semibold" data-no-translate>{r.memberName}</div>
                  {r.email && <div className="text-text-secondary" data-no-translate>{r.email}</div>}
                </td>
                <td className={`${agTd} whitespace-nowrap`}>{when(r.lastWebLogin)}</td>
                <td className={`${agTd} whitespace-nowrap`}>{when(r.lastAppVisit)}</td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
    </div>
  );
}
