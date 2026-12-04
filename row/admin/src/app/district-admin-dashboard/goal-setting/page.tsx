"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { ButtonLink } from "@/components/base/buttons/button";
import { AgCard, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useSearchParams } from "next/navigation";
import { Building2, MessagesSquare } from "@/components/icons";
import { RiChat3Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { appLocale } from "@/lib/appFormat";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import GoalSettingPanel from "../_goal-forms/DistrictGoalSettingPanel";
import GoalTargetSplitPanel from "../_goal-forms/DistrictGoalTargetSplitPanel";
import DistrictGoalMessages from "@/components/goal-messages/DistrictGoalMessages";
import { getDistrictGoalForm, saveDistrictGoalForm, setGoalLock,
         getDistrictMonthlyGoals, saveDistrictTargetSplit } from "@/services/api";
import type { GoalMonthlyForm, SaveGoalTargetSplitRequest } from "@/services/api";
import type { GoalCategoryFormDto, SaveGoalEntriesRequest } from "@/types/goalSetting";

export default function DistrictAdminGoalSettingPage() {
  const { selectedDistrictId, user, isSuperAdmin } = useAuth();
  const [threadKey, setThreadKey] = useState<{ categoryId: number; districtId: number; yearId: number } | null>(null);
  // Follow the dashboard's global rotary-year picker (?yearId=). Past years load
  // read-only; the current/future year is editable (enforced server-side).
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const clubGoalsHref = `/district-admin-dashboard/goal-setting/clubs${yearId ? `?yearId=${yearId}` : ""}`;

  // District goals belong to a Rotary year. ⚠️ A Zonal Coordinator reaches this
  // screen too and holds NO district admin row — rights.any is false for them,
  // and the server deliberately lets that through (their authority is the zone
  // role). So only narrow the UI when the member actually has district rights.
  const { years, currentYearId } = useRotaryYears();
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
  const onFormLoaded = useCallback((f: GoalCategoryFormDto) => {
    if (f.districtId != null) setThreadKey({ categoryId: f.categoryId, districtId: f.districtId, yearId: f.yearId });
    setCatId(f.categoryId);
    setForm(f);
  }, []);
  const [form, setForm] = useState<GoalCategoryFormDto | null>(null);

  // Quarterly / month-wise split of the yearly target (user 2026-09-25). Follows whichever category
  // the panel above is showing; the yearly figure itself is only ever edited up there.
  const [catId, setCatId] = useState<number | null>(null);
  const [msgOpen, setMsgOpen] = useState(false);
  const [monthly, setMonthly] = useState<GoalMonthlyForm | null>(null);
  useEffect(() => {
    if (catId == null || !selectedDistrictId) { setMonthly(null); return; }
    let cancelled = false;
    getDistrictMonthlyGoals(catId, yearId, selectedDistrictId)
      .then((m) => { if (!cancelled) setMonthly(m); })
      .catch(() => { if (!cancelled) setMonthly(null); });   // annual-only category → no split
    return () => { cancelled = true; };
  }, [catId, selectedDistrictId, yearId]);
  const saveSplit = useCallback(async (body: SaveGoalTargetSplitRequest) => {
    const m = await saveDistrictTargetSplit(catId!, body, selectedDistrictId);
    setMonthly(m);
    return m;
  }, [catId, selectedDistrictId]);

  // Goal against achieved per group of the category on screen: the group's Target field and its "Achieved" field.
  const goals = useMemo(() => {
    if (!form) return [];
    const byGroup = new Map<string, GoalCategoryFormDto["fields"]>();
    for (const f of form.fields) byGroup.set(f.groupName, [...(byGroup.get(f.groupName) ?? []), f]);
    const out: { name: string; target: number; achieved: number }[] = [];
    byGroup.forEach((fs, name) => {
      const t = fs.find((f) => f.fieldRole === "Target" && f.dataType !== "Boolean" && f.dataType !== "Text" && f.dataType !== "Percentage");
      const a = fs.find((f) => /^achieved/i.test(f.fieldLabel) && f.dataType !== "Percentage");
      if (t && a) out.push({ name, target: t.numericValue ?? 0, achieved: a.numericValue ?? 0 });
    });
    return out;
  }, [form]);
  const withTarget = goals.filter((g) => g.target > 0);
  const avg = withTarget.length ? Math.round(withTarget.reduce((t, g) => t + Math.min(100, (g.achieved / g.target) * 100), 0) / withTarget.length) : 0;

  return (
    <div className="flex w-full flex-col gap-6">
      <AgHero
        chips={<>
          {(viewingYearLabel || form?.yearLabel) && <HeroChip dot="#5EEAD4">RY {viewingYearLabel || form?.yearLabel}</HeroChip>}
          {form?.categoryName && <HeroChip>{form.categoryName}</HeroChip>}
          {!canEditThisYear && <HeroChip>View only</HeroChip>}
        </>}
        title="District Goal Setting"
        lead="Set the district's own targets, or review each club's goals."
        action={<ButtonLink href={clubGoalsHref} variant="secondary"><Building2 size={15} className="me-1.5" aria-hidden /> View Club Goals</ButtonLink>}
      >
        <HeroTile label="Goals with a target" value={`${goals.filter((g) => g.target > 0).length} of ${goals.length}`} sub={form ? form.categoryName : "Loading the category"} />
        <HeroTile label="Goals met" value={goals.filter((g) => g.target > 0 && g.achieved >= g.target).length} sub="Achieved reached the target" />
        <HeroTile label="Average progress" value={`${avg}%`} sub={form?.achievedAsOn ? `Achieved as on ${form.achievedAsOn}` : "Achieved as on July 1st"} />
      </AgHero>

      {goals.length > 0 && (
        <AgCard>
          <AgSectionHead title="Goal against achieved" hint={`${form?.categoryName ?? "This category"}, as last saved`} />
          <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-5 p-0 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((g) => {
              const pct = g.target > 0 ? (g.achieved / g.target) * 100 : 0;
              return (
                <li key={g.name} className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-body-medium text-text-primary" title={g.name}>{g.name}</span>
                    <span className="shrink-0 text-body-semibold tabular-nums text-text-primary">
                      {fmtNum(g.achieved)}<span className="text-text-secondary"> of {g.target > 0 ? fmtNum(g.target) : "no target"}</span>
                    </span>
                  </div>
                  <AgProgress value={pct} tone={pct >= 100 ? "navy" : "blue"} label={`${g.name}: ${fmtNum(g.achieved)} of ${fmtNum(g.target)}`} />
                </li>
              );
            })}
          </ul>
        </AgCard>
      )}

      {!canEditThisYear && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} />
      )}
      <GoalSettingPanel
        title="District Goals"
        subtitle="District-level targets for the year, by category"
        fetchForm={fetchForm}
        saveForm={saveForm}
        onFormLoaded={onFormLoaded}
        lockToggle={(cat, year, locked) => setGoalLock("districts", cat, year, form?.districtId ?? selectedDistrictId ?? 0, locked)}
        belowCategories={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Messages for the category selected above (user 2026-10-09): opens that category's box. Same size as the split buttons. */}
            <Button variant="secondary" size="small" leadingIcon={RiChat3Line} onClick={() => setMsgOpen(true)} disabled={catId == null}>Messages</Button>
            <div className="min-w-0">
              <GoalTargetSplitPanel form={monthly} onSave={saveSplit} reloadKey={`${catId}-${yearId ?? "cur"}`} />
            </div>
          </div>
        }
        reloadKey={yearId ?? "current"}
        readOnly={!canEditThisYear}
      />
      {/* District Admin / District Governor → Super Admin, for the category selected above
          (user 2026-10-09). Read-only for the Super Admin; no replies. */}
      <Dialog open={msgOpen} onOpenChange={setMsgOpen}>
        <DialogContent className="max-w-2xl w-[95vw] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2"><MessagesSquare size={18} className="text-text-secondary" /> Messages</DialogTitle>
          </DialogHeader>
          <DistrictGoalMessages districtId={threadKey?.districtId ?? selectedDistrictId ?? null}
            yearId={threadKey?.yearId ?? yearId} initialCategoryId={catId} lockCategory />
        </DialogContent>
      </Dialog>
    </div>
  );
}

const fmtNum = (n: number) => n.toLocaleString(appLocale(), { maximumFractionDigits: 2 });
