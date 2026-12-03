"use client";

// District Admin fork (AG design, 3 Dec) of components/goal-flow/GoalGridEditor as District Set Goals uses it (no %
// column, RCC goal column on RCC lines, locks per club and section). Same behaviour: pick a question on the left, a
// Goal box per club on the right (blank = no goal), "Same goal for all" fills the shown rows except locked ones,
// search + "No goal yet". The shared editor stays for Disha / RID callers.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { RiCheckLine, RiCloseLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SearchField } from "@/components/base/search-field/search-field";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { ClubAvatar } from "@/app/ag-dashboard/membership/agPageParts";
import { TYPE_LABEL, groupBy } from "@/components/goal-flow/common";
import { cx } from "@/utils/cx";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

export interface GridQuestion {
  key: string; title: string; category: string; source: string; answerType: string;
  extra?: ReactNode;
  rccGoal?: Record<number, number | null>;   // RCC line: each club's Rotary.org RCC goal next to its District Set Goal
}
export interface GridEntity { id: number; name: string }

// A goal is a number of 0 or more (the shared editor's type="number" min=0 box).
const goalText = (v: string) => v.replace(/[^\d.]/g, "");
const sourceLabel = (s: string) => (s === "auto" ? "Auto Fetch" : s === "manual" ? "Manual Entry" : s);

export default function GoalGridEditor({ questions, entities, goals, answers, canEdit, onGoal, emptyText, toolbar, rowTag, isLocked }: {
  questions: GridQuestion[]; entities: GridEntity[];
  goals: Record<string, Record<number, string>>;
  answers: Record<string, Record<number, string | null>>;
  canEdit: boolean; onGoal: (qKey: string, entityId: number, value: string) => void; emptyText: string;
  toolbar?: (qKey: string, shownIds: number[]) => ReactNode;
  rowTag?: (qKey: string, entityId: number) => ReactNode;
  isLocked?: (qKey: string, entityId: number) => boolean;
}) {
  const [sel, setSel] = useState<string | null>(questions[0]?.key ?? null);
  const [q, setQ] = useState("");
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [bulk, setBulk] = useState("");
  useEffect(() => { if (!questions.some((x) => x.key === sel)) setSel(questions[0]?.key ?? null); }, [questions, sel]);

  const cur = questions.find((x) => x.key === sel) ?? null;
  const hasGoalBox = cur?.answerType === "number";
  const rccCol = !!cur?.rccGoal;
  const g = useMemo(() => (sel && goals[sel]) || {}, [goals, sel]);
  const shown = useMemo(() => entities.filter((e) =>
    e.name.toLowerCase().includes(q.trim().toLowerCase()) && (!onlyEmpty || !g[e.id])), [entities, q, onlyEmpty, g]);
  const setCount = (k: string) => entities.filter((e) => !!goals[k]?.[e.id]).length;
  const indexOf = new Map(entities.map((e, i) => [e.id, i]));

  if (questions.length === 0)
    return (
      <AgCard>
        <p className="m-0 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary">{emptyText}</p>
      </AgCard>
    );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
      {/* Questions */}
      <AgCard padded={false} className="self-start overflow-hidden lg:sticky lg:top-3">
        <div className="flex items-baseline justify-between gap-2 border-b border-separator-border px-4 py-3">
          <h3 className="m-0 text-headline-semibold text-text-primary">Questions</h3>
          <span className="text-caption-1-medium text-text-tertiary tabular-nums">{questions.length}</span>
        </div>
        <div className="max-h-[40vh] overflow-y-auto lg:max-h-[70vh]">
          {groupBy(questions, (x) => x.category).map(([cat, rows]) => (
            <div key={cat}>
              <div className="bg-background-secondary-default px-4 py-1.5 text-caption-1-semibold text-text-secondary">{cat}</div>
              {rows.map((x) => {
                const n = setCount(x.key), on = sel === x.key;
                return (
                  <button key={x.key} type="button" aria-pressed={on} onClick={() => setSel(x.key)}
                    className={cx("block w-full border-t border-separator-border px-4 py-2.5 text-start outline-focus-ring focus-visible:outline-2 focus-visible:-outline-offset-2",
                      on ? "bg-background-tertiary-default" : "bg-background-primary-default hover:bg-background-primary-hover")}>
                    <div className={cx("text-body-medium", on ? "text-text-primary" : "text-text-secondary")}>{x.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Chip variant="caption" color={x.source === "auto" ? "blue" : "neutral"}>{sourceLabel(x.source)}</Chip>
                      {x.answerType === "number"
                        ? <span className={cx("text-caption-1-medium tabular-nums", n === 0 ? "text-text-tertiary" : "text-text-secondary")}>{n}/{entities.length} goals</span>
                        : <span className="text-caption-1-medium text-text-tertiary">{TYPE_LABEL[x.answerType]}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </AgCard>

      {/* The picked question */}
      {cur && (
        <AgCard padded={false} className="overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-separator-border p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-caption-1-medium text-text-tertiary">{cur.category}</div>
                <h3 className="m-0 mt-0.5 text-title-3-medium text-text-primary">{cur.title}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Chip variant="caption" color={cur.source === "auto" ? "blue" : "neutral"}>{sourceLabel(cur.source)}</Chip>
                  <span className="text-caption-1-medium text-text-secondary">{TYPE_LABEL[cur.answerType]}</span>
                </div>
              </div>
              {cur.extra && <div className="max-w-md">{cur.extra}</div>}
            </div>
            {hasGoalBox ? (canEdit && (
              <div className="flex flex-wrap items-end gap-2 rounded-2lg bg-background-secondary-default p-3">
                <Input size="small" label={`Same goal for ${shown.length === entities.length ? `all ${entities.length}` : `the ${shown.length} shown`} clubs`}
                  inputMode="decimal" className="w-full sm:w-44" inputClassName="text-end tabular-nums" value={bulk} onChange={(v) => setBulk(goalText(v))} />
                <Button size="small" leadingIcon={RiCheckLine} disabled={bulk === ""}
                  onClick={() => shown.filter((e) => !isLocked?.(cur.key, e.id)).forEach((e) => onGoal(cur.key, e.id, bulk))}>Apply</Button>
                <Button size="small" variant="secondary" leadingIcon={RiCloseLine}
                  onClick={() => shown.filter((e) => !isLocked?.(cur.key, e.id)).forEach((e) => onGoal(cur.key, e.id, ""))}>Clear</Button>
              </div>
            )) : (
              <p className="m-0 text-body-regular text-text-secondary">{cur.answerType === "yesno" ? "Yes / No question: no goal needed. Points when the club answers Yes." : "No goal number for this type. Only the answer is shown."}</p>
            )}
            {toolbar?.(cur.key, shown.map((e) => e.id))}
            <div className="flex flex-wrap items-center gap-3">
              <SearchField aria-label="Search club" placeholder="Search club" value={q} onChange={setQ} className="min-w-48 flex-1" />
              {hasGoalBox && <Checkbox isSelected={onlyEmpty} onChange={setOnlyEmpty}>No goal yet</Checkbox>}
            </div>
          </div>

          <div className="max-h-[65vh] overflow-y-auto">
            <AgTable label={`Goals for ${cur.title}`}>
              <thead>
                <tr>
                  <th className={agTh}>Club</th>
                  {rccCol && <th className={`${agThEnd}`}>RCC goal</th>}
                  <th className={`${agThEnd} w-40`}>{rccCol ? "District Set Goal" : "Goal"}</th>
                  <th className={`${agThEnd}`}>Achieved</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && <tr><td colSpan={rccCol ? 4 : 3} className={`${agTd} text-center text-text-secondary`}>No clubs to show.</td></tr>}
                {shown.map((e) => {
                  const goal = g[e.id] ?? "";
                  const ans = answers[cur.key]?.[e.id] ?? null;
                  return (
                    <tr key={e.id}>
                      <td className={agTd}>
                        <div className="flex min-w-52 flex-wrap items-center gap-x-3 gap-y-1.5">
                          <ClubAvatar name={e.name} index={indexOf.get(e.id) ?? 0} size={28} />
                          <span className="min-w-0 flex-1 text-body-medium text-text-primary">{e.name}</span>
                          {rowTag?.(cur.key, e.id)}
                        </div>
                      </td>
                      {rccCol && <td className={`${agTd} whitespace-nowrap text-end tabular-nums text-text-secondary`}>{cur.rccGoal?.[e.id] != null ? Number(cur.rccGoal[e.id]).toLocaleString("en-IN") : "-"}</td>}
                      <td className={agTd}>
                        {hasGoalBox
                          ? <Input size="small" aria-label={`Goal for ${e.name}`} placeholder="No goal" inputMode="decimal" inputClassName="text-end tabular-nums"
                              value={goal} isDisabled={!canEdit || !!isLocked?.(cur.key, e.id)} onChange={(v) => onGoal(cur.key, e.id, goalText(v))} />
                          : <span className="block text-end text-text-tertiary">{cur.answerType === "yesno" ? "Not needed" : "-"}</span>}
                      </td>
                      <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{ans ?? "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          </div>
        </AgCard>
      )}
    </div>
  );
}
