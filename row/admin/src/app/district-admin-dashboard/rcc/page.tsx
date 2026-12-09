"use client";

// RCC Goals - District Admin (user 2026-11-18): the SAME screen as District Goals (goal-setting-rotary - 4 Rotary.org
// tabs, Sync from Rotary.org, Report) showing ONLY the 26 Rotary.org goals, read only for everyone (they come from
// Rotary.org). Super Admin only until tested (menu item superAdminOnly).

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RiDownloadLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { saveAs } from "file-saver";
import { useAuth } from "@/contexts/AuthContext";
import { fileTimestamp } from "@/lib/dateUtils";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import DistrictRccGoalsTable, { rccRows } from "./DistrictRccGoalsTable";
import GoalTargetSplitPanelRotary from "../_goal-forms/DistrictGoalTargetSplitPanelRotary";
import type { GoalMonthlyForm } from "@/services/api";
import { rccCardTitle, rccOnlyTransform, rccOnlyMonthlyGoals, isRccRotaryCard } from "@/lib/rccGoals";
import { dayLabel, withRag, withRotaryFields, buildSections, sectionByCategory, type SectionView, SECTION_CATEGORY_ID } from "@/lib/goalRotaryLayout";
import { getGoalCategories, getDistrictGoalForm, getDistrictMonthlyGoals } from "@/services/api";
import { downloadRotaryDistrictReport } from "@/services/goalFlowApi";
import type { GoalCategoryFormDto } from "@/types/goalSetting";

export default function DistrictRccGoalsPage() {
  return <DistrictRcc />;
}

function DistrictRcc() {
  const { selectedDistrictId } = useAuth();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const { currentYearId } = useRotaryYears();
  const viewingYearId = yearId ?? currentYearId;
  const [forms, setForms] = useState<GoalCategoryFormDto[]>([]);   // loaded below, for the subtitle / report
  const [syncTick, setSyncTick] = useState(0);
  // Latest "Updated from Rotary.org" date over the 4 tabs.
  const updatedOn = dayLabel(forms.map((f) => f.rotaryOrgUpdatedAt).filter((d): d is string => !!d).sort().pop() ?? null);
  const districtId = forms[0]?.districtId ?? selectedDistrictId ?? null;
  const onSynced = useCallback(() => setSyncTick((t) => t + 1), []);

  const fetchForm = useCallback((categoryId: number): Promise<GoalCategoryFormDto> =>
    getDistrictGoalForm(categoryId, yearId, selectedDistrictId), [selectedDistrictId, yearId]);

  // Quarterly / Month-wise - same box as District / Club Goals, only the Rotary.org-goal rows, read only.
  const [monthly, setMonthly] = useState<Record<number, GoalMonthlyForm>>({});
  useEffect(() => {
    if (!selectedDistrictId) { setMonthly({}); return; }
    let cancelled = false;
    Promise.allSettled([1, 210].map((c) => getDistrictMonthlyGoals(c, yearId, selectedDistrictId).then(rccOnlyMonthlyGoals)))
      .then((res) => {
        if (cancelled) return;
        const next: Record<number, GoalMonthlyForm> = {};
        res.forEach((r, i) => { if (r.status === "fulfilled") next[[1, 210][i]] = r.value; });
        setMonthly(next);
      });
    return () => { cancelled = true; };
  }, [selectedDistrictId, yearId, syncTick]);

  const dl = useDownloadProgress();
  const downloadReport = () => dl.run("report", async () => {
    if (!districtId) return;
    try { saveAs(await downloadRotaryDistrictReport([districtId], forms[0]?.yearId ?? yearId, false, true), `RCC_District_Goals_${fileTimestamp()}.xlsx`); } catch { /* try again */ }
  });

  // Table design (user 2026-11-20), same as Club Admin RCC Goals: Category | Question | Goal | Achieved | %.
  const [sections, setSections] = useState<SectionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedDistrictId) { setSections(null); return; }
    let cancelled = false;
    setSections(null); setError(null);
    (async () => {
      try {
        const cats = await getGoalCategories();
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
  }, [fetchForm, selectedDistrictId, syncTick]);

  const rows = sections ? rccRows(sections) : [];
  const withPct = rows.filter((r) => r.pct != null);
  const avg = withPct.length ? Math.round(withPct.reduce((t, r) => t + Math.min(100, r.pct!), 0) / withPct.length) : null;
  const yearLabel = forms[0]?.yearLabel;

  // Membership / Foundation Quarterly + Month-wise on their section's heading bar (user 2026-11-20).
  const splitOf = (s: SectionView) => {
    const m = monthly[SECTION_CATEGORY_ID[s.key]];
    return m && m.fields.length > 0
      ? <GoalTargetSplitPanelRotary form={m} readOnly noLabel onDownload={downloadReport} reloadKey={`${m.categoryId}-${yearId ?? "cur"}`} />
      : null;
  };

  return (
    <AgPage>
      <AgHero
        chips={<>
          {yearLabel && <HeroChip dot="#4ADE80">RY {yearLabel}</HeroChip>}
          <HeroChip>Rotary.org</HeroChip>
          <HeroChip>Read only</HeroChip>
        </>}
        title="RCC Goals"
        lead={forms[0] ? `${forms[0].entityName}: the Rotary.org goals and what the district achieved, synced from Rotary.org.` : "Synced from Rotary.org, read only."}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink variant="secondary" href={`/district-admin-dashboard/rcc/clubs${yearId ? `?yearId=${yearId}` : ""}`}>View all clubs</ButtonLink>
            <Button variant="secondary" leadingIcon={RiDownloadLine} onClick={downloadReport} disabled={dl.busy || !districtId}>
              {dl.is("report") ? dl.bar("report") : "Report"}
            </Button>
          </div>
        }
      >
        <HeroTile label="Goals" value={sections ? rows.length : "-"} sub={sections ? `${sections.length} sections` : "Loading"} />
        <HeroTile label="With a goal" value={sections ? rows.filter((r) => r.hasGoal).length : "-"} sub="Goal set on Rotary.org" />
        <HeroTile label="Average progress" value={avg != null ? `${avg}%` : "-"} sub={`${withPct.length} goals with a figure`} />
        <HeroTile label="Updated" value={updatedOn ?? "Not yet"} sub="Last sync from Rotary.org" />
      </AgHero>

      {districtId ? (   // every year: the server shows Sync only to whoever may sync THAT year (user 2026-11-23)
        <AgCard><RotaryOrgSync yearId={yearId} districtId={districtId} tone="light" onSynced={onSynced} alert /></AgCard>
      ) : null}
      {!selectedDistrictId && <AgCard><p className="m-0 text-body-regular text-text-secondary">Select a district.</p></AgCard>}
      {error && <AgError message={error} />}
      {selectedDistrictId && !sections && !error && <AgPageSkeleton />}
      {sections && sections.length === 0 && (
        <AgCard>
          <AgSectionHead title="No RCC goals for this year" hint="RCC goals come from Rotary.org. Sync from Rotary.org above to bring them in." />
        </AgCard>
      )}
      {sections && sections.length > 0 && (
        <AgCard>
          <AgSectionHead title="Goal against achieved" hint="Every Rotary.org goal of the district, by section. Quarterly and month-wise splits sit on their section." />
          <DistrictRccGoalsTable sections={sections} headingExtras={splitOf} />
        </AgCard>
      )}
    </AgPage>
  );
}
