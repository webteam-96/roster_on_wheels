"use client";
// District Admin fork (AG design, 3 Dec) of components/dashboard/GoalTargetSplitPanel: same API, split rules and save.

// Quarterly / Month-wise TARGETS (user 2026-09-25).
//
// Two buttons sit under the category tabs — Quarterly and Month-wise — and each opens a POPUP laid
// out exactly like the year-wise Goal Setting screen: one section per metric group (New Clubs, Total
// Members, Women Membership …), each showing
//
//     Total … as on July 1st      (read-only, same figure as the yearly screen)
//     Target                      (EDITABLE — one box per quarter, or per month)
//     Achieved                    (read-only, what happened in that period)
//     Percentage Achieved         (read-only, achieved ÷ that period's target)
//
// The YEARLY target is never touched here. It is shown as the figure the split must add up to, and
// the save is refused unless it does — no less, no more. Any distribution is allowed: 3/3/3/3,
// 0/1/10/1, even 12/0/0/0. The popup opens on an even split purely so nobody faces empty boxes.
//
// Only Membership and TRF reach this at all; Youth Service and Public Image are annual only, so the
// form comes back empty and the buttons never render. Only Club/District Admin may edit — a
// read-only caller passes readOnly and gets the same popup without inputs or a Save button.

import { useCallback, useEffect, useMemo, useState } from "react";
import { RiCalendar2Line, RiCalendarLine, RiCloseLine, RiSaveLine } from "@remixicon/react";
import { AgPill, AgProgress, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import type { GoalMonthlyForm, SaveGoalTargetSplitRequest } from "@/services/api";
import { isGoalSplitPilot } from "@/utils/goalSplitPilot";
import SuccessAlert from "@/components/SuccessAlert";

const MONTH_ORDER = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
const MONTH_LABEL: Record<number, string> = {
  7: "Jul", 8: "Aug", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dec",
  1: "Jan", 2: "Feb", 3: "Mar", 4: "Apr", 5: "May", 6: "Jun",
};
const QUARTER_LABEL: Record<number, string> = {
  1: "Q1 · Jul-Sep", 2: "Q2 · Oct-Dec", 3: "Q3 · Jan-Mar", 4: "Q4 · Apr-Jun",
};

type Period = "quarter" | "month";

export default function DistrictGoalTargetSplitPanel({
  form, onSave, readOnly = false, reloadKey,
}: {
  form: GoalMonthlyForm | null;
  onSave: (body: SaveGoalTargetSplitRequest) => Promise<GoalMonthlyForm>;
  readOnly?: boolean;
  reloadKey?: string;
}) {
  const [open, setOpen] = useState<Period | null>(null);
  const [draft, setDraft] = useState<Record<number, Record<number, number | null>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A save is confirmed by an alert the user must dismiss, not a small green line that is
  // easy to miss (user 2026-09-29). The popup closes at the same moment.
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Only metrics tracked across the year AND carrying a yearly target to split.
  const rows = useMemo(
    () => (form?.fields ?? []).filter((f) => f.monthlyTracked !== false && f.annualTarget != null),
    [form],
  );
  // What each section must total. For Membership the yearly target is the YEAR-END figure and the
  // club/district already holds `baseline`, so the thing being split is the GROWTH — 104 clubs today,
  // 108 wanted, so 4 to add. TRF starts from zero, so its target IS the growth.
  const baseOf = (f: (typeof rows)[number]) =>
    f.splitBase ?? ((f.annualTarget ?? 0) - (f.baseline ?? 0));
  const slots = open === "month" ? MONTH_ORDER : [1, 2, 3, 4];
  const label = (s: number) => (open === "month" ? MONTH_LABEL[s] : QUARTER_LABEL[s]);

  const reset = useCallback(() => {
    if (!open) return;
    const next: Record<number, Record<number, number | null>> = {};
    for (const f of rows) {
      const src = open === "month" ? (f.monthlyTargets ?? {}) : (f.quarterlyTargets ?? {});
      next[f.fieldId] = Object.fromEntries(slots.map((s) => [s, src[s] ?? null]));
    }
    setDraft(next);
    setError(null);
  }, [rows, open, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { reset(); }, [reset]);

  const achievedAt = (fieldId: number, slot: number) => {
    const f = rows.find((x) => x.fieldId === fieldId);
    if (!f) return null;
    if (open === "month") return f.monthly?.[slot] ?? null;
    return f.quarterlyAchieved?.[slot] ?? null;
  };

  const sumOf = (fieldId: number) => slots.reduce((t, s) => t + (draft[fieldId]?.[s] ?? 0), 0);
  // Re-evaluated on EVERY keystroke, so the row turns red the moment it stops matching.
  // A target of 0 is fine - a club may plan nothing this quarter and everything next. A NEGATIVE
  // one is not: it would mean planning to LOSE members, and since only the SUM was checked,
  // -40/40/40/4 balanced exactly like 11/11/11/11 and saved happily (user 2026-09-29). It then
  // poisoned the percentage, which divides by this target.
  const hasNegative = (fieldId: number) => slots.some((s) => (draft[fieldId]?.[s] ?? 0) < 0);
  const stateOf = (fieldId: number, base: number) => {
    const entered = sumOf(fieldId);
    const diff = Math.round((entered - base) * 100) / 100;
    const negative = hasNegative(fieldId);
    return { entered, diff, negative, ok: diff === 0 && !negative };
  };
  const allMatch = rows.every((f) => stateOf(f.fieldId, baseOf(f)).ok);
  const badRows = rows.filter((f) => !stateOf(f.fieldId, baseOf(f)).ok);
  const anySuggested = rows.some((f) => f.targetsAreSuggested);

  function setCell(fieldId: number, slot: number, raw: string) {
    const v = raw.trim() === "" ? null : Number(raw);
    if (v != null && Number.isNaN(v)) return;
    if (v != null && v < 0) return;   // a minus never lands in the box (zero is allowed)
    // Whole numbers only, money included (user 2026-09-29): a typed decimal is cut, not stored,
    // so what the box shows is exactly what the split will total.
    const whole = v == null ? null : Math.trunc(v);
    setDraft((d) => ({ ...d, [fieldId]: { ...(d[fieldId] ?? {}), [slot]: whole } }));
  }

  async function save() {
    if (!open) return;
    setSaving(true); setError(null);
    try {
      await onSave({
        yearId: form!.yearId,
        period: open,
        fields: rows.map((f) => ({ fieldId: f.fieldId, values: draft[f.fieldId] ?? {} })),
      });
      setSavedMsg(open === "quarter"
        ? "Quarterly targets saved successfully."
        : "Month-wise targets saved successfully.");
      setOpen(null);   // close the popup on success
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err?.response?.data?.message || "Could not save the split.");
    } finally {
      setSaving(false);
    }
  }

  if (!form || rows.length === 0) return null;
  // Pilot (user 2026-09-25): only District 5656 and Thane City View while this is being tested. The
  // API refuses a save from anyone else too, so hiding the buttons is not the only guard.
  if (!isGoalSplitPilot(form.clubId, form.districtId)) return null;
  const canEdit = !readOnly && form.isEditable;

  return (
    <>
      <SuccessAlert
        open={!!savedMsg}
        title="Saved"
        description={savedMsg ?? ""}
        onOk={() => setSavedMsg(null)}
      />
      {/* The two buttons, sitting under the category tabs. */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body-medium text-text-secondary">Target split</span>
        <Button variant="secondary" size="small" leadingIcon={RiCalendar2Line} onClick={() => setOpen("quarter")}>Quarterly</Button>
        <Button variant="secondary" size="small" leadingIcon={RiCalendarLine} onClick={() => setOpen("month")}>Month-wise</Button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true"
          aria-label={`${open === "quarter" ? "Quarterly" : "Month-wise"}: ${form.categoryName}`}>
          <div className="my-2 w-full max-w-[1200px] rounded-2lg border border-border-button-default bg-background-secondary-default sm:my-6">
            <div className="flex items-start gap-3 rounded-t-2lg border-b border-separator-border bg-background-primary-default px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 className="m-0 text-headline-semibold text-text-primary">
                  {open === "quarter" ? "Quarterly" : "Month-wise"}: {form.categoryName}
                </h3>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">
                  {form.entityName} · RY {form.yearLabel}: the yearly target split{canEdit ? "; change any box, the row must still total the year" : " (read only)"}
                </p>
              </div>
              <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label="Close" className="ms-auto" onClick={() => setOpen(null)} />
            </div>

            {anySuggested && canEdit && (
              <p className="m-0 border-b border-separator-border bg-background-primary-default px-4 py-3 text-body-regular text-text-secondary sm:px-6">
                These are a suggested even split of the yearly target: change them however you like
                (0, 1, 10, 1 is fine) as long as each section still totals its yearly target. Nothing is
                stored until you press Save.
              </p>
            )}

            <div className="flex flex-col gap-4 p-3 sm:p-6">
              {rows.map((f) => {
                const annual = f.annualTarget ?? 0;
                const base = baseOf(f);
                const st = stateOf(f.fieldId, base);
                const achievedTotal = slots.reduce((t, s) => t + (achievedAt(f.fieldId, s) ?? 0), 0);
                return (
                  <section key={f.fieldId} className="overflow-hidden rounded-2lg border border-border-button-default bg-background-primary-default">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-separator-border px-4 py-3 sm:px-5">
                      <div className="min-w-0">
                        <h4 className="m-0 text-headline-medium text-text-primary">{f.groupName || f.fieldLabel}</h4>
                        <span className="text-caption-1-medium text-text-secondary">{f.fieldLabel}</span>
                      </div>
                      <span className="text-body-regular text-text-secondary sm:ms-auto">
                        Target for the year <b className="ms-1 text-body-semibold tabular-nums text-text-primary">{annual}</b>
                      </span>
                      {f.baseline != null && (
                        <span className="text-body-regular text-text-secondary">
                          To add this year <b className="ms-1 text-body-semibold tabular-nums text-text-primary">{base}</b>
                        </span>
                      )}
                      <AgPill tone={st.ok ? "good" : "bad"}>
                        {st.entered} of {base}{!st.ok && ` (${st.negative ? "a target cannot be negative" : st.diff > 0 ? `${st.diff} too much` : `${-st.diff} short`})`}
                      </AgPill>
                      {annual > 0 && (
                        <div className="w-full">
                          <AgProgress value={(achievedTotal / annual) * 100} label={`${f.groupName || f.fieldLabel}: achieved ${achievedTotal} of ${annual}`} />
                        </div>
                      )}
                    </div>

                    <div className="-mx-px overflow-x-auto">
                      <table className="w-full min-w-max border-collapse">
                        <thead>
                          <tr>
                            <th className={`${agTh} sticky start-0 w-28 border-e border-separator-border sm:w-56`}><span className="sr-only">Row</span></th>
                            {slots.map((s) => (
                              <th key={s} className={`${agTh} text-end`}>{label(s)}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {f.baseline != null && (
                            <tr>
                              <td className={`${agTd} sticky start-0 whitespace-nowrap border-e bg-background-primary-default text-text-secondary`}>As on July 1st</td>
                              <td className={`${agTd} text-end tabular-nums text-text-secondary`} colSpan={slots.length}>{f.baseline}</td>
                            </tr>
                          )}

                          {/* Target — the only editable row. */}
                          <tr>
                            <td className={`${agTd} sticky start-0 border-e bg-background-primary-default text-body-semibold`}>Target</td>
                            {slots.map((s) => (
                              <td key={s} className={`${agTd} px-2 py-2 text-end`}>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  inputMode="numeric"
                                  aria-label={`Target ${label(s)}`}
                                  disabled={!canEdit}
                                  value={draft[f.fieldId]?.[s] ?? ""}
                                  onChange={(e) => setCell(f.fieldId, s, e.target.value)}
                                  className={`h-9 w-16 rounded-lg border bg-background-primary-default px-2 text-end text-body-medium tabular-nums text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-500 disabled:bg-background-secondary-default disabled:text-text-secondary sm:w-20 ${st.ok ? "border-border-button-default" : "border-text-error-primary"}`}
                                />
                              </td>
                            ))}
                          </tr>

                          <tr>
                            <td className={`${agTd} sticky start-0 border-e bg-background-primary-default text-text-secondary`}>Achieved</td>
                            {slots.map((s) => {
                              const a = achievedAt(f.fieldId, s);
                              return <td key={s} className={`${agTd} text-end tabular-nums`}>{a ?? "-"}</td>;
                            })}
                          </tr>

                          <tr>
                            <td className={`${agTd} sticky start-0 whitespace-nowrap border-e bg-background-primary-default text-text-secondary`}>Percentage Achieved</td>
                            {slots.map((s) => {
                              const a = achievedAt(f.fieldId, s);
                              const t = draft[f.fieldId]?.[s] ?? null;
                              // No cap (upstream 2026-10-16, replaces the 2026-09-25 cap): 24 of 12 = 200%.
                              const pct = a != null && t != null && t !== 0
                                ? Math.round((a / t) * 10000) / 100
                                : null;
                              return (
                                <td key={s} className={`${agTd} text-end tabular-nums text-text-secondary`}>
                                  {pct != null ? `${pct}%` : "-"}
                                </td>
                              );
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-b-2lg border-t border-separator-border bg-background-primary-default px-4 py-4 sm:px-6">
              {canEdit && !allMatch && (
                <span className="text-body-regular text-text-error-primary">
                  {badRows.map((f) => {
                    const b = baseOf(f); const st = stateOf(f.fieldId, b);
                    const why = st.negative ? "a target cannot be negative" : st.diff > 0 ? `${st.diff} too much` : `${-st.diff} short`;
                    return `${f.groupName || f.fieldLabel}: ${st.entered} of ${b} (${why})`;
                  }).join(" · ")}
                </span>
              )}
              {canEdit && error && <span className="text-body-regular text-text-error-primary">{error}</span>}
              <div className="ms-auto flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={() => setOpen(null)}>Close</Button>
                {canEdit && (
                  <>
                    <Button variant="secondary" onClick={reset} disabled={saving}>Reset</Button>
                    <Button leadingIcon={RiSaveLine} onClick={save} disabled={saving || !allMatch}
                      title={allMatch ? undefined : "Every section must total its yearly target before this can be saved"}>
                      {saving ? "Saving..." : "Save"}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
