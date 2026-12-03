"use client";

// District Admin fork (AG design, 3 Dec) of components/dashboard/DistrictAwardsModule for District Set Goals
// (Questions tab) and RCC & District Goals (District Goals tab). Same state, API calls, permissions, dialogs and
// confirmations; only the page body is redrawn (KPI line, section switcher, AgTables). The shared module stays for
// club admin / super admin callers.

import DOMPurify from "dompurify";

/**
 * DistrictAwardsModule — reusable full District Awards admin module.
 *
 * Renders the 5-tab management UI (Categories, Description, Auto Questions,
 * Manual Questions, Club Points) that used to live in the V2 standalone page.
 * Now consumed by both:
 *   - /districts/[id]/citation/v2  (standalone admin page with SectionHeader)
 *   - /district-admin-dashboard/egovernance  (District Awards sub-tab)
 *
 * Does NOT render an outer page header or back navigation — the host page
 * owns those. It DOES own the year picker, the 4-KPI strip, the tab bar,
 * all tab bodies, and all dialogs.
 *
 * Integer-only inputs (step="1" + intOnly strip) and integer-only displays
 * (fmtInt / Math.round) — no decimals anywhere.
 */

import { startTransition, useState, useEffect, useMemo, useRef } from "react";
import { RiAddLine, RiArrowGoBackLine, RiArrowLeftLine, RiDeleteBinLine, RiDraggable, RiEyeLine, RiPencilLine } from "@remixicon/react";
import { Button as BButton } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgKpi, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { ClubAvatar } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";
import { plainActivities } from "@/components/goal-flow/common";
import RccSetPointsTab from "@/components/goal-flow/RccSetPointsTab";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import "react-quill-new/dist/quill.snow.css";
import { fileTimestamp } from "@/lib/dateUtils";

import { useClubGoalPercents, fmtGoalPct } from "@/components/awards/GoalAchievement";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

const CITATION_DESC_MAX_CHARS = 1000;
const citationQuillModules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link", "clean"],
  ],
};

function citationPlainTextLength(html: string): number {
  if (typeof window === "undefined" || !html) return 0;
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || "").length;
}

import {
  getRotaryYears, getCitationAvailableYears,
  getDistrictAwardsConfig, setDistrictAwardsConfig,
  getCitationCategoriesByDistrict, createCitationCategory, updateCitationCategory, deleteCitationCategory,
  getCitationDescription, saveCitationDescription,
  getCitationAutoQuestions, createCitationAutoQuestion, updateCitationAutoQuestion, deleteCitationAutoQuestion,
  getCitationActivities, getCitationMeetingTypes, getCitationAreaOfFocus,
  getCitationManualCriteria, createCitationManualCriteria, updateCitationManualCriteria, deleteCitationManualCriteria,
  getCitationClubPoints, downloadCitationClubReport, downloadCitationSingleClubReport,
  getAwardsClearStatus, clearAwardsPoints, restoreAwardsPoints, type AwardsClearStatus,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import AllQuestionsTab, { type RccPointItem, type OrderItem, withPlain, RCC_CATEGORY_ORDER } from "@/components/goal-flow/AllQuestionsTab";
import { RCC_SAME_ACTIVITY, sameRccGoal, sameText, DSG_ALL_QUESTIONS_ONLY } from "@/lib/dsgRccDuplicates";
import { apiClient } from "@/services/goalFlowApi";
import { Input } from "@/components/base/input/input";
import { Switch } from "@/components/base/switch/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, RotateCcw } from "@/components/icons";
import { ClubCitationV2View } from "@/app/clubs/[id]/citation/v2/view";
import { fmtInt } from "@/components/dashboard/formatters";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

// Integer-only onChange guard for number inputs.
const intOnly = (v: string) => v.replace(/[.,]/g, "").replace(/[^\d-]/g, "");

// Whole-number box (BoardUI): same intOnly guard as before.
function IntField({ label, value, onChange, hint, className }: { label: string; value: any; onChange: (v: string) => void; hint?: string; className?: string }) {
  return <Input label={label} hint={hint} type="number" inputMode="numeric" className={className} inputClassName="text-end tabular-nums"
    value={value == null ? "" : String(value)} onChange={(v) => onChange(intOnly(v))} />;
}

// BoardUI select on a string value ("" = nothing picked yet), full width in the form grid.
function FormSelect({ label, value, onChange, placeholder = "Select", children }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; children: React.ReactNode }) {
  return (
    <BSelect label={label} placeholder={placeholder} className="w-full" triggerClassName="w-full" selectedKey={value || null}
      onSelectionChange={(k) => { if (k != null) onChange(String(k)); }}>
      {children}
    </BSelect>
  );
}

function BonusFieldsInner({ form, setField }: { form: any; setField: (f: string, v: any) => void }) {
  return (
    <div className="space-y-3 rounded-2lg bg-background-secondary-default p-3">
      <Switch isSelected={!!form.isBonus} onChange={v => setField("isBonus", v)}>Bonus</Switch>
      {form.isBonus && (
        <div className="grid gap-3 sm:grid-cols-3">
          <IntField label="Bonus points" value={form.bonusPoints} onChange={v => setField("bonusPoints", v)} />
          <IntField label="Min for bonus" value={form.minBonus} onChange={v => setField("minBonus", v)} />
          <IntField label="Max for bonus" value={form.maxBonus} onChange={v => setField("maxBonus", v)} />
        </div>
      )}
    </div>
  );
}

// rotarySections (new "RCC & District Goals" page only, user 2026-11-16): the Category dropdown of a new
// question also lists these Rotary.org section names; picking one the district does not have yet creates
// it as a category of the year on Add. E-Governance passes nothing, so it is unchanged.
const RCC_PREFIX = "rcc:";
// Goal % bands of components/awards/GoalAchievement goalRagClass, as BoardUI chip colours.
const ragColor = (p: number | null): ChipColor => p == null ? "neutral" : p <= 10 ? "rose" : p <= 25 ? "yellow" : p <= 50 ? "orange" : p <= 100 ? "blue" : "purple";

// fetchEntryLabels: "Auto Fetch" / "Manual Entry" names - District Set Goals only (user 2026-11-18); District Awards unchanged.
// rccPointsTab: District Set Goals only (user 2026-11-23) - "RCC Set Points" tab before Auto Fetch Question; District Awards unchanged.
export type AwardsStats = { categories: number; auto: number; manual: number; clubs: number; enabled: boolean };
// hideLead + onStats: RCC & District Goals only (3 Dec) - the page hero shows the four counts, so the lead card keeps
// only the status and the section switch. Other callers are unchanged.
export default function DistrictAwardsModule({ districtId, rotarySections, fetchEntryLabels, rccPointsTab, hideLead, onStats }: {
  districtId: number; rotarySections?: string[]; fetchEntryLabels?: boolean; rccPointsTab?: boolean;
  hideLead?: boolean; onStats?: (s: AwardsStats) => void;
}) {
  const fe = !!fetchEntryLabels;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const canManage = isSuperAdmin || isAdmin;
  // Year-wise rights. Folded into canEdit below rather than canManage, because
  // the year is not known this early — canManage is only ever used to build it.
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(
    () => districtYearRights(user?.scopedRoles, districtId),
    [user?.scopedRoles, districtId],
  );
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));
  // District Set Goals with the single All Questions tab: it opens first; the hidden tabs fall back to it.
  const dsgOneTab = !!rccPointsTab && DSG_ALL_QUESTIONS_ONLY;
  const urlTab = searchParams.get("tab");
  const initialTab = dsgOneTab && (!urlTab || ["rcc_points", "auto", "manual"].includes(urlTab)) ? "all_questions" : urlTab || "categories";

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // District Awards activation (per district+year). Default DISABLED — a SuperAdmin must enable it.
  // When disabled, clubs are read-only (enforced on the API); configuring categories/questions is
  // always allowed. The disabled notice names the District + Year.
  const [awardsEnabled, setAwardsEnabled] = useState(true);
  const [togglingAwards, setTogglingAwards] = useState(false);
  // SuperAdmin-only "Clear all clubs points" (+ Restore) for this district+year.
  const [clearStatus, setClearStatus] = useState<AwardsClearStatus | null>(null);
  const [clearing, setClearing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);

  // Year — follows the GLOBAL rotary year (?yearId= in the URL). Add/edit/delete
  // are allowed for the CURRENT and FUTURE years, but NOT past years.
  const [allYears, setAllYears] = useState<any[]>([]);
  const [yearsMeta, setYearsMeta] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [currentYearId, setCurrentYearId] = useState<number | null>(null);
  const isCurrentYear = selectedYearId === currentYearId;
  // Each club's Goal Setting % next to its award points - view only (user 2026-11-10).
  const clubGoals = useClubGoalPercents(districtId, selectedYearId);
  // Start-year from a "2025-26" label; used to classify selected vs current year.
  const startYearOf = (y: any): number => { const m = /(\d{4})/.exec(String(y?.yearLabel || y?.YearLabel || "")); return m ? Number(m[1]) : 0; };
  const selMeta = yearsMeta.find((y: any) => y.id === selectedYearId);
  const curMeta = yearsMeta.find((y: any) => y.isCurrent);
  const isPastYear = !!(selMeta && curMeta && startYearOf(selMeta) < startYearOf(curMeta));
  // Edit permission: manager AND not a past year (current + future allowed)
  // AND an admin for the year on screen. Awards categories, questions and
  // criteria are stored per district + year, so the year decides.
  const holdsSelectedYear = canEditYear(rights, selectedYearId ?? undefined, isSuperAdmin);
  const canEdit = canManage && !isPastYear && holdsSelectedYear;

  // Categories
  const [categories, setCategories] = useState<any[]>([]);
  const [catDialogOpen, setCatDialogOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<any>(null);
  const [catName, setCatName] = useState("");
  const [catSort, setCatSort] = useState("0");
  const [catSaving, setCatSaving] = useState(false);
  const [deleteCat, setDeleteCat] = useState<any>(null);

  // Description
  const [descHtml, setDescHtml] = useState("");
  const [descSaving, setDescSaving] = useState(false);

  // Auto Questions
  const [autoQuestions, setAutoQuestions] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [autoDialogOpen, setAutoDialogOpen] = useState(false);
  const [editingAuto, setEditingAuto] = useState<any>(null);
  const [autoForm, setAutoForm] = useState<any>({ categoryId: "", activityId: "", points: "", perUnit: "1", isBonus: false, bonusPoints: "", minBonus: "", maxBonus: "", sortOrder: "0", subItems: [] });
  const [autoSaving, setAutoSaving] = useState(false);
  const [deleteAuto, setDeleteAuto] = useState<any>(null);

  // Sub-item helpers for auto
  const [meetingTypes, setMeetingTypes] = useState<any[]>([]);
  const [subItemData, setSubItemData] = useState<Record<number, any>>({});

  // Manual
  const [manualCriteria, setManualCriteria] = useState<any[]>([]);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [editingManual, setEditingManual] = useState<any>(null);
  const [manualForm, setManualForm] = useState<any>({ categoryId: "", criteriaName: "", sortOrder: "0", subCriteria: [] });
  const [manualSaving, setManualSaving] = useState(false);
  const [deleteManual, setDeleteManual] = useState<any>(null);

  // District Goals (rotarySections, user 2026-11-17): the 4 Rotary.org sections are the district's default
  // categories - created for the year when missing (once per district + year), shown without Edit / Delete.
  const [catsLoadedFor, setCatsLoadedFor] = useState<number | null>(null);
  const seededRef = useRef<string | null>(null);
  const isRotarySection = (name: string) =>
    !!rotarySections?.some((n) => n.toLowerCase() === (name || "").trim().toLowerCase());
  useEffect(() => {
    if (!rotarySections || !canEdit || !selectedYearId || catsLoadedFor !== selectedYearId) return;
    const key = `${districtId}-${selectedYearId}`;
    if (seededRef.current === key) return;
    const missing = rotarySections.filter((n) => !categories.some((c: any) => (c.categoryName || "").trim().toLowerCase() === n.toLowerCase()));
    seededRef.current = key;
    if (missing.length === 0) return;
    (async () => {
      for (const n of missing) {
        try { await createCitationCategory(districtId, { yearId: selectedYearId, categoryName: n, sortOrder: rotarySections.indexOf(n) + 1 }); }
        catch { /* shown again next time the page opens */ }
      }
      fetchCategories();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotarySections, canEdit, selectedYearId, catsLoadedFor, categories, districtId]);

  // Rotary.org sections the district has no category for yet (shown first in the Category dropdown).
  const missingSections = (rotarySections ?? []).filter(
    (n) => !categories.some((c: any) => (c.categoryName || "").trim().toLowerCase() === n.toLowerCase()));
  const sectionItems = missingSections.map((n) => <BSelectItem key={RCC_PREFIX + n} id={RCC_PREFIX + n} textValue={rccPointsTab ? withPlain(n) : n}>{rccPointsTab ? withPlain(n) : n}</BSelectItem>);
  // The chosen category id; a Rotary.org section not yet a category is created first.
  const resolveCategoryId = async (value: string): Promise<number> => {
    if (!value.startsWith(RCC_PREFIX)) return Number(value);
    const name = value.slice(RCC_PREFIX.length);
    const res: any = await createCitationCategory(districtId, { yearId: selectedYearId, categoryName: name, sortOrder: (rotarySections ?? []).indexOf(name) + 1 });
    fetchCategories();
    return Number(res?.id);
  };
  const categoryNameOf = (value: string) => value.startsWith(RCC_PREFIX) ? value.slice(RCC_PREFIX.length)
    : categories.find((c: any) => String(c.id) === value)?.categoryName || "";

  // Club Points
  const [clubPoints, setClubPoints] = useState<any[]>([]);
  const [clubPointsLoading, setClubPointsLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [viewingClubId, setViewingClubId] = useState<number | null>(null);
  const [downloadingClubId, setDownloadingClubId] = useState<number | null>(null);
  // Inline club-citation view (instead of navigating away — keeps the page's KPI
  // cards + tab bar mounted so only this panel refreshes, no full-page flash).
  const [viewClub, setViewClub] = useState<{ id: number; name: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [years, avYears] = await Promise.all([getRotaryYears(), getCitationAvailableYears(districtId)]);
        const current = years.find((y: any) => y.isCurrent);
        setCurrentYearId(current?.id || null);
        setYearsMeta(years);
        const list: any[] = [...avYears];
        if (current && !list.find((y: any) => y.id === current.id)) list.unshift(current);
        if (list.length === 0) list.push(...(current ? [current] : years.slice(0, 1)));
        setAllYears(list);
        // Follow the GLOBAL rotary year from the URL (?yearId=) when present & valid;
        // otherwise default to the current year.
        const urlY = Number(searchParams.get("yearId")) || 0;
        const validUrlY = urlY && years.some((y: any) => y.id === urlY) ? urlY : null;
        setSelectedYearId(validUrlY ?? (current?.id ?? (list[0]?.id ?? null)));
      } catch { setErrorMessage("Failed to load."); }
      finally { setLoading(false); }
    })();
  }, [districtId]);

  // District Set Goals only (user 2026-11-26): the RCC questions of the year (built in for every district) - used by the
  // "All Questions" tab and to stop duplicates of an RCC goal in Auto / Manual questions.
  const [rccItems, setRccItems] = useState<RccPointItem[] | null>(null);
  const [rccCanEdit, setRccCanEdit] = useState(false);
  const fetchRccItems = async () => {
    if (!rccPointsTab || !selectedYearId) return;
    try {
      const r = await apiClient.get(`/api/goal-flow/district-set-goals/district/${districtId}/rcc-points`, { params: { yearId: selectedYearId } });
      setRccItems(r.data.items); setRccCanEdit(!!r.data.canEdit);
    } catch { setRccItems([]); }
  };
  useEffect(() => { fetchRccItems(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [rccPointsTab, districtId, selectedYearId]);
  const rccTitles = (rccItems ?? []).map((x) => x.title);
  // Auto questions the same as an RCC goal are not offered in District Set Goals (the one being edited stays).
  const autoActivities = rccPointsTab
    ? activities.filter((a: any) => !(a.id in RCC_SAME_ACTIVITY) || String(a.id) === String(editingAuto?.activityId ?? ""))
    : activities;
  const showAllQuestions = !!rccPointsTab && (isSuperAdmin || DSG_ALL_QUESTIONS_ONLY);

  // Not offered (user 2026-11-18): Annual Fund (16) / PolioPlus (17) are RCC goals; CSR with RFI (22) / New Clubs (23) are district-only (Disha).
  useEffect(() => { getCitationActivities().then((a: any[]) => setActivities(plainActivities(a.filter((x) => ![16, 17, 22, 23].includes(x.id))))).catch(() => {}); getCitationMeetingTypes().then(setMeetingTypes).catch(() => {}); }, []);

  // Follow the global rotary year: when the URL ?yearId= changes, switch to it.
  useEffect(() => {
    const urlY = Number(searchParams.get("yearId")) || 0;
    if (urlY && yearsMeta.some((y: any) => y.id === urlY) && urlY !== selectedYearId) setSelectedYearId(urlY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, yearsMeta]);

  useEffect(() => {
    if (!selectedYearId) return;
    if (activeTab === "categories") fetchCategories();
    if (activeTab === "description") fetchDescription();
    if (activeTab === "auto") fetchAutoQuestions();
    if (activeTab === "manual") fetchManualCriteria();
    if (activeTab === "club_points") fetchClubPoints();
    if (activeTab === "all_questions") { fetchCategories(); fetchAutoQuestions(); fetchManualCriteria(); fetchRccItems(); }
    // Always fetch all so KPI tile counts display real values.
    if (categories.length === 0) fetchCategories();
    if (autoQuestions.length === 0) fetchAutoQuestions();
    if (manualCriteria.length === 0) fetchManualCriteria();
    if (clubPoints.length === 0) fetchClubPoints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYearId, activeTab]);

  const fetchCategories = async () => { try { setCategories(await getCitationCategoriesByDistrict(districtId, selectedYearId!)); setCatsLoadedFor(selectedYearId); } catch {} };
  const fetchDescription = async () => { try { const d = await getCitationDescription(districtId, selectedYearId!); setDescHtml(d.descriptionHtml || ""); } catch {} };
  const fetchAutoQuestions = async () => { try { setAutoQuestions(plainActivities(await getCitationAutoQuestions(districtId, selectedYearId!))); } catch {} };
  const fetchManualCriteria = async () => { try { setManualCriteria(await getCitationManualCriteria(districtId, selectedYearId!)); } catch {} };
  const fetchClubPoints = async () => { setClubPointsLoading(true); try { setClubPoints(await getCitationClubPoints(districtId, selectedYearId!)); } catch {} finally { setClubPointsLoading(false); } };

  // Load the District Awards activation flag whenever the district / selected year changes.
  useEffect(() => {
    let cancelled = false;
    if (!districtId || !selectedYearId) return;
    getDistrictAwardsConfig(districtId, selectedYearId)
      .then((c) => { if (!cancelled) setAwardsEnabled(c.isEnabled); })
      .catch(() => { if (!cancelled) setAwardsEnabled(true); });
    return () => { cancelled = true; };
  }, [districtId, selectedYearId]);

  // SuperAdmin-only: flip the activation flag for this district+year.
  const toggleAwards = async (next: boolean) => {
    if (!isSuperAdmin || !selectedYearId) return;
    setTogglingAwards(true);
    try {
      await setDistrictAwardsConfig(districtId, selectedYearId, next);
      setAwardsEnabled(next);
      setSuccessMessage(next ? "District Awards enabled: clubs can enter points." : "District Awards disabled: clubs are now read-only.");
    } catch {
      setErrorMessage("Failed to update District Awards status.");
    } finally {
      setTogglingAwards(false);
    }
  };

  // SuperAdmin-only: load the Clear/Restore status for this district+year.
  useEffect(() => {
    if (!isSuperAdmin || !districtId || !selectedYearId) { setClearStatus(null); return; }
    let cancelled = false;
    getAwardsClearStatus(districtId, selectedYearId)
      .then((s) => { if (!cancelled) setClearStatus(s); })
      .catch(() => { if (!cancelled) setClearStatus(null); });
    return () => { cancelled = true; };
  }, [isSuperAdmin, districtId, selectedYearId]);

  const refreshClearStatus = () => {
    if (!isSuperAdmin || !selectedYearId) return;
    getAwardsClearStatus(districtId, selectedYearId).then(setClearStatus).catch(() => {});
  };

  // Clear ALL clubs' district-award points for this district+year (backup + email + soft-delete, server-side).
  const doClearPoints = async () => {
    if (!selectedYearId) return;
    setClearing(true);
    try {
      const r = await clearAwardsPoints(districtId, selectedYearId);
      setShowClearConfirm(false);
      setSuccessMessage(`${r.message}${(r.emailedTo?.length ?? 0) > 0 ? ` Emailed to: ${r.emailedTo.join(", ")}.` : " (No DG / District Admin email was found to notify.)"}`);
      refreshClearStatus();
      fetchClubPoints();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to clear club points.");
    } finally { setClearing(false); }
  };

  // Restore the most recent cleared batch for this district+year.
  const doRestorePoints = async () => {
    if (!selectedYearId) return;
    setRestoring(true);
    try {
      const r = await restoreAwardsPoints(districtId, selectedYearId);
      setShowRestoreConfirm(false);
      setSuccessMessage(r.message);
      refreshClearStatus();
      fetchClubPoints();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to restore club points.");
    } finally { setRestoring(false); }
  };

  // ── Categories CRUD ──
  const openAddCat = () => { setEditingCat(null); setCatName(""); setCatSort("0"); setCatDialogOpen(true); };
  const openEditCat = (c: any) => { setEditingCat(c); setCatName(c.categoryName); setCatSort(String(c.sortOrder)); setCatDialogOpen(true); };
  const handleSaveCat = async () => {
    if (!catName.trim()) { setErrorMessage("Category name is required."); return; }
    // District Set Goals (user 2026-11-26): Membership / Foundation / Public Image / Youth Service are the RCC categories
    // already in every district (merged on live 2026-11-26) - no second copy.
    if (rccPointsTab) {
      const n = catName.trim().toLowerCase().replace(/\s+/g, " ");
      const same: Record<string, string> = {
        "membership": "Expand Our Reach (Membership)", "membership development": "Expand Our Reach (Membership)",
        "foundation": "Increase Our Impact (Foundation)", "rotary foundation": "Increase Our Impact (Foundation)",
        "the rotary foundation": "Increase Our Impact (Foundation)", "trf": "Increase Our Impact (Foundation)",
        "public image": "Increase Our Ability to Adapt (Public Image)", "public image initiative": "Increase Our Ability to Adapt (Public Image)",
        "youth service": "Enhance Participant Engagement (Youth Service)", "new generation": "Enhance Participant Engagement (Youth Service)",
        "new generation service": "Enhance Participant Engagement (Youth Service)",
      };
      if (same[n]) { setErrorMessage(`"${catName.trim()}" is already a category: ${same[n]}. Add the questions there instead.`); return; }
    }
    setCatSaving(true);
    try {
      if (editingCat) await updateCitationCategory(districtId, editingCat.id, { yearId: selectedYearId, categoryName: catName, sortOrder: Number(catSort) });
      else await createCitationCategory(districtId, { yearId: selectedYearId, categoryName: catName, sortOrder: Number(catSort) });
      setCatDialogOpen(false); fetchCategories(); setSuccessMessage(editingCat ? "Updated." : "Created.");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    finally { setCatSaving(false); }
  };
  const handleDeleteCat = async () => {
    if (!deleteCat) return;
    try { await deleteCitationCategory(districtId, deleteCat.id); fetchCategories(); setSuccessMessage("Deleted."); }
    catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    setDeleteCat(null);
  };

  // ── Description ──
  const handleSaveDesc = async () => {
    if (citationPlainTextLength(descHtml) > CITATION_DESC_MAX_CHARS) {
      setErrorMessage(`Description exceeds the ${CITATION_DESC_MAX_CHARS} character limit. Please shorten it.`);
      return;
    }
    setDescSaving(true);
    try { await saveCitationDescription(districtId, { yearId: selectedYearId, descriptionHtml: descHtml }); setSuccessMessage("Description saved."); }
    catch { setErrorMessage("Failed."); }
    finally { setDescSaving(false); }
  };

  // ── Auto Questions CRUD ──
  const openAddAuto = () => { setEditingAuto(null); setAutoForm({ categoryId: "", activityId: "", points: "", perUnit: "1", isBonus: false, bonusPoints: "", minBonus: "", maxBonus: "", sortOrder: "0", subItems: [] }); setAutoDialogOpen(true); };
  const openEditAuto = async (q: any) => {
    setEditingAuto(q);
    const subs = (q.subItems || []).map((s: any) => ({
      ...s,
      points: String(s.points),
      bonusPoints: String(s.bonusPoints || ""),
      minBonus: String(s.minBonus || ""),
      maxBonus: String(s.maxBonus || ""),
      isBonus: !!s.isBonus,
    }));
    setAutoForm({
      categoryId: String(q.categoryId), activityId: String(q.activityId),
      points: String(q.points), perUnit: String(q.perUnit || 1), isBonus: !!q.isBonus, bonusPoints: String(q.bonusPoints || ""), minBonus: String(q.minBonus || ""), maxBonus: String(q.maxBonus || ""),
      sortOrder: String(q.sortOrder), subItems: subs
    });
    setSubItemData({});
    setAutoDialogOpen(true);

    const actId = String(q.activityId);
    for (let i = 0; i < subs.length; i++) {
      const sub = subs[i];
      if (sub.subItemType && sub.subItemType !== "meeting_type") {
        await loadAofList(i, actId);
      }
    }
  };
  const handleSaveAuto = async () => {
    if (!autoForm.categoryId || !autoForm.activityId) { setErrorMessage("Category and Activity required."); return; }
    // District Set Goals (user 2026-11-26): no duplicates - not an RCC goal, not a question already added.
    if (rccPointsTab) {
      const actId = Number(autoForm.activityId);
      if (actId in RCC_SAME_ACTIVITY && actId !== Number(editingAuto?.activityId)) {
        setErrorMessage(`This question is the same as the RCC goal "${RCC_SAME_ACTIVITY[actId]}". RCC questions are already in every district - set its points in "Points for RCC".`); return;
      }
      const subKey = (subs: any[]) => (subs || []).map((x: any) => `${x.subItemType}:${x.subItemId ?? x.subItemName ?? ""}`).sort().join("|");
      const dup = autoQuestions.find((q: any) => q.id !== editingAuto?.id && Number(q.activityId) === actId && subKey(q.subItems) === subKey(autoForm.subItems));
      if (dup) { setErrorMessage(`"${dup.activityName}" is already added${dup.categoryName ? ` in ${dup.categoryName}` : ""}. Edit that question instead of adding it again.`); return; }
    }
    for (let i = 0; i < autoForm.subItems.length; i++) {
      const s = autoForm.subItems[i];
      if (!s.subItemId && s.subItemType !== "meeting_type") { setErrorMessage(`Sub Item #${i + 1}: Please select a value.`); return; }
      if (s.subItemType === "meeting_type" && !s.subItemName) { setErrorMessage(`Sub Item #${i + 1}: Please select a Meeting Type.`); return; }
      if (!s.points || Number(s.points) <= 0) { setErrorMessage(`Sub Item #${i + 1}: Points is required.`); return; }
    }
    setAutoSaving(true);
    try {
      const payload = {
        yearId: selectedYearId, categoryId: await resolveCategoryId(autoForm.categoryId), activityId: Number(autoForm.activityId),
        points: Number(autoForm.points) || 0, perUnit: Math.max(1, Number(autoForm.perUnit) || 1), isBonus: autoForm.isBonus, bonusPoints: Number(autoForm.bonusPoints) || 0,
        minBonus: Number(autoForm.minBonus) || 0, maxBonus: Number(autoForm.maxBonus) || 0, sortOrder: Number(autoForm.sortOrder) || 0,
        subItems: autoForm.subItems.map((s: any) => ({ id: s.id || 0, subItemType: s.subItemType, subItemId: s.subItemId || null, subItemName: s.subItemName || null,
          points: Number(s.points) || 0, isBonus: s.isBonus, bonusPoints: Number(s.bonusPoints) || 0, minBonus: Number(s.minBonus) || 0, maxBonus: Number(s.maxBonus) || 0 }))
      };
      if (editingAuto) await updateCitationAutoQuestion(districtId, editingAuto.id, payload);
      else await createCitationAutoQuestion(districtId, payload);
      setAutoDialogOpen(false); fetchAutoQuestions(); setSuccessMessage(editingAuto ? "Updated." : "Created.");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    finally { setAutoSaving(false); }
  };
  const handleDeleteAuto = async () => {
    if (!deleteAuto) return;
    try { await deleteCitationAutoQuestion(districtId, deleteAuto.id); fetchAutoQuestions(); setSuccessMessage("Deleted."); }
    catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    setDeleteAuto(null);
  };

  const getModuleKeyFromActivity = (actName: string) => {
    const n = actName.toLowerCase();
    if (n.includes("community")) return "community_service";
    if (n.includes("vocational")) return "vocational_service";
    if (n.includes("international")) return "international_service";
    if (n.includes("new generation")) return "new_generation_service";
    if (n.includes("public image")) return "public_image_initiative";
    return "";
  };

  const loadAofList = async (index: number, activityId: string) => {
    const act = activities.find((a: any) => String(a.id) === activityId);
    if (!act) return;
    const moduleKey = getModuleKeyFromActivity(act.activityName);
    try {
      const list = await getCitationAreaOfFocus(moduleKey);
      setSubItemData(prev => ({ ...prev, [index]: { aofList: list } }));
    } catch {}
  };

  const addAutoSubItem = () => setAutoForm((p: any) => ({ ...p, subItems: [...p.subItems, { subItemType: "", subItemId: null, subItemName: "", points: "", isBonus: false, bonusPoints: "", minBonus: "", maxBonus: "" }] }));
  const removeAutoSubItem = (i: number) => {
    setAutoForm((p: any) => ({ ...p, subItems: p.subItems.filter((_: any, idx: number) => idx !== i) }));
    // subItemData is keyed by row index and holds each row's dropdown option list (aofList).
    // Removing row `i` shifts every later row down by one, so re-key the map to match —
    // otherwise the shifted rows read the wrong (or missing) option lists and their dropdowns blank out.
    setSubItemData(prev => {
      const next: Record<number, any> = {};
      Object.keys(prev).forEach(k => {
        const idx = Number(k);
        if (idx < i) next[idx] = prev[idx];
        else if (idx > i) next[idx - 1] = prev[idx];
        // idx === i is the removed row — dropped.
      });
      return next;
    });
  };
  const updateAutoSubItem = (i: number, field: string, value: any) => setAutoForm((p: any) => ({ ...p, subItems: p.subItems.map((s: any, idx: number) => idx === i ? { ...s, [field]: value } : s) }));

  // ── Manual Criteria CRUD ──
  const openAddManual = () => { setEditingManual(null); setManualForm({ categoryId: "", sortOrder: "0", subCriteria: [] }); setManualDialogOpen(true); };
  const normalizeManualAnswerType = (raw: any, hasOptions: boolean): "number" | "yesno" | "choose_one" | "text" => {
    const r = String(raw ?? "").toLowerCase().trim().replace(/[\s_\-/]/g, "");
    if (r === "text") return "text";   // District Goals only (user 2026-11-16)
    if (r === "yesno" || r === "yn" || r === "boolean" || r === "bool" || r === "yes" || r === "no") return "yesno";
    if (r === "chooseone" || r === "choose" || r === "select" || r === "option" || r === "options" || r === "radio" || hasOptions) return "choose_one";
    return "number";
  };

  const openEditManual = (mc: any) => {
    setEditingManual(mc);
    setManualForm({
      categoryId: String(mc.categoryId), sortOrder: String(mc.sortOrder),
      subCriteria: (mc.subCriteria || []).map((sc: any) => ({
        id: sc.id || 0,   // kept so an edit updates the row in place (club answers stay linked) - user 2026-11-17
        subCriteriaTitle: sc.subCriteriaTitle || "",
        answerType: normalizeManualAnswerType(sc.answerType, Array.isArray(sc.options) && sc.options.length > 0),
        points: String(sc.points || ""), isBonus: !!sc.isBonus, bonusPoints: String(sc.bonusPoints || ""), minBonus: String(sc.minBonus || ""), maxBonus: String(sc.maxBonus || ""),
        remark: sc.remark || "", sortOrder: String(sc.sortOrder || "0"),
        options: (sc.options || []).map((o: any) => ({ id: o.id || 0, optionText: o.optionText, optionPoints: String(o.optionPoints || ""), sortOrder: String(o.sortOrder || "0") }))
      }))
    });
    setManualDialogOpen(true);
  };
  const handleSaveManual = async () => {
    if (!manualForm.categoryId) { setErrorMessage("Category is required."); return; }
    // District Set Goals (user 2026-11-26): no duplicates - not the same as an RCC goal, not a question already added
    // (in this form or in another category). Questions already saved before this rule are not checked again.
    if (rccPointsTab) {
      const savedTitles = new Map<number, string>();
      (editingManual?.subCriteria || []).forEach((x: any) => { if (x.id) savedTitles.set(x.id, x.subCriteriaTitle || ""); });
      const others = manualCriteria.filter((m: any) => m.id !== editingManual?.id)
        .flatMap((m: any) => (m.subCriteria || []).map((x: any) => ({ title: x.subCriteriaTitle || "", cat: m.categoryName || "" })));
      const subs = manualForm.subCriteria as any[];
      for (let i = 0; i < subs.length; i++) {
        const t = subs[i].subCriteriaTitle || "";
        if (subs[i].id && sameText(savedTitles.get(subs[i].id) || "", t)) continue;   // unchanged saved question
        const rcc = sameRccGoal(t, rccTitles);
        if (rcc) { setErrorMessage(`"${t}" is the same as the RCC goal "${rcc}". RCC questions are already in every district - set its points in "Points for RCC".`); return; }
        const inForm = subs.findIndex((x, j) => j !== i && sameText(x.subCriteriaTitle || "", t));
        if (inForm >= 0) { setErrorMessage(`"${t}" is added twice in this form.`); return; }
        const o = others.find((x: any) => sameText(x.title, t));
        if (o) { setErrorMessage(`"${t}" is already added${o.cat ? ` in ${o.cat}` : ""}.`); return; }
      }
    }
    for (let i = 0; i < manualForm.subCriteria.length; i++) {
      const sc = manualForm.subCriteria[i];
      if (!sc.subCriteriaTitle?.trim()) { setErrorMessage(`Sub Criteria #${i + 1}: Title is required.`); return; }
      if (!rotarySections && (sc.answerType === "number" || sc.answerType === "yesno") && (!sc.points || Number(sc.points) <= 0)) { setErrorMessage(`Sub Criteria #${i + 1}: Points is required.`); return; }
      if (sc.answerType === "choose_one") {
        if (sc.options.length === 0) { setErrorMessage(`Sub Criteria #${i + 1}: Add at least one option.`); return; }
        for (let j = 0; j < sc.options.length; j++) {
          if (!sc.options[j].optionText?.trim()) { setErrorMessage(`Sub Criteria #${i + 1}, Option #${j + 1}: Text is required.`); return; }
        }
      }
    }
    setManualSaving(true);
    try {
      const payload = {
        yearId: selectedYearId, criteriaName: categoryNameOf(manualForm.categoryId), categoryId: await resolveCategoryId(manualForm.categoryId), sortOrder: Number(manualForm.sortOrder) || 0,
        subCriteria: manualForm.subCriteria.map((sc: any) => ({
          id: sc.id || 0, subCriteriaTitle: sc.subCriteriaTitle, answerType: sc.answerType,
          points: Number(sc.points) || 0, isBonus: sc.isBonus, bonusPoints: Number(sc.bonusPoints) || 0, minBonus: Number(sc.minBonus) || 0, maxBonus: Number(sc.maxBonus) || 0,
          remark: sc.remark, sortOrder: Number(sc.sortOrder) || 0,
          options: sc.answerType === "choose_one" ? sc.options.map((o: any) => ({ id: o.id || 0, optionText: o.optionText, optionPoints: Number(o.optionPoints) || 0, sortOrder: Number(o.sortOrder) || 0 })) : []
        }))
      };
      if (editingManual) await updateCitationManualCriteria(districtId, editingManual.id, payload);
      else await createCitationManualCriteria(districtId, payload);
      setManualDialogOpen(false); fetchManualCriteria(); setSuccessMessage(editingManual ? "Updated." : "Created.");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    finally { setManualSaving(false); }
  };
  const handleDeleteManual = async () => {
    if (!deleteManual) return;
    try { await deleteCitationManualCriteria(districtId, deleteManual.id); fetchManualCriteria(); setSuccessMessage("Deleted."); }
    catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
    setDeleteManual(null);
  };

  // "All Questions" tab (District Set Goals, user 2026-11-26): "+ Add question" inside a category - the same Add dialogs,
  // with the category already chosen. A Manual question joins the category's existing criteria (one per category).
  // A new question goes at the END of its category (then it can be dragged to its place).
  const nextSortIn = (categoryId: number) => 1 + Math.max(0,
    ...autoQuestions.filter((q: any) => Number(q.categoryId) === categoryId).map((q: any) => Number(q.sortOrder) || 0),
    ...manualCriteria.filter((m: any) => Number(m.categoryId) === categoryId).flatMap((m: any) => (m.subCriteria || []).map((sc: any) => Number(sc.sortOrder) || 0)));
  const addAutoIn = (categoryId: number) => { openAddAuto(); setAutoForm((p: any) => ({ ...p, categoryId: String(categoryId), sortOrder: String(nextSortIn(categoryId)) })); };
  const addManualIn = (categoryId: number) => {
    const existing = manualCriteria.find((m: any) => Number(m.categoryId) === categoryId);
    const blank = { ...newBlankSub(), sortOrder: String(nextSortIn(categoryId)) };
    if (existing) { openEditManual(existing); setManualForm((p: any) => ({ ...p, subCriteria: [...p.subCriteria, blank] })); }
    else { openAddManual(); setManualForm((p: any) => ({ ...p, categoryId: String(categoryId), subCriteria: [blank] })); }
  };

  // Drag and drop order (District Set Goals, user 2026-11-26). Only sort orders change; every DSG screen and report
  // follows them (the API puts the RCC categories / RCC questions first).
  const reorderQuestions = async (items: OrderItem[]) => {
    try {
      await apiClient.put(`/api/goal-flow/district-set-goals/district/${districtId}/question-order`, { yearId: selectedYearId, items });
      await Promise.all([fetchAutoQuestions(), fetchManualCriteria()]);
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to save the order."); }
  };
  const [catDrag, setCatDrag] = useState<number | null>(null);
  const [catOver, setCatOver] = useState<number | null>(null);
  const [catOrdering, setCatOrdering] = useState(false);
  // Categories tab in District Set Goals: the 4 RCC categories always 1-4 (fixed), then the district's own (5, 6...).
  const rccCatRank = (name: string) => RCC_CATEGORY_ORDER.findIndex((n) => n.toLowerCase() === (name || "").trim().toLowerCase());
  const orderedCategories = rccPointsTab
    ? [...categories].sort((a: any, b: any) => {
        const ra = rccCatRank(a.categoryName), rb = rccCatRank(b.categoryName);
        if (ra >= 0 || rb >= 0) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
        return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || Number(a.id) - Number(b.id);
      })
    : categories;
  const dropCategory = async (targetId: number) => {
    const from = orderedCategories.findIndex((c: any) => c.id === catDrag), to = orderedCategories.findIndex((c: any) => c.id === targetId);
    setCatDrag(null); setCatOver(null);
    if (from < 0 || to < 0 || from === to || rccCatRank(orderedCategories[to].categoryName) >= 0) return;
    const rcc = orderedCategories.filter((c: any) => rccCatRank(c.categoryName) >= 0);
    const own = orderedCategories.filter((c: any) => rccCatRank(c.categoryName) < 0);
    const f = own.findIndex((c: any) => c.id === catDrag), t = own.findIndex((c: any) => c.id === targetId);
    const [moved] = own.splice(f, 1); own.splice(t, 0, moved);
    const items = [
      ...rcc.map((c: any) => ({ kind: "category", id: c.id, sortOrder: rccCatRank(c.categoryName) + 1 })),
      ...own.map((c: any, i: number) => ({ kind: "category", id: c.id, sortOrder: RCC_CATEGORY_ORDER.length + 1 + i })),
    ];
    setCatOrdering(true);
    try {
      await apiClient.put(`/api/goal-flow/district-set-goals/district/${districtId}/category-order`, { yearId: selectedYearId, items });
      await fetchCategories();
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed to save the order."); }
    finally { setCatOrdering(false); }
  };

  // Deletes ONE manual question (sub-criteria) - the criteria is saved without it; the last one deletes the criteria.
  const deleteManualSub = async (mc: any, subId: number) => {
    const rest = (mc.subCriteria || []).filter((x: any) => x.id !== subId);
    try {
      if (rest.length === 0) await deleteCitationManualCriteria(districtId, mc.id);
      else await updateCitationManualCriteria(districtId, mc.id, {
        yearId: selectedYearId, criteriaName: mc.criteriaName, categoryId: Number(mc.categoryId), sortOrder: Number(mc.sortOrder) || 0,
        subCriteria: rest.map((sc: any) => {
          const type = normalizeManualAnswerType(sc.answerType, Array.isArray(sc.options) && sc.options.length > 0);
          return {
            id: sc.id || 0, subCriteriaTitle: sc.subCriteriaTitle, answerType: type,
            points: Number(sc.points) || 0, isBonus: !!sc.isBonus, bonusPoints: Number(sc.bonusPoints) || 0, minBonus: Number(sc.minBonus) || 0, maxBonus: Number(sc.maxBonus) || 0,
            remark: sc.remark || "", sortOrder: Number(sc.sortOrder) || 0,
            options: type === "choose_one" ? (sc.options || []).map((o: any) => ({ id: o.id || 0, optionText: o.optionText, optionPoints: Number(o.optionPoints) || 0, sortOrder: Number(o.sortOrder) || 0 })) : [],
          };
        }),
      });
      fetchManualCriteria(); setSuccessMessage("Deleted.");
    } catch (e: any) { setErrorMessage(e?.response?.data?.message || "Failed."); }
  };

  const newBlankSub = () => ({ subCriteriaTitle: "", answerType: "number", points: "", isBonus: false, bonusPoints: "", minBonus: "", maxBonus: "", remark: "", sortOrder: "0", options: [] });
  const addManualSub = () => setManualForm((p: any) => ({ ...p, subCriteria: [...p.subCriteria, newBlankSub()] }));
  // Insert a new blank sub-criteria immediately AFTER row i, so an admin can add one BETWEEN existing
  // sub-criteria instead of only appending to the end (then reordering).
  const insertManualSubAfter = (i: number) => setManualForm((p: any) => {
    const arr = [...p.subCriteria];
    arr.splice(i + 1, 0, newBlankSub());
    return { ...p, subCriteria: arr };
  });
  const removeManualSub = (i: number) => setManualForm((p: any) => ({ ...p, subCriteria: p.subCriteria.filter((_: any, idx: number) => idx !== i) }));
  const updateManualSub = (i: number, field: string, value: any) => setManualForm((p: any) => ({ ...p, subCriteria: p.subCriteria.map((sc: any, idx: number) => idx === i ? { ...sc, [field]: value } : sc) }));
  const addManualOption = (subIdx: number) => setManualForm((p: any) => ({ ...p, subCriteria: p.subCriteria.map((sc: any, i: number) => i === subIdx ? { ...sc, options: [...sc.options, { optionText: "", optionPoints: "", sortOrder: "0" }] } : sc) }));
  const removeManualOption = (subIdx: number, optIdx: number) => setManualForm((p: any) => ({ ...p, subCriteria: p.subCriteria.map((sc: any, i: number) => i === subIdx ? { ...sc, options: sc.options.filter((_: any, j: number) => j !== optIdx) } : sc) }));
  const updateManualOption = (subIdx: number, optIdx: number, field: string, value: any) => setManualForm((p: any) => ({ ...p, subCriteria: p.subCriteria.map((sc: any, i: number) => i === subIdx ? { ...sc, options: sc.options.map((o: any, j: number) => j === optIdx ? { ...o, [field]: value } : o) } : sc) }));

  const BonusFields = BonusFieldsInner;

  useEffect(() => {
    onStats?.({ categories: categories.length, auto: autoQuestions.length, manual: manualCriteria.length, clubs: clubPoints.length, enabled: !!awardsEnabled });
  }, [categories.length, autoQuestions.length, manualCriteria.length, clubPoints.length, awardsEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="flex flex-col gap-3" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>;

  // Configuration (categories / questions / criteria) is ALWAYS editable — the activation flag
  // only gates CLUB point entry. So there's no "Coming soon" block here; instead a disabled
  // notice (below) explains the state while the admin keeps building the awards.
  const kpiCategories = categories.length;
  const kpiAuto = autoQuestions.length;
  const kpiManual = manualCriteria.length;
  const kpiClubs = clubPoints.length;
  const awardSections: string[][] = (dsgOneTab
              ? [["description", "Description"], ["categories", "Categories"], ["all_questions", "All Questions"], ["club_points", "Club Points"]]
              : [["categories", "Categories"], ["description", "Description"], ...(rccPointsTab ? [["rcc_points", "Points for RCC"]] : []),
                 ["auto", fe ? "Auto Fetch Question" : "Auto Questions"], ["manual", fe ? "Manual Entry Question" : "Manual Questions"], ["club_points", "Club Points"],
                 ...(showAllQuestions ? [["all_questions", "All Questions"]] : [])]
            );

  // Status + SuperAdmin-only enable/disable. Disabled means clubs are read only (API-enforced).
  const statusBlock = (
    <div className="flex flex-wrap items-center gap-2">
      <Chip color={awardsEnabled ? "lime" : "neutral"}>{awardsEnabled ? "Active" : "Disabled"}</Chip>
      {isSuperAdmin && (
        <BButton size="small" variant={awardsEnabled ? "secondary" : "primary"} disabled={togglingAwards} onClick={() => toggleAwards(!awardsEnabled)}>
          {togglingAwards ? "Saving..." : awardsEnabled ? "Disable" : "Enable"}
        </BButton>
      )}
      {isSuperAdmin && clearStatus && (
        <>
          <BButton size="small" variant="secondary" leadingIcon={RiDeleteBinLine} disabled={clearing || !clearStatus.canClear} onClick={() => setShowClearConfirm(true)}
            title={clearStatus.canClear ? "Clear all clubs' points for this district and year" : "No club points to clear"}>
            {clearing ? "Clearing..." : "Clear all clubs points"}
          </BButton>
          {clearStatus.canRestore && (
            <BButton size="small" variant="secondary" leadingIcon={RiArrowGoBackLine} disabled={restoring} onClick={() => setShowRestoreConfirm(true)}
              title={`Restore the points cleared on ${clearStatus.lastClearedDate ?? ""}`}>
              {restoring ? "Restoring..." : "Restore"}
            </BButton>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Only when the YEAR RIGHTS are the reason. A past year is already
          read-only for every admin, and blaming that on their years would
          send them looking for a permission problem that isn't there. */}
      {canManage && !isPastYear && !holdsSelectedYear && (
        <ViewOnlyBadge editableYears={editableYears} />
      )}

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

      {/* Year picker removed — District Awards always uses the global (current)
          rotary year. add/edit/delete stay gated to the current year. */}

      {/* Lead: what this is, its state, the four counts, and the section switcher. */}
      <AgCard padded={false}>
        <div className={cx("flex flex-wrap items-start justify-between gap-3 px-4 sm:px-6", hideLead ? "hidden" : "pt-5")}>
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">District Awards configuration</h2>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">{fe ? "Categories, description, Auto Fetch and Manual Entry questions, and the club leaderboard." : "Categories, description, auto and manual questions, and the club leaderboard."}</p>
          </div>
          {!hideLead && statusBlock}
        </div>
        <div className={cx("grid grid-cols-2 gap-x-6 gap-y-4 px-4 py-5 sm:px-6 lg:grid-cols-4", hideLead && "hidden")}>
          <AgKpi label="Categories" value={fmtInt(kpiCategories)} sub="Main award groups" />
          <AgKpi label={fe ? "Auto Fetch" : "Auto questions"} value={fmtInt(kpiAuto)} sub="Scored by the system" />
          <AgKpi label={fe ? "Manual Entry" : "Manual criteria"} value={fmtInt(kpiManual)} sub="Entered by the club" />
          <AgKpi label="Clubs reported" value={fmtInt(kpiClubs)} sub="With points this year" />
        </div>
        <div className={cx("flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6", !hideLead && "border-t border-separator-border")}>
          {/* Phones get a Select: the sections do not fit 375 px. */}
          <BSelect aria-label="District Awards sections" className="w-full sm:hidden" selectedKey={activeTab}
            onSelectionChange={(k) => { if (k != null) startTransition(() => setActiveTab(String(k))); }}>
            {awardSections.map(([id, label]) => <BSelectItem key={id} id={id} textValue={label}>{label}</BSelectItem>)}
          </BSelect>
          <SegmentedControl aria-label="District Awards sections" selectedKeys={[activeTab]} className="hidden w-max sm:flex"
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setActiveTab(String(k))); }}>
            {awardSections.map(([id, label]) => <SegmentedControlItem key={id} id={id}>{label}</SegmentedControlItem>)}
          </SegmentedControl>
          {hideLead && <div className="sm:ms-auto">{statusBlock}</div>}
        </div>
      </AgCard>

      <AgTabSwap id={activeTab}>
        {activeTab === "categories" && (
          <AgCard>
            <AgSectionHead title="Categories" hint={rccPointsTab && canEdit ? "The 4 Rotary.org (RCC) categories are always first. Drag your own categories to change their order: every screen and report follows it." : "The main award groups questions sit in."}
              action={canEdit ? <BButton leadingIcon={RiAddLine} onClick={openAddCat}>Add category</BButton> : undefined} />
            {catOrdering && <p className="m-0 mb-3 text-caption-1-medium text-text-secondary">Saving order...</p>}
            {categories.length === 0 ? (
              <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
                <p className="m-0 text-headline-medium text-text-primary">No categories yet</p>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">Add a category first; questions are grouped under it.</p>
              </div>
            ) : (
              <AgTable label="Categories">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-14 text-end")}>#</th>
                    <th className={agTh}>Category</th>
                    <th className={cx(agTh, "text-end")}>{rccPointsTab ? "Order" : "Sort order"}</th>
                    <th className={agTh}>Source</th>
                    <th className={cx(agTh, "w-28 text-end")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {orderedCategories.map((c: any, i: number) => {
                    const dsgDrag = !!rccPointsTab && canEdit && rccCatRank(c.categoryName) < 0 && !catOrdering;
                    const rotary = isRotarySection(c.categoryName);
                    return (
                      <tr key={c.id} draggable={dsgDrag}
                        onDragStart={(e) => { if (!dsgDrag) return; e.dataTransfer.effectAllowed = "move"; setCatDrag(c.id); }}
                        onDragOver={(e) => { if (catDrag != null && rccCatRank(c.categoryName) < 0) { e.preventDefault(); setCatOver(c.id); } }}
                        onDrop={(e) => { e.preventDefault(); if (catDrag != null) dropCategory(c.id); }}
                        onDragEnd={() => { setCatDrag(null); setCatOver(null); }}
                        className={cx(catOver === c.id && catDrag !== c.id && "[&>td]:border-t-2 [&>td]:border-t-accent-950", catDrag === c.id && "opacity-50")}>
                        <td className={cx(agTd, "text-end tabular-nums text-text-secondary")}>{fmtInt(i + 1)}</td>
                        <td className={cx(agTd, "min-w-48")}>{rccPointsTab ? withPlain(c.categoryName) : c.categoryName}</td>
                        <td className={cx(agTd, "text-end tabular-nums")}>{fmtInt(rccPointsTab ? i + 1 : c.sortOrder)}</td>
                        <td className={cx(agTd, "whitespace-nowrap")}>
                          {rotary ? <Chip variant="caption" color="yellow">Rotary.org section, default</Chip> : <Chip variant="caption" color="neutral">District</Chip>}
                        </td>
                        <td className={cx(agTd, "text-end")}>
                          {canEdit && !rotary && (
                            <div className="flex items-center justify-end gap-1">
                              <BButton size="small" variant="ghost" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${c.categoryName}`} onClick={() => openEditCat(c)} />
                              <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${c.categoryName}`} onClick={() => setDeleteCat(c)} />
                              {dsgDrag && <span className="inline-flex size-8 cursor-grab items-center justify-center text-foreground-icon-secondary" title="Drag to change the order"><RiDraggable size={16} aria-hidden /></span>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable>
            )}
          </AgCard>
        )}

        {activeTab === "description" && (
          <AgCard>
            <AgSectionHead title="Description" hint={`Visible to clubs, up to ${fmtInt(CITATION_DESC_MAX_CHARS)} characters.`} />
            {canEdit ? (
              <div className="flex flex-col gap-3">
                <div className="min-h-[300px]">
                  <ReactQuill theme="snow" value={descHtml} onChange={setDescHtml} modules={citationQuillModules} placeholder="Enter description..."
                    style={{ height: "250px", marginBottom: "42px" }} />
                </div>
                {(() => {
                  const used = citationPlainTextLength(descHtml);
                  const over = used > CITATION_DESC_MAX_CHARS;
                  return (
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <span className={cx("text-caption-1-medium tabular-nums", over ? "text-text-danger" : "text-text-secondary")}>
                        {fmtInt(used)}/{fmtInt(CITATION_DESC_MAX_CHARS)} characters{over ? ` (${fmtInt(used - CITATION_DESC_MAX_CHARS)} over the limit)` : ""}
                      </span>
                      <BButton onClick={handleSaveDesc} disabled={descSaving || over}>{descSaving ? "Saving..." : "Next"}</BButton>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div
                className="prose prose-sm max-w-none wrap-break-word wrap-anywhere rounded-2lg border border-border-button-default p-4 min-h-[200px] **:max-w-full [&_img]:max-w-full [&_img]:h-auto [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_pre]:whitespace-pre-wrap [&_pre]:wrap-break-word [&_a]:break-all"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(descHtml || "<p>No description.</p>") }}
              />
            )}
          </AgCard>
        )}

        {/* All Questions (District Set Goals): RCC / Auto / Manual on one screen, by category. */}
        {showAllQuestions && activeTab === "all_questions" && (
          <>
            <AllQuestionsTab
              districtId={districtId} yearId={selectedYearId} canEdit={canEdit}
              categories={categories} autoQuestions={autoQuestions} manualCriteria={manualCriteria}
              rccItems={rccItems} rccCanEdit={rccCanEdit} onRccSaved={fetchRccItems}
              onAddAuto={addAutoIn} onAddManual={addManualIn}
              onEditAuto={openEditAuto} onDeleteAuto={(q) => setDeleteAuto(q)}
              onEditManual={openEditManual} onDeleteManualSub={deleteManualSub} onReorder={reorderQuestions}
            />
          </>
        )}

        {rccPointsTab && activeTab === "rcc_points" && (
          <AgCard><RccSetPointsTab districtId={districtId} yearId={selectedYearId} /></AgCard>
        )}

        {activeTab === "auto" && (
          <AgCard padded={false} className="overflow-hidden">
            <div className="px-4 pt-5 sm:px-6">
              <AgSectionHead title={fe ? "Auto Fetch questions" : "Auto questions"} hint="Scored by the system from what clubs record in ROW."
                action={canEdit ? <BButton leadingIcon={RiAddLine} onClick={openAddAuto}>{fe ? "Add Auto Fetch question" : "Add auto question"}</BButton> : undefined} />
            </div>
            {autoQuestions.length === 0 ? (
              <p className="m-0 mx-4 mb-6 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary sm:mx-6">{fe ? "No Auto Fetch questions yet." : "No auto questions yet."}</p>
            ) : (
              <AgTable label={fe ? "Auto Fetch questions" : "Auto questions"}>
                <thead><tr>
                  <th className={agTh}>Question</th>
                  <th className={`${agThEnd}`}>Points</th>
                  <th className={`${agThEnd}`}>Bonus</th>
                  {canEdit && <th className={`${agTh} w-24`}><span className="sr-only">Actions</span></th>}
                </tr></thead>
                <tbody>
                  {autoQuestions.map((q: any) => (
                    <tr key={q.id}>
                      <td className={`${agTd} min-w-64`}>
                        <Chip variant="caption" color="blue">{q.categoryName}</Chip>
                        <div className="mt-1 text-body-medium text-text-primary">{q.activityName}</div>
                        {q.subItems?.length > 0 && (
                          <ul className="m-0 mt-1 list-none p-0">
                            {q.subItems.map((s: any) => {
                              const t = String(s.subItemType || "").toLowerCase();
                              // subItemName is the exact label chosen in the edit popup's dropdown; fall back only if empty.
                              const lineage = s.subItemName || (t === "area_of_focus" ? s.areaOfFocusName || `#${s.subItemId}` : s.subItemId ? `#${s.subItemId}` : "");
                              const typeLabel = t.replace(/_/g, " ");
                              return (
                                <li key={s.id} className="text-caption-1-medium text-text-secondary">
                                  {typeLabel}{typeLabel ? ": " : ""}{lineage}, <span className="tabular-nums">{fmtInt(Math.round(Number(s.points) || 0))}</span> points
                                  {s.isBonus ? <>, bonus <span className="tabular-nums">{fmtInt(Math.round(Number(s.bonusPoints) || 0))}</span></> : null}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
                        {fmtInt(Math.round(Number(q.points) || 0))}
                        {Number(q.perUnit) > 1 && <div className="text-caption-1-medium text-text-tertiary">for every {fmtInt(Number(q.perUnit))}</div>}
                      </td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
                        {q.isBonus ? <>{fmtInt(Math.round(Number(q.bonusPoints) || 0))}<div className="text-caption-1-medium text-text-tertiary">min {fmtInt(Math.round(Number(q.minBonus) || 0))}, max {fmtInt(Math.round(Number(q.maxBonus) || 0))}</div></> : <span className="text-text-tertiary">-</span>}
                      </td>
                      {canEdit && (
                        <td className={agTd}>
                          <div className="flex justify-end gap-1">
                            <BButton size="small" variant="ghost" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${q.activityName}`} onClick={() => openEditAuto(q)} />
                            <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${q.activityName}`} onClick={() => setDeleteAuto(q)} />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </AgTable>
            )}
          </AgCard>
        )}

        {activeTab === "manual" && (
          <AgCard padded={false} className="overflow-hidden">
            <div className="px-4 pt-5 sm:px-6">
              <AgSectionHead title={fe ? "Manual Entry questions" : "Manual criteria"} hint="Answered by each club; points follow the answer."
                action={canEdit ? <BButton leadingIcon={RiAddLine} onClick={openAddManual}>{fe ? "Add Manual Entry question" : "Add manual criteria"}</BButton> : undefined} />
            </div>
            {manualCriteria.length === 0 ? (
              <p className="m-0 mx-4 mb-6 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary sm:mx-6">{fe ? "No Manual Entry questions yet." : "No manual criteria yet."}</p>
            ) : (
              <AgTable label={fe ? "Manual Entry questions" : "Manual criteria"}>
                <thead><tr>
                  <th className={agTh}>Question</th>
                  <th className={agTh}>Parts and points</th>
                  {canEdit && <th className={`${agTh} w-24`}><span className="sr-only">Actions</span></th>}
                </tr></thead>
                <tbody>
                  {manualCriteria.map((mc: any) => (
                    <tr key={mc.id}>
                      <td className={`${agTd} min-w-56`}>
                        <Chip variant="caption" color="neutral">{mc.categoryName}</Chip>
                        <div className="mt-1 text-body-medium text-text-primary">{mc.criteriaName}</div>
                      </td>
                      <td className={`${agTd} min-w-64`}>
                        {mc.subCriteria?.length > 0 ? (
                          <ul className="m-0 list-none p-0">
                            {mc.subCriteria.map((sc: any) => (
                              <li key={sc.id} className="text-caption-1-medium text-text-secondary">
                                <span className="text-text-primary">{sc.subCriteriaTitle}</span> ({sc.answerType})
                                {sc.answerType === "number" && <>: <span className="tabular-nums">{fmtInt(Math.round(Number(sc.points) || 0))}</span> points{sc.isBonus ? <>, bonus <span className="tabular-nums">{fmtInt(Math.round(Number(sc.bonusPoints) || 0))}</span></> : null}</>}
                                {sc.answerType === "yesno" && <>: base points <span className="tabular-nums">{fmtInt(Math.round(Number(sc.points) || 0))}</span></>}
                                {sc.answerType === "choose_one" && sc.options && <>: {fmtInt(sc.options.length)} options</>}
                              </li>
                            ))}
                          </ul>
                        ) : <span className="text-text-tertiary">-</span>}
                      </td>
                      {canEdit && (
                        <td className={agTd}>
                          <div className="flex justify-end gap-1">
                            <BButton size="small" variant="ghost" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${mc.criteriaName}`} onClick={() => openEditManual(mc)} />
                            <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${mc.criteriaName}`} onClick={() => setDeleteManual(mc)} />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </AgTable>
            )}
          </AgCard>
        )}

        {/* Club Points: the bulk report lives in E-Governance > Reports; per-club view kept. */}
        {activeTab === "club_points" && (viewClub ? (
          <div className="flex flex-col gap-4">
            <div><BButton variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={() => setViewClub(null)}>Back to Club Points</BButton></div>
            <ClubCitationV2View clubId={viewClub.id} embedded readOnly districtId={districtId} yearId={selectedYearId} />
          </div>
        ) : (
          <AgCard padded={false} className="overflow-hidden">
            <div className="px-4 pt-5 sm:px-6">
              <AgSectionHead title="Club points" hint="Every club's District Awards points this year. Goal % columns come from Goal Setting and are view only." />
            </div>
            {clubPointsLoading ? (
              <div className="flex flex-col gap-3 px-4 pb-6 sm:px-6" aria-busy="true">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
            ) : (
              <AgTable label="Club points">
                <thead><tr>
                  <th className={`${agTh} w-16`}>Rank</th>
                  <th className={agTh}>Club</th>
                  <th className={`${agTh} w-56`}>Total points</th>
                  {clubGoals.columns.map((g) => <th key={g.key} className={`${agThEnd}`} title="Goal achievement % from Goal Setting, view only, not part of the award points">{g.label} %</th>)}
                  <th className={`${agTh} w-12`}><span className="sr-only">View</span></th>
                </tr></thead>
                <tbody>
                  {clubPoints.length === 0 ? (
                    <tr><td colSpan={4 + clubGoals.columns.length} className={`${agTd} text-center text-text-secondary`}>No club has points yet this year.</td></tr>
                  ) : clubPoints.map((c: any, i: number) => {
                    const total = Math.round(Number(c.totalPoints) || 0);
                    const top = Math.max(1, ...clubPoints.map((x: any) => Number(x.totalPoints) || 0));
                    return (
                      <tr key={c.clubId}>
                        <td className={`${agTd} tabular-nums`}>{i < 3 ? <Chip color="yellow" aria-label={`Rank ${i + 1}, top three`}>{i + 1}</Chip> : <span className="ps-1.5">{fmtInt(i + 1)}</span>}</td>
                        <td className={agTd}>
                          <div className="flex min-w-48 items-center gap-3"><ClubAvatar name={c.clubName} index={i} size={30} /><span className="text-body-medium">{c.clubName}</span></div>
                        </td>
                        <td className={agTd}>
                          <div className="flex items-center gap-3">
                            <div className="min-w-16 flex-1"><AgProgress value={(total / top) * 100} tone="gold" label={`${c.clubName}: ${total} points`} /></div>
                            <span className="w-14 text-end text-body-medium tabular-nums">{fmtInt(total)}</span>
                          </div>
                        </td>
                        {clubGoals.columns.map((g) => {
                          const p = clubGoals.byClub[c.clubId]?.[g.key] ?? null;
                          return <td key={g.key} className={`${agTd} text-end`}><Chip variant="caption" color={ragColor(p)} className="tabular-nums">{fmtGoalPct(p, g.categoryId)}</Chip></td>;
                        })}
                        <td className={agTd}>
                          <BButton size="small" variant="ghost" iconOnly leadingIcon={RiEyeLine} aria-label={`View ${c.clubName}`} onClick={() => setViewClub({ id: c.clubId, name: c.clubName })} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable>
            )}
          </AgCard>
        ))}
      </AgTabSwap>

      {/* ── Category Dialog ──────────────────────────────────────────── */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="max-w-md"><DialogHeader>
          <DialogTitle>{editingCat ? "Edit Category" : "Add Category"}</DialogTitle>
          <DialogDescription>Main criteria category for district awards.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <Input label="Category name" isRequired value={catName} onChange={setCatName} />
          <IntField label="Sort order" value={catSort} onChange={setCatSort} className="sm:w-40" />
        </div>
        <DialogFooter>
          <BButton variant="secondary" onClick={() => setCatDialogOpen(false)}>Cancel</BButton>
          <BButton onClick={handleSaveCat} disabled={catSaving}>{catSaving ? "Saving..." : editingCat ? "Update" : "Add"}</BButton>
        </DialogFooter></DialogContent>
      </Dialog>

      {/* ── Auto Question Dialog ─────────────────────────────────────── */}
      <Dialog open={autoDialogOpen} onOpenChange={setAutoDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader>
          <DialogTitle>{fe ? (editingAuto ? "Edit Auto Fetch question" : "Add Auto Fetch question") : (editingAuto ? "Edit Auto Question" : "Add Auto Question")}</DialogTitle>
          <DialogDescription>Configure auto-calculated award question.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect label="Category *" value={autoForm.categoryId} onChange={v => setAutoForm((p: any) => ({ ...p, categoryId: v }))}>
              {sectionItems}
              {categories.map((c: any) => { const t = rccPointsTab ? withPlain(c.categoryName) : c.categoryName; return <BSelectItem key={c.id} id={String(c.id)} textValue={t}>{t}</BSelectItem>; })}
            </FormSelect>
            <FormSelect label="Activity *" value={autoForm.activityId} onChange={v => setAutoForm((p: any) => ({ ...p, activityId: v, subItems: [] }))}>
              {autoActivities.map((a: any) => <BSelectItem key={a.id} id={String(a.id)} textValue={a.activityName}>{a.activityName}</BSelectItem>)}
            </FormSelect>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <IntField label="Points" value={autoForm.points} onChange={v => setAutoForm((p: any) => ({ ...p, points: v }))} />
            {/* "For every" (user 2026-11-18, option B): points per block - 1 = the usual count x points */}
            <IntField label="For every" value={autoForm.perUnit ?? "1"} onChange={v => setAutoForm((p: any) => ({ ...p, perUnit: v }))}
              hint={Number(autoForm.perUnit || 1) > 1 ? `every ${autoForm.perUnit} = ${autoForm.points || 0} points` : "1 = each one"} />
            <IntField label="Sort order" value={autoForm.sortOrder} onChange={v => setAutoForm((p: any) => ({ ...p, sortOrder: v }))} />
          </div>
          <BonusFields form={autoForm} setField={(f, v) => setAutoForm((p: any) => ({ ...p, [f]: v }))} />

          {/* Sub Items based on activity type */}
          {(() => {
            const selectedActivity = activities.find((a: any) => String(a.id) === autoForm.activityId);
            if (!selectedActivity || selectedActivity.subType !== 1) return null;
            const actName = (selectedActivity.activityName || "").toLowerCase();
            const isClubService = actName.includes("club service");
            const isCommunityService = actName.includes("community service");

            let subItemTypeOptions: { value: string; label: string }[] = [];
            let sectionLabel = "";
            if (isClubService) {
              sectionLabel = "Meeting Types";
            } else if (isCommunityService) {
              sectionLabel = "Area of Focus";
              subItemTypeOptions = [{ value: "area_of_focus", label: "Area of Focus" }];
            } else {
              sectionLabel = "Category";
              subItemTypeOptions = [{ value: "category", label: "Category" }];
            }

            return (
              <div className="space-y-3 rounded-2lg border border-border-button-default p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="m-0 text-headline-semibold text-text-primary">{sectionLabel}</h3>
                  <BButton size="small" variant="secondary" leadingIcon={RiAddLine} onClick={addAutoSubItem}>Add</BButton>
                </div>
                {autoForm.subItems.length === 0 && <p className="m-0 text-body-regular text-text-tertiary">None yet. Use Add to give points per {sectionLabel.toLowerCase()}.</p>}
                {autoForm.subItems.map((sub: any, i: number) => (
                  <div key={i} className="space-y-3 rounded-2lg border border-separator-border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-body-medium text-text-secondary">#{i + 1}</span>
                      <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove item ${i + 1}`} onClick={() => removeAutoSubItem(i)} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {isClubService ? (
                        <FormSelect label="Meeting type" placeholder="Select meeting type" value={sub.subItemName || ""} onChange={v => { updateAutoSubItem(i, "subItemType", "meeting_type"); updateAutoSubItem(i, "subItemName", v); updateAutoSubItem(i, "subItemId", null); }}>
                          {meetingTypes.map((mt: any) => <BSelectItem key={mt.id} id={mt.name} textValue={mt.name}>{mt.name}</BSelectItem>)}
                        </FormSelect>
                      ) : (
                        <>
                          <FormSelect label="Points for" placeholder="Select type" value={sub.subItemType || ""} onChange={v => {
                            updateAutoSubItem(i, "subItemType", v);
                            updateAutoSubItem(i, "subItemId", null);
                            updateAutoSubItem(i, "subItemName", "");
                            setSubItemData(prev => ({ ...prev, [i]: {} }));
                            loadAofList(i, autoForm.activityId);
                          }}>
                            {subItemTypeOptions.map(opt => <BSelectItem key={opt.value} id={opt.value} textValue={opt.label}>{opt.label}</BSelectItem>)}
                          </FormSelect>
                          {sub.subItemType && (() => {
                            const aofList = (subItemData[i] || {}).aofList || [];
                            const aofLabel = isCommunityService ? "Area of Focus" : "Category";
                            return (
                              <FormSelect label={aofLabel} placeholder={`Select ${aofLabel}`} value={sub.subItemId ? String(sub.subItemId) : ""} onChange={v => {
                                const sel = aofList.find((it: any) => String(it.id) === v);
                                updateAutoSubItem(i, "subItemId", Number(v));
                                updateAutoSubItem(i, "subItemName", sel?.name || "");
                              }}>
                                {aofList.map((it: any) => <BSelectItem key={it.id} id={String(it.id)} textValue={it.name}>{it.name}</BSelectItem>)}
                              </FormSelect>
                            );
                          })()}
                        </>
                      )}
                      <IntField label="Points" value={sub.points} onChange={v => updateAutoSubItem(i, "points", v)} />
                    </div>
                    <BonusFields form={sub} setField={(f, v) => updateAutoSubItem(i, f, v)} />
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
        <DialogFooter>
          <BButton variant="secondary" onClick={() => setAutoDialogOpen(false)}>Cancel</BButton>
          <BButton onClick={handleSaveAuto} disabled={autoSaving}>{autoSaving ? "Saving..." : editingAuto ? "Update" : "Add"}</BButton>
        </DialogFooter></DialogContent>
      </Dialog>

      {/* ── Manual Criteria Dialog ───────────────────────────────────── */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader>
          <DialogTitle>{fe ? (editingManual ? "Edit Manual Entry question" : "Add Manual Entry question") : (editingManual ? "Edit Manual Criteria" : "Add Manual Criteria")}</DialogTitle>
          <DialogDescription>Add main criteria with sub criteria.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <FormSelect label="Category *" value={manualForm.categoryId} onChange={v => setManualForm((p: any) => ({ ...p, categoryId: v }))}>
              {sectionItems}
              {categories.filter((c: any) => {
                const usedCatIds = manualCriteria.filter((mc: any) => !editingManual || mc.id !== editingManual.id).map((mc: any) => mc.categoryId);
                return !usedCatIds.includes(c.id);
              }).map((c: any) => { const t = rccPointsTab ? withPlain(c.categoryName) : c.categoryName; return <BSelectItem key={c.id} id={String(c.id)} textValue={t}>{t}</BSelectItem>; })}
            </FormSelect>
            <IntField label="Sort order" value={manualForm.sortOrder} onChange={v => setManualForm((p: any) => ({ ...p, sortOrder: v }))} />
          </div>

          <div className="space-y-3 rounded-2lg border border-border-button-default p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="m-0 text-headline-semibold text-text-primary">Sub criteria</h3>
              <BButton size="small" variant="secondary" leadingIcon={RiAddLine} onClick={addManualSub}>Add sub criteria</BButton>
            </div>
            {manualForm.subCriteria.length === 0 && <p className="m-0 text-body-regular text-text-tertiary">No sub criteria yet. Each sub criteria is one question the club answers.</p>}
            {manualForm.subCriteria.map((sc: any, i: number) => (
              <div key={i} className="space-y-3 rounded-2lg border border-separator-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-body-medium text-text-secondary">Sub criteria #{i + 1}</span>
                  <div className="flex items-center gap-1">
                    <BButton size="small" variant="ghost" iconOnly leadingIcon={RiAddLine} aria-label="Add a new sub criteria below this one" onClick={() => insertManualSubAfter(i)} />
                    <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Remove this sub criteria" onClick={() => removeManualSub(i)} />
                  </div>
                </div>
                <Input label="Title" value={sc.subCriteriaTitle} onChange={v => updateManualSub(i, "subCriteriaTitle", v)} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormSelect label="Answer type" value={sc.answerType} onChange={v => updateManualSub(i, "answerType", v)}>
                    <BSelectItem id="number" textValue="Number">Number</BSelectItem>
                    <BSelectItem id="yesno" textValue="Yes/No">Yes/No</BSelectItem>
                    <BSelectItem id="choose_one" textValue="Choose One">Choose One</BSelectItem>
                    {/* Text answer (no points) - District Goals only (user 2026-11-16). */}
                    {(rotarySections || sc.answerType === "text") ? <BSelectItem id="text" textValue="Text">Text</BSelectItem> : null}
                  </FormSelect>
                  {sc.answerType !== "choose_one" && sc.answerType !== "text" && <IntField label="Points" value={sc.points} onChange={v => updateManualSub(i, "points", v)} />}
                </div>
                {sc.answerType === "number" && <BonusFields form={sc} setField={(f, v) => updateManualSub(i, f, v)} />}
                {sc.answerType === "choose_one" && (
                  <div className="space-y-2 rounded-2lg bg-background-secondary-default p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-body-medium text-text-primary">Options</span>
                      <BButton size="xs" variant="secondary" leadingIcon={RiAddLine} onClick={() => addManualOption(i)}>Add option</BButton>
                    </div>
                    {sc.options.map((o: any, j: number) => (
                      <div key={j} className="flex items-center gap-2">
                        <Input size="small" aria-label={`Option ${j + 1} text`} placeholder="Option text" className="min-w-0 flex-1" value={o.optionText} onChange={v => updateManualOption(i, j, "optionText", v)} />
                        <Input size="small" aria-label={`Option ${j + 1} points`} placeholder="Points" type="number" inputMode="numeric" className="w-24" inputClassName="text-end tabular-nums" value={o.optionPoints == null ? "" : String(o.optionPoints)} onChange={v => updateManualOption(i, j, "optionPoints", intOnly(v))} />
                        <BButton size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove option ${j + 1}`} onClick={() => removeManualOption(i, j)} />
                      </div>
                    ))}
                  </div>
                )}
                <Input label="Remark" value={sc.remark ?? ""} onChange={v => updateManualSub(i, "remark", v)} />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <BButton variant="secondary" onClick={() => setManualDialogOpen(false)}>Cancel</BButton>
          <BButton onClick={handleSaveManual} disabled={manualSaving}>{manualSaving ? "Saving..." : editingManual ? "Update" : "Add"}</BButton>
        </DialogFooter></DialogContent>
      </Dialog>

      {/* Delete confirmations */}
      <AlertModal open={!!deleteCat} onOpenChange={o => !o && setDeleteCat(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Category" description={<>Delete <strong>{deleteCat?.categoryName}</strong>?</>} confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteCat} cancelLabel="Cancel" onCancel={() => setDeleteCat(null)} />
      <AlertModal open={!!deleteAuto} onOpenChange={o => !o && setDeleteAuto(null)} icon={AlertTriangle} iconClassName="text-destructive" title={fe ? "Delete Auto Fetch question" : "Delete Auto Question"} description={<>{fe ? "Delete this Auto Fetch question?" : "Delete this auto question?"}</>} confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteAuto} cancelLabel="Cancel" onCancel={() => setDeleteAuto(null)} />
      <AlertModal open={!!deleteManual} onOpenChange={o => !o && setDeleteManual(null)} icon={AlertTriangle} iconClassName="text-destructive" title={fe ? "Delete Manual Entry question" : "Delete Manual Criteria"} description={<>Delete <strong>{deleteManual?.criteriaName}</strong> and all sub criteria?</>} confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteManual} cancelLabel="Cancel" onCancel={() => setDeleteManual(null)} />

      {/* Clear all clubs points — SuperAdmin confirm (destructive; backed up + emailed + restorable). */}
      <AlertModal
        open={showClearConfirm} onOpenChange={o => !o && setShowClearConfirm(false)}
        icon={AlertTriangle} iconClassName="text-destructive"
        title="Clear ALL clubs' points?"
        description={<>
          This clears <strong>{clearStatus?.liveEntryCount ?? 0} point entr{(clearStatus?.liveEntryCount ?? 0) === 1 ? "y" : "ies"}</strong> across{" "}
          <strong>{clearStatus?.liveClubCount ?? 0} club{(clearStatus?.liveClubCount ?? 0) === 1 ? "" : "s"}</strong> in <strong>this district only</strong> (for the selected year).
          One club has many answered questions/criteria, so entries are more than clubs. A full <strong>backup is taken</strong> and an <strong>Excel is emailed to the DG &amp; District Admins</strong>. You can <strong>Restore</strong> it afterwards. Continue?
        </>}
        confirmLabel={clearing ? "Clearing…" : "Yes, clear all"}
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={doClearPoints} cancelLabel="Cancel" onCancel={() => setShowClearConfirm(false)}
      />
      {/* Restore cleared points — SuperAdmin confirm. */}
      <AlertModal
        open={showRestoreConfirm} onOpenChange={o => !o && setShowRestoreConfirm(false)}
        icon={RotateCcw} iconClassName="text-blue-600"
        title="Restore cleared points?"
        description={<>
          Restore the <strong>{clearStatus?.lastClearedCount ?? 0}</strong> entr{(clearStatus?.lastClearedCount ?? 0) === 1 ? "y" : "ies"} cleared on <strong>{clearStatus?.lastClearedDate ?? ""}</strong>?
          Any points entered since the clear will be replaced by the backup.
        </>}
        confirmLabel={restoring ? "Restoring…" : "Yes, restore"}
        onConfirm={doRestorePoints} cancelLabel="Cancel" onCancel={() => setShowRestoreConfirm(false)}
      />
    </div>
  );
}
