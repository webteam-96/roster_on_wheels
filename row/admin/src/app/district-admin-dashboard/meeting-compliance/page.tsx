"use client";

/**
 * District Admin Dashboard: meeting compliance (N8 Meetings, build spec B.1 #31).
 * Meetings held by each club against the meetings-per-month rule. The district sets the rule; a club can have its
 * own number. A meeting counts when its record is dated in the month and has attendance marked. The club list
 * shows the same status in its "Meetings" column. Off until Settings > Features turns on "meetings".
 */

import { useCallback, useEffect, useState } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { fmtInt } from "@/components/dashboard/formatters";
import { AG, AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { FieldInput } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { Button as BoardButton } from "@/components/base/buttons/button";
import { SkeletonRows } from "@/components/row/AppKit";
import { cx } from "@/utils/cx";

// Native month / number fields, drawn like BoardUI inputs (BoardUI has no month picker).
import { getDistrictMeetingCompliance, setMeetingRule, type MeetingCompliance } from "@/services/api";
import { MEETING_STATUS, lastCompleteMonth, monthLabel, parseMeetingCount } from "@/lib/meetingCompliance";

export default function MeetingCompliancePage() {
  const { selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const on = useFeatureLoadedOn("meetings");
  const [month, setMonth] = useState(lastCompleteMonth);
  const [data, setData] = useState<MeetingCompliance | null>(null);
  const [defaultInput, setDefaultInput] = useState("");
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!districtId || !on || !month) return;
    try {
      const d = await getDistrictMeetingCompliance(districtId, month);
      setData(d);
      setDefaultInput(String(d.districtDefault));
      setOverrides(Object.fromEntries(d.clubs.map((c) => [c.clubId, c.isOverride ? String(c.required) : ""])));
    } catch {
      setError("Meeting compliance could not be loaded.");
    }
  }, [districtId, on, month]);

  useEffect(() => {
    setData(null);
    setError(null);
    load();
  }, [load]);

  // clubId undefined: the district rule. A club's empty box clears its own number.
  const save = async (count: number | null | undefined, clubId?: number) => {
    if (count === undefined || (clubId === undefined && count === null)) {
      setError("Enter a whole number from 0 to 31.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setMeetingRule(districtId, count, clubId);
      setNotice(clubId === undefined ? "District rule saved." : "Club rule saved.");
      await load();
    } catch {
      setError("The rule could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  if (!districtId) return null;

  const counts = (data?.clubs ?? []).reduce((n, c) => ({ ...n, [c.status]: n[c.status] + 1 }), { met: 0, due: 0, missed: 0 });
  const total = data?.clubs.length ?? 0;
  const tone = { met: "lime", due: "orange", missed: "rose" } as const;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <AgHero
          chips={<>
            <HeroChip dot="#5EEAD4">{monthLabel(month)}</HeroChip>
            {data && <HeroChip dot={data.districtDefaultIsSet ? "#4ADE80" : AG.gold}>{data.districtDefaultIsSet ? "District rule set" : "Default rule in use"}</HeroChip>}
          </>}
          title="Meeting compliance"
          lead="Meetings held by each club against the number required per month. A meeting counts once its attendance is marked."
        >
          <HeroTile label="Met the rule" value={data ? `${fmtInt(counts.met)} of ${fmtInt(total)}` : "–"} sub={data && total > 0 ? <AgProgress dark value={(counts.met / total) * 100} label="Clubs that met the rule" /> : undefined} />
          <HeroTile label="Due" value={data ? fmtInt(counts.due) : "–"} sub="Still within the month" />
          <HeroTile label="Missed" value={data ? fmtInt(counts.missed) : "–"} sub="Below the required number" />
          <HeroTile label="Required per month" value={data ? fmtInt(data.districtDefault) : "–"} sub={data && !data.districtDefaultIsSet ? "Not set yet, so 2 a month applies" : "District rule"} />
        </AgHero>

        <AgCard>
          <AgSectionHead title="Rule and month" hint="Pick the month to check, and set how many meetings every club must hold. A club can have its own number below." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[220px_260px_auto] lg:items-end">
            <Input label="Month" type="month" value={month} onChange={setMonth} />
            <Input
              label="District rule: meetings per month"
              inputMode="numeric"
              value={defaultInput}
              onChange={setDefaultInput}
            />
            <div className="flex justify-end lg:justify-start">
              <BoardButton size="medium" onClick={() => save(parseMeetingCount(defaultInput))} disabled={busy || !data}>Save rule</BoardButton>
            </div>
          </div>
          {error && <p role="alert" className="m-0 mt-4 text-body-medium text-text-error-primary">{error}</p>}
          {notice && <p role="status" className="m-0 mt-4 text-body-medium text-text-primary">{notice}</p>}
        </AgCard>

        <AgCard>
          <AgSectionHead title="Clubs" hint={data ? `Held in ${monthLabel(data.month)} against the rule. Leave a club's box empty to use the district rule.` : undefined} />
          {!data ? (
            <SkeletonRows />
          ) : data.clubs.length === 0 ? (
            <div className="flex flex-col gap-1 rounded-2lg bg-background-secondary-default p-8 text-center">
              <p className="m-0 text-headline-semibold text-text-primary">No active clubs in this district</p>
              <p className="m-0 text-body-regular text-text-secondary">Clubs show here with their meetings as soon as they are active.</p>
            </div>
          ) : (
            <AgTable label="Meeting compliance by club">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, "min-w-[200px]")}>Club</th>
                  <th scope="col" className={cx(agTh, "min-w-[180px]")}>Held of required</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={agTh}>Club rule</th>
                </tr>
              </thead>
              <tbody>
                {data.clubs.map((c) => (
                  <tr key={c.clubId}>
                    <td className={cx(agTd, "text-body-semibold")}>{c.clubName}</td>
                    <td className={agTd}>
                      <div className="flex flex-col gap-1.5">
                        <span className="tabular-nums">
                          {c.held} of {c.required}
                          {c.isOverride && <span className="ms-1 text-body-2-medium text-text-secondary">(club rule)</span>}
                        </span>
                        <AgProgress value={c.required > 0 ? (c.held / c.required) * 100 : 100} tone={c.status === "met" ? "blue" : "navy"} label={`${c.clubName}: ${c.held} of ${c.required} meetings`} />
                      </div>
                    </td>
                    <td className={agTd}><Chip variant="bold" color={tone[c.status]}>{MEETING_STATUS[c.status].label}</Chip></td>
                    <td className={agTd}>
                      <div className="flex items-center gap-2">
                        <FieldInput
                          type="number"
                          min={0}
                          max={31}
                          aria-label={`Meetings per month for ${c.clubName}`}
                          placeholder={String(data.districtDefault)}
                          value={overrides[c.clubId] ?? ""}
                          onChange={(v) => setOverrides((o) => ({ ...o, [c.clubId]: v }))}
                          className="w-20"
                        />
                        <BoardButton variant="secondary" size="small" onClick={() => save(parseMeetingCount(overrides[c.clubId] ?? ""), c.clubId)} disabled={busy}>Save</BoardButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
