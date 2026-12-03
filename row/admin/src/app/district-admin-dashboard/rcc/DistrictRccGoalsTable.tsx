"use client";

// District Admin fork (AG design, 3 Dec) of components/RccGoalsTable: the same rows (Category | Question | Goal |
// Achieved | %) worked out the same way, drawn as an AgTable with a progress bar per goal. rccRows also feeds the
// page's lead figures. The shared table stays for club admin and the oversight pages.

import { Fragment, type ReactNode } from "react";
import {
  sectionHeading, categoryShortName, overviewLabel, cardSourceNote, isRotaryOnlyCard, dayLabel, asOnWording, RAG_BANDS,
  type SectionView, type SectionCard,
} from "@/lib/goalRotaryLayout";
import { RCC_ROTARY_TARGET_KEYS } from "@/lib/rccGoals";
import type { GoalFieldWithValueDto } from "@/types/goalSetting";
import { AgProgress, AgTable, agTd, agTh } from "@/components/ag/AgUi";

const fmt = (f: GoalFieldWithValueDto | undefined) => {
  if (!f) return "-";
  if (f.dataType === "Boolean") return f.boolValue == null ? "-" : f.boolValue ? "Yes" : "No";
  if (f.numericValue == null) return "-";
  const s = Number(f.numericValue).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return f.dataType === "Currency" ? `$${s}` : s;
};
const noteOf = (g: SectionCard) => {
  const raw = cardSourceNote(g, null);
  const n = raw === "Updated from RISAO" && g.form.achievedAsOn ? `Updated from RISAO as on ${g.form.achievedAsOn}`
    : raw === "Updated from Rotary.org" && dayLabel(g.form.rotaryOrgUpdatedAt) ? `Updated from Rotary.org as on ${dayLabel(g.form.rotaryOrgUpdatedAt)}`
    : raw;
  if (n || !isRotaryOnlyCard(g)) return asOnWording(n);
  const d = dayLabel(g.form.rotaryOrgUpdatedAt);
  return d ? `Updated from Rotary.org as on ${d}` : "Updated from Rotary.org";
};

export interface RccRow { key: string; category: string; title: string; note: string | null; extra: ReactNode; goal: string; achieved: string; pct: number | null; hasGoal: boolean }

/** Every row of one section, as RccGoalsTable works them out. */
function sectionRows(s: SectionView): RccRow[] {
  const out: RccRow[] = [];
  for (const g of s.cards) {
    const category = categoryShortName(g.form.categoryId, g.form.categoryName);
    const note = noteOf(g);
    const row = (key: string, title: string, extra: ReactNode, goal: string, achieved: string, pct: number | null) =>
      out.push({ key, category, title, note, extra, goal, achieved, pct, hasGoal: goal !== "-" });
    if (g.fields.some((f) => f.fieldKey.startsWith("rag5_"))) {
      const vals = RAG_BANDS.map((b) => Number(g.fields.find((f) => f.fieldKey === b.key)?.numericValue ?? 0));
      row(g.name, g.name, (
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-caption-1-medium text-text-secondary">
          {RAG_BANDS.map((b, i) => <span key={b.key} className="inline-flex items-center gap-1"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: b.color }} />{b.label}: <b className="text-text-primary">{vals[i]}</b></span>)}
        </div>
      ), "-", `${vals.reduce((a, b) => a + b, 0).toLocaleString("en-IN")} clubs`, null);
      continue;
    }
    const pf = g.fields.find((f) => f.dataType === "Percentage");
    const gf = g.fields.find((f) => f.fieldRole === "Target" || RCC_ROTARY_TARGET_KEYS.has(f.fieldKey) || /_target$/.test(f.fieldKey));
    const af = g.fields.find((f) => f !== gf && f !== pf && (/achiev/i.test(f.fieldKey) || /achiev/i.test(f.fieldLabel)));
    if (!gf && !af) {
      g.fields.filter((f) => f !== pf).forEach((f) => row(`${g.name}-${f.fieldId}`, `${g.name}: ${overviewLabel(f.fieldLabel)}`, null, "-", fmt(f), null));
      continue;
    }
    const goal = gf?.numericValue != null ? Number(gf.numericValue) : null;
    const ach = af?.numericValue != null ? Number(af.numericValue) : null;
    if (gf?.dataType === "Boolean") {
      row(g.name, g.name, null, fmt(gf), fmt(af), gf.boolValue && af?.boolValue != null ? (af.boolValue ? 100 : 0) : null);
      continue;
    }
    const p = pf?.numericValue != null ? Number(pf.numericValue) : goal && goal > 0 && ach != null ? (ach / goal) * 100 : null;
    row(g.name, g.name, null, fmt(gf), fmt(af), p);
  }
  return out;
}

export const rccRows = (sections: SectionView[]) => sections.flatMap(sectionRows);

export default function DistrictRccGoalsTable({ sections, headingExtras }: {
  sections: SectionView[];
  headingExtras?: (s: SectionView) => ReactNode;
}) {
  if (sections.length === 0) return <p className="m-0 text-body-regular text-text-secondary">No RCC goals for this district.</p>;
  return (
    <AgTable label="RCC goals">
      <thead>
        <tr>
          <th className={agTh}>Category</th>
          <th className={agTh}>Question</th>
          <th className={`${agTh} text-end`}>Goal</th>
          <th className={`${agTh} text-end`}>Achieved</th>
          <th className={`${agTh} w-48`}>Progress</th>
        </tr>
      </thead>
      <tbody>
        {sections.map((s) => (
          <Fragment key={s.key}>
            <tr>
              <td colSpan={5} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-headline-medium text-text-primary">{sectionHeading(s)}</span>
                  {headingExtras?.(s)}
                </div>
              </td>
            </tr>
            {sectionRows(s).map((r) => (
              <tr key={r.key}>
                <td className={`${agTd} whitespace-nowrap text-text-secondary`}>{r.category}</td>
                <td className={`${agTd} min-w-52`}>
                  <div className="text-body-medium text-text-primary">{r.title}</div>
                  {r.note && <div className="text-caption-1-medium text-text-tertiary">{r.note}</div>}
                  {r.extra}
                </td>
                <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.goal}</td>
                <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.achieved}</td>
                <td className={agTd}>
                  {r.pct == null ? <span className="text-text-tertiary">-</span> : (
                    <div className="flex items-center gap-3">
                      <div className="min-w-20 flex-1"><AgProgress value={r.pct} tone={r.pct >= 100 ? "navy" : "blue"} label={`${r.title}: ${Math.round(r.pct)}%`} /></div>
                      <span className="w-12 text-end text-body-medium tabular-nums">{r.pct.toLocaleString("en-IN", { maximumFractionDigits: 0 })}%</span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </AgTable>
  );
}
