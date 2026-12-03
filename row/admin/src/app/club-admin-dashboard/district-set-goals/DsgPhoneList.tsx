"use client";

// Phone view (below sm) of the club's District Set Goals Overview (owner 3 Dec): the shared DsgOverview table needs
// sideways scrolling at 375, so club admin shows the same figures as a card list here. Same rules as DsgOverview's
// single-club cells (goal, achieved incl. yes/no and choose-one text, RCC goal, points); the table stays for sm and up.

import { Fragment, type ComponentProps } from "react";
import { Chip } from "@/components/base/badges/chip";
import { AgCard } from "@/components/ag/AgUi";
import { SECTION_TABS, sectionHeading, type SectionKey } from "@/lib/goalRotaryLayout";
import { sectionOfCategory, type DishaSection } from "@/lib/dishaRccGoals";
import { fmtPoints } from "@/components/goal-flow/common";
import type { GoalFlowLine } from "@/services/goalFlowApi";
import type DsgOverview from "@/components/goal-flow/DsgOverview";

type Data = ComponentProps<typeof DsgOverview>["data"];
const key = (l: GoalFlowLine) => `${l.lineType}:${l.lineId}`;
const SHORT: Record<DishaSection, string> = { reach: "Membership", impact: "Foundation", adapt: "Public Image", engage: "Youth Service", other: "Other" };
const fmtNum = (v: number | string | null | undefined) => {
  if (v == null || v === "") return "–";
  const n = Number(v);
  return Number.isNaN(n) ? String(v) : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
};

export default function DsgPhoneList({ data, clubId, locked }: { data: Data; clubId: number; locked: string[] }) {
  if (data.lines.length === 0) return null;   // the table's own empty state shows on every width

  const groups = SECTION_TABS.map((s, i) => ({
    key: s.key as string, lock: s.key as DishaSection,
    heading: sectionHeading({ key: s.key as SectionKey, no: i + 1, title: s.title, labels: [], owners: [], cards: [] }),
    lines: data.lines.filter((l) => sectionOfCategory(l.categoryName) === s.key),
  }));
  const extra = Array.from(new Set(data.lines.filter((l) => sectionOfCategory(l.categoryName) === "other").map((l) => l.categoryName)));
  extra.forEach((c, i) => groups.push({ key: `x:${c}`, lock: "other", heading: `${SECTION_TABS.length + i + 1}. ${c}`, lines: data.lines.filter((l) => l.categoryName === c) }));

  const achievedOf = (l: GoalFlowLine) => {
    const raw = data.clubAnswers[key(l)]?.[clubId] ?? null;
    if (l.answerType === "yesno") return raw === "yes" ? "Yes" : raw === "no" ? "No" : null;
    return raw != null && l.answerType === "choose_one" ? l.options.find((o) => String(o.id) === raw)?.optionText ?? raw : raw;
  };

  return (
    <div className="flex flex-col gap-4 sm:hidden">
      {groups.filter((g) => g.lines.length > 0).map((g) => (
        <AgCard key={g.key} padded={false} ariaLabel={g.heading} className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 bg-accent-950 px-4 py-3">
            <h3 className="m-0 text-headline-semibold text-white">{g.heading}</h3>
            <Chip color={locked.includes(g.lock) ? "orange" : "gray"}>{locked.includes(g.lock) ? "Locked" : "Unlocked"}</Chip>
          </div>
          <ul className="m-0 list-none p-0">
            {g.lines.map((l) => {
              const num = l.answerType === "number", auto = l.source !== "manual";
              const sct = sectionOfCategory(l.categoryName);
              const goal = l.clubGoals?.[clubId] ?? null;
              const ach = achievedOf(l);
              const rcc = l.clubRccGoals?.[clubId];
              const figures: [string, string][] = [
                ...(l.isRcc ? [["RCC goal", fmtNum(rcc ?? null)] as [string, string]] : []),
                ["Goal", num ? fmtNum(goal) : "–"],
                ["Achieved", num ? fmtNum(ach) : ach || "–"],
                ["Points", fmtPoints(Number(data.clubPoints?.[key(l)]?.[clubId] ?? 0))],
              ];
              return (
                <li key={key(l)} className="border-t border-separator-border px-4 py-3 first:border-t-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-caption-1-medium text-text-secondary">{sct === "other" ? l.categoryName : SHORT[sct]}</span>
                    <Chip color={l.isRcc ? "orange" : auto ? "blue" : "gray"}>{l.isRcc ? "RCC" : auto ? "Auto Fetch" : "Manual Entry"}</Chip>
                  </div>
                  <p className="m-0 mt-1 text-body-medium text-text-primary">{l.title}</p>
                  <dl className="m-0 mt-2 grid grid-cols-3 gap-2">
                    {figures.slice(-3).map(([label, value]) => (
                      <Fragment key={label}>
                        <div className="rounded-lg bg-background-secondary-default px-2.5 py-1.5">
                          <dt className="text-caption-1-regular text-text-tertiary">{label}</dt>
                          <dd className="m-0 text-body-medium tabular-nums text-text-primary">{value}</dd>
                        </div>
                      </Fragment>
                    ))}
                  </dl>
                  {l.isRcc && <p className="m-0 mt-1.5 text-caption-1-regular text-text-tertiary">RCC goal {figures[0][1]}</p>}
                </li>
              );
            })}
          </ul>
        </AgCard>
      ))}
    </div>
  );
}
