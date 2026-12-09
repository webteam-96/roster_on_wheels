"use client";

// RCC Goals - Club Admin (user 2026-11-18): the SAME screen as Club Goals (goal-setting-rotary - 4 Rotary.org tabs,
// Sync from Rotary.org, Report) showing ONLY the 26 Rotary.org goals, read only for everyone (they come from
// Rotary.org). Super Admin only until tested (menu item superAdminOnly).

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RiDownloadLine } from "@remixicon/react";
import { saveAs } from "file-saver";
import { useAuth } from "@/contexts/AuthContext";
import { fileTimestamp } from "@/lib/dateUtils";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import RccGoalsTable from "@/components/RccGoalsTable";
import GoalTargetSplitPanelRotary from "@/components/dashboard/GoalTargetSplitPanelRotary";
import type { GoalMonthlyForm } from "@/services/api";
import { rccCardTitle, rccOnlyTransform, rccOnlyMonthlyGoals, isRccRotaryCard } from "@/lib/rccGoals";
import { dayLabel, withRag, withRotaryFields, buildSections, sectionByCategory, type SectionView, SECTION_CATEGORY_ID } from "@/lib/goalRotaryLayout";
import { getGoalCategories, getClubGoalForm, getClubMonthlyGoals } from "@/services/api";
import { downloadRotaryClubReport } from "@/services/goalFlowApi";
import type { GoalCategoryFormDto } from "@/types/goalSetting";
import { AgError } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";

export default function ClubRccGoalsPage() {
  return <ClubRcc />;
}

function ClubRcc() {
  const { selectedClubId } = useAuth();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const { currentYearId } = useRotaryYears();
  const viewingYearId = yearId ?? currentYearId;
  const [forms, setForms] = useState<GoalCategoryFormDto[]>([]);   // loaded below, for the subtitle / report
  const [syncTick, setSyncTick] = useState(0);
  // Latest "Updated from Rotary.org" date over the 4 tabs.
  const updatedOn = dayLabel(forms.map((f) => f.rotaryOrgUpdatedAt).filter((d): d is string => !!d).sort().pop() ?? null);
  const onSynced = useCallback(() => setSyncTick((t) => t + 1), []);

  const fetchForm = useCallback((categoryId: number): Promise<GoalCategoryFormDto> =>
    getClubGoalForm(categoryId, yearId, selectedClubId), [selectedClubId, yearId]);

  // Quarterly / Month-wise - same box as District / Club Goals, only the Rotary.org-goal rows, read only.
  const [monthly, setMonthly] = useState<Record<number, GoalMonthlyForm>>({});
  useEffect(() => {
    if (!selectedClubId) { setMonthly({}); return; }
    let cancelled = false;
    Promise.allSettled([1, 210].map((c) => getClubMonthlyGoals(c, yearId, selectedClubId).then(rccOnlyMonthlyGoals)))
      .then((res) => {
        if (cancelled) return;
        const next: Record<number, GoalMonthlyForm> = {};
        res.forEach((r, i) => { if (r.status === "fulfilled") next[[1, 210][i]] = r.value; });
        setMonthly(next);
      });
    return () => { cancelled = true; };
  }, [selectedClubId, yearId, syncTick]);

  const dl = useDownloadProgress();
  const downloadReport = () => dl.run("report", async () => {
    const clubId = forms[0]?.clubId ?? selectedClubId;
    if (!clubId) return;
    try { saveAs(await downloadRotaryClubReport(clubId, forms[0]?.yearId ?? yearId, true), `RCC_Club_Goals_${fileTimestamp()}.xlsx`); } catch { /* try again */ }
  });

  // Table design (user 2026-11-20), same as the RCC Goals oversight pages: Category | Question | Goal | Achieved | %.
  const [sections, setSections] = useState<SectionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedClubId) { setSections(null); return; }
    let cancelled = false;
    setSections(null); setError(null);
    (async () => {
      try {
        const cats = await getGoalCategories();
        // Same forms as before: Goal Setting boxes + RAG bands, then the RCC transform (Rotary.org goals, RCC cards only).
        const res = await Promise.allSettled(cats.map(async (c) => rccOnlyTransform(await withRag(withRotaryFields(await fetchForm(c.id))))));
        const loaded = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        if (loaded.length === 0) throw new Error();
        if (cancelled) return;
        setForms(loaded);
        setSections(buildSections(loaded, (_f, x) => x.dataType === "Text", sectionByCategory)
          .map((s) => ({ ...s, cards: s.cards.filter(isRccRotaryCard).map((c) => ({ ...c, name: rccCardTitle(c.name) })) }))
          .filter((s) => s.cards.length > 0));
      } catch { if (!cancelled) setError("Failed to load the RCC goals."); }
    })();
    return () => { cancelled = true; };
  }, [fetchForm, selectedClubId, syncTick]);
  // Same height and corners as the Sync button next to it.
  const reportBtn = (
    <Button onClick={downloadReport} disabled={dl.busy || forms.length === 0}
      leadingIcon={dl.is("report") ? undefined : RiDownloadLine}>
      {dl.is("report") ? dl.bar("report") : "Report"}
    </Button>
  );
  const title = (
    <div className="min-w-0">
      <h2 className="m-0 text-headline-semibold text-text-primary">Rotary Club Central</h2>
      <div className="mt-1 text-body-regular text-text-secondary">Synced from Rotary.org, read only.</div>
    </div>
  );
  // Membership / Foundation Quarterly + Month-wise on their section's heading bar (user 2026-11-20).
  const splitOf = (s: SectionView) => {
    const m = monthly[SECTION_CATEGORY_ID[s.key]];
    return m && m.fields.length > 0
      ? <GoalTargetSplitPanelRotary form={m} readOnly noLabel onDownload={downloadReport} reloadKey={`${m.categoryId}-${yearId ?? "cur"}`} />
      : null;
  };

  return (
    <div className="space-y-4">
      {/* AG lead card (owner 3 Dec): counts from the loaded sections; the sync bar and table follow. */}
      <AgHero
        chips={<>
          {forms[0] && <HeroChip dot="#5EEAD4">RY {forms[0].yearLabel}</HeroChip>}
          <HeroChip>Read only</HeroChip>
        </>}
        title="RCC Goals"
        lead={<>The goals {forms[0]?.entityName ?? "the club"} set in Rotary Club Central, with what it has achieved, straight from Rotary.org.</>}
      >
        <HeroTile label="Goals Tracked" value={sections ? sections.reduce((t, x) => t + x.cards.length, 0) : "–"} sub="From Rotary.org" />
        <HeroTile label="Sections" value={sections ? sections.length : "–"} sub="Rotary priorities" />
        <HeroTile label="Last Synced" value={updatedOn ?? "Never"} sub="Sync below to refresh" />
      </AgHero>
      {/* Header (user 2026-11-20): title + club / year left, Sync from Rotary.org + Report right, one line;
          the info text under them in one yellow alert. */}
      {selectedClubId ? (   // every year: the server decides who may sync that year (user 2026-11-23)
        <RotaryOrgSync yearId={yearId} clubId={selectedClubId} tone="light" onSynced={onSynced} alert lead={title} actions={reportBtn} />
      ) : (
        <div className="flex flex-col items-stretch gap-2">
          <div className="flex flex-wrap items-center gap-2.5">{title}<span className="flex-1" />{reportBtn}</div>
          {updatedOn && <p className="m-0 rounded-2lg bg-status-orange-background px-4 py-3 text-body-semibold text-status-orange-text">Updated from Rotary.org as on {updatedOn}</p>}
        </div>
      )}
      {!selectedClubId && <p className="m-0 p-6 text-body-regular text-text-secondary">Select a club.</p>}
      {error && <AgError message={error} />}
      {selectedClubId && !sections && !error && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading goals">
          <Skeleton className="h-12 rounded-2lg" />
          <Skeleton className="h-[320px] rounded-2lg" />
        </div>
      )}
      {sections && <RccGoalsTable sections={sections} headingExtras={splitOf} />}
    </div>
  );
}
