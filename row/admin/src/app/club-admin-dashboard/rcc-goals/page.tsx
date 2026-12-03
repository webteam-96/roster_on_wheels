"use client";

// "RCC & District Goals" for a club (user 2026-11-16; open to club admins from 2026-11-23, owner) (menu item
// superAdminOnly). Club level has the RCC tab only (District Goals is set by the district).
// = the New Goal Setting Club Goals page with the RCC changes of lib/rccGoals.ts, same design.
// The existing Club Goals screen is not changed.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RiDownloadLine } from "@remixicon/react";
import { saveAs } from "file-saver";
import { useAuth } from "@/contexts/AuthContext";
import { fileTimestamp } from "@/lib/dateUtils";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import GoalSettingPanel from "@/app/district-admin-dashboard/_goal-forms/DistrictGoalSettingPanelRotary";
import GoalTargetSplitPanelRotary from "@/app/district-admin-dashboard/_goal-forms/DistrictGoalTargetSplitPanelRotary";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import { rccTransformForm } from "@/lib/rccGoals";
import { getClubGoalForm, saveClubGoalForm, getClubMonthlyGoals, saveClubTargetSplit, downloadRccClubReport } from "@/services/api";
import type { GoalMonthlyForm, SaveGoalTargetSplitRequest } from "@/services/api";
import type { GoalCategoryFormDto, SaveGoalEntriesRequest } from "@/types/goalSetting";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { appLocale } from "@/lib/appFormat";
import { Button } from "@/components/base/buttons/button";

const SPLIT_CATEGORIES = [1, 210];

export default function ClubRccGoalsPage() {
  return <ClubRcc />;
}

function ClubRcc() {
  const { selectedClubId, user, isSuperAdmin } = useAuth();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const [forms, setForms] = useState<GoalCategoryFormDto[]>([]);

  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(
    () => clubYearRights(user?.scopedRoles, selectedClubId ?? 0),
    [user?.scopedRoles, selectedClubId]);
  const viewingYearId = yearId ?? currentYearId;
  const canEditThisYear = canEditYear(yearRights, viewingYearId, isSuperAdmin);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === viewingYearId)?.yearLabel;

  const fetchForm = useCallback((categoryId: number): Promise<GoalCategoryFormDto> => {
    return getClubGoalForm(categoryId, yearId, selectedClubId);
  }, [selectedClubId, yearId]);
  const saveForm = useCallback((categoryId: number, body: SaveGoalEntriesRequest): Promise<GoalCategoryFormDto> => {
    return saveClubGoalForm(categoryId, body, selectedClubId);
  }, [selectedClubId]);

  const [syncTick, setSyncTick] = useState(0);
  const onSynced = useCallback(() => setSyncTick((t) => t + 1), []);

  const [monthly, setMonthly] = useState<Record<number, GoalMonthlyForm>>({});
  useEffect(() => {
    if (!selectedClubId) { setMonthly({}); return; }
    let cancelled = false;
    Promise.allSettled(SPLIT_CATEGORIES.map((c) => getClubMonthlyGoals(c, yearId, selectedClubId)))
      .then((res) => {
        if (cancelled) return;
        const next: Record<number, GoalMonthlyForm> = {};
        res.forEach((r, i) => { if (r.status === "fulfilled") next[SPLIT_CATEGORIES[i]] = r.value; });
        setMonthly(next);
      });
    return () => { cancelled = true; };
  }, [selectedClubId, yearId, syncTick]);
  const saveSplit = useCallback(async (categoryId: number, body: SaveGoalTargetSplitRequest) => {
    const m = await saveClubTargetSplit(categoryId, body, selectedClubId);
    setMonthly((prev) => ({ ...prev, [categoryId]: m }));
    return m;
  }, [selectedClubId]);

  const dl = useDownloadProgress();
  const downloadReport = () => dl.run("report", async () => {
    const clubId = forms[0]?.clubId ?? selectedClubId;
    if (!clubId) return;
    // Combined report: RCC + District Goals (step 5, user 2026-11-16).
    try { saveAs(await downloadRccClubReport(clubId, forms[0]?.yearId ?? yearId), `RCC_Club_Goals_${fileTimestamp()}.xlsx`); } catch { /* try again */ }
  });

  // Targets typed per section, as last saved (same figures as the district RCC page).
  const filled = forms.map((f) => {
    const t = f.fields.filter((x) => x.fieldRole === "Target");
    const n = t.filter((x) => x.numericValue != null || x.boolValue != null || (x.textValue ?? "") !== "").length;
    return { total: t.length, n };
  }).filter((r) => r.total > 0);
  const totT = filled.reduce((t, r) => t + r.total, 0);
  const totN = filled.reduce((t, r) => t + r.n, 0);
  const pct = totT > 0 ? Math.round((totN / totT) * 100) : 0;
  const synced = forms.find((f) => f.rotaryOrgUpdatedAt)?.rotaryOrgUpdatedAt;
  const yearLabel = viewingYearLabel || forms[0]?.yearLabel;

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#F7A81B">Rotary.org</HeroChip>
          {yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}
          {!canEditThisYear && <HeroChip>View only</HeroChip>}
        </>}
        title="RCC Goals"
        lead={forms[0] ? `${forms[0].entityName}. Goals come from Rotary.org; the boxes Rotary.org does not fill are typed here.` : "Goals come from Rotary.org; the boxes Rotary.org does not fill are typed here."}
        action={
          <Button variant="secondary" onClick={downloadReport} disabled={dl.busy || forms.length === 0}
            title="RCC & District Goals report - RCC and District Goals"
            leadingIcon={dl.is("report") ? undefined : RiDownloadLine}>
            {dl.is("report") ? dl.bar("report") : "Report"}
          </Button>
        }
      >
        <HeroTile label="Sections" value={forms.length || "-"} sub="Rotary.org goal sections" />
        <HeroTile label="Targets set" value={totT ? `${totN} of ${totT}` : "-"} sub="Boxes with a value, as last saved" />
        <HeroTile label="Complete" value={`${pct}%`} sub={pct >= 100 ? "Every target is set" : "Targets still to type"} />
        <HeroTile label="Rotary.org" value={synced ? "Synced" : "Not yet"} sub={synced ? `As on ${new Date(synced).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" })}` : "No sync yet"} />
      </AgHero>

      {selectedClubId && viewingYearId === currentYearId && (
        <AgCard><RotaryOrgSync clubId={selectedClubId} tone="light" alert onSynced={onSynced} /></AgCard>
      )}
      {!canEditThisYear && <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />}
      <GoalSettingPanel
        highlightEmpty
        readOnly={!canEditThisYear}
        fetchForm={fetchForm}
        saveForm={saveForm}
        transformForm={rccTransformForm}
        reloadKey={`${yearId ?? "current"}-${syncTick}`}
        onFormsLoaded={setForms}
        categoryExtras={(f) => monthly[f.categoryId]
          ? <GoalTargetSplitPanelRotary form={monthly[f.categoryId]} onSave={(b) => saveSplit(f.categoryId, b)} onDownload={downloadReport} reloadKey={`${f.categoryId}-${yearId ?? "cur"}`} />
          : null}
      />
    </AgPage>
  );
}
