"use client";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

import DOMPurify from "dompurify";

/**
 * District Citation v2 — club-side single-page module.
 *
 * Visual language follows the Club Admin Dashboard family (gradient summary
 * band, KpiCard tiles, slate cards, segmented tab strip). All data still
 * flows through the v1 API surface (getClubCitation / saveClubManualEntries
 * / refreshClubAutoPoints) so no backend changes are required.
 *
 * Query params honoured (frontend-only behaviour, mirrors v1):
 *   ?returnTo=<encoded path>  → custom Back target (e-gov dashboard).
 *   ?readOnly=true            → district-admin viewing; Save and inputs disabled.
 *   ?districtId=<id>          → override the district resolved from the club.
 *
 * Save is further gated on (isSuperAdmin || isAdmin), matching v1.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  Award, Calculator, RefreshCw, Save, CheckCircle2, FileText,
} from "@/components/icons";
import {
  getClub,
  getClubCitation,
  saveClubManualEntries,
  getDistrictAwardsConfig,
  refreshClubAutoPoints,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import LoadingButton from "@/components/v2/LoadingButton";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import DistrictEgovernanceTabBar from "@/components/dashboard/DistrictEgovernanceTabBar";
import DistrictEgovernanceKpis from "@/components/dashboard/DistrictEgovernanceKpis";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useCurrentRotaryYear } from "@/hooks/useCurrentRotaryYear";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";

import { appLocale } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
import { V2Hero } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { AgCard, AgKpi, AgProgress, agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
// ── Types ───────────────────────────────────────────────────────────────────
// Citation responses are loosely typed in the v1 API, so we mirror that shape
// with permissive `any`-shaped helpers rather than introducing a new type file.

interface ManualAnswer {
  value: string;
  points: number;
  bonus: number;
}

// Default e-gov landing for the Back chevron when no ?returnTo is given.
const DEFAULT_BACK = "/club-admin-dashboard/e-governance";

// Defensive normalization for sub_criteria.answer_type — old/migrated data may
// store the value with different casing/whitespace/synonyms (e.g. "Yes/No",
// "Number", "Choose One"). Map everything to the three canonical UI types so
// rendering AND the points calculation always pick a branch.
// Indian-style thousand grouping, no decimals (points are integers everywhere).
function fmtPts(n: number) {
  return Math.round(Number(n) || 0).toLocaleString(appLocale());
}

// A typed number answer below zero (blank / "-" alone are not negative figures).
function isNegativeAnswer(value: string | undefined): boolean {
  const v = (value ?? "").trim();
  return v !== "" && v !== "-" && Number(v) < 0;
}

function normalizeAnswerType(sc: { answerType?: unknown; options?: unknown }): "number" | "yesno" | "choose_one" | "text" {
  const raw = String(sc.answerType ?? "").toLowerCase().trim().replace(/[\s_-]/g, "");
  if (raw === "text") return "text";   // District Goals text answer, no points (user 2026-11-16)
  if (raw === "yesno" || raw === "yn" || raw === "boolean" || raw === "bool" || raw === "yes" || raw === "no") return "yesno";
  if (raw === "chooseone" || raw === "choose" || raw === "select" || raw === "option" || raw === "options" || raw === "radio" || (Array.isArray(sc.options) && sc.options.length > 0)) return "choose_one";
  return "number"; // Fallback for "number", blank, or unknown
}

// Named export — embeddable view (see ocv-gov/v2 for the rationale). The route's
// prop-less default export is below.
export function ClubCitationV2View({ clubId: propClubId, embedded = false, readOnly: readOnlyProp, districtId: districtIdProp, yearId: yearIdProp }: { clubId?: number; embedded?: boolean; readOnly?: boolean; districtId?: number; yearId?: number | null } = {}) {
  useSyncClubIdFromUrl(!embedded);
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = propClubId ?? Number(params.id);

  const returnToParam = searchParams.get("returnTo");
  // Props win when rendered inline (District Awards ▸ Club Points ▸ View); fall
  // back to URL params for the standalone route.
  const readOnly = readOnlyProp ?? (searchParams.get("readOnly") === "true");
  const districtIdParam = districtIdProp ?? Number(searchParams.get("districtId") || "0");

  // Edit-vs-read-only is determined by the URL ?readOnly=true flag AND the District Awards
  // activation flag: if a SuperAdmin has DISABLED awards for this district+year, point entry is
  // read-only here too (and the API rejects saves regardless).
  const [awardsDisabled, setAwardsDisabled] = useState(false);
  // Citation entry can only ever write the CURRENT Rotary year — the service
  // resolves IsCurrent = 1 itself and there is no way to target a past one. So
  // the year rule here is the current-year one, not "the year on screen".
  const { user, isSuperAdmin } = useAuth();
  const currentYearId = useCurrentRotaryYear();
  const citationYearRights = useMemo(
    () => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const hasCurrentYearRights = canEditYearless(citationYearRights, currentYearId, isSuperAdmin);
  const canManage = !readOnly && !awardsDisabled && hasCurrentYearRights;

  const [clubName, setClubName] = useState("");
  const [districtId, setDistrictId] = useState(districtIdParam);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // The first negative answer: after the error is closed, the page scrolls to it and focuses it.
  const [focusAfterError, setFocusAfterError] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"auto" | "manual">("auto");

  const [citationData, setCitationData] = useState<any>(null);
  const [manualAnswers, setManualAnswers] = useState<Record<number, ManualAnswer>>({});

  // Back URL: honour ?returnTo first; fall back to the e-gov dashboard. v1's
  // legacy `/clubs/[id]/dashboard` fallback is intentionally retired here.
  const backUrl = returnToParam
    ? decodeURIComponent(returnToParam)
    : readOnly && districtId
      ? `/districts/${districtId}/citation?tab=club_points`
      : DEFAULT_BACK;

  // Pick up the global topbar year (?yearId=) so this page's citation total
  // matches what the dashboard Overview's Citation Score card shows.
  const urlYearStr = searchParams.get("yearId");
  const urlYearId = yearIdProp ?? (urlYearStr ? parseInt(urlYearStr, 10) || null : null);

  // District Awards activation for this club's district + year. Disabled ⇒ read-only entry.
  useEffect(() => {
    let cancelled = false;
    if (!districtId || !urlYearId) { setAwardsDisabled(false); return; }
    getDistrictAwardsConfig(districtId, urlYearId)
      .then((c) => { if (!cancelled) setAwardsDisabled(!c.isEnabled); })
      .catch(() => { if (!cancelled) setAwardsDisabled(false); });
    return () => { cancelled = true; };
  }, [districtId, urlYearId]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const club = await getClub(clubId);
      const dId = districtId || club.fkDistrictId || 0;
      if (!dId) {
        setErrorMessage("District ID not found.");
        setLoading(false);
        return;
      }
      if (!districtId) setDistrictId(dId);

      const data = await getClubCitation(clubId, dId, urlYearId);
      setClubName(club.clubName);
      setCitationData(data);

      // Seed manualAnswers from server-side saved values.
      const answers: Record<number, ManualAnswer> = {};
      if (data?.manualQuestions) {
        for (const mc of data.manualQuestions) {
          for (const sc of (mc.subCriteria || [])) {
            answers[sc.id] = {
              value: sc.answerValue || "",
              points: Number(sc.pointsEarned) || 0,
              bonus: Number(sc.bonusEarned) || 0,
            };
          }
        }
      }
      setManualAnswers(answers);
    } catch (err: any) {
      const detail = err?.response?.data?.message || err?.message || "Unknown error";
      setErrorMessage(`Failed to load awards data: ${detail}`);
    } finally {
      setLoading(false);
    }
  }, [clubId, districtId, urlYearId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleRefreshAuto = async () => {
    setRefreshing(true);
    try {
      await refreshClubAutoPoints(clubId, districtId);
      await fetchData();
      setSuccessMessage("Auto points refreshed.");
    } catch {
      setErrorMessage("Failed to refresh.");
    } finally {
      setRefreshing(false);
    }
  };

  // Mirror v1's per-answer points/bonus computation so the live total in the
  // header band updates without a round-trip.
  const updateManualAnswer = (subCriteriaId: number, value: string, sc: any) => {
    const answerType = normalizeAnswerType(sc);
    let points = 0;
    let bonus = 0;

    if (answerType === "number") {
      const numVal = Number(value) || 0;
      points = numVal * Number(sc.points);
      if (sc.isBonus) {
        if (Number(sc.minBonus) === 0 && Number(sc.maxBonus) === 0) {
          bonus = Number(sc.bonusPoints);
        } else {
          if (numVal >= Number(sc.minBonus) && Number(sc.minBonus) > 0) bonus = Number(sc.bonusPoints);
          if (Number(sc.maxBonus) > 0 && numVal > Number(sc.maxBonus)) points = Number(sc.maxBonus) * Number(sc.points);
        }
      }
      if (numVal === 0) { points = 0; bonus = 0; }
    } else if (answerType === "yesno") {
      points = value === "yes" ? Number(sc.points) : 0;
    } else if (answerType === "choose_one") {
      const selectedOpt = (sc.options || []).find((o: any) => String(o.id) === value);
      points = selectedOpt ? Number(selectedOpt.optionPoints) : 0;
    }

    setManualAnswers((prev) => ({ ...prev, [subCriteriaId]: { value, points, bonus } }));
  };

  const handleSaveManual = async () => {
    // Number answers cannot be negative (user 2026-10-08) - name every question that has one.
    const negative: string[] = [];
    let firstId: number | null = null;
    for (const mc of citationData?.manualQuestions || []) {
      for (const sc of (mc.subCriteria || [])) {
        if (normalizeAnswerType(sc) !== "number") continue;
        if (isNegativeAnswer(manualAnswers[sc.id]?.value)) {
          negative.push(sc.title || `Question ${sc.id}`);
          if (firstId == null) firstId = sc.id;
        }
      }
    }
    if (negative.length > 0) {
      setFocusAfterError(firstId);
      setErrorMessage(`Points cannot be negative. Please enter 0 or more for: ${negative.join(", ")}. `
        + `The ${negative.length === 1 ? "box is" : "boxes are"} marked in red.`);
      return;
    }
    setSavingManual(true);
    try {
      const entries = Object.entries(manualAnswers).map(([id, ans]) => ({
        districtId,
        subCriteriaId: Number(id),
        answerValue: ans.value,
        pointsEarned: ans.points,
        bonusEarned: ans.bonus,
      }));
      await saveClubManualEntries(clubId, entries);
      setSuccessMessage("Manual entries saved.");
      await fetchData();
    } catch (e: any) {
      setErrorMessage(e?.response?.data?.message || "Failed to save.");
    } finally {
      setSavingManual(false);
    }
  };

  const totalAuto = Number(citationData?.totalAuto || 0);
  const totalManual = useMemo(
    () => Object.values(manualAnswers).reduce((sum, a) => sum + a.points + a.bonus, 0),
    [manualAnswers],
  );
  const grandTotal = totalAuto + totalManual;

  const yearLabel: string = citationData?.yearLabel || "Current Year";

  // Static E-Governance KPI cards + tab bar — rendered in BOTH the loading and
  // loaded states (so it never pops in / shifts the page). Only shown for the
  // district read-only view opened from District Awards ▸ Club Points ▸ View.
  const districtTopBar = !embedded && readOnly && districtId ? (
    <div className="space-y-4">
      <DistrictEgovernanceKpis districtId={districtId} yearId={urlYearId} />
      <DistrictEgovernanceTabBar />
    </div>
  ) : null;

  // ── Loading / shell ────────────────────────────────────────────────────
  if (loading) {
    const loadingBody = (
      <div className="space-y-5">
        {districtTopBar}
        <SkeletonRows />
      </div>
    );
    if (embedded) return loadingBody;
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="District Awards"
          pageSubtitle="Auto + manual award points"
          activeNavHref="/club-admin-dashboard/e-governance"
        >
          {loadingBody}
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  const body = (
      <div className="space-y-5">
        <SuccessAlert
          open={!!successMessage}
          title="Success"
          description={successMessage || ""}
          onOk={() => setSuccessMessage(null)}
        />
        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => {
            setErrorMessage(null);
            // Take the user straight to the first negative box (long district question lists).
            if (focusAfterError != null) {
              const id = focusAfterError;
              setFocusAfterError(null);
              setTimeout(() => {
                const el = document.getElementById(`award-answer-${id}`) as HTMLInputElement | null;
                el?.scrollIntoView({ behavior: "smooth", block: "center" });
                el?.focus({ preventScroll: true });
                el?.select();
              }, 50);
            }
          }}
        />

        {/* District Awards disabled for this year → read-only notice (entry is also API-blocked). */}
        {awardsDisabled && (
          <div className="rounded-2lg border border-transparent bg-status-orange-background px-4 py-2.5 text-sm text-status-orange-text">
            District Awards is not activated{yearLabel ? ` for RY ${yearLabel}` : ""}.
          </div>
        )}

        {/* Static E-Governance KPI cards + tab bar (also rendered during loading so
            it never shifts). */}
        {districtTopBar}

        {/* Standalone: navy lead with the score. Embedded (E-Governance tab): one score card with the auto/manual split. */}
        {!embedded ? (
          <V2Hero title="District Awards" lead={<>RY {yearLabel}{readOnly ? " · District view (read-only)" : ""}</>} backHref={backUrl}>
            <HeroTile label="Grand total" value={fmtPts(grandTotal)} sub="auto + manual points" />
            <HeroTile label="Auto points" value={fmtPts(totalAuto)} sub="system-calculated" />
            <HeroTile label="Manual points" value={fmtPts(totalManual)} sub="self-declared" />
          </V2Hero>
        ) : (
          <AgCard ariaLabel="District awards score">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-4"><AgKpi big label={`RY ${yearLabel} awards score`} value={fmtPts(grandTotal)} sub="auto + manual points" /></div>
              <div className="flex flex-col gap-3 lg:col-span-8">
                {([["Auto points", totalAuto], ["Manual points", totalManual]] as const).map(([label, v]) => (
                  <div key={label} className="grid grid-cols-[120px_1fr_80px] items-center gap-3">
                    <span className="text-body-medium text-text-secondary">{label}</span>
                    <AgProgress value={grandTotal > 0 ? (v / grandTotal) * 100 : 0} label={`${label} share`} tone={label === "Auto points" ? "navy" : "gold"} />
                    <span className="text-end text-body-medium tabular-nums text-text-primary">{fmtPts(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </AgCard>
        )}

        {/* ── Description (optional, HTML from API) ───────────────────── */}
        {citationData?.descriptionHtml && (
          <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
            <div className="px-6 py-4 border-b border-separator-border flex items-center gap-2">
              <FileText size={14} className="text-text-secondary" />
              <h3 className="text-headline-semibold text-text-primary">About these awards</h3>
            </div>
            <div
              className="px-5 py-4 text-sm text-text-primary leading-relaxed prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(citationData.descriptionHtml) }}
            />
          </div>
        )}

        {/* ── Tab strip ───────────────────────────────────────────────── */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border p-1.5 inline-flex w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab("auto")}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition flex-1 sm:flex-initial ${
              activeTab === "auto"
                ? "bg-accent-700 text-white "
                : "text-text-secondary hover:bg-background-secondary-default hover:text-status-blue-text"
            }`}
          >Auto Points</button>
          <button
            type="button"
            onClick={() => setActiveTab("manual")}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg transition flex-1 sm:flex-initial ${
              activeTab === "manual"
                ? "bg-accent-700 text-white "
                : "text-text-secondary hover:bg-background-secondary-default hover:text-status-blue-text"
            }`}
          >Manual Points</button>
        </div>

        {/* ── Auto Points tab ─────────────────────────────────────────── */}
        {activeTab === "auto" && (
          <AutoPointsPanel
            citationData={citationData}
            totalAuto={totalAuto}
            refreshing={refreshing}
            onRefresh={handleRefreshAuto}
            canRefresh={!readOnly}
          />
        )}

        {/* ── Manual Points tab ───────────────────────────────────────── */}
        {activeTab === "manual" && (
          <ManualPointsPanel
            citationData={citationData}
            manualAnswers={manualAnswers}
            canManage={canManage}
            saving={savingManual}
            onChange={updateManualAnswer}
            onSave={handleSaveManual}
          />
        )}
      </div>
  );

  if (embedded) return body;

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="District Awards"
        pageSubtitle="Auto + manual award points"
        activeNavHref="/club-admin-dashboard/e-governance"
      >
        {body}
      </ClubAdminShell>
    </ProtectedRoute>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Sub-panels
// ────────────────────────────────────────────────────────────────────────────

function AutoPointsPanel({
  citationData, totalAuto, refreshing, onRefresh, canRefresh,
}: {
  citationData: any;
  totalAuto: number;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
  canRefresh: boolean;
}) {
  const entries: any[] = citationData?.autoEntries || [];
  const sumPoints = entries.reduce((s, e) => s + Number(e.pointsEarned || 0), 0);
  const sumBonus = entries.reduce((s, e) => s + Number(e.bonusEarned || 0), 0);

  return (
    <div className="space-y-4">
      <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
        <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h3 className="text-headline-semibold text-text-primary">Auto-calculated Points</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Derived from system data (projects, meetings, members, etc.)
            </p>
          </div>
          {canRefresh && (
            <LoadingButton
              onAction={onRefresh}
              forcePending={refreshing}
              loadingLabel="Refreshing…"
              spinnerSize={13}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 h-10 rounded-full border border-transparent text-status-blue-text hover:bg-background-secondary-default disabled:opacity-50"
            >
              {!refreshing && <RefreshCw size={13} />}
              Refresh Auto Points
            </LoadingButton>
          )}
        </div>

        {entries.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-text-tertiary">
            <Calculator size={32} className="mb-3 opacity-60" />
            <p className="text-xs">
              No auto points calculated yet.{canRefresh ? " Click “Refresh Auto Points” to compute." : ""}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
              <thead>
                <tr>
                  <th className={cx(agTh, "w-10")}>#</th>
                  <th className={agTh}>Category</th>
                  <th className={agTh}>Activity</th>
                  <th className={agTh}>Sub Item</th>
                  <th className={cx(agTh, "text-end!")}>Base Points</th>
                  <th className={cx(agTh, "text-center!")}>Count</th>
                  <th className={cx(agTh, "text-end!")}>Bonus</th>
                  <th className={cx(agTh, "text-end!")}>Total</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e, i) => {
                  const pts = Number(e.pointsEarned || 0);
                  const bns = Number(e.bonusEarned || 0);
                  // Sub-item lineage: backend ships e.subItemDisplay built from
                  // the area of focus (CASE in the
                  // /api/clubs/{id}/citation SQL). Fall back to the raw
                  // sub_item_name then the type when nothing else is set.
                  const subItemText = e.subItemDisplay || e.subItemName || e.subItemType || "–";
                  // Per-unit base points: prefer the sub-item's base if this
                  // row is for a sub-item, else the question's base.
                  const basePts = Number(
                    e.subItemId
                      ? (e.subBasePoints ?? e.basePoints ?? 0)
                      : (e.basePoints ?? 0)
                  );
                  return (
                    <tr key={e.id ?? i} className="hover:bg-background-secondary-default">
                      <td className={cx(agTd, "text-text-secondary")}>{i + 1}</td>
                      <td className={cx(agTd, "text-text-primary")}>{e.categoryName || "–"}</td>
                      <td className={cx(agTd, "text-text-primary")}>{e.activityName || "–"}</td>
                      <td className={cx(agTd, "text-text-secondary whitespace-normal wrap-break-word")}>{subItemText}</td>
                      <td className={cx(agTd, "text-end tabular-nums text-text-primary")}>{fmtPts(basePts)}</td>
                      <td className={cx(agTd, "text-center text-text-primary tabular-nums")}>{e.answerValue || "–"}</td>
                      <td className={cx(agTd, "text-end tabular-nums text-status-orange-text")}>{bns > 0 ? fmtPts(bns) : "–"}</td>
                      <td className={cx(agTd, "text-end font-semibold tabular-nums text-status-blue-text")}>{fmtPts(pts + bns)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-background-secondary-default">
                <tr>
                  <td className={cx(agTd, "font-bold")} colSpan={6}>Total Auto Points</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(sumBonus)}</td>
                  <td className={cx(agTd, "text-end tabular-nums")} >
                    {fmtPts(totalAuto)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function ManualPointsPanel({
  citationData, manualAnswers, canManage, saving, onChange, onSave,
}: {
  citationData: any;
  manualAnswers: Record<number, ManualAnswer>;
  canManage: boolean;
  saving: boolean;
  onChange: (subCriteriaId: number, value: string, sc: any) => void;
  onSave: () => Promise<void>;
}) {
  const categories: any[] = citationData?.manualQuestions || [];

  if (categories.length === 0) {
    return (
      <div className="bg-background-primary-default rounded-2lg border border-separator-border">
        <div className="flex flex-col items-center py-14 text-text-tertiary">
          <Calculator size={32} className="mb-3 opacity-60" />
          <p className="text-xs">No manual questions configured for this year.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {categories.map((mc) => (
        <div key={mc.criteriaId} className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border bg-status-blue-background flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-status-blue-background text-status-blue-text flex items-center justify-center">
              <Award size={14} />
            </div>
            <h3 className="text-headline-semibold text-text-primary">{mc.categoryName}</h3>
          </div>
          <div className="p-4 space-y-3">
            {(mc.subCriteria || []).map((sc: any) => {
              const answer = manualAnswers[sc.id] || { value: "", points: 0, bonus: 0 };
              return (
                <ManualRow
                  key={sc.id}
                  sc={sc}
                  answer={answer}
                  canManage={canManage}
                  onChange={onChange}
                />
              );
            })}
          </div>
        </div>
      ))}

      {canManage && (
        <div className="flex justify-end">
          <LoadingButton
            onAction={onSave}
            forcePending={saving}
            loadingLabel="Saving…"
            spinnerSize={13}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full bg-status-orange-background0 text-white hover:bg-amber-600 disabled:opacity-50"
          >
            {!saving && <Save size={13} />}
            Save Manual Points
          </LoadingButton>
        </div>
      )}
    </div>
  );
}

function ManualRow({
  sc, answer, canManage, onChange,
}: {
  sc: any;
  answer: ManualAnswer;
  canManage: boolean;
  onChange: (subCriteriaId: number, value: string, sc: any) => void;
}) {
  const earned = answer.points + answer.bonus;
  const earnedChipClass = earned > 0
    ? "bg-status-lime-background text-status-lime-text border-transparent"
    : "bg-background-secondary-default text-text-secondary border-separator-border";
  const normalizedType = normalizeAnswerType(sc);
  const negative = normalizedType === "number" && isNegativeAnswer(answer.value);

  return (
    <div className={`rounded-2lg border p-3 transition ${negative ? "border-red-400 bg-status-rose-background/40" : "border-separator-border hover:border-blue-200"}`}>
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-text-primary">{sc.title}</p>
          {sc.remark && <p className="text-xs text-text-secondary mt-0.5">{sc.remark}</p>}
        </div>
        <span className={`shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md whitespace-nowrap tabular-nums ${earnedChipClass}`}>
          {earned > 0 && <CheckCircle2 size={11} />}
          {fmtPts(earned)}
        </span>
      </div>

      {normalizedType === "number" && (
        <div className="flex items-center gap-3 flex-wrap">
          {/* Plain text box with a numeric keypad: no up/down arrows and no scroll-wheel changes -
              the club types the figure (user 2026-10-08). Non-digits are still stripped below. */}
          <input
            id={`award-answer-${sc.id}`}
            type="text"
            inputMode="numeric"
            aria-invalid={negative}
            value={answer.value}
            onChange={(e) => onChange(sc.id, e.target.value.replace(/[^0-9-]/g, ""), sc)}
            disabled={!canManage}
            placeholder="0"
            className={`w-32 px-3 py-1.5 text-sm border rounded-lg focus:outline-hidden focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${
              negative ? "border-red-500 text-status-rose-text focus:ring-red-400" : "border-separator-border focus:ring-blue-500"}`}
          />
          <span className="text-xs text-text-secondary">
            × {fmtInt(Number(sc.points))}{sc.isBonus ? ` · bonus ${fmtInt(Number(sc.bonusPoints))}` : ""}
          </span>
          {negative && <span className="w-full text-xs font-medium text-status-rose-text">Points cannot be negative - enter 0 or more.</span>}
        </div>
      )}

      {normalizedType === "yesno" && (
        <div className="flex items-center gap-4 flex-wrap">
          <div className="inline-flex rounded-lg border border-separator-border p-0.5 bg-background-secondary-default">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => onChange(sc.id, "yes", sc)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition ${
                answer.value === "yes"
                  ? "bg-emerald-600 text-white "
                  : "text-text-secondary hover:bg-card"
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              Yes
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => onChange(sc.id, "no", sc)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition ${
                answer.value === "no" || answer.value === ""
                  ? answer.value === "no"
                    ? "bg-status-rose-background0 text-white "
                    : "text-text-secondary hover:bg-card"
                  : "text-text-secondary hover:bg-card"
              } disabled:opacity-60 disabled:cursor-not-allowed`}
            >
              No
            </button>
          </div>
          <span className="text-xs text-text-secondary">{fmtInt(Number(sc.points))} if Yes</span>
        </div>
      )}

      {normalizedType === "text" && (
        <textarea
          id={`award-answer-${sc.id}`}
          rows={2}
          maxLength={500}
          value={answer.value}
          onChange={(e) => onChange(sc.id, e.target.value, sc)}
          disabled={!canManage}
          placeholder="Type your answer..."
          className="w-full px-3 py-1.5 text-sm border border-separator-border rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 disabled:bg-background-secondary-default disabled:text-text-secondary disabled:cursor-not-allowed resize-y"
        />
      )}

      {normalizedType === "choose_one" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(sc.options || []).map((opt: any) => {
            const checked = answer.value === String(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition text-sm ${
                  checked
                    ? "border-blue-500 bg-status-blue-background text-status-blue-text"
                    : "border-separator-border hover:border-blue-300 hover:bg-background-secondary-default text-text-primary"
                } ${!canManage ? "cursor-not-allowed opacity-70" : ""}`}
              >
                <input
                  type="radio"
                  name={`sc-${sc.id}`}
                  value={String(opt.id)}
                  checked={checked}
                  onChange={() => onChange(sc.id, String(opt.id), sc)}
                  disabled={!canManage}
                  className="h-4 w-4 text-blue-600"
                />
                <span className="flex-1">{opt.optionText}</span>
                <span className="text-xs font-semibold tabular-nums text-text-secondary">
                  {fmtInt(Number(opt.optionPoints))}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
