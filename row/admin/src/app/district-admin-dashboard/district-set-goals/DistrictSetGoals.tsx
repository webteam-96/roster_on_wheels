"use client";

// District Set Goals in the AG design: a fork of components/goal-flow/DistrictSetGoalsPanel (same API calls, same
// save of only the changed goals, same locks). The tab bodies are AG forks in this folder (DsgOverview, RankingTable,
// GoalGridEditor, RccPeriodView, ClubSetGoalsView) and _goal-forms/DistrictAwardsModule. The shared panel stays for its callers.

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { saveAs } from "file-saver";
import { RiArrowLeftLine, RiCalendarLine, RiLockLine, RiLockUnlockLine, RiSaveLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tab as TabItem, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import RccPeriodView from "./RccPeriodView";
import DsgOverview from "./DsgOverview";
import RankingTable from "./RankingTable";
import ClubSetGoalsView from "./ClubSetGoalsView";
import GoalGridEditor, { type GridQuestion } from "./GoalGridEditor";
import type { RankItem } from "@/components/goal-flow/RankingList";
import { RisaoNote, isRisaoTitle, ReportButton, monthEndLabel } from "@/components/goal-flow/common";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { fileTimestamp } from "@/lib/dateUtils";
import { changedDsgGoals } from "@/lib/dsgGoalChanges";
import { sectionOfCategory, type DishaSection } from "@/lib/dishaRccGoals";
import { RCC_SECTIONS } from "@/lib/rccGoals";
import { getDistrictSetGoals, saveDistrictSetGoals, getDistrictSetGoalClubs, getDsgLocks, setDsgLocks, type GoalFlowLine } from "@/services/goalFlowApi";
import { downloadDistrictSetGoalsAllClubsReport, downloadClubSetGoalsReport, getDistrictSetGoalsMonthly, getClubSetGoalsMonthly } from "@/services/dishaApi";

const DistrictAwardsModule = dynamic(() => import("../_goal-forms/DistrictAwardsModule"), { ssr: false });
const key = (l: GoalFlowLine) => `${l.lineType}:${l.lineId}`;
type Tab = "overview" | "clubs" | "goals" | "questions";
const SHORT: Record<DishaSection, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service", other: "Other" };

function Loading() {
  return <div className="flex flex-col gap-3" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>;
}

export default function DistrictSetGoals({ districtId, yearId }: { districtId: number; yearId: number | null }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [openClub, setOpenClub] = useState<{ id: number; name: string } | null>(null);
  const [monthOf, setMonthOf] = useState<{ club: { id: number; name: string } | null } | null>(null);
  const [picked, setPicked] = useState<{ id: number; name: string } | null>(null);
  const [rankClub, setRankClub] = useState<{ id: number; name: string } | null>(null);
  const [clubs, setClubs] = useState<RankItem[] | null>(null);
  const [goalsData, setGoalsData] = useState<Awaited<ReturnType<typeof getDistrictSetGoals>> | null>(null);
  const [goals, setGoals] = useState<Record<string, Record<number, string>>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [locks, setLocks] = useState<{ canLock: boolean; clubs: Record<number, string[]> } | null>(null);
  const [lockBusy, setLockBusy] = useState<string | null>(null);
  const loadLocks = useCallback(async () => {
    try { setLocks(await getDsgLocks(districtId, yearId)); } catch { setLocks(null); }
  }, [districtId, yearId]);
  const lockGoals = async (k: string, clubIds: number[] | null, sections: string[] | null, locked: boolean) => {
    if (!goalsData) return;
    setLockBusy(k);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    try { const r = await setDsgLocks(districtId, { yearId: goalsData.yearId, clubIds, sections, locked }); setOk(r.message); await loadLocks(); }
    catch (e: any) { setErr(e?.response?.data?.message || "Failed to update the lock."); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setLockBusy(null); }
  };

  const loadClubs = useCallback(async () => {
    try {
      const d = await getDistrictSetGoalClubs(districtId, yearId);
      const n = (v: number | undefined) => Math.round(Number(v ?? 0)).toLocaleString("en-IN");
      setClubs(d.clubs.map((c) => ({ key: c.clubId, rank: c.rank, name: c.clubName, points: c.points, goals: c.goals, reached: c.reached, score: c.score,
        detail: !c.totalGoal ? "No goals set" : `${n(c.totalAchieved)} of ${n(c.totalGoal)} achieved · ${c.score ?? 0}%` })));
    } catch (e: any) { setErr(e?.response?.data?.message || "Failed to load clubs."); setClubs([]); } // eslint-disable-line @typescript-eslint/no-explicit-any
  }, [districtId, yearId]);
  const loadGoals = useCallback(async () => {
    try {
      const d = await getDistrictSetGoals(districtId, yearId);
      setGoalsData(d);
      setGoals(Object.fromEntries(d.lines.map((l) => [key(l), Object.fromEntries(
        Object.entries(l.clubGoals ?? {}).filter(([, v]) => v != null).map(([c, v]) => [Number(c), String(v)]))])));
      setDirty(false);
    } catch (e: any) { setErr(e?.response?.data?.message || "Failed to load goals."); } // eslint-disable-line @typescript-eslint/no-explicit-any
  }, [districtId, yearId]);
  useEffect(() => { setClubs(null); setGoalsData(null); loadClubs(); loadGoals(); }, [loadClubs, loadGoals]);
  useEffect(() => { if (tab === "goals" || tab === "overview") loadLocks(); }, [tab, loadLocks]);

  const saveGoals = async () => {
    if (!goalsData) return;
    const list = changedDsgGoals(goalsData.lines, goalsData.clubs.map((c) => c.id), goals);
    const links: { lineId: number; risaoKey: string | null }[] = [];
    setBusy(true);
    try {
      const r = await saveDistrictSetGoals(districtId, goalsData.yearId, list, links);
      setOk(`${r?.message || "Goals saved."} Every club sees them in District Set Goals.`); loadGoals(); loadClubs();
    }
    catch (e: any) { setErr(e?.response?.data?.message || "Failed to save goals."); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setBusy(false); }
  };

  const lines = useMemo(() => goalsData?.lines ?? [], [goalsData]);
  const goalsSet = useMemo(() => Object.values(goals).reduce((s, byClub) => s + Object.values(byClub).filter((v) => v !== "").length, 0), [goals]);
  const lockedClubs = locks ? Object.values(locks.clubs).filter((s) => s.length > 0).length : 0;
  const totalPoints = clubs?.reduce((s, c) => s + (c.points ?? 0), 0) ?? null;

  if (openClub)
    return (
      <ClubSetGoalsView clubId={openClub.id} yearId={yearId} clubName={openClub.name}
        header={<Button variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={() => { setOpenClub(null); loadClubs(); }}>Back to clubs</Button>} />
    );

  const changeTab = (t: Tab) => startTransition(() => {
    if (tab === "questions" && t !== "questions") { loadGoals(); loadClubs(); }
    setPicked(null); setRankClub(null); setTab(t);
  });
  const lockAll = locks?.canLock && (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="small" leadingIcon={RiLockLine} disabled={!!lockBusy} onClick={() => lockGoals("all-on", null, null, true)}>{lockBusy === "all-on" ? "Locking..." : "Lock all"}</Button>
      <Button size="small" variant="secondary" leadingIcon={RiLockUnlockLine} disabled={!!lockBusy} onClick={() => lockGoals("all-off", null, null, false)}>{lockBusy === "all-off" ? "Unlocking..." : "Unlock all"}</Button>
    </div>
  );

  return (
    <AgPage>
      <SuccessAlert open={!!ok} title="Done" description={ok ?? ""} onOk={() => setOk(null)} />
      <ErrorAlert open={!!err} title="Something went wrong" description={err ?? ""} onOk={() => setErr(null)} />

      <AgHero
        chips={<><HeroChip dot="#4ADE80">District Awards questions</HeroChip>{goalsData?.canEdit === false && <HeroChip>View only</HeroChip>}</>}
        title="District Set Goals"
        lead="Goals you set for your clubs on your District Awards questions. Auto questions are filled by the system (fund figures come from Rotary.org); clubs type the Manual ones."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" leadingIcon={RiCalendarLine} onClick={() => setMonthOf({ club: tab === "overview" || (tab === "clubs" && rankClub) ? picked : null })}>Month wise</Button>
            <ReportButton light load={() => downloadDistrictSetGoalsAllClubsReport(districtId, yearId)} fileName="District_Set_Goals_All_Clubs" label="Download all clubs" />
          </div>
        }
      >
        <HeroTile label="Clubs" value={goalsData ? goalsData.clubs.length : "-"} sub={locks ? `${lockedClubs} with locked goals` : "In this district"} />
        <HeroTile label="Questions" value={goalsData ? lines.length : "-"} sub={goalsData ? `${lines.filter((l) => l.isRcc).length} from Rotary.org (RCC)` : undefined} />
        <HeroTile label="Goals set" value={goalsData ? goalsSet : "-"} sub="Club and question pairs" />
        <HeroTile label="Award points" value={totalPoints != null ? totalPoints.toLocaleString() : "-"} sub="All clubs together" />
      </AgHero>

      {goalsData && goalsData.lines.some((l) => l.isRcc) && (
        <AgCard><RotaryOrgSync districtId={districtId} yearId={goalsData.yearId} tone="light" alert onSynced={() => { loadGoals(); loadClubs(); }} /></AgCard>
      )}

      <Dialog open={!!monthOf} onOpenChange={(o) => { if (!o) setMonthOf(null); }}>
        <DialogContent className="flex h-[92vh] w-[98vw] max-w-[98vw] flex-col overflow-hidden sm:max-w-[98vw]">
          <DialogHeader className="shrink-0">
            <DialogTitle className="pr-8">Month-wise: {monthOf?.club ? monthOf.club.name : "All clubs"}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {monthOf && (monthOf.club
              ? <RccPeriodView reloadKey={`c${monthOf.club.id}-${yearId ?? "cur"}`} load={() => getClubSetGoalsMonthly(monthOf.club!.id, yearId)}
                  onReport={async () => saveAs(await downloadClubSetGoalsReport(monthOf.club!.id, yearId), `District_Set_Goals_${monthOf.club!.name.replace(/\s+/g, "_")}_${fileTimestamp()}.xlsx`)} />
              : <RccPeriodView reloadKey={`d${districtId}-${yearId ?? "cur"}`} load={() => getDistrictSetGoalsMonthly(districtId, yearId)}
                  onReport={async () => saveAs(await downloadDistrictSetGoalsAllClubsReport(districtId, yearId), `District_Set_Goals_All_Clubs_${fileTimestamp()}.xlsx`)} />)}
          </div>
        </DialogContent>
      </Dialog>

      <Tabs selectedKey={tab} onSelectionChange={(k) => changeTab(String(k) as Tab)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-full overflow-x-auto">
            <TabList aria-label="District Set Goals" className="w-max">
              <TabItem id="overview">Overview</TabItem>
              <TabItem id="clubs">Club Ranking</TabItem>
              <TabItem id="questions">Questions</TabItem>
              <TabItem id="goals">Set Goals</TabItem>
            </TabList>
          </div>
          {tab === "overview" && lockAll}
        </div>

        <TabPanel id="overview" className="pt-6">
          <AgTabSwap id="overview">
            {goalsData == null ? <AgCard><Loading /></AgCard> : (
              <DsgOverview data={goalsData} locks={locks?.clubs ?? null} canLock={!!locks?.canLock} lockBusy={lockBusy}
                onLock={(k, clubIds, sections, locked) => lockGoals(k, clubIds, sections, locked)}
                onOpenClub={(c) => setOpenClub(c)} onPick={setPicked} />
            )}
          </AgTabSwap>
        </TabPanel>

        <TabPanel id="clubs" className="pt-6">
          <AgTabSwap id={rankClub ? `club-${rankClub.id}` : "ranking"}>
            {rankClub ? (goalsData == null ? <AgCard><Loading /></AgCard> : (
              <div className="flex flex-col gap-4">
                <div><Button variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={() => { setRankClub(null); setPicked(null); }}>Back to Club Ranking</Button></div>
                <DsgOverview key={rankClub.id} data={goalsData} initialClubId={rankClub.id} fixedClub locks={locks?.clubs ?? null} canLock={!!locks?.canLock} lockBusy={lockBusy}
                  onLock={(k, clubIds, sections, locked) => lockGoals(k, clubIds, sections, locked)} onPick={setPicked} />
              </div>
            )) : clubs == null ? <AgCard><Loading /></AgCard> : (
              <AgCard>
                <AgSectionHead title="Club ranking" hint="Every club ranked by District Awards points. Open a club for its goals." />
                <RankingTable items={clubs} emptyText="No clubs found in this district."
                  onOpen={(id) => { const c = { id, name: clubs.find((x) => x.key === id)?.name ?? "" }; setRankClub(c); setPicked(c); loadLocks(); }} />
              </AgCard>
            )}
          </AgTabSwap>
        </TabPanel>

        <TabPanel id="questions" className="pt-6">
          <AgTabSwap id="questions">
            <DistrictAwardsModule districtId={districtId} rotarySections={RCC_SECTIONS} fetchEntryLabels rccPointsTab />
          </AgTabSwap>
        </TabPanel>

        <TabPanel id="goals" className="pt-6">
          <AgTabSwap id="goals">
            {goalsData == null ? <AgCard><Loading /></AgCard> : lines.length === 0 ? (
              <AgCard>
                <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
                  <p className="m-0 text-headline-medium text-text-primary">No questions for this year yet</p>
                  <p className="m-0 mx-auto mt-1 max-w-md text-body-regular text-text-secondary">Goals are set per club on your District Awards questions. Add the questions first.</p>
                  <div className="mt-4"><Button variant="secondary" onClick={() => changeTab("questions")}>Open Questions</Button></div>
                </div>
              </AgCard>
            ) : (
              <div className="flex flex-col gap-4">
                {locks?.canLock && (
                  <AgCard>
                    <AgSectionHead title="Bulk lock" hint="Every club, every section. A locked section is read only until it is unlocked." action={lockAll} />
                  </AgCard>
                )}
                <GoalGridEditor
                  canEdit={goalsData.canEdit}
                  emptyText="No questions yet for this year."
                  entities={goalsData.clubs.map((c) => ({ id: c.id, name: c.name }))}
                  goals={goals}
                  answers={Object.fromEntries(lines.map((l) => {
                    const opt = new Map(l.options.map((o) => [String(o.id), o.optionText]));
                    const a = goalsData.clubAnswers[key(l)] ?? {};
                    return [key(l), Object.fromEntries(Object.entries(a).map(([c, v]) => [Number(c), v != null && opt.has(v) ? opt.get(v)! : v]))];
                  }))}
                  onGoal={(k, id, v) => { setGoals((g) => ({ ...g, [k]: { ...(g[k] ?? {}), [id]: v } })); setDirty(true); }}
                  isLocked={(k, id) => { const l = lines.find((x) => key(x) === k); return !!l && !!locks?.clubs[id]?.includes(sectionOfCategory(l.categoryName)); }}
                  toolbar={(k, ids) => {
                    const l = lines.find((x) => key(x) === k);
                    if (!l || !locks) return null;
                    const sct = sectionOfCategory(l.categoryName);
                    const n = ids.filter((id) => locks.clubs[id]?.includes(sct)).length;
                    return (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-background-secondary-default px-3 py-2">
                        <span className="text-body-regular text-text-secondary">{SHORT[sct]} goals: <b className="text-text-primary">{n}</b> of {ids.length} clubs locked</span>
                        {locks.canLock && <>
                          <Button size="xs" leadingIcon={RiLockLine} disabled={!!lockBusy || n === ids.length} onClick={() => lockGoals(`s-on-${sct}`, ids, [sct], true)}>Lock all</Button>
                          <Button size="xs" variant="secondary" leadingIcon={RiLockUnlockLine} disabled={!!lockBusy || n === 0} onClick={() => lockGoals(`s-off-${sct}`, ids, [sct], false)}>Unlock all</Button>
                        </>}
                      </div>
                    );
                  }}
                  rowTag={(k, id) => {
                    const l = lines.find((x) => key(x) === k);
                    if (!l || !locks) return null;
                    const sct = sectionOfCategory(l.categoryName);
                    const on = !!locks.clubs[id]?.includes(sct), bk = `${id}-${sct}`;
                    return locks.canLock ? (
                      <Button size="xs" variant={on ? "primary" : "secondary"} className="ms-auto shrink-0" leadingIcon={on ? RiLockLine : RiLockUnlockLine}
                        disabled={!!lockBusy} onClick={() => lockGoals(bk, [id], [sct], !on)} aria-pressed={on}>
                        {lockBusy === bk ? "..." : on ? "Locked" : "Unlocked"}
                      </Button>
                    ) : on ? <span className="ms-auto shrink-0"><AgPill tone="warn">Locked</AgPill></span> : null;
                  }}
                  questions={lines.map((l): GridQuestion => ({
                    key: key(l), title: l.title, category: l.categoryName, source: l.isRcc ? "auto" : l.source, answerType: l.answerType,
                    rccGoal: l.isRcc ? Object.fromEntries(Object.entries(l.clubRccGoals ?? {}).map(([c, v]) => [Number(c), v])) : undefined,
                    extra: l.isRcc ? <span className="text-caption-1-medium text-text-secondary">RCC goal and Achieved from Rotary.org. Set the District Set Goal.</span>
                      : l.source === "auto"
                      ? (isRisaoTitle(l.title) ? <RisaoNote asOn={monthEndLabel(goalsData.risaoAsOn)} /> : <span className="text-caption-1-medium text-text-secondary">Answer counted by the system</span>)
                      : undefined,
                  }))}
                />
                {goalsData.canEdit && (
                  <div className="sticky bottom-3 flex items-center justify-end gap-3">
                    {dirty && <AgPill tone="warn">Unsaved changes</AgPill>}
                    <Button leadingIcon={RiSaveLine} onClick={saveGoals} disabled={busy}>{busy ? "Saving..." : "Save goals"}</Button>
                  </div>
                )}
              </div>
            )}
          </AgTabSwap>
        </TabPanel>
      </Tabs>
    </AgPage>
  );
}
