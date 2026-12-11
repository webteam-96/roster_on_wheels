"use client";

/**
 * Club Admin Dashboard › Member Insights: the active members' login activity (last web sign-in, last app visit).
 * Owner 9 Dec: no age groups anywhere, so the age distribution is gone. api/Services/MemberInsightsService.cs. Times are stored in UTC and shown in the viewer's zone.
 */

import { useEffect, useMemo, useState } from "react";
import { RiDownloadLine } from "@remixicon/react";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/base/buttons/button";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { exportMemberLogins, getMemberLogins } from "@/services/api";
import { saveBlob } from "@/lib/serviceHours";
import type { LoginActivityRow } from "@/types/clubGaps";

const DAY = 24 * 60 * 60 * 1000;
const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** The stored UTC time; the API sends it without a zone. */
const utc = (value: string | null): Date | null => (value ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`) : null);
/** Latest of the web sign-in and the app visit, 0 when neither. */
const lastSeen = (r: LoginActivityRow) => Math.max(utc(r.lastWebLogin)?.getTime() ?? 0, utc(r.lastAppVisit)?.getTime() ?? 0);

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
  const [rows, setRows] = useState<LoginActivityRow[] | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    if (!clubId) return;
    setExporting(true);
    try {
      saveBlob(await exportMemberLogins(clubId), `login-activity-${clubId}.csv`);
    } catch {
      // The failed answer is a file body, so there is no message to read from it.
      setError("Could not export the login activity.");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (!clubId) return;
    setRows(null);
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
        lead="Who has signed in to ROW on the web or in the app."
      >
        <HeroTile label="Active members" value={rows ? fmt.number(rows.length) : "-"} sub="Counted in these figures" />
        <HeroTile label="Never signed in" value={counts ? fmt.number(counts.never) : "-"} sub="Not on the web, not in the app" />
        <HeroTile label="Away 90 days" value={counts ? fmt.number(counts.stale) : "-"} sub="No sign-in for 90 days or more" />
      </AgHero>

      <AgCard>
        <AgSectionHead title="Login activity" hint="Last web sign-in and last app visit, in your time zone."
          action={<Button variant="secondary" size="small" leadingIcon={RiDownloadLine} disabled={exporting || !rows?.length} onClick={exportCsv}>Export CSV</Button>} />
        <Logins rows={rows} />
      </AgCard>
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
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
