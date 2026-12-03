"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
// Same props as the shared panel; the district copy is the AG-design version.
import GoalSettingPanel from "@/app/district-admin-dashboard/_goal-forms/DistrictGoalSettingPanel";
import GoalTargetSplitPanel from "@/components/dashboard/GoalTargetSplitPanel";
import { getClubGoalForm, saveClubGoalForm, getClubMonthlyGoals, saveClubTargetSplit } from "@/services/api";
import type { GoalMonthlyForm, SaveGoalTargetSplitRequest } from "@/services/api";
import type { GoalCategoryFormDto, SaveGoalEntriesRequest } from "@/types/goalSetting";
import ClubGoalComingSoon from "@/components/ClubGoalComingSoon";
import { CLUB_GOAL_SETTING_COMING_SOON } from "@/lib/clubGoalSetting";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

export default function ClubAdminGoalSettingPage() {
  const { selectedClubId, user, isSuperAdmin } = useAuth();
  // Follow the dashboard's global rotary-year picker (?yearId=). Past years load
  // read-only; the current/future year is editable (enforced server-side).
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;

  // Track the loaded form so the club↔district message thread targets the right
  // (category, district, club, year) — its ids come straight off the form response.
  const [form, setForm] = useState<GoalCategoryFormDto | null>(null);

  // Goals belong to a Rotary year, so entering them needs rights for the year on
  // screen. The panel already knows how to render read-only; the server enforces
  // it regardless (GoalSettingService.EnsureYearRightsAsync).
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

  // Quarterly / month-wise split of the yearly target (user 2026-09-25). Follows whichever category
  // the panel above is showing; the yearly figure itself is only ever edited up there.
  const [monthly, setMonthly] = useState<GoalMonthlyForm | null>(null);
  const catId = form?.categoryId ?? null;
  useEffect(() => {
    if (catId == null || !selectedClubId) { setMonthly(null); return; }
    let cancelled = false;
    getClubMonthlyGoals(catId, yearId, selectedClubId)
      .then((m) => { if (!cancelled) setMonthly(m); })
      .catch(() => { if (!cancelled) setMonthly(null); });   // annual-only category → no split
    return () => { cancelled = true; };
  }, [catId, selectedClubId, yearId]);
  const saveSplit = useCallback(async (body: SaveGoalTargetSplitRequest) => {
    const m = await saveClubTargetSplit(catId!, body, selectedClubId);
    setMonthly(m);
    return m;
  }, [catId, selectedClubId]);

  // Club Goal Setting is parked (user 2026-10-01) - the form and its fetches stay in place below,
  // the screen just shows the placeholder until CLUB_GOAL_SETTING_COMING_SOON is turned off.
  if (CLUB_GOAL_SETTING_COMING_SOON) {
    return (
      <AgCard padded={false}>
        <ClubGoalComingSoon />
      </AgCard>
    );
  }

  // Hero figures come from the category form the panel has loaded (targets as last saved).
  const targets = form?.fields.filter((f) => f.fieldRole === "Target") ?? [];
  const targetsSet = targets.filter((f) => f.numericValue != null || f.boolValue != null || (f.textValue ?? "") !== "").length;
  const yearLabel = viewingYearLabel || form?.yearLabel;

  return (
    <AgPage>
      <AgHero
        chips={<>
          {yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}
          {form?.isLocked && <HeroChip dot="#F7A81B">Locked</HeroChip>}
          {!canEditThisYear && <HeroChip>View only</HeroChip>}
        </>}
        title="Goal Setting"
        lead={form ? `${form.entityName}. Set the club's targets for the Rotary year by category, then split them by quarter or month.` : "Set the club's targets for the Rotary year by category, then split them by quarter or month."}
      >
        <HeroTile label="Category" value={form?.categoryName ?? "-"} sub="Open in the form below" />
        <HeroTile label="Targets set" value={targets.length ? `${targetsSet} of ${targets.length}` : "-"} sub="In this category, as last saved" />
        <HeroTile label="Split" value={monthly ? "Available" : "Annual only"} sub={monthly ? "Quarterly or month-wise" : "No split for this category"} />
        <HeroTile label="Status" value={form ? (form.isLocked ? "Locked" : canEditThisYear ? "Open" : "View only") : "-"} sub={form?.isLocked && form.lockedByName ? `By ${form.lockedByName}` : "Editing for this year"} />
      </AgHero>
      {!canEditThisYear && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
      )}
      <GoalSettingPanel
        title="Targets by category"
        fetchForm={fetchForm}
        saveForm={saveForm}
        reloadKey={yearId ?? "current"}
        onFormLoaded={setForm}
        belowCategories={<GoalTargetSplitPanel form={monthly} onSave={saveSplit} reloadKey={`${catId}-${yearId ?? "cur"}`} />}
        readOnly={!canEditThisYear}
      />
    </AgPage>
  );
}
