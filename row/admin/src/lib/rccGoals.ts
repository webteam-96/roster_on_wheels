// New "RCC & District Goals" page, RCC tab (user 2026-11-16). Same design as the New Goal Setting;
// only these differences, applied to each loaded category form:
//   1. The questions that moved to District Goals are not shown (Rotaractors, RCC and 9 Public Image
//      questions - boss's sheet RCC_Goal_Fields_Simple_2026-11-16_1600.xlsx).
//   2. A target that is a Rotary.org goal shows the Rotary.org figure and is locked. It is never sent on
//      Save, so the figure typed in the old Goal Setting stays as it is. No Rotary.org goal = empty box,
//      red border, "Not set on Rotary.org" in red.
//   3. "Target for the Current year" reads "Goal for the Current year".
// The old Goal Setting screens do not use this file.

import type { GoalCategoryFormDto, GoalFieldWithValueDto } from "@/types/goalSetting";
import { getRotaryOrgValuesShared, SOURCE_SYMBOL } from "@/lib/goalRotaryLayout";
import type { GoalRotaryOrgValues, GoalMonthlyForm } from "@/services/api";

/** The 4 Rotary.org sections - also the default categories of a District Goals question. */
export const RCC_SECTIONS = [
  "Enhance Participant Engagement",
  "Increase our Impact",
  "Expand Our Reach",
  "Increase Our Ability to Adapt",
];

// Moved to District Goals - not shown in the RCC tab.
const HIDDEN = new Set<string>([
  "rotaract_existing_members", "rotaract_new_members_target", "rotaract_total_members", "rotaract_members_achieved", "rotaract_members_pct",
  "rcc_existing_clubs", "rcc_new_clubs_target", "rcc_total_clubs", "rcc_clubs_achieved", "rcc_clubs_pct",
  // Inter District PI Programme, District PI Seminar and PI Session in Training Events are district-only, so they
  // stay in the RCC tab (user 2026-11-16) - District Goals questions are answered club by club.
  "district_polio_awareness_programme", "bulletin_newsletter", "mega_pi_activities",
  "adoption_garden_park_road", "display_items", "public_rally",
  ...Array.from({ length: 10 }, (_, i) => `pi_suggestion_${i + 1}`),
]);

// Our target box -> the Rotary.org goal that fills it (district and club forms).
const ROTARY_TARGET: Record<string, string> = {
  new_members: "Club membership",
  rotaract_new_clubs_target: "Rotaract clubs",
  interact_new_clubs_target: "Interact clubs",
  annual_fund_target: "Annual Fund contributions",
  club_annual_fund_ytd_target: "Annual Fund contributions",
  polio_plus_target: "PolioPlus Fund contributions",
  club_polioplus_ytd_target: "PolioPlus Fund contributions",
};

/** Our boxes whose goal comes from Rotary.org (with the rotary_* boxes = the 26 Rotary.org goals). */
export const RCC_ROTARY_TARGET_KEYS = new Set(Object.keys(ROTARY_TARGET));
/** A Goal Setting card that is one of the 26 Rotary.org goals (RCC view of Goal Overview, user 2026-11-17). */
export const isRccRotaryCard = (c: { fields: { fieldKey: string }[] }) =>
  c.fields.length > 0 && (c.fields.every((f) => f.fieldKey.startsWith("rotary_")) || c.fields.some((f) => RCC_ROTARY_TARGET_KEYS.has(f.fieldKey)));

const GOAL_LABEL = "Goal for the Current year";

// Foundation "Highest" boxes (district) - from RISAO, not typed on the RCC tab.
const HIGHEST = new Set(["annual_fund_highest", "polio_plus_highest", "endowment_highest", "csr_highest", "total_contributions_highest"]);

// Card names on the RCC tab (user 2026-11-17: Membership "Clubs" -> "Club").
const CARD_TITLES: Record<string, string> = { Clubs: "Club" };
export const rccCardTitle = (name: string) => CARD_TITLES[name] ?? name;

// Rotaract / Interact %: Rotary.org's goal is the TOTAL clubs, so % = Achieved / Goal (user 2026-11-16),
// not the old "new clubs" formula. Only in the RCC tab.
// Members / Annual Fund / PolioPlus too (user 2026-11-30, option A): the server's % uses the old Goal Setting target, not
// the Rotary.org goal shown (no old target = 0%). Members whole number, Foundation 2 decimals; no goal = no %.
const PCT_ACHIEVED_OVER_GOAL: Record<string, { achieved: string; goal: string; decimals?: number; blankWithoutGoal?: boolean }> = {
  percentage_increase: { achieved: "new_members_achieved", goal: "new_members", decimals: 0, blankWithoutGoal: true },
  annual_fund_pct: { achieved: "annual_fund_achieved", goal: "annual_fund_target", blankWithoutGoal: true },
  polio_plus_pct: { achieved: "polio_plus_achieved", goal: "polio_plus_target", blankWithoutGoal: true },
  club_annual_fund_ytd_pct: { achieved: "club_annual_fund_ytd", goal: "club_annual_fund_ytd_target", blankWithoutGoal: true },
  club_polioplus_ytd_pct: { achieved: "club_polioplus_ytd", goal: "club_polioplus_ytd_target", blankWithoutGoal: true },
  rotaract_clubs_pct: { achieved: "rotaract_clubs_achieved", goal: "rotaract_new_clubs_target" },
  interact_clubs_pct: { achieved: "interact_clubs_achieved", goal: "interact_new_clubs_target" },
};

/** A box whose Rotary.org goal is missing (the panel shows it red). */
export const isRccMissing = (f: GoalFieldWithValueDto) => !!(f as GoalFieldWithValueDto & { rccMissing?: boolean }).rccMissing;

function relabel(label: string): string {
  return label
    .replace("Target for the Current year", GOAL_LABEL)
    .replace("Proposed New Rotaract Clubs", GOAL_LABEL)
    .replace("Proposed New Interact Clubs", GOAL_LABEL);
}

export async function rccTransformForm(form: GoalCategoryFormDto): Promise<GoalCategoryFormDto> {
  let org: GoalRotaryOrgValues | null = null;
  if (form.districtId || form.clubId) {
    try { org = await getRotaryOrgValuesShared(form.yearId, form.clubId ? null : form.districtId, form.clubId); } catch { /* none */ }
  }
  const target = (item: string) => org?.values.find((v) => v.itemName === item && v.kind === "Target")?.value ?? null;

  const fields = form.fields.filter((f) => !HIDDEN.has(f.fieldKey)).map((f) => {
    const item = ROTARY_TARGET[f.fieldKey];
    if (item) {
      const v = target(item);
      const label = relabel(f.fieldLabel).replace(SOURCE_SYMBOL.Edit, SOURCE_SYMBOL.Sync);
      // Computed = read-only and never sent on Save (the typed figure in goal_entries is kept).
      return { ...f, fieldLabel: label, fieldRole: "Computed" as const, numericValue: v, minValue: null, rccMissing: v == null };
    }
    // Foundation "Highest" (district) comes from RISAO - read-only here and never sent on Save (user 2026-11-17).
    if (HIGHEST.has(f.fieldKey)) {
      const lbl = relabel(f.fieldLabel).replace(SOURCE_SYMBOL.Edit, SOURCE_SYMBOL.Import).replace(SOURCE_SYMBOL.Sync, SOURCE_SYMBOL.Import);
      return { ...f, fieldLabel: lbl, fieldRole: "Computed" as const, minValue: null };
    }
    const out = { ...f, fieldLabel: relabel(f.fieldLabel) };
    // Rotary.org-only goals (Major gifts, Strategic plan ...): their target box comes from Rotary.org too.
    if (/^rotary_.+_target$/.test(f.fieldKey) && f.numericValue == null && f.boolValue == null) return { ...out, rccMissing: true };
    return out;
  });
  const num = (key: string) => fields.find((f) => f.fieldKey === key)?.numericValue ?? null;
  const withPct = fields.map((f) => {
    const rule = PCT_ACHIEVED_OVER_GOAL[f.fieldKey];
    if (!rule) return f;
    const goal = num(rule.goal), ach = num(rule.achieved);
    const scale = 10 ** (rule.decimals ?? 2);
    const pct = goal && goal > 0 && ach != null ? Math.round((Number(ach) / Number(goal)) * 100 * scale) / scale : rule.blankWithoutGoal ? null : 0;
    return { ...f, numericValue: pct, rccFixedPct: true };
  });
  return { ...form, fields: withPct };
}

/** RCC Goals pages (user 2026-11-18): the District Goals / Club Goals screen with ONLY the 26 Rotary.org goals -
 *  the RCC changes above, then only the cards that are a Rotary.org goal. Read-only on those pages. */
export async function rccOnlyTransform(form: GoalCategoryFormDto): Promise<GoalCategoryFormDto> {
  const t = await rccTransformForm(form);
  const groups = new Map<string, GoalFieldWithValueDto[]>();
  for (const f of t.fields) { const k = f.groupName || f.fieldKey; groups.set(k, [...(groups.get(k) ?? []), f]); }
  const keep = new Set<string>();
  groups.forEach((fields, k) => { if (isRccRotaryCard({ fields })) keep.add(k); });
  // No source icons on the RCC Goals pages - everything there comes from Rotary.org (user 2026-11-18).
  const icons = Object.values(SOURCE_SYMBOL);
  const plain = (l: string) => { let x = l; for (const i of icons) x = x.split(i).join(""); return x.replace(/\s{2,}/g, " ").trim(); };
  return { ...t, fields: t.fields.filter((f) => keep.has(f.groupName || f.fieldKey)).map((f) => ({ ...f, fieldLabel: plain(f.fieldLabel) })) };
}

/** RCC Goals pages: the Quarterly / Month-wise box keeps only the Rotary.org-goal rows (Membership "Total Members",
 *  Annual Fund, PolioPlus) - the same box as District / Club Goals, nothing else of ours (user 2026-11-18). */
const RCC_MONTH_GROUPS = new Set(["Total Members", "Annual Fund", "Polio Plus Fund", "Annual Fund YTD", "PolioPlus Fund YTD"]);
export function rccOnlyMonthly<T extends { fields: { groupName: string }[] }>(form: T): T {
  return { ...form, fields: form.fields.filter((f) => RCC_MONTH_GROUPS.has(f.groupName)) };
}

// The Rotary.org goal behind each Quarterly / Month-wise row of the RCC Goals pages.
const RCC_MONTH_ITEM: Record<string, string> = {
  "Total Members": "Club membership", "Annual Fund": "Annual Fund contributions", "Annual Fund YTD": "Annual Fund contributions",
  "Polio Plus Fund": "PolioPlus Fund contributions", "PolioPlus Fund YTD": "PolioPlus Fund contributions",
};
const MONTHS = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];

/** RCC Goals Quarterly / Month-wise (user 2026-12-02): the SAME "Goal for the Current year" as YTD - Rotary.org's goal
 *  (Members 124, not our old 130) - and Foundation shown too (it had no old goal, so it was left out). The months /
 *  quarters show an even split of that goal (Members: the growth over 1 July; Foundation: the goal), whole numbers,
 *  as Goal Setting splits it. Achieved is unchanged. Read only. */
export async function rccOnlyMonthlyGoals(form: GoalMonthlyForm): Promise<GoalMonthlyForm> {
  const only = rccOnlyMonthly(form);
  let org: GoalRotaryOrgValues | null = null;
  try { org = await getRotaryOrgValuesShared(form.yearId, form.clubId ? null : form.districtId, form.clubId); } catch { /* none */ }
  const goal = (item: string) => org?.values.find((v) => v.itemName === item && v.kind === "Target")?.value ?? null;
  const spread = (total: number): number[] => {
    const each = Math.trunc(total / 12);
    let rem = total - each * 12;
    const extra = each === 0 ? Math.trunc(rem) : 0;
    const out = MONTHS.map((_, i) => each + (i < Math.abs(extra) ? Math.sign(extra) : 0));
    rem -= extra;
    out[11] += rem;
    return out;
  };
  return {
    ...only,
    fields: only.fields.map((f) => {
      const item = RCC_MONTH_ITEM[f.groupName];
      const g = item ? goal(item) : null;
      if (g == null) return { ...f, annualTarget: null };
      const growth = Math.max(0, Math.round(g - (f.baseline ?? 0)));
      const shares = spread(growth);
      const monthlyTargets = Object.fromEntries(MONTHS.map((m, i) => [m, shares[i]]));
      const quarterlyTargets = Object.fromEntries([1, 2, 3, 4].map((q) => [q, shares.slice((q - 1) * 3, q * 3).reduce((a, b) => a + b, 0)]));
      return { ...f, annualTarget: g, splitBase: growth, monthlyTargets, quarterlyTargets, targetTotal: growth, targetsAreSuggested: false };
    }),
  };
}
