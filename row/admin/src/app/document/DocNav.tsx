"use client";

import { useState, type ReactNode } from "react";
import { AgCard } from "@/components/ag/AgUi";
import { RiArrowRightSLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { Pick } from "./docParts";
import { TOPICS, groupOf, topicById } from "./guide";
import { GUIDE } from "./guideTopics";
import { GUIDE_SECTIONS, SECTIONS, type SectionId } from "./search";

type Props = { section: SectionId; item?: string; go: (section: string, item?: string) => void };

const TECHNICAL = SECTIONS.filter((s) => !GUIDE_SECTIONS.includes(s.id));
const ROW = "flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-start text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring";

function Entry({ on, onClick, children, inner = false }: { on: boolean; onClick: () => void; children: ReactNode; inner?: boolean }) {
  return (
    <li>
      <button type="button" aria-current={on ? "page" : undefined} onClick={onClick} className={cx(ROW, inner && "ps-9", on ? "bg-accent-950 font-semibold text-white" : "text-text-primary hover:bg-background-secondary-default")}>
        {children}
      </button>
    </li>
  );
}

function Fold({ title, startsOpen, children }: { title: string; startsOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startsOpen);
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cx(ROW, "text-text-primary hover:bg-background-secondary-default")}>
        <RiArrowRightSLine aria-hidden className={cx("size-4 shrink-0 text-text-secondary", open && "rotate-90")} />
        {title}
      </button>
      {open && <ul className="m-0 list-none p-0">{children}</ul>}
    </li>
  );
}

/** The side list: the guide first, the technical reference folded away under it. */
export function DocNav({ section, item, go }: Props) {
  const topic = section === "guide" ? topicById(item) : undefined;
  const group = topic && groupOf(topic.id).id;
  const technical = !GUIDE_SECTIONS.includes(section);
  return (
    <nav aria-label="Sections" className="sticky top-24 hidden lg:block">
      <AgCard padded={false} className="max-h-[calc(100dvh-7rem)] overflow-y-auto p-2" as="div">
        <ul className="m-0 list-none p-0">
          <Entry on={section === "guide" && !topic} onClick={() => go("guide")}>Start here</Entry>
          {GUIDE.map((g) => (
            // The key opens the group when a link leads into it.
            <Fold key={`${g.id}:${g.id === group}`} title={g.title} startsOpen={g.id === group}>
              {g.topics.map((t) => <Entry key={t.id} inner on={t.id === topic?.id} onClick={() => go("guide", t.id)}>{t.title}</Entry>)}
            </Fold>
          ))}
          <Entry on={section === "words"} onClick={() => go("words")}>Words explained</Entry>
        </ul>
        <ul className="m-0 mt-2 list-none border-t border-separator-border p-0 pt-2">
          <Fold key={String(technical)} title="Technical reference" startsOpen={technical}>
            {TECHNICAL.map((s) => <Entry key={s.id} inner on={s.id === section} onClick={() => go(s.id)}>{s.title}</Entry>)}
          </Fold>
        </ul>
      </AgCard>
    </nav>
  );
}

/** The same list for a phone. */
export function DocPick({ section, item, go }: Props) {
  const value = section === "guide" ? `guide/${topicById(item)?.id ?? ""}` : section;
  const options: [string, string][] = [
    ["guide/", "Start here"],
    ...TOPICS.map((t): [string, string] => [`guide/${t.id}`, t.title]),
    ["words", "Words explained"],
    ...TECHNICAL.map((s): [string, string] => [s.id, `Technical: ${s.title}`]),
  ];
  return (
    <div className="lg:hidden">
      <Pick label="Go to" value={value} onChange={(v) => { const [s, i] = v.split("/"); go(s, i || undefined); }} options={options} className="w-full" />
    </div>
  );
}
