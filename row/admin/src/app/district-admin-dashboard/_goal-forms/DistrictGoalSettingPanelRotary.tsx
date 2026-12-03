"use client";
// District Admin fork (AG design, 3 Dec) of components/dashboard/GoalSettingPanelRotary: same API calls, save, locks
// and validation; restyled on BoardUI tokens and controls.

// COPY of GoalSettingPanel for the new Goal Setting with Rotary.org names (user 2026-10-23) - shown
// to Super Admin only until go-live; the original panel is not changed.
//
// Tabs = All Goals + the 4 Rotary.org sections (user 2026-10-30, option 2): Enhance Participant
// Engagement, Increase our Impact, Expand Our Reach, Increase Our Ability to Adapt. Each question sits in
// its Rotary.org section, whatever our category; inside a tab the questions come category by category
// (Membership, Youth Service, Foundation, Public Image), because Save, Lock, Messages and Month-wise
// still work per category on the existing APIs. Every tab, All Goals too, is editable while the
// category is open; Save Goals saves each category that was changed. See src/lib/goalRotaryLayout.ts.
//
// Generic Goal Setting form: driven entirely by goal_fields metadata (DataType/FieldRole), used for
// the Club Admin's own goals, the District Admin's own goals and, read-only, oversight roles.

import { Select, SelectItem } from "@/components/base/select/select";
import { Fragment, createContext, startTransition, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2, Info, Plus, Trash2, ExternalLink, Globe, Link2 } from "@/components/icons";
import { RiLockLine, RiLockUnlockLine, RiSaveLine } from "@remixicon/react";
import { AgCard, AgPill, AgProgress, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { getGoalCategories, getClubWebsiteStatus, getClubSocialLinks, getGoalSourceDates, type GoalSourceDates } from "@/services/api";
import type { ClubSocialLink } from "@/types/socialLink";
import type {
  GoalCategoryDto, GoalCategoryFormDto, GoalFieldWithValueDto, GoalEntrySaveDto, SaveGoalEntriesRequest, GoalLockStatusDto,
} from "@/types/goalSetting";
import SuccessAlert from "@/components/SuccessAlert";
import RagClubsDialog from "@/components/dashboard/RagClubsDialog";
import {
  withRotaryFields, SOURCE_LEGEND, RAG_BANDS, plainLabel, withRag, isBaselineField, isFutureYearLabel,
  buildSections, SECTION_TABS, categoryShortName, homeSectionOf, CATEGORY_TAGS, cardSourceNote, dayLabel, sectionHeading, sectionLockForms, isClubFoundationForm, isSuggestionCard, isRotaryOnlyCard, type SectionKey, type SectionCard, type SectionView,
} from "@/lib/goalRotaryLayout";
import { appLocale } from "@/lib/appFormat";

type FieldBuffer = { text: string; bool: boolean };
export type GoalTab = "all" | SectionKey;

// Same list as SystemFilledFieldKeys in GoalSettingService.cs - the API ignores these on save.
// Reference fields the SYSTEM fills automatically: Membership from live DB counts (injected in
// GoalSettingService), Foundation from the SuperAdmin cumulative Excel import. These stay read-only.
// Every OTHER Reference field has NO data source (e.g. all Youth "Existing" counts), so the
// district/club admin must type it: those are editable. Computed fields are always read-only.
const SYSTEM_FILLED_REFERENCE = new Set<string>([
  // Membership: injected live in GoalSettingService (LoadFieldsWithValuesAsync auto-fill).
  "total_clubs", "new_clubs_achieved", "total_members", "new_members_achieved",
  "existing_women_members", "new_women_members_achieved",
  "rag_red", "rag_amber", "rag_green", "rag_super_green",
  // Foundation (district): the 10 "Achieved" values are populated by the SuperAdmin district Excel
  // import (read-only for district admins; they only set the Targets). Total Contributions is Computed.
  "aks_achieved", "endowment_achieved", "bequest_achieved", "directed_gift_achieved",
  "polio_plus_achieved", "annual_fund_achieved", "phf_achieved", "phsm_achieved",
  "major_donors_achieved", "csr_achieved",
  // Total Giving: Achieved = the four funds, % worked out from it - locked since 2026-10-06.
  "total_giving_achieved", "total_giving_pct",
  // Foundation (club): the 5 contribution figures come from the MCR import (read-only). The club
  // admin edits only Goal Amount (Target) and Goal % Achieved, so those two are NOT listed here.
  "club_af_per_capita", "club_annual_fund_ytd", "club_polioplus_ytd",
  "club_other_funds_ytd", "club_endowment_ytd", "club_total_ytd",
  // Youth Service -> Rotaract / Interact "Clubs Achieved" come from the Rotary.org file import (2026-10-08).
  // They are Target-role fields, so the check in isFieldEditable runs before the role test.
  "rotaract_clubs_achieved", "interact_clubs_achieved",
]);

// District form only: "Existing Rotaract / Interact Clubs as on July 1st" come from the Rotary.org
// files (2026-10-08); the club form still types its own. Rotaractors (July 1st + Achieved) come from
// the same Rotaract file (2026-10-09).
const DISTRICT_SYSTEM_FILLED = new Set<string>(["rotaract_existing_clubs", "interact_existing_clubs",
  "rotaract_existing_members", "rotaract_members_achieved"]);

// A field is user-editable when it's a Target, or a Reference that the system does NOT auto-fill.
export function isFieldEditable(f: GoalFieldWithValueDto, isDistrict = false): boolean {
  if (SYSTEM_FILLED_REFERENCE.has(f.fieldKey)) return false;
  if (isDistrict && DISTRICT_SYSTEM_FILLED.has(f.fieldKey)) return false;
  if (f.fieldRole === "Target") return true;
  if (f.fieldRole === "Reference") return !SYSTEM_FILLED_REFERENCE.has(f.fieldKey);
  return false; // Computed: always derived, never typed
}

// "Percentage Achievement" fields are Computed on the SERVER, so until now they only refreshed after
// Save: typing a Target left the old % on screen (user request 2026-09-16: calculate on key press).
// The same formulas run here on every keystroke. They mirror GoalSettingService.LoadFieldsWithValuesAsync
// exactly, so the live figure and the figure that comes back from Save always agree.
// "ratio" → Achieved ÷ Target × 100 (TRF: no July-1st baseline)
// "growth" → (Achieved − Baseline) ÷ (Target − Baseline) × 100 (Membership: Achieved includes the baseline)
// "newAdded" → (Achieved − Baseline) ÷ Target × 100 (Youth: Target is already just the NEW ones)
// "growth"/"newAdded" are floored at 0 and capped at 100, like the server.
type PctRule = { pct: string; target: string; achieved: string; baseline: string; mode: "ratio" | "growth" | "newAdded" | "ratioWhole" };
const PCT_RULES: PctRule[] = [
  // Membership (district + club)
  { pct: "clubs_percentage_achievement", target: "new_clubs", achieved: "new_clubs_achieved", baseline: "total_clubs", mode: "growth" },
  { pct: "percentage_increase", target: "new_members", achieved: "new_members_achieved", baseline: "total_members", mode: "growth" },
  { pct: "women_percentage_achievement", target: "new_women_members", achieved: "new_women_members_achieved", baseline: "existing_women_members", mode: "growth" },
  // TRF (district). Total Giving % is locked since 2026-10-06; the server caps it at 0-100 and keeps
  // 2 decimals like every TRF % (2026-10-07) ("ratioWhole" = capped), and Achieved is the four funds added up.
  { pct: "annual_fund_pct", target: "annual_fund_target", achieved: "annual_fund_achieved", baseline: "", mode: "ratio" },
  { pct: "polio_plus_pct", target: "polio_plus_target", achieved: "polio_plus_achieved", baseline: "", mode: "ratio" },
  { pct: "endowment_pct", target: "endowment_target", achieved: "endowment_achieved", baseline: "", mode: "ratio" },
  { pct: "csr_pct", target: "csr_target", achieved: "csr_achieved", baseline: "", mode: "ratio" },
  { pct: "total_giving_pct", target: "total_contributions_target", achieved: "total_giving_achieved", baseline: "", mode: "ratioWhole" },
  // Youth Service (district): both the "Proposed New …" and the typed "Clubs Achieved" drive these.
  { pct: "rotaract_clubs_pct", target: "rotaract_new_clubs_target", achieved: "rotaract_clubs_achieved", baseline: "rotaract_existing_clubs", mode: "newAdded" },
  { pct: "rotaract_members_pct", target: "rotaract_new_members_target", achieved: "rotaract_members_achieved", baseline: "rotaract_existing_members", mode: "newAdded" },
  { pct: "interact_clubs_pct", target: "interact_new_clubs_target", achieved: "interact_clubs_achieved", baseline: "interact_existing_clubs", mode: "newAdded" },
  { pct: "rcc_clubs_pct", target: "rcc_new_clubs_target", achieved: "rcc_clubs_achieved", baseline: "rcc_existing_clubs", mode: "newAdded" },
];

// Live % per Computed field id, from whatever is typed in the boxes right now.
function livePercentages(fields: GoalFieldWithValueDto[], buffers: Record<number, FieldBuffer>): Record<number, string> {
  const byKey = new Map(fields.map((f) => [f.fieldKey, f] as const));
  // What the user currently sees in a field: the typed buffer when it has one, else the saved value.
  const num = (key: string): number => {
    const f = byKey.get(key);
    if (!f) return 0;
    const typed = (buffers[f.fieldId]?.text ?? "").trim();
    if (typed !== "") { const n = Number(typed); return Number.isFinite(n) ? n : 0; }
    return f.numericValue != null ? Number(f.numericValue) : 0;
  };
  const out: Record<number, string> = {};
  for (const r of PCT_RULES) {
    const pctField = byKey.get(r.pct);
    // RCC tab: a % worked out from a locked Rotary.org goal (lib/rccGoals.ts) is kept as given.
    if (!pctField || (pctField as GoalFieldWithValueDto & { rccFixedPct?: boolean }).rccFixedPct) continue;
    const tgt = num(r.target);
    const ach = num(r.achieved);
    let pct: number;
    if (r.mode === "ratio") {
      pct = tgt > 0 ? (ach / tgt) * 100 : 0;
    } else if (r.mode === "ratioWhole") {
      pct = tgt > 0 ? Math.max(0, (ach / tgt) * 100) : 0;
    } else if (r.mode === "growth") {
      const base = num(r.baseline);
      const planned = tgt - base;
      // Target 0 = "no target set" → 0%. Target = baseline (a real target, no planned growth) → 100% once met.
      pct = planned > 0 ? ((ach - base) / planned) * 100 : (tgt > 0 && ach >= tgt ? 100 : 0);
      pct = Math.max(0, pct); // no 100% cap (user 2026-10-16): 24 of 12 = 200%
    } else {
      const base = num(r.baseline);
      pct = tgt > 0 ? Math.max(0, ((ach - base) / tgt) * 100) : 0;
    }
    out[pctField.fieldId] = String(Math.round(pct * 100) / 100);
  }
  return out;
}

function fromFields(fields: GoalFieldWithValueDto[]): Record<number, FieldBuffer> {
  const out: Record<number, FieldBuffer> = {};
  for (const f of fields) {
    const text = f.dataType === "Text"
      ? (f.textValue ?? "")
      : (f.numericValue != null ? String(f.numericValue) : "");
    out[f.fieldId] = { text, bool: !!f.boolValue };
  }
  return out;
}

// transform: the new RCC tab's changes (lib/rccGoals.ts); the other screens pass none.
type FormTransform = (form: GoalCategoryFormDto) => Promise<GoalCategoryFormDto>;
const loadOne = async (fetchForm: (categoryId: number) => Promise<GoalCategoryFormDto>, id: number, transform?: FormTransform) => {
  const f = await withRag(withRotaryFields(await fetchForm(id)));
  return transform ? transform(f) : f;
};
// RCC tab: a Rotary.org goal box that Rotary.org has not filled (lib/rccGoals.ts).
const rccMissing = (f: GoalFieldWithValueDto) => !!(f as GoalFieldWithValueDto & { rccMissing?: boolean }).rccMissing;

// Boxes that are never shown: the removed Public Image point, and a future year's "as on July 1st".
const skipField = (form: GoalCategoryFormDto, f: GoalFieldWithValueDto) =>
  f.fieldKey === "involving_rotaract_interact_rcc" || (isFutureYearLabel(form.yearLabel) && isBaselineField(form.categoryId, f.fieldKey));


// Every progress bar uses the RAG scale of its percentage: 0-10 red, 11-25 yellow, 26-50 orange, 51-100 blue, 101+ purple.

/** On: labels lose their serial number and source symbol, and the symbol legend is hidden (Goal Overview
 * popups - their viewers don't type values). Off everywhere else, so District / Club Admin keep both. */
export const PlainLabelsContext = createContext(false);

export default function DistrictGoalSettingPanelRotary({
  fetchForm,
  saveForm,
  lockToggle,
  readOnly = false,
  initialTab = "all",
  onFormsLoaded,
  onTabChange,
  reloadKey,
  toolbar,
  categoryExtras,
  highlightEmpty = false,
  transformForm,
}: {
  fetchForm: (categoryId: number) => Promise<GoalCategoryFormDto>;
  saveForm?: (categoryId: number, body: SaveGoalEntriesRequest) => Promise<GoalCategoryFormDto>;
  lockToggle?: (categoryId: number, yearId: number, locked: boolean) => Promise<GoalLockStatusDto>;
  readOnly?: boolean;
  initialTab?: GoalTab;
  // Every category's form, once loaded and after each Save / Lock (the page's Report and Messages use them).
  onFormsLoaded?: (forms: GoalCategoryFormDto[]) => void;
  // The tab shown, with the categories that have questions in it (Messages opens on the first one).
  onTabChange?: (tab: GoalTab, categoryIds: number[]) => void;
  // Changing this re-fetches every category (e.g. the selected rotary year changed).
  reloadKey?: string | number | null;
  // Shown under the tabs on every tab - the page's Messages / Report buttons.
  toolbar?: ReactNode;
  // Shown under a category's questions in its own section (e.g. Membership's Quarterly / Month-wise).
  categoryExtras?: (form: GoalCategoryFormDto) => ReactNode;
  // An editable box that is blank or 0 gets a red border (visual only - Save is never blocked).
  highlightEmpty?: boolean;
  // New RCC tab only (user 2026-11-16): changes each loaded form (hidden questions, Rotary.org goals locked).
  transformForm?: FormTransform;
}) {
  const [categories, setCategories] = useState<GoalCategoryDto[] | null>(null);
  const [tab, setTab] = useState<GoalTab>(initialTab);
  const plainLabels = useContext(PlainLabelsContext);
  const [forms, setForms] = useState<GoalCategoryFormDto[] | null>(null);
  const [buffers, setBuffers] = useState<Record<number, FieldBuffer>>({});
  const [saved, setSaved] = useState<Record<number, FieldBuffer>>({}); // what is stored, to see what changed
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingForms, setLoadingForms] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locking, setLocking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [ragOpen, setRagOpen] = useState<GoalCategoryFormDto | null>(null);

  useEffect(() => {
    let cancelled = false;
    getGoalCategories()
      .then((cats) => { if (!cancelled) setCategories(cats); })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || "Failed to load categories."); })
      .finally(() => { if (!cancelled) setLoadingCategories(false); });
    return () => { cancelled = true; };
  }, []);

  // Every category's form, in category order; one that fails is left out.
  useEffect(() => {
    if (!categories) return;
    let cancelled = false;
    setLoadingForms(true); setError(null); setSuccess(null);
    Promise.allSettled(categories.map((c) => loadOne(fetchForm, c.id, transformForm)))
      .then((res) => {
        if (cancelled) return;
        const ok = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        const b = fromFields(ok.flatMap((f) => f.fields));
        setForms(ok); setBuffers(b); setSaved(b);
        onFormsLoaded?.(ok);
        if (ok.length === 0) setError("Failed to load goals.");
      })
      .finally(() => { if (!cancelled) setLoadingForms(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, reloadKey]);

  const sections = useMemo(() => (forms ? buildSections(forms, skipField) : []), [forms]);

  // "Updated from Rotary.org / RISAO on …", "Entered by … · last saved …" on each card (user 2026-10-30).
  const [dates, setDates] = useState<GoalSourceDates | null>(null);
  const first0 = forms?.[0];
  useEffect(() => {
    if (!first0 || (!first0.districtId && !first0.clubId)) { setDates(null); return; }
    let cancelled = false;
    getGoalSourceDates(first0.yearId, first0.clubId ? null : first0.districtId, first0.clubId)
      .then((d) => { if (!cancelled) setDates(d); }).catch(() => { if (!cancelled) setDates(null); });
    return () => { cancelled = true; };
  }, [first0?.yearId, first0?.districtId, first0?.clubId, saving]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceNote = (c: SectionCard): string | null => cardSourceNote(c, dates);
  useEffect(() => {
    const ids = tab === "all" ? (forms ?? []).map((f) => f.categoryId)
      : (sections.find((s) => s.key === tab)?.owners ?? []).map((f) => f.categoryId);
    onTabChange?.(tab, ids);
  }, [tab, sections]); // eslint-disable-line react-hooks/exhaustive-deps

  // Percentage Achievement, recalculated on every keystroke (see PCT_RULES) instead of only after Save.
  const livePct = useMemo(() => Object.assign({}, ...(forms ?? []).map((f) => livePercentages(f.fields, buffers))) as Record<number, string>,
    [forms, buffers]);

  const canSave = (form: GoalCategoryFormDto) => !readOnly && !!saveForm && form.isEditable;
  const isDistrictForm = (form: GoalCategoryFormDto) => !form.clubId;

  function setText(fieldId: number, text: string) {
    setBuffers((prev) => ({ ...prev, [fieldId]: { ...(prev[fieldId] ?? { text: "", bool: false }), text } }));
    setSuccess(null);
  }
  function setBool(fieldId: number, bool: boolean) {
    setBuffers((prev) => ({ ...prev, [fieldId]: { ...(prev[fieldId] ?? { text: "", bool: false }), bool } }));
    setSuccess(null);
  }
  function setManyTexts(updates: Record<number, string>) {
    setBuffers((prev) => {
      const next = { ...prev };
      for (const [id, text] of Object.entries(updates)) {
        const fid = Number(id);
        next[fid] = { ...(next[fid] ?? { text: "", bool: false }), text };
      }
      return next;
    });
    setSuccess(null);
  }

  // "Target for the Current year" is a YEAR-END TOTAL, so it can never go below what the club or
  // district already has (minValue from the server - the same rule the API applies).
  function targetFloor(f: GoalFieldWithValueDto): number {
    const m = f.minValue;
    return m != null && Number(m) > 0 ? Number(m) : 0;
  }
  function targetWarn(f: GoalFieldWithValueDto): string | undefined {
    const floor = targetFloor(f);
    if (floor <= 0) return undefined;
    const t = (buffers[f.fieldId]?.text ?? "").trim();
    if (t === "") return undefined;
    const tgt = Number(t);
    if (Number.isNaN(tgt) || tgt >= floor) return undefined;
    return `Cannot be less than ${floor.toLocaleString(appLocale())}: you already have that much`;
  }

  const savable = (form: GoalCategoryFormDto) => form.fields.filter((f) => f.fieldRole !== "Computed" && f.fieldId > 0);
  const changed = (f: GoalFieldWithValueDto) => {
    const a = buffers[f.fieldId] ?? { text: "", bool: false }, b = saved[f.fieldId] ?? { text: "", bool: false };
    return f.dataType === "Boolean" ? a.bool !== b.bool : a.text !== b.text;
  };
  const dirtyForms = (forms ?? []).filter((form) => canSave(form) && savable(form).some(changed));

  async function handleSave() {
    if (!saveForm || dirtyForms.length === 0) return;
    const tooLow = dirtyForms.flatMap((form) => form.fields)
      .map((f) => {
        const floor = targetFloor(f);
        if (floor <= 0) return null;
        const t = (buffers[f.fieldId]?.text ?? "").trim();
        if (t === "") return null;
        const tgt = Number(t);
        return !Number.isNaN(tgt) && tgt < floor ? { f, tgt, floor } : null;
      })
      .filter((x): x is { f: GoalFieldWithValueDto; tgt: number; floor: number } => x !== null);
    if (tooLow.length > 0) {
      setError(tooLow.map((x) => `${x.f.groupName}: target ${x.tgt.toLocaleString(appLocale())} cannot be less than the ${x.floor.toLocaleString(appLocale())} you already have.`).join(" "));
      return;
    }
    setSaving(true); setError(null); setSuccess(null);
    let next = forms ?? [];
    const names: string[] = [];
    try {
      for (const form of dirtyForms) {
        const entries: GoalEntrySaveDto[] = savable(form).map((f) => {
          const buf = buffers[f.fieldId] ?? { text: "", bool: false };
          if (f.dataType === "Boolean") return { fieldId: f.fieldId, numericValue: null, textValue: null, boolValue: buf.bool };
          if (f.dataType === "Text") return { fieldId: f.fieldId, numericValue: null, textValue: buf.text.trim() === "" ? null : buf.text, boolValue: null };
          const n = buf.text.trim() === "" ? null : Number(buf.text);
          return { fieldId: f.fieldId, numericValue: n != null && isFinite(n) ? n : null, textValue: null, boolValue: null };
        });
        const raw = await withRag(withRotaryFields(await saveForm(form.categoryId, { yearId: form.yearId, entries })));
        const fresh = transformForm ? await transformForm(raw) : raw;
        next = next.map((x) => (x.categoryId === fresh.categoryId ? fresh : x));
        names.push(categoryShortName(form.categoryId, form.categoryName));
        const b = fromFields(fresh.fields);
        setBuffers((prev) => ({ ...prev, ...b }));
        setSaved((prev) => ({ ...prev, ...b }));
      }
      setSuccess(`Goals saved successfully (${names.join(", ")}).`);
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError((names.length ? `Saved ${names.join(", ")}. ` : "") + (err?.response?.data?.message || "Failed to save goals."));
    } finally {
      setForms(next);
      onFormsLoaded?.(next);
      setSaving(false);
    }
  }

  async function handleLockToggle(form: GoalCategoryFormDto) {
    if (!lockToggle) return;
    setLocking(form.categoryId); setError(null); setSuccess(null);
    try {
      await lockToggle(form.categoryId, form.yearId, !form.isLocked);
      const fresh = await loadOne(fetchForm, form.categoryId, transformForm);
      const next = (forms ?? []).map((x) => (x.categoryId === fresh.categoryId ? fresh : x));
      setForms(next);
      onFormsLoaded?.(next);
      const b = fromFields(fresh.fields);
      setBuffers((prev) => ({ ...prev, ...b }));
      setSaved((prev) => ({ ...prev, ...b }));
      setSuccess(`${categoryShortName(form.categoryId, form.categoryName)} ${fresh.isLocked ? "locked" : "unlocked"}.`);
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err?.response?.data?.message || "Failed to update lock.");
    } finally {
      setLocking(null);
    }
  }

  if (loadingCategories) {
    return (
      <AgCard>
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-14 rounded-lg" />
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
        </div>
      </AgCard>
    );
  }
  if (!categories || categories.length === 0) return null;

  const shown = tab === "all" ? sections : sections.filter((s) => s.key === tab);
  const anySavable = (forms ?? []).some(canSave);
  const pickTab = (k: GoalTab) => startTransition(() => setTab(k));

  // Each category's lock state (+ Lock button where allowed), as small chips on the section band.
  const lockChips = (forms: GoalCategoryFormDto[]) => forms.map((form) => {
    const tag = CATEGORY_TAGS[form.categoryId];
    return (
      <span key={form.categoryId} className="inline-flex flex-wrap items-center gap-1.5">
        {tag && <Chip variant="caption" color="neutral">{tag.zone} / {tag.district}</Chip>}
        {form.isLocked
          ? <span title={`${form.lockedByName ?? ""} ${form.lockedDate ?? ""}`.trim()}><Chip variant="caption" color="orange">Locked</Chip></span>
          : !form.isEditable ? <Chip variant="caption" color="neutral">{readOnly ? "Read only" : "Past year, read only"}</Chip>
          : <Chip variant="caption" color="neutral">Unlocked</Chip>}
        {lockToggle && form.canLock && (
          <Button variant="secondary" size="xs" leadingIcon={form.isLocked ? RiLockUnlockLine : RiLockLine}
            disabled={locking === form.categoryId} onClick={() => handleLockToggle(form)}>
            {locking === form.categoryId ? "..." : form.isLocked ? "Unlock" : "Lock"}
          </Button>
        )}
      </span>
    );
  });

  // The section's own category extras (Membership / Foundation Quarterly + Month-wise), on its band.
  const extrasOf = (s: SectionView) => !categoryExtras ? null : sectionLockForms(s)
    .filter((form) => homeSectionOf(form.categoryId) === s.key)
    .map((form) => { const x = categoryExtras(form); return x ? <div key={form.categoryId}>{x}</div> : null; });

  // Targets of the section that hold a value, as typed right now.
  const targetsOf = (s: SectionView) => {
    const t = s.cards.flatMap((c) => c.fields).filter((f) => f.fieldRole === "Target" && f.dataType !== "Boolean" && f.dataType !== "Text");
    return { n: t.filter((f) => (buffers[f.fieldId]?.text ?? "").trim() !== "").length, total: t.length };
  };

  // One field as a table cell: a figure, a right-aligned input, or a progress bar for a %.
  const fieldCell = (form: GoalCategoryFormDto, f: GoalFieldWithValueDto | undefined, col: GoalCol) => {
    if (!f) return <td className={`${agTd} text-end text-text-tertiary`}>-</td>;
    const editable = canSave(form) && !saving && isFieldEditable(f, isDistrictForm(form));
    const text = (f.fieldId in livePct ? livePct[f.fieldId] : buffers[f.fieldId]?.text) ?? "";
    const n = text.trim() === "" ? null : Number(text);
    const cur = f.dataType === "Currency", pc = f.dataType === "Percentage";
    const pre = labelPrefix(f.fieldLabel);
    const cap = col === "base" ? `${pre} ${plainLabel(f.fieldLabel)}`.trim() : pre;
    const warn = rccMissing(f) ? "Not set on Rotary.org" : targetWarn(f);
    const empty = highlightEmpty && editable && (text.trim() === "" || Number(text) === 0);
    let body: ReactNode;
    if (pc && !editable) {
      const v = n != null && Number.isFinite(n) ? Math.max(0, n) : null;
      body = v == null ? <span className="block text-end text-text-tertiary">-</span> : (
        <div className="flex items-center gap-2">
          <div className="min-w-16 flex-1"><AgProgress value={Math.min(v, 100)} tone={v >= 100 ? "navy" : "blue"} label={`${plainLabel(f.fieldLabel)}: ${Math.round(v)}%`} /></div>
          <span className="w-14 text-end text-body-medium tabular-nums">{v.toLocaleString(appLocale(), { maximumFractionDigits: 2 })}%</span>
        </div>
      );
    } else if (editable) {
      body = (
        <Input size="small" aria-label={plainLabel(f.fieldLabel)} inputMode="decimal" value={buffers[f.fieldId]?.text ?? ""}
          isInvalid={!!warn || empty} errorMessage={warn} className="ms-auto w-full sm:w-36" inputClassName="text-end tabular-nums"
          leadingAddon={cur ? <span className="text-text-tertiary">$</span> : undefined} placeholder={pc ? "0 %" : "0"}
          onChange={(v) => {
            const raw = v.replace(/[^\d.]/g, "");
            const parts = raw.split(".");
            setText(f.fieldId, parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : raw);
          }} />
      );
    } else {
      body = (
        <span className={`block text-end tabular-nums ${n == null && text === "" ? "text-text-tertiary" : ""}`}>
          {text === "" ? "-" : <>{cur && "$"}{n != null && Number.isFinite(n) ? n.toLocaleString(appLocale(), { maximumFractionDigits: 2 }) : text}{pc && "%"}</>}
          {warn && <span className="block text-caption-1-medium text-text-error-primary">{warn}</span>}
        </span>
      );
    }
    return (
      <td className={`${agTd} ${col === "pct" ? "w-48" : "whitespace-nowrap"}`} title={f.fieldLabel}>
        {cap && <div className={`mb-1 text-caption-1-medium text-text-tertiary ${col === "base" ? "max-w-48 whitespace-normal text-end ms-auto" : "text-end"}`}>{cap}</div>}
        {body}
      </td>
    );
  };

  // The question cell: name, where the figures come from, and the card's own extras.
  const questionCell = (c: SectionCard, wide: boolean) => (
    <td className={`${agTd} min-w-60 ${wide ? "align-top" : ""}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-body-medium text-text-primary">{c.name}</span>
        {c.name === "Summary" && <SummaryInfo fields={c.fields} />}
      </div>
      {sourceNote(c) && <div className="text-caption-1-medium text-text-tertiary">{sourceNote(c)}</div>}
      {c.fields.some((f) => f.fieldKey.startsWith("rotary_")) && <div><RotaryOrgNote at={c.form.rotaryOrgUpdatedAt} /></div>}
    </td>
  );

  // A card whose boxes are not one Start / Goal / Achieved / % set (RAG, Summary, Yes/No, suggestions)
  // keeps its boxes side by side across the figure columns.
  const wideRow = (c: SectionCard) => {
    const form = c.form;
    const editable = canSave(form) && !saving;
    return (
      <tr key={`${form.categoryId}-${c.name}`}>
        {questionCell(c, true)}
        <td colSpan={4} className={`${agTd} align-top`}>
          {c.name === "RAG Analysis" && (() => {
            const total = c.fields.filter((f) => f.fieldKey.startsWith("rag5_")).reduce((t, f) => t + Number(f.numericValue ?? 0), 0);
            return (
              <button type="button" onClick={() => setRagOpen(form)} className="mb-3 w-full text-start" title="Click to see the clubs and their member count">
                <div className="mb-2 flex items-center justify-between text-body-medium">
                  <span className="text-text-primary">Total clubs: {total.toLocaleString(appLocale())}</span>
                  <span className="text-text-primary underline">View clubs</span>
                </div>
                <RagBar fields={c.fields} />
              </button>
            );
          })()}
          {isClubFoundationForm(form) && !isRotaryOnlyCard(c) ? (
            <ClubFoundationTable fields={c.fields} buffers={buffers} onText={setText} editable={editable} />
          ) : isSuggestionCard(c) ? (
            <SuggestionsList key={`sugg-${form.yearId}`} fields={c.fields} buffers={buffers} onText={setText}
              onManyText={setManyTexts} editable={editable} markEmpty={highlightEmpty} />
          ) : (
            <div className={TILE_GRID}>
              {c.fields.map((f) => (
                <Fragment key={f.fieldId}>
                  <GoalFieldInput
                    field={f}
                    buffer={f.fieldId in livePct ? { text: livePct[f.fieldId], bool: false } : buffers[f.fieldId]}
                    disabled={!editable || !isFieldEditable(f, isDistrictForm(form))}
                    onText={(v) => setText(f.fieldId, v)}
                    onBool={(v) => setBool(f.fieldId, v)}
                    warn={rccMissing(f) ? "Not set on Rotary.org" : targetWarn(f)}
                    markEmpty={highlightEmpty && isFieldEditable(f, isDistrictForm(form))}
                  />
                  {form.clubId && buffers[f.fieldId]?.bool && (f.fieldKey === "club_website" || f.fieldKey === "club_social_media") && (
                    <ClubPublicImageLinks clubId={form.clubId} kind={f.fieldKey === "club_website" ? "website" : "social"} />
                  )}
                </Fragment>
              ))}
            </div>
          )}
        </td>
      </tr>
    );
  };

  const cardRow = (c: SectionCard) => {
    const cols = tableCols(c);
    if (!cols) return wideRow(c);
    return (
      <tr key={`${c.form.categoryId}-${c.name}`}>
        {questionCell(c, false)}
        {fieldCell(c.form, cols.base, "base")}
        {fieldCell(c.form, cols.goal, "goal")}
        {fieldCell(c.form, cols.ach, "ach")}
        {fieldCell(c.form, cols.pct, "pct")}
      </tr>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <SuccessAlert open={!!success} title="Saved" description={success ?? ""} onOk={() => setSuccess(null)} />
      {ragOpen?.districtId && (
        <RagClubsDialog open={!!ragOpen} onClose={() => setRagOpen(null)} yearId={ragOpen.yearId}
          districtId={ragOpen.districtId} title={`${ragOpen.entityName} · RY ${ragOpen.yearLabel}`} />
      )}
      <AgCard padded={false}>
        {/* One toolbar row: the section switch and what the symbols in the figure labels mean. */}
        <div className="flex flex-wrap items-center gap-3 border-b border-separator-border p-4 sm:px-6">
          <Select aria-label="Goal section" className="w-full sm:hidden" selectedKey={tab}
            onSelectionChange={(k) => { if (k != null) pickTab(String(k) as GoalTab); }}>
            {[<SelectItem key="all" id="all" textValue="All goals">All goals</SelectItem>,
              ...SECTION_TABS.map((s) => <SelectItem key={s.key} id={s.key} textValue={SECTION_SHORT[s.key]}>{SECTION_SHORT[s.key]}</SelectItem>)]}
          </Select>
          <div className="hidden sm:block">
            <SegmentedControl aria-label="Goal section" selectedKeys={[tab]} className="w-max"
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) pickTab(String(k) as GoalTab); }}>
              {[<SegmentedControlItem key="all" id="all">All goals</SegmentedControlItem>,
                ...SECTION_TABS.map((s) => <SegmentedControlItem key={s.key} id={s.key}>{SECTION_SHORT[s.key]}</SegmentedControlItem>)]}
            </SegmentedControl>
          </div>
          {!plainLabels && (
            <div className="flex flex-wrap items-center gap-1.5 xl:ms-auto">
              {SOURCE_LEGEND.map((l) => <Chip key={l.symbol} variant="caption" color="neutral">{l.symbol} {l.text}</Chip>)}
            </div>
          )}
        </div>
        {toolbar && <div className="border-b border-separator-border px-4 py-3 sm:px-6">{toolbar}</div>}

        {loadingForms || !forms ? (
          <div className="flex flex-col gap-3 p-4 sm:p-6" aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : (
          <AgTabSwap id={tab}>
            <AgTable label="RCC goals">
              <thead>
                <tr>
                  <th className={agTh}>Question</th>
                  <th className={agThEnd}>Start</th>
                  <th className={agThEnd}>Goal for the year</th>
                  <th className={agThEnd}>Achieved</th>
                  <th className={`${agTh} w-48`}>Progress</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => {
                  const t = targetsOf(s);
                  return (
                    <Fragment key={s.key}>
                      <tr>
                        <td colSpan={5} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span className="text-headline-medium text-text-primary">{sectionHeading(s)}</span>
                            {t.total > 0 && <Chip variant="caption" color={t.n === t.total ? "blue" : "yellow"} className="tabular-nums">{t.n} of {t.total} goals set</Chip>}
                            {lockChips(sectionLockForms(s))}
                            <div className="flex flex-wrap items-center gap-2 sm:ms-auto">{extrasOf(s)}</div>
                          </div>
                        </td>
                      </tr>
                      {s.cards.length === 0
                        ? <tr><td colSpan={5} className={`${agTd} text-text-tertiary`}>No goals in this section.</td></tr>
                        : s.cards.map(cardRow)}
                    </Fragment>
                  );
                })}
              </tbody>
            </AgTable>
          </AgTabSwap>
        )}
      </AgCard>

      {(anySavable || error) && !loadingForms && (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-end gap-3">
          {error && <span className="rounded-lg bg-background-primary-default px-2 py-1 text-caption-1-medium text-text-error-primary">{error}</span>}
          {dirtyForms.length > 0 && <AgPill tone="warn">Not saved yet: {dirtyForms.map((f) => categoryShortName(f.categoryId, f.categoryName)).join(", ")}</AgPill>}
          {anySavable && (
            <Button leadingIcon={RiSaveLine} onClick={handleSave} disabled={saving || dirtyForms.length === 0}>
              {saving ? "Saving..." : "Save goals"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");
const SECTION_SHORT: Record<SectionKey, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service" };
type GoalCol = "base" | "goal" | "ach" | "pct";
// "1.2 ✎ Goal for the Current year" -> "1.2 ✎": the serial and source symbol before the words.
const labelPrefix = (label: string) => (label.match(/^[^A-Za-z]+/)?.[0] ?? "").trim();
// A card is one table row when its boxes are one Start / Goal / Achieved / % set of numbers; else null.
function tableCols(c: SectionCard): Partial<Record<GoalCol, GoalFieldWithValueDto>> | null {
  if (c.name === "RAG Analysis" || isSuggestionCard(c) || (isClubFoundationForm(c.form) && !isRotaryOnlyCard(c))) return null;
  const out: Partial<Record<GoalCol, GoalFieldWithValueDto>> = {};
  for (const f of c.fields) {
    if (f.dataType === "Boolean" || f.dataType === "Text") return null;
    const w = plainLabel(f.fieldLabel).toLowerCase();
    const col: GoalCol = f.dataType === "Percentage" ? "pct" : w.includes("achieved") ? "ach"
      : w.includes("goal") || w.includes("target") || w.includes("proposed") ? "goal" : "base";
    if (out[col]) return null;
    out[col] = f;
  }
  return out.goal || out.ach ? out : null;
}

// New design (user 2026-10-29): each group is a card; its boxes sit side by side in a grid. The
// "(Rotary.org)" goals have only two boxes, so their cards share a row.
const TILE_GRID = "grid gap-x-6 gap-y-3 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]";
// "Updated from Rotary.org on 28 Oct 2026, 07:20 pm" under a Rotary.org goal (user 2026-10-29).
function RotaryOrgNote({ at }: { at?: string | null }) {
  if (!at) return null;
  const when = dayLabel(at);
  if (!when) return null;
  return <span className="text-caption-1-medium text-text-secondary">Updated from Rotary.org on {when}</span>;
}

// The 5 RAG bands as one coloured bar above their boxes.
function RagBar({ fields }: { fields: GoalFieldWithValueDto[] }) {
  const parts = RAG_BANDS.map((b) => ({ ...b, n: Number(fields.find((f) => f.fieldKey === b.key)?.numericValue ?? 0) }));
  if (parts.every((p) => p.n === 0)) return null;
  return (
    <div className="flex h-3.5 rounded-full overflow-hidden mb-3.5" role="img"
      aria-label={parts.map((p) => `${p.label}: ${p.n}`).join(", ")}>
      {parts.map((p) => <div key={p.key} style={{ flex: `${p.n} 1 0`, background: p.color }} />)}
    </div>
  );
}

// Club Foundation (MCR) table: each of the 5 contribution metrics on its own row, with the SHARED
// Annual Fund Goal Amount (Target) and Goal % Achieved shown on every row. The Goal Amount / %
// inputs across the rows all bind to the SAME field id, so they hold one value and edit together.
function ClubFoundationTable({
  fields, buffers, onText, editable,
}: {
  fields: GoalFieldWithValueDto[];
  buffers: Record<number, FieldBuffer>;
  onText: (fieldId: number, v: string) => void;
  editable: boolean;
}) {
  const plainLabels = useContext(PlainLabelsContext);
  const byKey = (k: string) => fields.find((f) => f.fieldKey === k);
  const goalAmount = byKey("club_af_goal_amount");
  const pct = byKey("club_goal_pct_achieved");
  const metrics = ["club_af_per_capita", "club_annual_fund_ytd", "club_polioplus_ytd", "club_other_funds_ytd", "club_endowment_ytd", "club_total_ytd"]
    .map(byKey).filter(Boolean) as GoalFieldWithValueDto[];
  if (!goalAmount || !pct) return null;

  const goalEditable = editable && isFieldEditable(goalAmount);
  const pctEditable = editable && isFieldEditable(pct);

  const numCell = (value: string, disabled: boolean, prefix: string | null, suffix: string | null, onChange?: (v: string) => void) => (
    <div className="relative">
      {prefix && <span className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary text-body-regular">{prefix}</span>}
      <input
        type="text" inputMode="decimal" value={value} disabled={disabled}
        onChange={(e) => {
          if (!onChange) return;
          const raw = e.target.value.replace(/[^\d.]/g, "");
          const parts = raw.split(".");
          onChange(parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : raw);
        }}
        className={`w-full ${prefix ? "pl-6" : "pl-2.5"} ${suffix ? "pr-7" : "pr-2.5"} py-1.5 text-body-regular border border-border-button-default rounded-lg focus:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1 disabled:bg-background-secondary-default disabled:text-text-secondary`}
        placeholder={disabled ? "–" : "0"}
      />
      {suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary text-body-regular">{suffix}</span>}
    </div>
  );

  const goalVal = buffers[goalAmount.fieldId]?.text ?? "";
  const pctVal = buffers[pct.fieldId]?.text ?? "";

  return (
    <div className="overflow-x-auto">
      <h4 className="text-caption-1-medium uppercase tracking-wide text-text-secondary mb-2">Annual Fund &amp; Contributions</h4>
      <table className="w-full min-w-[560px] border-separate border-spacing-y-2">
        <thead>
          <tr className="text-caption-1-medium uppercase tracking-wide text-text-tertiary">
            <th className="text-left font-medium px-2 w-1/3">Annual Fund Goal Amount <span className="normal-case text-text-tertiary">(Target)</span></th>
            <th className="text-left font-medium px-2 w-1/3">Contribution</th>
            <th className="text-left font-medium px-2 w-1/3">Goal % Achieved</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => {
            const mPrefix = m.dataType === "Currency" ? (m.unit || "$") : null;
            const mSuffix = m.dataType === "Percentage" ? "%" : null;
            return (
              <tr key={m.fieldId} className="align-top">
                <td className="px-2">{numCell(goalVal, !goalEditable, "$", null, (v) => onText(goalAmount.fieldId, v))}</td>
                <td className="px-2">
                  <div className="text-caption-1-medium text-text-secondary mb-1">{plainLabels ? plainLabel(m.fieldLabel) : m.fieldLabel}</div>
                  {numCell(buffers[m.fieldId]?.text ?? "", true, mPrefix, mSuffix)}
                </td>
                <td className="px-2">{numCell(pctVal, !pctEditable, null, "%", (v) => onText(pct.fieldId, v))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Summary "how is this calculated?": an (i) icon that toggles a plain-language breakdown of the
// Summary formulas, using the current field values so the numbers are concrete.
function SummaryInfo({ fields }: { fields: GoalFieldWithValueDto[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  // Close when clicking anywhere outside the icon/popover (or pressing Escape).
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const val = (k: string) => {
    const f = fields.find((x) => x.fieldKey === k);
    return f?.numericValue != null ? Number(f.numericValue) : 0;
  };
  const clubsBaseline = val("total_clubs");
  const clubsAchieved = val("new_clubs_achieved");
  const membersBaseline = val("total_members");
  const membersAchieved = val("new_members_achieved");
  const womenBaseline = val("existing_women_members");
  const womenAchieved = val("new_women_members_achieved");
  const newClubs = Math.max(0, clubsAchieved - clubsBaseline);
  const netGrowth = Math.max(0, membersAchieved - membersBaseline);
  const newWomen = Math.max(0, womenAchieved - womenBaseline);
  // Only explain the rows this page shows (the club page has no Total New Clubs).
  const has = (k: string) => fields.some((x) => x.fieldKey === k);
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="How is this calculated?"
        className="text-text-primary hover:text-text-primary"
      >
        <Info size={15} />
      </button>
      {open && (
        <div className="absolute left-5 top-0 z-20 w-72 rounded-lg border border-border-button-default bg-background-primary-default p-3 text-caption-1-medium text-text-secondary shadow-lg">
          <div className="font-semibold text-text-primary mb-1.5">How the Summary is calculated</div>
          <div className="space-y-1.5">
            {has("total_new_clubs") && (
            <div><span className="font-medium">Total New Clubs</span> = Clubs Achieved − Clubs as on July 1st<br />
              <span className="text-text-tertiary">= {clubsAchieved} − {clubsBaseline} = {newClubs}</span></div>
            )}
            {has("total_membership_net_growth") && (
            <div><span className="font-medium">Total Membership Net Growth</span> = Members Achieved − Members as on July 1st<br />
              <span className="text-text-tertiary">= {membersAchieved} − {membersBaseline} = {netGrowth}</span></div>
            )}
            {has("new_club_members_computed") && (
            <div><span className="font-medium">Total New women members</span> = Women Achieved − Women as on July 1st<br />
              <span className="text-text-tertiary">= {womenAchieved} − {womenBaseline} = {newWomen}</span></div>
            )}
          </div>
          <div className="mt-2 text-caption-1-medium text-text-tertiary">Actual added from July 1st to date (Achieved − July 1st count).</div>
        </div>
      )}
    </span>
  );
}

// Public Image "Suggestions": a dynamic Add/Delete list backed by the 10 pi_suggestion_* slots.
// Shows one textarea per used slot (min 1 when editable), an Add button up to 10, and a Delete
// per row that clears it and compacts the rest up. Read-only view lists the filled ones only.
function SuggestionsList({
  fields, buffers, onText, onManyText, editable, markEmpty = false,
}: {
  fields: GoalFieldWithValueDto[];
  buffers: Record<number, FieldBuffer>;
  onText: (fieldId: number, v: string) => void;
  onManyText: (updates: Record<number, string>) => void;
  editable: boolean;
  markEmpty?: boolean;
}) {
  // fields arrive in SortOrder (slot 1..10). Value per slot from the buffer.
  const slots = fields;
  const valueAt = (i: number) => buffers[slots[i].fieldId]?.text ?? "";
  // Show every box up to the LAST filled one (not just "how many are filled"), so a suggestion saved
  // after a blank box is never hidden on reload.
  const filledCount = slots.reduce((n, s, i) => ((buffers[s.fieldId]?.text ?? "").trim() !== "" ? i + 1 : n), 0);

  const [visible, setVisible] = useState(Math.max(1, filledCount));
  useEffect(() => {
    // Never show fewer rows than are actually filled; never exceed the slot count.
    setVisible((v) => Math.min(slots.length, Math.max(v, filledCount, 1)));
  }, [filledCount, slots.length]);

  // Read-only: just list the non-empty suggestions.
  if (!editable) {
    const filled = slots.map((s, i) => ({ s, v: valueAt(i) })).filter((x) => x.v.trim() !== "");
    if (filled.length === 0) return <div className={`my-2 py-2 px-2.5 text-body-regular text-text-tertiary rounded-lg ${markEmpty ? "border-2 border-border-error-default" : ""}`}>–</div>;
    return (
      <ol className="list-decimal pl-5 py-2 space-y-1.5">
        {filled.map(({ s, v }) => <li key={s.fieldId} className="text-body-regular text-text-primary leading-snug">{v}</li>)}
      </ol>
    );
  }

  const shownCount = Math.min(slots.length, Math.max(visible, filledCount, 1));

  function handleDelete(idx: number) {
    // Shift every value after idx up one slot; clear the last.
    const updates: Record<number, string> = {};
    for (let i = idx; i < slots.length; i++) {
      updates[slots[i].fieldId] = i + 1 < slots.length ? (buffers[slots[i + 1].fieldId]?.text ?? "") : "";
    }
    onManyText(updates);
    setVisible((v) => Math.max(1, v - 1));
  }

  return (
    <div className="py-2 space-y-2">
      {Array.from({ length: shownCount }).map((_, i) => (
        <div key={slots[i].fieldId} className="flex items-start gap-2">
          <span className="text-caption-1-medium text-text-tertiary pt-2 w-5 shrink-0">{i + 1}.</span>
          <textarea
            rows={2}
            value={valueAt(i)}
            onChange={(e) => onText(slots[i].fieldId, e.target.value)}
            placeholder="Enter a Public Image activity suggestion..."
            className={`flex-1 px-2.5 py-1.5 text-body-regular rounded-lg focus:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1 resize-y ${
              markEmpty && valueAt(i).trim() === "" ? "border-2 border-border-error-default" : "border border-border-button-default"}`}
          />
          <button
            type="button"
            onClick={() => handleDelete(i)}
            title="Remove this suggestion"
            className="mt-1 p-1.5 text-text-tertiary hover:text-text-error-primary hover:bg-background-secondary-default rounded-lg"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {shownCount < slots.length && (() => {
        // A new box can be added only once the last one is filled: no blank gaps between suggestions.
        const lastEmpty = valueAt(shownCount - 1).trim() === "";
        return (
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <button
              type="button"
              onClick={() => setVisible((v) => Math.min(slots.length, v + 1))}
              disabled={lastEmpty}
              className="inline-flex items-center gap-1 text-caption-1-medium text-text-primary hover:text-text-primary disabled:text-text-tertiary disabled:cursor-not-allowed"
            >
              <Plus size={14} /> Add suggestion
            </button>
            {lastEmpty && <span className="text-caption-1-medium text-text-tertiary">Fill suggestion {shownCount} before adding another.</span>}
          </div>
        );
      })()}
      <div className="text-caption-1-medium text-text-tertiary">Up to {slots.length} suggestions.</div>
    </div>
  );
}

// Public Image "Other Points": when Club Website / Club Social Media is set to YES, list the club's
// actual saved website URL / social-media links (clickable, read-only) from the club-website tables –
// one source of truth. Listing only for now (no add/edit here).
function ClubPublicImageLinks({ clubId, kind }: { clubId: number; kind: "website" | "social" }) {
  const [loading, setLoading] = useState(true);
  const [websiteUrl, setWebsiteUrl] = useState<string | null>(null);
  const [links, setLinks] = useState<ClubSocialLink[]>([]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const p = kind === "website"
      ? getClubWebsiteStatus(clubId).then((s) => { if (alive) setWebsiteUrl(s.visitUrl ?? null); })
      : getClubSocialLinks(clubId).then((rows) => { if (alive) setLinks((rows || []).filter((r) => r.isActive && (r.linkUrl || "").trim() !== "")); });
    p.catch(() => { /* leave empty */ }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [clubId, kind]);

  const norm = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

  return (
    <div className="mt-1 mb-3 ml-1 pl-3 border-l-2 border-border-button-default">
      {loading ? (
        <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-tertiary"><Loader2 size={12} className="animate-spin" /> Loading…</span>
      ) : kind === "website" ? (
        websiteUrl ? (
          <a href={norm(websiteUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary hover:underline break-all">
            <Globe size={13} /> {websiteUrl} <ExternalLink size={11} />
          </a>
        ) : <span className="text-caption-1-medium text-text-tertiary">No club website saved yet.</span>
      ) : (
        links.length > 0 ? (
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <a key={l.id} href={norm(l.linkUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary hover:underline break-all">
                <Link2 size={13} /> <span className="font-semibold text-text-secondary">{l.platform}:</span> {l.linkUrl} <ExternalLink size={11} />
              </a>
            ))}
          </div>
        ) : <span className="text-caption-1-medium text-text-tertiary">No social media links saved yet.</span>
      )}
    </div>
  );
}

// One box of the new design (user 2026-10-29): label on top, value or input below. The RAG bands
// get their colour as a top edge.
function FieldRow({ label, accent, children }: { label: string; alignTop?: boolean; accent?: string; children: ReactNode }) {
  const plain = useContext(PlainLabelsContext);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-caption-1-medium leading-snug text-text-tertiary">
        {accent && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: accent }} />}
        {plain ? plainLabel(label) : label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function GoalFieldInput({
  field, buffer, disabled, onText, onBool, warn, asOn, markEmpty = false,
}: {
  field: GoalFieldWithValueDto;
  buffer: FieldBuffer | undefined;
  disabled: boolean;
  onText: (v: string) => void;
  onBool: (v: boolean) => void;
  achieved?: number | null;
  warn?: string;
  asOn?: string; // "31 Aug 2026": appended to an "Achieved" field's label when month-wise data exists
  markEmpty?: boolean;
}) {
  const buf = buffer ?? { text: "", bool: false };
  // Red border on a District Admin input field left blank or 0 (user 2026-10-16) - locked or not;
  // read-only fields (July 1st, imported Achieved, %) are never marked. YES/NO always has one side
  // chosen, so it is never marked.
  const isEmpty = markEmpty && (buf.text.trim() === "" || Number(buf.text) === 0);
  // Show the month-wise "as on" date in brackets on the Achieved row(s): "Achieved (as on 31 Aug 2026)".
  const isAchievedRow = field.fieldLabel.replace(/^[^A-Za-z]+/, "").trim().toLowerCase() === "achieved" || field.fieldKey.endsWith("_achieved");
  const label = asOn && isAchievedRow ? `${field.fieldLabel} (as on ${asOn})` : field.fieldLabel;

  // Boolean → YES / NO toggle on the right (selected = blue, other = grey).
  if (field.dataType === "Boolean") {
    return (
      <FieldRow label={label}>
        <SegmentedControl aria-label={label} isDisabled={disabled} selectedKeys={[buf.bool ? "yes" : "no"]}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) onBool(k === "yes"); }}>
          <SegmentedControlItem id="yes">Yes</SegmentedControlItem>
          <SegmentedControlItem id="no">No</SegmentedControlItem>
        </SegmentedControl>
      </FieldRow>
    );
  }

  // Text → textarea on the right.
  if (field.dataType === "Text") {
    return (
      <FieldRow label={label} alignTop>
        <textarea
          rows={2}
          value={buf.text}
          disabled={disabled}
          onChange={(e) => onText(e.target.value)}
          placeholder={disabled ? "" : "Enter text..."}
          className={`w-full px-3 py-2 text-body-regular rounded-lg bg-background-primary-default focus:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1 disabled:bg-background-secondary-default disabled:text-text-secondary resize-y ${
            markEmpty && buf.text.trim() === "" ? "border-2 border-border-error-default" : "border border-border-button-default"}`}
        />
      </FieldRow>
    );
  }

  // Integer / Decimal / Percentage / Currency: a right-aligned box; grey when read-only.
  const isCurrency = field.dataType === "Currency";
  const isPercentage = field.dataType === "Percentage";
  const rag = RAG_BANDS.find((b) => b.key === field.fieldKey);
  // Read-only boxes show the figure itself (with commas); a box you type in stays a plain input.
  if (disabled && !warn && !isEmpty) {
    const n = buf.text.trim() === "" ? null : Number(buf.text);
    const shown = n == null || !Number.isFinite(n) ? buf.text
      : n.toLocaleString(appLocale(), { maximumFractionDigits: 2 });
    return (
      <FieldRow label={label} accent={rag?.color}>
        <div className="text-body-medium tabular-nums text-text-primary wrap-break-word">
          {shown !== "" && <>{isCurrency && "$"}{shown}{isPercentage && "%"}</>}
        </div>
        {isPercentage && <PctBar value={n} />}
      </FieldRow>
    );
  }
  return (
    <FieldRow label={label} accent={rag?.color}>
      <Input
        aria-label={label}
        inputMode="decimal"
        value={buf.text}
        isDisabled={disabled}
        isInvalid={!!warn || isEmpty}
        errorMessage={warn}
        leadingAddon={isCurrency ? <span className="text-text-tertiary">$</span> : undefined}
        fieldClassName="[&_input]:text-end [&_input]:tabular-nums"
        placeholder={disabled ? "" : isPercentage ? "0 %" : "0"}
        onChange={(v) => {
          const raw = v.replace(/[^\d.]/g, "");
          const parts = raw.split(".");
          onText(parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : raw);
        }}
      />
    </FieldRow>
  );
}

// Progress bar under a "Percentage Achieved" box (no 100% cap on the figure; the bar stops at full).
function PctBar({ value }: { value: number | null }) {
  const v = value != null && Number.isFinite(value) ? Math.max(0, value) : 0;
  return <AgProgress value={Math.min(v, 100)} tone={v >= 100 ? "navy" : "blue"} label={`${Math.round(v)}% achieved`} />;
}
