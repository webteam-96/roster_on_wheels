"use client";

import DOMPurify from "dompurify";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { getClub, getClubCitation, saveClubManualEntries, refreshClubAutoPoints } from "@/services/api";
import { Button, Input, Badge, Switch } from "@/components/sa/SaUi";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { RefreshCw, Save, Calculator } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AG, AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function ClubCitationPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const districtIdParam = Number(searchParams.get("districtId") || "0");
  const readOnly = searchParams.get("readOnly") === "true";
  // Edit-vs-read-only is determined PURELY by the URL ?readOnly=true flag.
  // - Caller from District → District Awards → Club Points → View: passes ?readOnly=true → read-only
  // - Caller from Club → District Awards: no readOnly → editable
  const canManage = !readOnly;

  const [clubName, setClubName] = useState("");
  const [districtId, setDistrictId] = useState(districtIdParam);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("auto");

  const [citationData, setCitationData] = useState<any>(null);
  const [manualAnswers, setManualAnswers] = useState<Record<number, { value: string; points: number; bonus: number }>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const club = await getClub(clubId);
      const dId = districtId || club.fkDistrictId || 0;
      if (!dId) { setErrorMessage("District ID not found."); setLoading(false); return; }
      if (!districtId) setDistrictId(dId);
      const data = await getClubCitation(clubId, dId);
      setClubName(club.clubName);
      setCitationData(data);
      // Initialize manual answers from saved data
      const answers: Record<number, { value: string; points: number; bonus: number }> = {};
      if (data.manualQuestions) {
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
    } catch { setErrorMessage("Failed to load citation data."); }
    finally { setLoading(false); }
  }, [clubId, districtId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleRefreshAuto = async () => {
    setRefreshing(true);
    try {
      await refreshClubAutoPoints(clubId, districtId);
      await fetchData();
      setSuccessMessage("Auto points refreshed.");
    } catch { setErrorMessage("Failed to refresh."); }
    finally { setRefreshing(false); }
  };

  // Normalize migrated/mixed-casing answer_type values to canonical
  // 'number' | 'yesno' | 'choose_one'. Must match the render-side mapping
  // below — otherwise the input renders (via fallback) but updateManualAnswer
  // never matches a branch and points stay 0 on every keystroke.
  const normalizeAnswerType = (raw: any, hasOptions: boolean): "number" | "yesno" | "choose_one" => {
    const r = String(raw ?? "").toLowerCase().trim().replace(/[\s_-]/g, "");
    if (r === "yesno" || r === "yn" || r === "boolean" || r === "bool" || r === "yes" || r === "no") return "yesno";
    if (r === "chooseone" || r === "choose" || r === "select" || r === "option" || r === "options" || r === "radio" || hasOptions) return "choose_one";
    return "number";
  };

  // Points are integers everywhere — round to whole number for display.
  const fmtPts = (n: number) => String(Math.round(Number(n) || 0));

  // Manual answer change handlers
  const updateManualAnswer = (subCriteriaId: number, value: string, sc: any) => {
    const answerType = normalizeAnswerType(sc.answerType, Array.isArray(sc.options) && sc.options.length > 0);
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

    setManualAnswers(prev => ({ ...prev, [subCriteriaId]: { value, points, bonus } }));
  };

  const handleSaveManual = async () => {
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
    } catch { setErrorMessage("Failed to save."); }
    finally { setSavingManual(false); }
  };

  const totalAuto = citationData?.totalAuto || 0;
  const totalManual = Object.values(manualAnswers).reduce((sum, a) => sum + a.points + a.bonus, 0);
  const grandTotal = totalAuto + totalManual;

  if (loading) return <ProtectedRoute><div className="flex justify-center py-20"><ListPageSkeleton /></div></ProtectedRoute>;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <SaBack
          href={readOnly ? `/districts/${districtId}/citation?tab=club_points` : `/clubs/${clubId}/dashboard${districtId ? `?districtId=${districtId}` : ""}`}
          label={readOnly ? "Back to district awards" : "Back to club"}
        />
        <AgHero
          chips={<><HeroChip dot={AG.gold}>RY {citationData?.yearLabel || "Current year"}</HeroChip><HeroChip>{clubName || "Club"}</HeroChip>{readOnly ? <HeroChip>View only</HeroChip> : null}</>}
          title="District Awards"
          lead="The club's citation points for the year: auto points the system counts from club activity, plus manual answers."
        >
          <HeroTile label="Auto points" value={fmtPts(Number(totalAuto))} sub={`${citationData?.autoEntries?.length ?? 0} activities counted`} />
          <HeroTile label="Manual points" value={fmtPts(Number(totalManual))} sub={`${citationData?.manualQuestions?.length ?? 0} question groups`} />
          <HeroTile label="Grand total" value={fmtPts(Number(grandTotal))} sub="Auto plus manual" />
        </AgHero>

        {citationData?.descriptionHtml && (
          <AgCard>
            <div className="text-body-regular text-text-primary" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(citationData.descriptionHtml) }} />
          </AgCard>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="auto">Auto Points</TabsTrigger>
            <TabsTrigger value="manual">Manual Points</TabsTrigger>
          </TabsList>

          {/* Auto Points Tab */}
          <TabsContent value="auto">
            <div className="space-y-4">
              {(!citationData?.autoEntries || citationData.autoEntries.length === 0) ? (
                <SaEmpty
                  icon={Calculator}
                  title="No auto points counted yet"
                  body="Auto points are counted from the club's activity this year (meetings, projects, members and more). Refresh to count them now."
                  action={<Button onClick={handleRefreshAuto} disabled={refreshing}>{refreshing ? "Refreshing..." : "Refresh auto points"}</Button>}
                />
              ) : (
                <AgCard>
                  <AgSectionHead
                    title="Auto points"
                    hint="Counted from club activity this year"
                    action={<Button variant="outline" size="sm" onClick={handleRefreshAuto} disabled={refreshing}><RefreshCw className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing..." : "Refresh"}</Button>}
                  />
                  <AgTable label="Auto points">
                    <thead>
                      <tr>
                        <th scope="col" className={agTh}>#</th>
                        <th scope="col" className={agTh}>Category</th>
                        <th scope="col" className={agTh}>Activity</th>
                        <th scope="col" className={agTh}>Sub Item</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Count</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Base Points</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Points</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Bonus</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {citationData.autoEntries.map((e: any, i: number) => {
                        const effectiveBase = e.subBasePoints != null && Number(e.subBasePoints) > 0
                          ? Number(e.subBasePoints)
                          : Number(e.basePoints || 0);
                        const subItemLabel = e.subItemDisplay || e.subItemName || (e.subItemType ? String(e.subItemType) : "-");
                        return (
                          <tr key={e.id}>
                            <td className={agTd}>{i + 1}</td>
                            <td className={agTd}>{e.categoryName}</td>
                            <td className={agTd}>{e.activityName}</td>
                            <td className={agTd}>{subItemLabel}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{e.answerValue || "-"}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(effectiveBase)}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(Number(e.pointsEarned))}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{Number(e.bonusEarned) > 0 ? fmtPts(Number(e.bonusEarned)) : "-"}</td>
                            <td className={cx(agTd, "text-end tabular-nums text-body-semibold")}>{fmtPts(Number(e.pointsEarned) + Number(e.bonusEarned))}</td>
                          </tr>
                        );
                      })}
                      <tr className="bg-background-secondary-default">
                        <td colSpan={6} className={cx(agTd, "text-body-semibold")}>Total Auto Points</td>
                        <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(citationData.autoEntries.reduce((s: number, e: any) => s + Number(e.pointsEarned), 0))}</td>
                        <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(citationData.autoEntries.reduce((s: number, e: any) => s + Number(e.bonusEarned), 0))}</td>
                        <td className={cx(agTd, "text-end tabular-nums")}>{fmtPts(Number(totalAuto))}</td>
                      </tr>
                    </tbody>
                  </AgTable>
                </AgCard>
              )}
            </div>
          </TabsContent>

          {/* Manual Points Tab */}
          <TabsContent value="manual">
            <div className="space-y-4">
              {(!citationData?.manualQuestions || citationData.manualQuestions.length === 0) ? (
                <SaEmpty
                  icon={Calculator}
                  title="No manual questions for this year"
                  body="The district has not set up manual citation questions for this Rotary year yet. When it does, they appear here for the club to answer."
                />
              ) : (
                <>
                  {citationData.manualQuestions.map((mc: any) => (
                    <AgCard key={mc.criteriaId}>
                      <AgSectionHead title={mc.categoryName} />
                      <div className="grid gap-3 lg:grid-cols-2">
                        {(mc.subCriteria || []).map((sc: any) => {
                          const answer = manualAnswers[sc.id] || { value: "", points: 0, bonus: 0 };
                          // Defensive normalization — old/migrated data may store
                          // answer_type with different casing / whitespace / synonyms.
                          // Map everything to the three canonical UI types so the
                          // input always renders.
                          const rawType = String(sc.answerType ?? "").toLowerCase().trim().replace(/[\s_-]/g, "");
                          let normalizedType: "number" | "yesno" | "choose_one";
                          if (rawType === "yesno" || rawType === "yn" || rawType === "boolean" || rawType === "bool" || rawType === "yes" || rawType === "no") {
                            normalizedType = "yesno";
                          } else if (rawType === "chooseone" || rawType === "choose" || rawType === "select" || rawType === "option" || rawType === "options" || rawType === "radio" || (Array.isArray(sc.options) && sc.options.length > 0)) {
                            normalizedType = "choose_one";
                          } else {
                            // Fallback: anything else (number, blank, unknown) → numeric input
                            normalizedType = "number";
                          }
                          return (
                            <div key={sc.id} className="flex flex-col gap-3 rounded-2lg border border-separator-border p-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="m-0 text-body-medium text-text-primary">{sc.title}</p>
                                  {sc.remark && <p className="m-0 mt-0.5 text-caption-1-regular text-text-tertiary">{sc.remark}</p>}
                                </div>
                                <Badge variant="secondary" className="shrink-0 tabular-nums">
                                  {fmtPts(answer.points + answer.bonus)}
                                </Badge>
                              </div>

                              {normalizedType === "number" && (
                                <div className="flex items-center gap-3">
                                  <Input type="number" step="1" className="w-32" value={answer.value}
                                    onChange={e => updateManualAnswer(sc.id, e.target.value.replace(/[^0-9-]/g, ""), sc)}
                                    disabled={!canManage} placeholder="Enter value" />
                                  <span className="text-caption-1-regular text-text-tertiary">× {Math.round(Number(sc.points) || 0)}{sc.isBonus ? ` + bonus ${Math.round(Number(sc.bonusPoints) || 0)}` : ""}</span>
                                </div>
                              )}

                              {normalizedType === "yesno" && (
                                <div className="flex items-center gap-4">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Switch checked={answer.value === "yes"}
                                      onCheckedChange={v => updateManualAnswer(sc.id, v ? "yes" : "no", sc)}
                                      disabled={!canManage} />
                                    <span className="text-body-regular text-text-primary">{answer.value === "yes" ? "Yes" : "No"}</span>
                                  </div>
                                  <span className="text-caption-1-regular text-text-tertiary">{sc.points} if Yes</span>
                                </div>
                              )}

                              {normalizedType === "choose_one" && (
                                <div className="space-y-2">
                                  {(sc.options || []).map((opt: any) => (
                                    <label key={opt.id} className="flex items-center gap-2 cursor-pointer">
                                      <input type="radio" name={`sc-${sc.id}`} value={String(opt.id)}
                                        checked={answer.value === String(opt.id)}
                                        onChange={() => updateManualAnswer(sc.id, String(opt.id), sc)}
                                        disabled={!canManage}
                                        className="size-4 accent-[var(--color-text-primary)]" />
                                      <span className="text-body-regular text-text-primary">{opt.optionText} ({opt.optionPoints})</span>
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </AgCard>
                  ))}

                  {canManage && (
                    <div className="flex justify-end">
                      <Button onClick={handleSaveManual} disabled={savingManual}>
                        <Save />{savingManual ? "Saving..." : "Save Manual Points"}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </ProtectedRoute>
  );
}
