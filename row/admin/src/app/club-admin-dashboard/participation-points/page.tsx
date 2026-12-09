"use client";

/**
 * Club Admin Dashboard › Participation Points (flagged module "participation_points"). Points per Rotary year come from
 * what ROW already records: meetings attended (present or approved make-up), meeting duties, volunteer sign-ups and
 * approved service hours, each worth what the club sets here, plus manual awards for anything else. Members see their
 * own points in the app. api/Services/ParticipationPointsService.cs.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ErrorAlert from "@/components/ErrorAlert";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat, useToday } from "@/hooks/useFormat";
import {
  addPointAward, deletePointAward, getPointAwards, getPointsLeaderboard, getRotaryYears, savePointRules,
} from "@/services/api";
import type { MemberPoints, PointAward, PointRules } from "@/types/clubGaps";
import type { RotaryYear } from "@/types/rotaryYear";

const SELECT = "h-10 rounded-md border border-input bg-background px-3 text-sm";
const TH = "p-3 font-medium";
const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const RULE_FIELDS: { key: keyof PointRules; label: string; hint: string }[] = [
  { key: "meetingPoints", label: "Meeting attended", hint: "per meeting, present or approved make-up" },
  { key: "dutyPoints", label: "Meeting duty", hint: "per duty held" },
  { key: "volunteerPoints", label: "Volunteer sign-up", hint: "per slot signed up for" },
  { key: "serviceHourPoints", label: "Service hour", hint: "per approved hour" },
];

export default function ParticipationPointsPage() {
  const { selectedClubId: clubId } = useAuth();
  const [years, setYears] = useState<RotaryYear[] | null>(null);
  const [yearId, setYearId] = useState<number | null>(null);
  const [board, setBoard] = useState<{ rules: PointRules; members: MemberPoints[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    getRotaryYears()
      .then((list) => {
        setYears(list);
        setYearId((list.find((y) => y.isCurrent) ?? list[0])?.id ?? null);
      })
      .catch((err) => setError(message(err, "Could not load the Rotary years.")));
  }, []);

  useEffect(() => {
    if (!clubId || !yearId) return;
    setBoard(null);
    getPointsLeaderboard(clubId, yearId)
      .then(setBoard)
      .catch((err) => setError(message(err, "Could not load the points.")));
  }, [clubId, yearId, reload]);

  if (!clubId) return <p className="p-6 text-sm text-muted-foreground">Choose a club first.</p>;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">Participation Points</h2>
          <p className="text-base text-muted-foreground">
            Points add up from attendance, meeting duties, volunteering and service hours that ROW already records.
            Set what each is worth, and award points for anything else. Members see their own points in the app.
          </p>
        </div>
        {years && yearId && (
          <div className="flex items-center gap-2">
            <Label htmlFor="pp-year" className="text-sm">Rotary year</Label>
            <select id="pp-year" className={SELECT} value={yearId} onChange={(e) => setYearId(Number(e.target.value))}>
              {years.map((y) => <option key={y.id} value={y.id}>{y.yearLabel}</option>)}
            </select>
          </div>
        )}
      </div>

      <Tabs defaultValue="board">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="board">Leaderboard</TabsTrigger>
          <TabsTrigger value="awards">Awards</TabsTrigger>
          <TabsTrigger value="rules">Points per activity</TabsTrigger>
        </TabsList>
        <TabsContent value="board">
          <Leaderboard board={board} />
        </TabsContent>
        <TabsContent value="awards">
          {yearId && board
            ? <Awards clubId={clubId} yearId={yearId} members={board.members} onChange={refresh} onError={setError} />
            : <div aria-busy="true" className="pt-3"><TableSkeleton rows={4} /></div>}
        </TabsContent>
        <TabsContent value="rules">
          {board
            ? <Rules clubId={clubId} rules={board.rules} onSaved={refresh} onError={setError} />
            : <div aria-busy="true" className="pt-3"><TableSkeleton rows={4} /></div>}
        </TabsContent>
      </Tabs>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function Leaderboard({ board }: { board: { rules: PointRules; members: MemberPoints[] } | null }) {
  const fmt = useFormat();
  if (!board) return <div aria-busy="true" className="pt-3"><TableSkeleton rows={6} /></div>;
  if (board.members.length === 0)
    return <Card className="mt-3"><CardContent className="p-5 text-sm text-muted-foreground">No members in this Rotary year.</CardContent></Card>;
  return (
    <Card className="mt-3">
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#EDF4FB] text-[14px] text-[#64748B]">
            <tr className="border-b text-left">
              <th className={`${TH} w-16`}>Rank</th>
              <th className={TH}>Member</th>
              <th className={`${TH} text-right`}>Meetings</th>
              <th className={`${TH} text-right`}>Duties</th>
              <th className={`${TH} text-right`}>Volunteering</th>
              <th className={`${TH} text-right`}>Service hours</th>
              <th className={`${TH} text-right`}>Awards</th>
              <th className={`${TH} text-right`}>Points</th>
            </tr>
          </thead>
          <tbody>
            {board.members.map((m) => (
              <tr key={m.memberId} className="border-b last:border-0">
                <td className="p-3 tabular-nums">{m.rank}</td>
                <td className="p-3 font-medium">{m.memberName}</td>
                <td className="p-3 text-right tabular-nums">{m.counts.meetings}</td>
                <td className="p-3 text-right tabular-nums">{m.counts.duties}</td>
                <td className="p-3 text-right tabular-nums">{m.counts.volunteering}</td>
                <td className="p-3 text-right tabular-nums">{fmt.number(m.counts.serviceHours)}</td>
                <td className="p-3 text-right tabular-nums">{m.counts.manual}</td>
                <td className="p-3 text-right text-base font-semibold tabular-nums">{m.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

interface AwardsProps {
  clubId: number;
  yearId: number;
  members: MemberPoints[];
  onChange: () => void;
  onError: (message: string) => void;
}

function Awards({ clubId, yearId, members, onChange, onError }: AwardsProps) {
  const fmt = useFormat();
  const today = useToday();
  const [awards, setAwards] = useState<PointAward[] | null>(null);
  const [memberId, setMemberId] = useState("");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const sorted = [...members].sort((a, b) => a.memberName.localeCompare(b.memberName));

  const load = useCallback(() => {
    getPointAwards(clubId, yearId)
      .then(setAwards)
      .catch((err) => { setAwards([]); onError(message(err, "Could not load the awards.")); });
  }, [clubId, yearId, onError]);
  useEffect(load, [load]);

  const add = async () => {
    setBusy(true);
    try {
      await addPointAward(clubId, { yearId, memberId: Number(memberId), points: Number(points), reason, awardDate: date });
      setPoints("");
      setReason("");
      load();
      onChange();
    } catch (err) {
      onError(message(err, "Could not add the award."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: PointAward) => {
    if (!(await confirmDialog({ title: "Remove award?", message: `${a.points} points for ${a.memberName}: ${a.reason}`, confirmLabel: "Remove", destructive: true }))) return;
    try {
      await deletePointAward(clubId, a.id);
      load();
      onChange();
    } catch (err) {
      onError(message(err, "Could not remove the award."));
    }
  };

  const canAdd = memberId && points.trim() && Number(points) !== 0 && reason.trim() && date && !busy;
  return (
    <div className="space-y-4 pt-3">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1">
            <Label htmlFor="pa-member">Member</Label>
            <select id="pa-member" className={`${SELECT} w-56`} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Pick a member</option>
              {sorted.map((m) => <option key={m.memberId} value={m.memberId}>{m.memberName}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="pa-points">Points</Label>
            <Input id="pa-points" type="number" min={-100} max={100} className="w-24" value={points} onChange={(e) => setPoints(e.target.value)} />
          </div>
          <div className="min-w-[220px] flex-1 space-y-1">
            <Label htmlFor="pa-reason">For</Label>
            <Input id="pa-reason" maxLength={200} placeholder="For example: chaired the fundraiser" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pa-date">Date</Label>
            <Input id="pa-date" type="date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button className="gap-1" disabled={!canAdd} onClick={add}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add award
          </Button>
        </CardContent>
      </Card>
      {!awards ? (
        <div aria-busy="true"><TableSkeleton rows={3} /></div>
      ) : awards.length === 0 ? (
        <Card><CardContent className="p-5 text-sm text-muted-foreground">No awards in this Rotary year.</CardContent></Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-[#EDF4FB] text-[14px] text-[#64748B]">
                <tr className="border-b text-left">
                  <th className={TH}>Date</th>
                  <th className={TH}>Member</th>
                  <th className={TH}>For</th>
                  <th className={`${TH} text-right`}>Points</th>
                  <th className={TH}><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {awards.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="p-3 whitespace-nowrap">{fmt.date(a.awardDate.slice(0, 10))}</td>
                    <td className="p-3 font-medium">{a.memberName}</td>
                    <td className="p-3">{a.reason}</td>
                    <td className="p-3 text-right tabular-nums">{a.points}</td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="ghost" aria-label={`Remove award for ${a.memberName}`} onClick={() => remove(a)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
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

function Rules({ clubId, rules, onSaved, onError }: { clubId: number; rules: PointRules; onSaved: () => void; onError: (m: string) => void }) {
  const [form, setForm] = useState<Record<keyof PointRules, string>>(() => ({
    meetingPoints: String(rules.meetingPoints), dutyPoints: String(rules.dutyPoints),
    volunteerPoints: String(rules.volunteerPoints), serviceHourPoints: String(rules.serviceHourPoints),
  }));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setBusy(true);
    setSaved(false);
    try {
      await savePointRules(clubId, {
        meetingPoints: Number(form.meetingPoints), dutyPoints: Number(form.dutyPoints),
        volunteerPoints: Number(form.volunteerPoints), serviceHourPoints: Number(form.serviceHourPoints),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      onError(message(err, "Could not save the points."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-3">
      <CardContent className="space-y-4 p-5">
        <p className="text-sm text-muted-foreground">Applies to every Rotary year, so changing a value recounts past years too. Use 0 to leave an activity out.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {RULE_FIELDS.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label htmlFor={`pr-${f.key}`}>{f.label}</Label>
              <div className="flex items-center gap-2">
                <Input id={`pr-${f.key}`} type="number" min={0} max={100} className="w-24" value={form[f.key]}
                  onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))} />
                <span className="text-sm text-muted-foreground">points {f.hint}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={busy} className="gap-1">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </Button>
          {saved && <span className="text-sm text-muted-foreground" role="status">Saved</span>}
        </div>
      </CardContent>
    </Card>
  );
}
