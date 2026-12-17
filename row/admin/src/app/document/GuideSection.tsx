"use client";

// The plain-language guide: a start page, one page per topic and the word list. Text: guideTopics.ts. Menus: guide.ts.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AgCard } from "@/components/ag/AgUi";
import { useMenuSwitches } from "@/lib/menuSwitches";
import { cx } from "@/utils/cx";
import { Empty, FilterInput } from "./docParts";
import { ROLE_NAME, TOPICS, groupOf, placesOf, topicById, topicsFor, type Place } from "./guide";
import { GUIDE, WORDS, type GuideTopic, type Role } from "./guideTopics";
import type { SectionProps } from "./sectionsDocs";

const LINK = "cursor-pointer rounded-sm text-start font-semibold text-accent-700 underline decoration-border-button-default underline-offset-4 outline-none hover:decoration-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring";
const H2 = "m-0 text-title-3-semibold text-accent-950";
const TEXT = "m-0 max-w-[68ch] text-base leading-relaxed text-text-primary";

/** **Bold** marks the name of something on the screen. */
function Rich({ text }: { text: string }) {
  return <>{text.split("**").map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-accent-950">{part}</strong> : part))}</>;
}

/** What happens, one box after the other: side by side on a wide screen, below each other on a phone. */
function Chain({ steps, fresh, label }: { steps: string[]; fresh?: number; label: string }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col p-0 md:flex-row md:items-stretch">
      {steps.map((s, i) => (
        <li key={s} className="flex min-w-0 flex-col md:flex-1 md:flex-row md:items-center">
          {i > 0 && <span aria-hidden className="ms-6 h-4 w-0.5 shrink-0 bg-accent-700 md:ms-0 md:h-0.5 md:w-5" />}
          <span className={cx("flex min-w-0 flex-1 items-center self-stretch rounded-md border px-4 py-3 text-body-medium", i === fresh ? "border-accent-950 bg-accent-950 text-white" : "border-border-button-default bg-background-secondary-default text-text-primary")}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

function Places({ places, role }: { places: Place[]; role: Role }) {
  if (places.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 text-body-medium text-text-secondary">
      <span>Find it under</span>
      <ul className="m-0 flex min-w-0 list-none flex-col gap-1 p-0">
      {places.map((p) => {
        const path = p.path.join(" > ");
        return (
          <li key={p.to}>
            {/* Club, district and AG pages need a club or district, so only the Super Admin's own pages are links. */}
            {role === "super" ? <Link href={p.to} className={LINK}>{path}</Link> : <span className="font-semibold text-text-primary">{path}</span>}
            {p.hidden && <span>. Hidden now. A Super Admin can show it in Menus.</span>}
          </li>
        );
      })}
      </ul>
    </div>
  );
}

// The structure of ROW, one level more in each picture.
const LEVELS: { boxes: string[]; text: string }[] = [
  { boxes: ["Club", "Member"], text: "People belong to a club. The club keeps the list of its members." },
  { boxes: ["District", "Club", "Member"], text: "Clubs in one area form a district, led by a governor. The district sees all its clubs." },
  { boxes: ["Zone", "District", "Club", "Member"], text: "Districts are grouped into zones. The Super Admin looks after all of them." },
];

const ROLE_ABOUT: Record<Role, string> = {
  member: "You use the phone app. You find other members, see what is on and answer surveys.",
  club: "You keep one club's records: members, meetings, projects, dues and reports.",
  ag: "You help a few clubs for the district. You read their figures and see who needs help.",
  district: "You look after all clubs of one district: their reports, dues, goals and news.",
  super: "You run ROW for everybody. You set up districts, decide what is switched on and help when something goes wrong.",
};
const ROLES: Role[] = ["member", "club", "ag", "district", "super"];

function StartHere({ go }: SectionProps) {
  const [role, setRole] = useState<Role>("club");
  return (
    <>
      <AgCard className="flex flex-col gap-4">
        <h2 className={H2}>What ROW is</h2>
        <p className="m-0 max-w-[60ch] text-xl leading-relaxed text-text-primary">Roster On Wheels, ROW for short, is where Rotary clubs keep their records: who the members are, what the club does, who has paid and what is coming up.</p>
        <p className={TEXT}>Without it, each club has its own spreadsheets and the district collects them by email. In ROW a club enters something once. The members see it in the app, the district sees it in its totals, and the club website can show it.</p>
      </AgCard>

      <AgCard className="flex flex-col gap-6">
        <h2 className={H2}>How it is built up</h2>
        {LEVELS.map((l, i) => (
          <div key={l.boxes[0]} className="flex flex-col gap-3">
            <p className={TEXT}>{l.text}</p>
            <Chain steps={l.boxes} fresh={i === 0 ? undefined : 0} label={l.boxes.join(", then ")} />
          </div>
        ))}
        <p className={TEXT}>Admins work on the web. Members use the phone app. Visitors see the public websites. All three show the same records, so a change in one place appears in the others.</p>
      </AgCard>

      <AgCard className="flex flex-col gap-4">
        <h2 className={H2}>Choose who you are</h2>
        <div role="group" aria-label="Choose who you are" className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <button key={r} type="button" aria-pressed={r === role} onClick={() => setRole(r)} className={cx("min-h-11 cursor-pointer rounded-md border px-4 text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", r === role ? "border-accent-950 bg-accent-950 font-semibold text-white" : "border-border-button-default text-text-primary hover:bg-background-secondary-default")}>{ROLE_NAME[r]}</button>
          ))}
        </div>
        <p className={TEXT} aria-live="polite">{ROLE_ABOUT[role]}</p>
        <TopicList topics={topicsFor(role)} go={go} />
      </AgCard>

      <AgCard className="flex flex-col gap-3">
        <h2 className={H2}>When a word is new to you</h2>
        <p className={TEXT}>Rotary has many short names, such as AG, TRF and OCV. <button type="button" onClick={() => go("words")} className={LINK}>Open the word list</button> to see what they mean.</p>
      </AgCard>
    </>
  );
}

/** Topics under their group names. */
function TopicList({ topics, go }: { topics: GuideTopic[]; go: SectionProps["go"] }) {
  return (
    <div className="flex flex-col">
      {GUIDE.map((g) => {
        const own = g.topics.filter((t) => topics.includes(t));
        if (own.length === 0) return null;
        return (
          <section key={g.id} aria-label={g.title} className="grid gap-x-6 gap-y-2 border-t border-separator-border py-4 md:grid-cols-[13rem_minmax(0,1fr)]">
            <div>
              <h3 className="m-0 text-headline-semibold text-text-primary">{g.title}</h3>
              <p className="m-0 mt-1 text-body-medium text-text-secondary">{g.about}</p>
            </div>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {own.map((t) => <li key={t.id}><button type="button" onClick={() => go("guide", t.id)} className={cx(LINK, "py-1 text-base")}>{t.title}</button></li>)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="flex flex-col gap-3 border-t border-separator-border pt-5"><h3 className="m-0 text-headline-semibold text-accent-950">{title}</h3>{children}</section>;
}

function TopicPage({ topic, go }: { topic: GuideTopic; go: SectionProps["go"] }) {
  const switches = useMenuSwitches();
  const at = TOPICS.indexOf(topic);
  const next = TOPICS[at + 1];
  const doing = topic.how.map((h) => h.who);
  // Roles that have the page but no steps of their own, e.g. a district admin whose page works like the club's.
  const also = (["club", "district", "ag", "super"] as const).filter((r) => !doing.includes(r) && placesOf(topic, r).length > 0);
  return (
    <AgCard className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body-medium text-text-secondary">{groupOf(topic.id).title}</p>
        <h2 className="m-0 font-display text-3xl font-semibold leading-tight text-balance text-accent-950">{topic.title}</h2>
        <p className="m-0 max-w-[60ch] text-xl leading-relaxed text-text-primary">{topic.what}</p>
      </div>
      <Part title="Why it is there">
        <p className={TEXT}>{topic.why}</p>
        {topic.example && <p className={TEXT}><strong className="font-semibold">Example. </strong>{topic.example}</p>}
      </Part>
      {topic.flow && <Part title="What happens"><Chain steps={topic.flow} label="What happens, in order" /></Part>}
      <Part title="How to do it">
        <div className="flex flex-col gap-6">
          {topic.how.map((h) => (
            <div key={h.who} className="flex flex-col gap-3">
              <h4 className="m-0 text-base font-semibold text-text-primary">{ROLE_NAME[h.who]}</h4>
              <Places places={placesOf(topic, h.who, switches)} role={h.who} />
              <ol className="m-0 flex list-decimal flex-col gap-2 ps-6 marker:font-semibold marker:text-accent-700">
                {h.steps.map((s) => <li key={s} className="max-w-[66ch] ps-1 text-base leading-relaxed text-text-primary"><Rich text={s} /></li>)}
              </ol>
            </div>
          ))}
          {also.map((r) => (
            <div key={r} className="flex flex-col gap-2">
              <h4 className="m-0 text-base font-semibold text-text-primary">{r === "super" ? "Super Admin settings for this" : `${ROLE_NAME[r]}: has a page for this too`}</h4>
              <Places places={placesOf(topic, r, switches)} role={r} />
            </div>
          ))}
        </div>
      </Part>
      {topic.know && (
        <Part title="Good to know">
          <ul className="m-0 flex list-disc flex-col gap-2 ps-6 marker:text-text-secondary">{topic.know.map((k) => <li key={k} className="max-w-[66ch] text-base leading-relaxed text-text-primary"><Rich text={k} /></li>)}</ul>
        </Part>
      )}
      <Part title="Read next">
        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-base">
          {(topic.related ?? []).map((id) => <li key={id}><button type="button" onClick={() => go("guide", id)} className={LINK}>{topicById(id)?.title}</button></li>)}
          {next && !topic.related?.includes(next.id) && <li><button type="button" onClick={() => go("guide", next.id)} className={LINK}>{next.title}</button></li>}
        </ul>
        {topic.tech && <p className="m-0 text-body-medium text-text-secondary">For developers: <button type="button" onClick={() => go("flows", topic.tech)} className={LINK}>the technical description</button></p>}
      </Part>
    </AgCard>
  );
}

export function GuideSection({ item, go }: SectionProps) {
  const topic = topicById(item);
  return topic ? <TopicPage topic={topic} go={go} /> : <StartHere go={go} />;
}

export function WordsSection() {
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const shown = WORDS.filter(([w, m]) => `${w} ${m}`.toLowerCase().includes(q));
  return (
    <AgCard className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={H2}>Words explained</h2>
        <FilterInput label="Find a word" value={filter} onChange={setFilter} />
      </div>
      {shown.length === 0 ? <Empty>No word matches &quot;{filter.trim()}&quot;.</Empty> : (
        <dl className="m-0">
          {shown.map(([w, m]) => (
            <div key={w} className="grid gap-x-6 gap-y-1 border-t border-separator-border py-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
              <dt className="text-base font-semibold text-accent-950">{w}</dt>
              <dd className={TEXT}>{m}</dd>
            </div>
          ))}
        </dl>
      )}
    </AgCard>
  );
}
