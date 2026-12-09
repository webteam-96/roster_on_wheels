"use client";

// Set Goals "By Club" (RIZones 2026-12-02): pick one club, then type its District Set Goal for every question, section by
// section (Category | Question | RCC Goal | District Set Goal | Achieved). The club list stays folded until the DG types a
// name or opens "All clubs". Goals go into the same state as "By Question", so one Save covers both.

import { Fragment, useState } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { SearchField } from "@/components/base/search-field/search-field";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { ClubAvatar } from "@/app/ag-dashboard/membership/agPageParts";
import { SECTION_TABS, sectionHeading, type SectionKey } from "@/lib/goalRotaryLayout";
import { sectionOfCategory, type DishaSection } from "@/lib/dishaRccGoals";
import type { GoalFlowLine } from "@/services/goalFlowApi";
import { cx } from "@/utils/cx";

const SHORT: Record<DishaSection, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service", other: "Other" };
const goalText = (v: string) => v.replace(/[^\d.]/g, "");

export default function DsgByClub({ lines, clubs, goals, answers, canEdit, lineKey, onGoal }: {
  lines: GoalFlowLine[];
  clubs: { id: number; name: string }[];
  goals: Record<string, Record<number, string>>;             // line key -> club -> goal ("" = none)
  answers: Record<string, Record<number, string | null>>;    // line key -> club -> achieved (option text already resolved)
  canEdit: boolean;
  lineKey: (l: GoalFlowLine) => string;
  onGoal: (k: string, clubId: number, v: string) => void;
}) {
  const [clubId, setClubId] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [listOpen, setListOpen] = useState(false);

  const nNum = lines.filter((l) => l.answerType === "number").length;
  const nGoals = (id: number) => lines.filter((l) => l.answerType === "number" && (goals[lineKey(l)]?.[id] ?? "") !== "").length;
  const term = q.trim().toLowerCase();
  const shown = term ? clubs.filter((c) => c.name.toLowerCase().includes(term)) : listOpen ? clubs : [];
  const club = clubs.find((c) => c.id === clubId) ?? null;
  const pick = (id: number) => { setClubId(id); setQ(""); setListOpen(false); };

  const groups = SECTION_TABS.map((t, n) => ({
    key: t.key as string,
    heading: sectionHeading({ key: t.key as SectionKey, no: n + 1, title: t.title, labels: [], owners: [], cards: [] }),
    rows: lines.filter((l) => sectionOfCategory(l.categoryName) === t.key),
  }));
  Array.from(new Set(lines.filter((l) => sectionOfCategory(l.categoryName) === "other").map((l) => l.categoryName)))
    .forEach((c, n) => groups.push({ key: `x:${c}`, heading: `${SECTION_TABS.length + n + 1}. ${c}`, rows: lines.filter((l) => l.categoryName === c) }));

  return (
    <div className="flex flex-col gap-4">
      <AgCard>
        <AgSectionHead title="Pick a club" hint="Type a club name, or open All clubs." />
        <SearchField aria-label="Search club" placeholder="Type a club name" value={q} onChange={setQ} />
        {!term && (
          <button type="button" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}
            className="mt-3 flex w-full items-center justify-between gap-3 rounded-lg bg-background-secondary-default px-4 py-2.5 text-start text-body-medium text-text-primary outline-focus-ring focus-visible:outline-2">
            All clubs ({clubs.length})
            <RiArrowDownSLine size={18} aria-hidden className={cx("text-text-tertiary", listOpen && "rotate-180")} />
          </button>
        )}
        {(term || listOpen) && (
          <ul className="m-0 mt-2 max-h-80 list-none overflow-y-auto rounded-lg border border-separator-border p-0">
            {shown.length === 0 && <li className="px-4 py-3 text-center text-body-regular text-text-secondary">No club found.</li>}
            {shown.map((c, i) => {
              const n = nGoals(c.id);
              return (
                <li key={c.id} className={i > 0 ? "border-t border-separator-border" : undefined}>
                  <button type="button" onClick={() => pick(c.id)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-background-primary-hover outline-focus-ring focus-visible:outline-2 focus-visible:-outline-offset-2">
                    <ClubAvatar name={c.name} index={i} size={28} />
                    <span className="min-w-0 flex-1 text-body-medium text-text-primary">{c.name}</span>
                    <span className={cx("text-caption-1-medium tabular-nums", n === nNum ? "text-state-success-text" : n === 0 ? "text-text-error-primary" : "text-text-secondary")}>{n}/{nNum} goals</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </AgCard>

      {!club ? (
        <AgCard>
          <p className="m-0 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary">
            Pick a club above to set its goals for all questions.
          </p>
        </AgCard>
      ) : (
        <AgCard>
          <AgSectionHead title={club.name} hint={`Type the District Set Goal for each question (blank = no goal), then Save goals. ${nGoals(club.id)}/${nNum} goals set.`} />
          <AgTable label={`District Set Goals for ${club.name}`}>
            <thead>
              <tr>
                <th className={agTh}>Category</th>
                <th className={agTh}>Question</th>
                <th className={cx(agTh, "text-end")}>RCC Goal</th>
                <th className={cx(agTh, "text-end")}>District Set Goal</th>
                <th className={cx(agTh, "text-end")}>Achieved</th>
              </tr>
            </thead>
            <tbody>
              {groups.filter((g) => g.rows.length > 0).map((g) => (
                <Fragment key={g.key}>
                  <tr><td colSpan={5} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2.5 text-headline-medium text-text-primary">{g.heading}</td></tr>
                  {g.rows.map((l) => {
                    const k = lineKey(l);
                    const sct = sectionOfCategory(l.categoryName);
                    const rcc = l.isRcc ? l.clubRccGoals?.[club.id] : null;
                    return (
                      <tr key={k}>
                        <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{sct === "other" ? l.categoryName : SHORT[sct]}</td>
                        <td className={cx(agTd, "min-w-60")}>{l.title}</td>
                        <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums text-text-secondary")}>{rcc != null ? Number(rcc).toLocaleString("en-IN") : "-"}</td>
                        <td className={cx(agTd, "w-44")}>
                          {l.answerType === "number"
                            ? <Input size="small" aria-label={`Goal for ${l.title}`} placeholder="No goal" inputMode="decimal" inputClassName="text-end tabular-nums"
                                value={goals[k]?.[club.id] ?? ""} isDisabled={!canEdit} onChange={(v) => onGoal(k, club.id, goalText(v))} />
                            : <span className="block text-end text-text-tertiary">{l.answerType === "yesno" ? "Not needed" : "-"}</span>}
                        </td>
                        <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{answers[k]?.[club.id] ?? "-"}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      )}
    </div>
  );
}
