"use client";

// District Admin fork (AG design, 3 Dec) of components/goal-flow/DsgOverview: the same figures (club goal, answer,
// live %, District Awards points, RCC goal from Rotary.org), the same Club / question-kind filters and the same
// lock per club and section. Drawn as one AgTable with a progress bar per goal; the shared one stays for its callers.

import { Fragment, startTransition, useMemo, useState } from "react";
import { RiEyeLine, RiLockLine, RiLockUnlockLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Select, SelectItem } from "@/components/base/select/select";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AgCard, AgProgress, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { SECTION_TABS, sectionHeading, type SectionKey } from "@/lib/goalRotaryLayout";
import { sectionOfCategory, type DishaSection } from "@/lib/dishaRccGoals";
import { fmtPoints, livePct, isRisaoTitle, monthEndLabel } from "@/components/goal-flow/common";
import type { GoalFlowLine, getDistrictSetGoals } from "@/services/goalFlowApi";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

type Data = Awaited<ReturnType<typeof getDistrictSetGoals>>;
type Cell = { goal: number | null; achieved: string | null; pct: number | null; points: number; rcc?: number | null };
type Kind = "all" | "rcc" | "auto" | "manual";
const key = (l: GoalFlowLine) => `${l.lineType}:${l.lineId}`;
const SHORT: Record<DishaSection, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service", other: "Other" };
const KINDS: [Kind, string][] = [["all", "All questions"], ["rcc", "RCC"], ["auto", "Auto Fetch"], ["manual", "Manual Entry"]];
const fmtNum = (v: number | string | null | undefined) => {
  if (v == null || v === "") return "-";
  const n = Number(v);
  return Number.isNaN(n) ? String(v) : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
};

export default function DsgOverview({ data, locks, canLock, lockBusy, onLock, onOpenClub, onPick, initialClubId, fixedClub }: {
  initialClubId?: number | null;
  fixedClub?: boolean;
  onPick?: (club: { id: number; name: string } | null) => void;
  data: Data;
  locks: Record<number, string[]> | null;
  canLock: boolean;
  lockBusy: string | null;
  onLock: (k: string, clubIds: number[] | null, sections: string[] | null, locked: boolean) => void;
  onOpenClub?: (club: { id: number; name: string }) => void;
}) {
  const [clubId, setClubId] = useState<number | null>(initialClubId ?? null);
  const [kind, setKind] = useState<Kind>("all");
  const kindOf = (l: GoalFlowLine): Kind => (l.isRcc ? "rcc" : l.source === "manual" ? "manual" : "auto");

  const lines = useMemo(() => data.lines.filter((l) => kind === "all" || kindOf(l) === kind), [data.lines, kind]);
  const groups = useMemo(() => {
    const out = SECTION_TABS.map((s, i) => ({
      key: s.key as string, lock: s.key as DishaSection, heading: sectionHeading({ key: s.key as SectionKey, no: i + 1, title: s.title, labels: [], owners: [], cards: [] }),
      lines: lines.filter((l) => sectionOfCategory(l.categoryName) === s.key),
    }));
    const extra = Array.from(new Set(lines.filter((l) => sectionOfCategory(l.categoryName) === "other").map((l) => l.categoryName)));
    extra.forEach((c, i) => out.push({ key: `x:${c}`, lock: "other", heading: `${SECTION_TABS.length + i + 1}. ${c}`, lines: lines.filter((l) => l.categoryName === c) }));
    return out.filter((g) => g.lines.length > 0);
  }, [lines]);

  const optText = (l: GoalFlowLine, v: string | null) => (v != null && l.answerType === "choose_one" ? l.options.find((o) => String(o.id) === v)?.optionText ?? v : v);
  const cellOf = (l: GoalFlowLine, id: number): Cell => {
    const goal = l.clubGoals?.[id] ?? null;
    const raw = data.clubAnswers[key(l)]?.[id] ?? null;
    const achieved = l.answerType === "yesno" ? (raw === "yes" ? "Yes" : raw === "no" ? "No" : null) : optText(l, raw);
    if (l.isRcc) { const r = l.clubRccGoals?.[id]; return { goal: goal == null ? null : Number(goal), achieved, pct: null, points: Number(data.clubPoints?.[key(l)]?.[id] ?? 0), rcc: r == null ? null : Number(r) }; }
    return { goal: goal == null ? null : Number(goal), achieved, pct: livePct(l.answerType, goal, raw), points: Number(data.clubPoints?.[key(l)]?.[id] ?? 0) };
  };
  const totalOf = (l: GoalFlowLine): Cell => {
    const cells = data.clubs.map((c) => cellOf(l, c.id));
    const points = cells.reduce((t, c) => t + c.points, 0);
    if (l.answerType === "yesno") return { goal: null, achieved: `${cells.filter((c) => c.achieved === "Yes").length} of ${cells.length}`, pct: null, points };
    if (l.answerType !== "number") return { goal: null, achieved: null, pct: null, points };
    const withGoal = cells.filter((c) => c.goal != null);
    const goal = withGoal.length ? withGoal.reduce((t, c) => t + Number(c.goal), 0) : null;
    const ach = cells.some((c) => c.achieved != null && c.achieved !== "") ? cells.reduce((t, c) => t + (Number(c.achieved) || 0), 0) : null;
    if (l.isRcc) {
      const withRcc = cells.filter((c) => c.rcc != null);
      return { goal, achieved: ach == null ? null : String(ach), pct: null, points, rcc: withRcc.length ? withRcc.reduce((t, c) => t + Number(c.rcc), 0) : null };
    }
    return { goal, achieved: ach == null ? null : String(ach), pct: goal && goal > 0 && ach != null ? Math.round((ach / goal) * 100) : null, points };
  };

  const clubTotal = (id: number) => lines.reduce((t, l) => t + cellOf(l, id).points, 0);
  const one = data.clubs.find((c) => c.id === clubId) ?? null;

  if (data.lines.length === 0)
    return (
      <AgCard>
        <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
          <p className="m-0 text-headline-medium text-text-primary">No questions yet for this year</p>
          <p className="m-0 mx-auto mt-1 max-w-md text-body-regular text-text-secondary">Add District Awards questions in the Questions tab, then set a goal per club.</p>
        </div>
      </AgCard>
    );

  const cl = one ? locks?.[one.id] ?? [] : [];
  const totalPoints = one ? clubTotal(one.id) : data.clubs.reduce((t, c) => t + clubTotal(c.id), 0);
  const count = (k: Kind) => (k === "all" ? data.lines.length : data.lines.filter((l) => kindOf(l) === k).length);

  return (
    <AgCard padded={false}>
      {/* One toolbar row: club, question kind, points and the club's actions. */}
      <div className="flex flex-wrap items-center gap-3 border-b border-separator-border p-4 sm:px-6">
        {fixedClub && one ? (
          <div className="min-w-0">
            <div className="text-caption-1-medium text-text-tertiary">Club</div>
            <div className="text-headline-semibold text-text-primary">{one.name}</div>
          </div>
        ) : (
          <Select aria-label="Club" className="w-full sm:w-72" selectedKey={clubId == null ? "all" : String(clubId)}
            onSelectionChange={(k) => {
              const id = k == null || k === "all" ? null : Number(k);
              startTransition(() => setClubId(id));
              onPick?.(data.clubs.find((c) => c.id === id) ?? null);
            }}>
            {[<SelectItem key="all" id="all" textValue={`All clubs (${data.clubs.length})`}>All clubs ({data.clubs.length})</SelectItem>,
              ...data.clubs.map((c) => <SelectItem key={c.id} id={String(c.id)} textValue={c.name}>{c.name}</SelectItem>)]}
          </Select>
        )}
        {/* Phones get a Select: four segments do not fit 375 px. */}
        <Select aria-label="Questions" className="w-full sm:hidden" selectedKey={kind}
          onSelectionChange={(k) => { if (k != null) startTransition(() => setKind(k as Kind)); }}>
          {KINDS.map(([k, label]) => <SelectItem key={k} id={k} textValue={`${label} (${count(k)})`}>{label} ({count(k)})</SelectItem>)}
        </Select>
        <div className="hidden sm:block">
          <SegmentedControl aria-label="Questions" selectedKeys={[kind]} className="w-max"
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setKind(k as Kind)); }}>
            {KINDS.map(([k, label]) => <SegmentedControlItem key={k} id={k}>{label} ({count(k)})</SegmentedControlItem>)}
          </SegmentedControl>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <Chip color="yellow" className="tabular-nums">{fmtPoints(totalPoints)} points{one ? "" : ", all clubs"}</Chip>
          {one && onOpenClub && <Button size="small" variant="secondary" leadingIcon={RiEyeLine} onClick={() => onOpenClub(one)}>View details</Button>}
        </div>
      </div>

      <AgTable label="District Set Goals overview">
        <thead>
          <tr>
            <th className={agTh}>Question</th>
            <th className={`${agThEnd}`}>RCC goal</th>
            <th className={`${agThEnd}`}>District Set Goal</th>
            <th className={`${agThEnd}`}>Achieved</th>
            <th className={`${agTh} w-40`}>Progress</th>
            <th className={`${agThEnd}`}>Points</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const on = cl.includes(g.lock), k = one ? `${one.id}-${g.lock}` : "";
            return (
              <Fragment key={g.key}>
                <tr>
                  <td colSpan={6} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-headline-medium text-text-primary">{g.heading}</span>
                      {one && locks && (canLock ? (
                        <Button size="xs" variant={on ? "primary" : "secondary"} leadingIcon={on ? RiLockLine : RiLockUnlockLine} disabled={!!lockBusy}
                          aria-pressed={on} onClick={() => onLock(k, [one.id], [g.lock], !on)}>
                          {lockBusy === k ? "Saving..." : on ? "Locked" : "Unlocked"}
                        </Button>
                      ) : <Chip variant="caption" color={on ? "orange" : "neutral"}>{on ? "Locked" : "Unlocked"}</Chip>)}
                    </div>
                  </td>
                </tr>
                {g.lines.map((l) => {
                  const c = one ? cellOf(l, one.id) : totalOf(l);
                  const num = l.answerType === "number", auto = l.source !== "manual";
                  const sct = sectionOfCategory(l.categoryName);
                  const note = l.isRcc ? (data.rccAsOn ? `Updated from Rotary.org as on ${data.rccAsOn}` : "Not yet synced from Rotary.org")
                    : auto && isRisaoTitle(l.title) ? (data.risaoAsOn ? `Updated from RISAO as on ${monthEndLabel(data.risaoAsOn)}` : "RISAO figures not imported yet")
                    : auto ? "Counted by the system from the club's entries (live)" : "Entered by the club";
                  return (
                    <tr key={key(l)}>
                      <td className={`${agTd} min-w-64`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Chip variant="caption" color={l.isRcc ? "yellow" : auto ? "blue" : "neutral"}>{l.isRcc ? "RCC" : auto ? "Auto Fetch" : "Manual Entry"}</Chip>
                          <span className="text-caption-1-medium text-text-tertiary">{sct === "other" ? l.categoryName : SHORT[sct]}</span>
                        </div>
                        <div className="mt-1 text-body-medium text-text-primary">{l.title}</div>
                        <div className="text-caption-1-medium text-text-tertiary">{note}</div>
                      </td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums text-text-secondary`}>{l.isRcc ? fmtNum(c.rcc ?? null) : "-"}</td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{num ? fmtNum(c.goal) : "-"}</td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{num ? fmtNum(c.achieved) : l.answerType === "yesno" && !one ? `${c.achieved} Yes` : c.achieved || "-"}</td>
                      <td className={agTd}>
                        {c.pct == null ? <span className="text-text-tertiary">-</span> : (
                          <div className="flex items-center gap-2">
                            <div className="min-w-16 flex-1"><AgProgress value={c.pct} tone={c.pct >= 100 ? "navy" : "blue"} label={`${l.title}: ${Math.round(c.pct)}%`} /></div>
                            <span className="w-11 text-end text-body-medium tabular-nums">{Math.round(c.pct)}%</span>
                          </div>
                        )}
                      </td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums ${c.points > 0 ? "" : "text-text-tertiary"}`}>{fmtPoints(c.points)}</td>
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </AgTable>
    </AgCard>
  );
}
