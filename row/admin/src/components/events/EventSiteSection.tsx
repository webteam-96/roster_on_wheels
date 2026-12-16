"use client";

// One section of the public event website, drawn by its kind. Texts are plain text; line breaks are kept.

import { SECTION_LABEL, type LandingItem, type LandingSection } from "@/lib/events/landing";
import { mailHref, telHref, type SiteColors } from "@/lib/events/eventSite";
import { safeUrl } from "@/lib/events/public";

type Props = { section: LandingSection; colors: SiteColors };

const LIST = "m-0 list-none divide-y divide-(--row-line) border-y border-(--row-line) p-0";

export default function EventSiteSection({ section: s, colors }: Props) {
  const title = s.title || SECTION_LABEL[s.type];
  return (
    <section id={s.id} aria-label={title} className="scroll-mt-16 border-b border-(--row-line)">
      <div className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-8 px-5 py-14 sm:px-8 lg:grid-cols-[18rem_1fr] lg:py-20">
        <div className="flex flex-col gap-2">
          <h2 className="m-0 font-display text-3xl leading-tight font-bold text-balance" style={{ color: colors.heading }}>{title}</h2>
          {s.subtitle && <p className="m-0 text-base text-muted-foreground">{s.subtitle}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          {s.content && <p className="m-0 max-w-[65ch] text-lg leading-relaxed whitespace-pre-line">{s.content}</p>}
          <SectionBody section={s} colors={colors} />
        </div>
      </div>
    </section>
  );
}

function SectionBody({ section: s, colors }: Props) {
  const items = s.items ?? [];
  if (s.type === "contact") return <Contact section={s} />;
  if (!items.length) return null;
  if (s.type === "speakers") return <Speakers items={items} colors={colors} />;
  if (s.type === "schedule") return <Programme items={items} colors={colors} />;
  if (s.type === "pricing") return <Packages items={items} />;
  return <Questions items={items} />;
}

const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");

function Speakers({ items, colors }: { items: LandingItem[]; colors: SiteColors }) {
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-10 p-0 md:grid-cols-3">
      {items.map((it, i) => {
        const photo = safeUrl(it.imageUrl);
        return (
          <li key={i} className="min-w-0">
            {photo
              ? <img src={photo} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-md object-cover" />
              : <span aria-hidden="true" className="flex aspect-[4/5] w-full items-center justify-center rounded-md font-display text-5xl font-bold" style={{ backgroundColor: colors.main, color: colors.onMain }}>{initials(it.name)}</span>}
            <p className="m-0 mt-3 text-lg leading-snug font-semibold break-words">{it.name}</p>
            {it.role && <p className="m-0 text-base break-words text-muted-foreground">{it.role}</p>}
          </li>
        );
      })}
    </ul>
  );
}

function Programme({ items, colors }: { items: LandingItem[]; colors: SiteColors }) {
  return (
    <ol className={LIST}>
      {items.map((it, i) => (
        <li key={i} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[9rem_1fr]">
          <span className="text-lg font-semibold tabular-nums" style={{ color: colors.heading }}>{it.time}</span>
          <div className="min-w-0">
            <p className="m-0 text-lg font-semibold">{it.title}</p>
            {it.description && <p className="m-0 mt-1 max-w-[65ch] text-base whitespace-pre-line text-muted-foreground">{it.description}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Packages({ items }: { items: LandingItem[] }) {
  return (
    <ul className={LIST}>
      {items.map((it, i) => (
        <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 py-5">
          <div className="max-w-[55ch]">
            <p className="m-0 text-lg font-semibold">{it.name}</p>
            {(it.features ?? []).map((t, k) => <p key={k} className="m-0 text-base text-muted-foreground">{t}</p>)}
          </div>
          {it.price && <p className="m-0 font-display text-2xl font-bold tabular-nums">{it.price}</p>}
        </li>
      ))}
    </ul>
  );
}

function Questions({ items }: { items: LandingItem[] }) {
  return (
    <div className="divide-y divide-(--row-line) border-y border-(--row-line)">
      {items.map((it, i) => (
        <details key={i} className="group py-5" open={i === 0}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {it.question}
            <span aria-hidden="true" className="text-2xl leading-none font-normal group-open:rotate-45">+</span>
          </summary>
          {it.answer && <p className="m-0 mt-3 max-w-[65ch] text-base leading-relaxed whitespace-pre-line text-muted-foreground">{it.answer}</p>}
        </details>
      ))}
    </div>
  );
}

function Contact({ section: s }: { section: LandingSection }) {
  const rows = [
    { label: "Email", value: s.email, href: s.email && mailHref(s.email) },
    { label: "Phone", value: s.phone, href: s.phone && telHref(s.phone) },
    { label: "Address", value: s.address, href: undefined },
  ].filter((r) => r.value);
  if (!rows.length) return null;
  return (
    <dl className="m-0 grid gap-6 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{r.label}</dt>
          <dd className="m-0 mt-1 text-lg font-semibold break-words">{r.href ? <a className="text-foreground underline underline-offset-4" href={r.href}>{r.value}</a> : r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
