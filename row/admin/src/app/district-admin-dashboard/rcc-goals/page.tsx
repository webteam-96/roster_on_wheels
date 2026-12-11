"use client";

// "RCC & District Goals" (user 2026-11-16) - Super Admin only until go-live (menu item superAdminOnly).
// Tab RCC = the New Goal Setting (District Goals page) with the RCC changes of lib/rccGoals.ts, same design.
// Tab District Goals = District Awards as it is, plus the 4 Rotary.org sections in its Category dropdown.
// The existing District Goals / District Awards screens are not changed.

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, MessagesSquare } from "@/components/icons";
import { RiDownloadLine, RiQuestionAnswerLine } from "@remixicon/react";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { saveAs } from "file-saver";
import { fileTimestamp } from "@/lib/dateUtils";
import { appLocale } from "@/lib/appFormat";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { Tab as TabItem, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import GoalSettingPanel from "../_goal-forms/DistrictGoalSettingPanelRotary";
import GoalTargetSplitPanelRotary from "../_goal-forms/DistrictGoalTargetSplitPanelRotary";
import DistrictAwardsModule, { type AwardsStats } from "../_goal-forms/DistrictAwardsModule";
import GroupMessages from "@/components/goal-messages/GroupMessages";
import { rccTransformForm, RCC_SECTIONS } from "@/lib/rccGoals";
import { getDistrictGoalForm, saveDistrictGoalForm,
         getDistrictMonthlyGoals, setGoalLock, saveDistrictTargetSplit, getGoalDirectHasUnread, downloadRccDistrictReport } from "@/services/api";
import type { GoalMonthlyForm, SaveGoalTargetSplitRequest } from "@/services/api";
import type { GoalCategoryFormDto, SaveGoalEntriesRequest } from "@/types/goalSetting";

const SPLIT_CATEGORIES = [1, 210];
type Tab = "rcc" | "district";

export default function DistrictRccGoalsPage() {
  const [tab, setTab] = useState<Tab>("rcc");
  const [awards, setAwards] = useState<AwardsStats | null>(null);
  const { selectedDistrictId, user, isSuperAdmin } = useAuth();
  const searchParams = useSearchParams();
  const urlYearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  // A fresh load has no ?yearId yet: the year picker adds the current year a moment later. The page waits for
  // that year and asks once, where it used to load every form without a year and again with it (same answer).
  const { years, currentYearId, loaded: yearsLoaded } = useRotaryYears();
  const yearId = urlYearId ?? currentYearId ?? null;
  const yearKnown = urlYearId != null || yearsLoaded;
  // RIZones links goal-setting-rotary/clubs (club cards), not in ROW: the existing club goals view instead.
  const clubGoalsHref = `/district-admin-dashboard/goal-setting/clubs${yearId ? `?yearId=${yearId}` : ""}`;

  const yearRights = useMemo(
    () => districtYearRights(user?.scopedRoles, selectedDistrictId ?? 0),
    [user?.scopedRoles, selectedDistrictId]);
  const viewingYearId = yearId ?? currentYearId;
  const isYearLimited = !yearRights.allYears && !yearRights.unknown && yearRights.yearIds.length > 0;
  const canEditThisYear = !isYearLimited || canEditYear(yearRights, viewingYearId, isSuperAdmin);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === viewingYearId)?.yearLabel;

  const fetchForm = useCallback((categoryId: number): Promise<GoalCategoryFormDto> => {
    return getDistrictGoalForm(categoryId, yearId, selectedDistrictId);
  }, [selectedDistrictId, yearId]);
  const saveForm = useCallback((categoryId: number, body: SaveGoalEntriesRequest): Promise<GoalCategoryFormDto> => {
    return saveDistrictGoalForm(categoryId, body, selectedDistrictId);
  }, [selectedDistrictId]);

  const [forms, setForms] = useState<GoalCategoryFormDto[]>([]);
  const [syncTick, setSyncTick] = useState(0);
  const [tabCats, setTabCats] = useState<number[]>([]);
  const districtId = forms[0]?.districtId ?? selectedDistrictId ?? null;
  const formYearId = forms[0]?.yearId ?? yearId;

  const [monthly, setMonthly] = useState<Record<number, GoalMonthlyForm>>({});
  useEffect(() => {
    if (!selectedDistrictId) { setMonthly({}); return; }
    if (!yearKnown) return;
    let cancelled = false;
    Promise.allSettled(SPLIT_CATEGORIES.map((c) => getDistrictMonthlyGoals(c, yearId, selectedDistrictId)))
      .then((res) => {
        if (cancelled) return;
        const next: Record<number, GoalMonthlyForm> = {};
        res.forEach((r, i) => { if (r.status === "fulfilled") next[SPLIT_CATEGORIES[i]] = r.value; });
        setMonthly(next);
      });
    return () => { cancelled = true; };
  }, [selectedDistrictId, yearId, yearKnown]);
  const saveSplit = useCallback(async (categoryId: number, body: SaveGoalTargetSplitRequest) => {
    const m = await saveDistrictTargetSplit(categoryId, body, selectedDistrictId);
    setMonthly((prev) => ({ ...prev, [categoryId]: m }));
    return m;
  }, [selectedDistrictId]);

  const [msgOpen, setMsgOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  useEffect(() => {
    if (!districtId || !formYearId) { setHasUnread(false); return; }
    let cancelled = false;
    const check = () => getGoalDirectHasUnread(formYearId, { districtId })
      .then((u) => { if (!cancelled) setHasUnread(u); }).catch(() => {});
    check();
    const timer = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener("focus", check); };
  }, [districtId, formYearId, msgOpen]);

  const dl = useDownloadProgress();
  const downloadReport = () => dl.run("report", async () => {
    if (!districtId) return;
    try {
      // Combined report: RCC + RCC by club + District Goals (step 5, user 2026-11-16).
      saveAs(await downloadRccDistrictReport(districtId, formYearId), `RCC_District_Goals_${fileTimestamp()}.xlsx`);
    } catch { /* the button comes back so it can be tried again */ }
  });

  // Targets typed per section, as last saved (Target fields that hold a value).
  const filled = forms.map((f) => {
    const t = f.fields.filter((x) => x.fieldRole === "Target");
    const n = t.filter((x) => x.numericValue != null || x.boolValue != null || (x.textValue ?? "") !== "").length;
    return { id: f.categoryId, name: f.categoryName, total: t.length, n };
  }).filter((r) => r.total > 0);
  const totT = filled.reduce((t, r) => t + r.total, 0);
  const totN = filled.reduce((t, r) => t + r.n, 0);
  const pct = totT > 0 ? Math.round((totN / totT) * 100) : 0;
  const synced = forms.find((f) => f.rotaryOrgUpdatedAt)?.rotaryOrgUpdatedAt;
  const fmt = (n: number | undefined) => (n == null ? "-" : n.toLocaleString(appLocale()));

  // Same order as District Set Goals: hero, Rotary.org sync, the tab bar, then the tab's content. Both panels stay
  // mounted (shouldForceMount, inactive one hidden) so going back to a tab shows it as it was, with no reload.
  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#F7A81B">Rotary.org</HeroChip>
          {(viewingYearLabel || forms[0]?.yearLabel) && <HeroChip>RY {viewingYearLabel || forms[0]?.yearLabel}</HeroChip>}
          {!canEditThisYear && <HeroChip>View only</HeroChip>}
          {tab === "district" && awards && <HeroChip dot={awards.enabled ? "#4ADE80" : undefined}>{awards.enabled ? "District Awards active" : "District Awards disabled"}</HeroChip>}
        </>}
        title="RCC & District Goals"
        lead={tab === "rcc"
          ? "Goals come from Rotary.org; the boxes Rotary.org does not fill are typed here."
          : "District Awards: categories, description, auto and manual questions, and the club leaderboard."}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative inline-flex">
              <Button variant="secondary" leadingIcon={RiQuestionAnswerLine} onClick={() => setMsgOpen(true)} disabled={!districtId || !formYearId}>Messages</Button>
              {hasUnread && <span className="absolute -top-1 -right-1 size-3 rounded-full bg-status-rose-background ring-2 ring-accent-950" title="New message" />}
            </span>
            <ButtonLink href={clubGoalsHref} variant="secondary"><Building2 size={15} className="me-1.5" aria-hidden /> View Club Goals</ButtonLink>
            <Button onClick={downloadReport} disabled={dl.busy || !districtId} leadingIcon={dl.is("report") ? undefined : RiDownloadLine}
              title="RCC & District Goals report: RCC, RCC by club, District Goals">
              {dl.is("report") ? dl.bar("report") : "Report"}
            </Button>
          </div>
        }
      >
        {tab === "rcc" ? <>
          <HeroTile label="Sections" value={forms.length || "-"} sub="Rotary.org goal sections" />
          <HeroTile label="Targets set" value={totT ? `${totN} of ${totT}` : "-"} sub="Boxes with a value, as last saved" />
          <HeroTile label="Complete" value={`${pct}%`} sub={pct >= 100 ? "Every target is set" : "Targets still to type"} />
          <HeroTile label="Rotary.org" value={synced ? "Synced" : "Not yet"} sub={<RotaryOrgAsOnText iso={synced} />} />
        </> : <>
          <HeroTile label="Categories" value={fmt(awards?.categories)} sub="Main award groups" />
          <HeroTile label="Auto questions" value={fmt(awards?.auto)} sub="Scored by the system" />
          <HeroTile label="Manual criteria" value={fmt(awards?.manual)} sub="Entered by the club" />
          <HeroTile label="Clubs reported" value={fmt(awards?.clubs)} sub="With points this year" />
        </>}
      </AgHero>

      <AgCard><RotaryOrgSync districtId={districtId} tone="light" alert onSynced={() => setSyncTick((t) => t + 1)} /></AgCard>

      <Tabs selectedKey={tab} onSelectionChange={(k) => startTransition(() => setTab(String(k) as Tab))}>
        <div className="max-w-full overflow-x-auto">
          <TabList aria-label="RCC and District Goals" className="w-max">
            <TabItem id="rcc">RCC</TabItem>
            <TabItem id="district">District Goals</TabItem>
          </TabList>
        </div>
        <TabPanel id="rcc" shouldForceMount className="pt-6 inert:hidden">
          <AgTabSwap>
            <div className="flex flex-col gap-4">
              {!canEditThisYear && <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />}
              {!yearKnown ? (
                <AgCard>
                  <div className="flex flex-col gap-3" aria-busy="true">
                    <Skeleton className="h-14 rounded-lg" />
                    {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
                  </div>
                </AgCard>
              ) : <GoalSettingPanel
                highlightEmpty
                readOnly={!canEditThisYear}
                fetchForm={fetchForm}
                saveForm={saveForm}
                transformForm={rccTransformForm}
                lockToggle={(cat, year, locked) => setGoalLock("districts", cat, year, districtId ?? 0, locked)}
                onFormsLoaded={setForms}
                onTabChange={(_, ids) => setTabCats(ids)}
                categoryExtras={(f) => monthly[f.categoryId]
                  ? <GoalTargetSplitPanelRotary form={monthly[f.categoryId]} onSave={(b) => saveSplit(f.categoryId, b)} onDownload={downloadReport} reloadKey={`${f.categoryId}-${yearId ?? "cur"}`} />
                  : null}
                reloadKey={`${yearId ?? "current"}-${syncTick}`}
              />}
            </div>
          </AgTabSwap>
        </TabPanel>
        <TabPanel id="district" shouldForceMount className="pt-6 inert:hidden">
          <AgTabSwap>
            {selectedDistrictId
              ? <DistrictAwardsModule districtId={selectedDistrictId} rotarySections={RCC_SECTIONS} hideLead onStats={setAwards} />
              : <AgCard><p className="m-0 text-body-regular text-text-secondary">Select a district in the top bar.</p></AgCard>}
          </AgTabSwap>
        </TabPanel>
      </Tabs>

      <Dialog open={msgOpen} onOpenChange={setMsgOpen}>
        <DialogContent className="max-w-6xl w-[96vw] h-[88vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2"><MessagesSquare size={18} className="text-text-secondary" /> Messages</DialogTitle>
          </DialogHeader>
          <div className="mt-2 flex-1 min-h-0 flex flex-col">
            {districtId && formYearId ? (
              <GroupMessages mode="district" districtId={districtId} yearId={formYearId} initialCategoryId={tabCats[0] ?? null} />
            ) : (
              <p className="m-0 py-6 text-center text-body-regular text-text-secondary">Loading…</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AgPage>
  );
}

/** Plain text "as on" line for the hero tile, from the form's rotaryOrgUpdatedAt. */
function RotaryOrgAsOnText({ iso }: { iso?: string | null }) {
  if (!iso) return <>No sync yet</>;
  const d = new Date(iso);
  return <>{isNaN(d.getTime()) ? "Last sync" : `As on ${d.toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" })}`}</>;
}
