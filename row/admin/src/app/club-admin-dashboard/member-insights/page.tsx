"use client";

/**
 * Club Admin Dashboard › Member Insights: the active members' age distribution and their login activity (last web
 * sign-in, last app visit). api/Services/MemberInsightsService.cs. Times are stored in UTC and shown in the viewer's zone.
 */

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ErrorAlert from "@/components/ErrorAlert";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getMemberAges, getMemberLogins } from "@/services/api";
import type { AgeDistribution, LoginActivityRow } from "@/types/clubGaps";

const SELECT = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const TH = "p-3 font-medium";
const DAY = 24 * 60 * 60 * 1000;
const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

/** The stored UTC time; the API sends it without a zone. */
const utc = (value: string | null): Date | null => (value ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`) : null);

export default function MemberInsightsPage() {
  const { selectedClubId: clubId } = useAuth();
  const [error, setError] = useState<string | null>(null);
  if (!clubId) return <p className="p-6 text-sm text-muted-foreground">Choose a club first.</p>;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">Member Insights</h2>
        <p className="text-base text-muted-foreground">The ages of your active members, and who has signed in to ROW on the web or in the app.</p>
      </div>
      <Tabs defaultValue="ages">
        <TabsList>
          <TabsTrigger value="ages">Age distribution</TabsTrigger>
          <TabsTrigger value="logins">Login activity</TabsTrigger>
        </TabsList>
        <TabsContent value="ages"><Ages clubId={clubId} onError={setError} /></TabsContent>
        <TabsContent value="logins"><Logins clubId={clubId} onError={setError} /></TabsContent>
      </Tabs>
      <ErrorAlert open={!!error} title="Could not load" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function Ages({ clubId, onError }: { clubId: number; onError: (m: string) => void }) {
  const fmt = useFormat();
  const [data, setData] = useState<AgeDistribution | null>(null);
  useEffect(() => {
    setData(null);
    getMemberAges(clubId).then(setData).catch((err) => onError(message(err, "Could not load the ages.")));
  }, [clubId, onError]);

  if (!data) return <div aria-busy="true" className="pt-3"><TableSkeleton rows={6} /></div>;
  const max = Math.max(1, ...data.bands.map((b) => b.count));
  return (
    <Card className="mt-3">
      <CardContent className="space-y-5 p-5">
        <dl className="flex flex-wrap gap-x-10 gap-y-2 text-sm">
          <div><dt className="text-muted-foreground">Active members</dt><dd className="text-xl font-semibold tabular-nums">{data.members}</dd></div>
          <div>
            <dt className="text-muted-foreground">Average age</dt>
            <dd className="text-xl font-semibold tabular-nums">{data.averageAge == null ? "Not known" : fmt.number(data.averageAge)}</dd>
          </div>
        </dl>
        <ul className="space-y-3" aria-label="Members by age">
          {data.bands.map((b) => (
            <li key={b.label} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 text-sm">
              <span>{b.label}</span>
              <span className="h-3 rounded-sm bg-[#EDF4FB]" aria-hidden="true">
                <span className="block h-3 rounded-sm bg-primary" style={{ width: `${(b.count / max) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums">
                {b.count}{data.members > 0 && <span className="text-muted-foreground"> ({Math.round((b.count / data.members) * 100)}%)</span>}
              </span>
            </li>
          ))}
        </ul>
        {data.bands.find((b) => b.label === "Not given")?.count ? (
          <p className="text-sm text-muted-foreground">&quot;Not given&quot; members have no usable birth date in their profile.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

type LoginFilter = "all" | "never" | "90";

function Logins({ clubId, onError }: { clubId: number; onError: (m: string) => void }) {
  const fmt = useFormat();
  const [rows, setRows] = useState<LoginActivityRow[] | null>(null);
  const [filter, setFilter] = useState<LoginFilter>("all");
  useEffect(() => {
    setRows(null);
    getMemberLogins(clubId).then(setRows).catch((err) => { setRows([]); onError(message(err, "Could not load the login activity.")); });
  }, [clubId, onError]);

  const shown = useMemo(() => {
    if (!rows) return null;
    const last = (r: LoginActivityRow) => Math.max(utc(r.lastWebLogin)?.getTime() ?? 0, utc(r.lastAppVisit)?.getTime() ?? 0);
    const cutoff = Date.now() - 90 * DAY;
    return rows.filter((r) => filter === "all" || (filter === "never" ? last(r) === 0 : last(r) < cutoff));
  }, [rows, filter]);

  const when = (value: string | null) => {
    const d = utc(value);
    return d ? fmt.dateTime(d) : <span className="text-muted-foreground">Never</span>;
  };

  return (
    <div className="space-y-3 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="li-filter" className="text-sm">Show</Label>
        <select id="li-filter" className={SELECT} value={filter} onChange={(e) => setFilter(e.target.value as LoginFilter)}>
          <option value="all">All active members</option>
          <option value="never">Never signed in</option>
          <option value="90">Not signed in for 90 days</option>
        </select>
        {shown && rows && <span className="text-sm text-muted-foreground">{shown.length} of {rows.length}</span>}
      </div>
      {!shown ? (
        <div aria-busy="true"><TableSkeleton rows={6} /></div>
      ) : shown.length === 0 ? (
        <Card><CardContent className="p-5 text-sm text-muted-foreground">No members match.</CardContent></Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-[#EDF4FB] text-[13px] text-[#64748B]">
                <tr className="border-b text-left">
                  <th className={TH}>Member</th>
                  <th className={TH}>Last web sign-in</th>
                  <th className={TH}>Last app visit</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.memberId} className="border-b last:border-0">
                    <td className="p-3">
                      <div className="font-medium">{r.memberName}</div>
                      {r.email && <div className="text-muted-foreground">{r.email}</div>}
                    </td>
                    <td className="p-3 whitespace-nowrap">{when(r.lastWebLogin)}</td>
                    <td className="p-3 whitespace-nowrap">{when(r.lastAppVisit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
