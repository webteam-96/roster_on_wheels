// Disha Goals (user 2026-11-18): the Goal Setting / RCC boxes shown in Disha.
//   - Which cards: the 26 RCC goals + Clubs, Members, Women Members, RAG Analysis - in the Goal Setting order.
//   - A Disha question that IS one of those cards (New Clubs, Member Addition, Women Members) takes that card's place.
//   - The goal of a card is a Disha goal (own figure, set by the RI Director / SA / DG; never from Rotary.org / RISAO);
//     the % is worked out on it with Goal Setting's formula. Achieved = Goal Setting's, as everywhere.
//   - Goals lock per district + section. Same lists as RotaryApi/Services/DishaRccGoals.cs.

import { buildSections, sectionByCategory, SECTION_TABS, isBaselineField, type SectionKey, type SectionCard } from "@/lib/goalRotaryLayout";
import { isRccRotaryCard } from "@/lib/rccGoals";
import type { GoalCategoryFormDto, GoalFieldWithValueDto } from "@/types/goalSetting";

export type DishaSection = SectionKey | "other";
const r = (name: string) => `rotary_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_target`;

// Disha groups by OUR category, not by Rotary.org's section (user 2026-12-01): Membership = reach, Foundation = impact,
// Public Image = adapt, Youth Service = engage (sectionByCategory, as RCC Goals).

/** The goal box of each card -> its section. */
// Membership: % = (Achieved - as on 1 July) / (Goal - as on 1 July), as Goal Setting.
const GROWTH_BASE: Record<string, string> = { new_clubs: "total_clubs", new_members: "total_members", new_women_members: "existing_women_members" };

export const normName = (s: string) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Goal Setting cards shown in Disha besides the 26 RCC goals (user 2026-11-18).
const EXTRA_CARDS = new Set(["Clubs", "Members", "Women Members", "RAG Analysis"]);   // Summary removed (user 2026-12-01)
// A Disha question that is a Goal Setting card -> that card (shown once, as the Disha question, in its place).
// ("Member Addition(Lady)" = the old name of "Women Members" until the rename runs on server start.)
const SAME_CARD: Record<string, string> = { newclubs: "Clubs", memberaddition: "Members", womenmembers: "Women Members", memberadditionlady: "Women Members" };
/** A Goal Setting card Disha shows: the 26 RCC goals + Clubs, Members, Women Members, RAG Analysis. */

export const SECTION_NAMES: Record<SectionKey, string> = {
  reach: "Expand Our Reach", impact: "Increase our Impact", adapt: "Increase Our Ability to Adapt", engage: "Enhance Participant Engagement",
};
export const sectionOfCategory = (category: string): DishaSection =>
  (Object.entries(SECTION_NAMES).find(([, t]) => normName(t) === normName(category))?.[0] as SectionKey | undefined) ?? "other";

/** The Goal Setting cards Disha shows for one district, per section, in the Goal Setting order. */

/** The goal box of a card (a number), or null (RAG Analysis, Summary, Yes / No goals). */

/** The goal already in Goal Setting for a card (shown until a Disha goal is set - user 2026-11-18). */

/** The card with its goal in the goal box (the Disha goal, else the goal already in Goal Setting) and the % on it. */

/** One section in Disha order: Goal Setting cards in order (a matching Disha question in the card's place), then the
 *  other Disha questions of the section. */
