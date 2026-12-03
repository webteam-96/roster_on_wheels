"use client";

// District Admin fork (AG design, 3 Dec) of components/goal-flow/ClubSetGoalsPanel in its readOnly mode (the DG's
// view of one club: only the Club Admin types answers and its own goals, so nothing is editable here). Same API calls
// (getClubSetGoals, the club report, the month-wise figures) and the same points rules as District Awards.

import { Fragment, startTransition, useCallback, useEffect, useState, type ReactNode } from "react";
import { saveAs } from "file-saver";
import { RiLockLine } from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AgCard, AgError, AgKpi, AgPage, AgPageSkeleton, AgProgress, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { getClubSetGoals, type GoalFlowLine } from "@/services/goalFlowApi";
import { sectionOfCategory, type DishaSection } from "@/lib/dishaRccGoals";
import { SECTION_TABS, sectionHeading, type SectionKey } from "@/lib/goalRotaryLayout";
import { fileTimestamp } from "@/lib/dateUtils";
import { getClubSetGoalsMonthly, downloadClubSetGoalsReport } from "@/services/dishaApi";
import { ReportButton, TYPE_LABEL, RisaoNote, isRisaoTitle, livePct, livePoints, pointsHint, autoPointsHint, fmtPoints, monthEndLabel } from "@/components/goal-flow/common";
import RccPeriodView from "./RccPeriodView";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

const key = (l: GoalFlowLine) => `${l.lineType}:${l.lineId}`;
const SHORT: Record<DishaSection, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service", other: "Other" };
type View = "year" | "month" | "quarter";

export default function ClubSetGoalsView({ clubId, yearId, clubName, header }: { clubId: number; yearId: number | null; clubName?: string; header?: ReactNode }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getClubSetGoals>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>("year");

  const load = useCallback(async () => {
    try { setData(await getClubSetGoals(clubId, yearId)); }
    catch (e: any) { setErr(e?.response?.data?.message || "Failed to load District Set Goals."); } // eslint-disable-line @typescript-eslint/no-explicit-any
  }, [clubId, yearId]);
  useEffect(() => { setData(null); load(); }, [load]);

  if (!data) return <AgPage>{header && <div>{header}</div>}{err ? <AgError message={err} /> : <AgPageSkeleton />}</AgPage>;

  const lines = data.lines;
  const pctOf = (l: GoalFlowLine) => (l.isRcc ? null : l.source === "manual" ? livePct(l.answerType, l.goalValue, l.answerValue) : l.achievementPct);
  const pointsOf = (l: GoalFlowLine) => (l.source === "manual" ? livePoints(l, l.answerValue ?? "") : Number(l.pointsEarned || 0));
  const withGoal = lines.filter((l) => l.answerType === "yesno" || (l.answerType === "number" && (l.goalValue ?? 0) > 0));
  const reached = withGoal.filter((l) => (pctOf(l) ?? 0) >= 100).length;
  const autoPoints = lines.filter((l) => l.source !== "manual").reduce((s, l) => s + pointsOf(l), 0);
  const manualPoints = lines.filter((l) => l.source === "manual").reduce((s, l) => s + pointsOf(l), 0);
  const name = clubName ?? data.clubName ?? "";
  const file = `District_Set_Goals${name ? `_${name.replace(/\s+/g, "_")}` : ""}`;

  const groups = (() => {
    const out = SECTION_TABS.map((s, i) => ({
      key: s.key as string, heading: sectionHeading({ key: s.key as SectionKey, no: i + 1, title: s.title, labels: [], owners: [], cards: [] }),
      lines: lines.filter((l) => sectionOfCategory(l.categoryName) === s.key),
    }));
    const extra = Array.from(new Set(lines.filter((l) => sectionOfCategory(l.categoryName) === "other").map((l) => l.categoryName)));
    extra.forEach((c, i) => out.push({ key: `x:${c}`, heading: `${SECTION_TABS.length + i + 1}. ${c}`, lines: lines.filter((l) => l.categoryName === c) }));
    return out.filter((g) => g.lines.length > 0);
  })();

  return (
    <AgPage>
      {header && <div>{header}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-title-1-medium text-text-primary">{name || "Club"}</h1>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">District Set Goals of this club. Read only: the club types its Manual Entry answers.</p>
        </div>
        <ReportButton light load={() => downloadClubSetGoalsReport(clubId, yearId)} fileName={file} />
      </div>

      <AgCard>
        <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <AgKpi label="Total points" value={fmtPoints(autoPoints + manualPoints)} sub="As District Awards counts them" />
          <AgKpi label="Auto points" value={fmtPoints(autoPoints)} sub="Counted by the system" />
          <AgKpi label="Manual points" value={fmtPoints(manualPoints)} sub="From the club's answers" />
          <div className="flex min-w-0 flex-col gap-2">
            <AgKpi label="Goals reached" value={`${reached} of ${withGoal.length}`} />
            {withGoal.length > 0 && <AgProgress value={(reached / withGoal.length) * 100} tone="gold" label={`${reached} of ${withGoal.length} goals reached`} />}
          </div>
        </div>
      </AgCard>

      {!data.awardsEnabled && (
        <AgCard className="bg-background-secondary-default">
          <p className="m-0 text-body-medium text-text-primary">District Awards is switched off for this year, so answers are read only.</p>
        </AgCard>
      )}

      <div className="max-w-full overflow-x-auto">
        <SegmentedControl aria-label="View" selectedKeys={[view]} className="w-max"
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setView(k as View)); }}>
          <SegmentedControlItem id="year">Year view</SegmentedControlItem>
          <SegmentedControlItem id="month">Month-wise</SegmentedControlItem>
          <SegmentedControlItem id="quarter">Quarterly</SegmentedControlItem>
        </SegmentedControl>
      </div>

      {lines.length === 0 ? (
        <AgCard>
          <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
            <p className="m-0 text-headline-medium text-text-primary">No goals for this club yet</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Set goals in the Set Goals tab; they show here once saved.</p>
          </div>
        </AgCard>
      ) : view !== "year" ? (
        <RccPeriodView key={view} initial={view === "quarter" ? "quarter" : "month"} reloadKey={`${clubId}-${yearId ?? "cur"}`}
          load={() => getClubSetGoalsMonthly(clubId, yearId)}
          onReport={async () => saveAs(await downloadClubSetGoalsReport(clubId, yearId), `${file}_${fileTimestamp()}.xlsx`)} />
      ) : (
        <AgCard padded={false} className="overflow-hidden">
          <AgTable label="District Set Goals of the club">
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
              {groups.map((g) => (
                <Fragment key={g.key}>
                  <tr><td colSpan={6} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2.5 text-headline-medium text-text-primary">{g.heading}</td></tr>
                  {g.lines.map((l) => {
                    const sct = sectionOfCategory(l.categoryName);
                    const pts = pointsOf(l), auto = l.source !== "manual", pct = pctOf(l);
                    const hint = auto ? autoPointsHint(l) : pointsHint(l);
                    const locked = l.answerType === "number" && !!data.locks?.includes(sct);
                    const opt = l.answerType === "choose_one" ? l.options.find((o) => String(o.id) === l.answerValue)?.optionText : null;
                    const ans = l.answerType === "yesno" ? (l.answerValue === "yes" ? "Yes" : l.answerValue === "no" ? "No" : null) : opt ?? l.answerValue;
                    return (
                      <tr key={key(l)}>
                        <td className={`${agTd} min-w-64`}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip variant="caption" color={l.isRcc ? "yellow" : auto ? "blue" : "neutral"}>{l.isRcc ? "RCC" : auto ? "Auto Fetch" : "Manual Entry"}</Chip>
                            <span className="text-caption-1-medium text-text-tertiary">{sct === "other" ? l.categoryName : SHORT[sct]}</span>
                          </div>
                          <div className="mt-1 text-body-medium text-text-primary">{l.title}</div>
                          <div className="text-caption-1-medium text-text-tertiary">
                            {l.isRcc ? "RCC goal from Rotary.org" : TYPE_LABEL[l.answerType]}{hint ? `, ${hint}` : ""}
                            {auto && isRisaoTitle(l.title) && <> <RisaoNote asOn={monthEndLabel(data.risaoAsOn)} /></>}
                          </div>
                        </td>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums text-text-secondary`}>{l.isRcc && l.rccGoal != null ? Number(l.rccGoal).toLocaleString("en-IN") : "-"}</td>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
                          <span className="inline-flex items-center gap-1">
                            {locked && <RiLockLine size={13} className="text-foreground-icon-secondary" aria-label="Locked by the District" />}
                            {l.answerType === "number" ? (l.goalValue != null ? Number(l.goalValue).toLocaleString("en-IN") : "-") : l.answerType === "yesno" ? <span className="text-text-tertiary">Not needed</span> : "-"}
                          </span>
                        </td>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{ans || "-"}</td>
                        <td className={agTd}>
                          {pct == null ? <span className="text-text-tertiary">-</span> : (
                            <div className="flex items-center gap-2">
                              <div className="min-w-16 flex-1"><AgProgress value={pct} tone={pct >= 100 ? "navy" : "blue"} label={`${l.title}: ${Math.round(pct)}%`} /></div>
                              <span className="w-11 text-end text-body-medium tabular-nums">{Math.round(pct)}%</span>
                            </div>
                          )}
                        </td>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums ${pts > 0 ? "" : "text-text-tertiary"}`}>{fmtPoints(pts)}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      )}
    </AgPage>
  );
}
