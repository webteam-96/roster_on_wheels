"use client";

// The public website of one event: opening, date and place, the landing page builder's sections and a way to register.
// The form itself is on its own page (app/register/[slug]).

import type { ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import EventSiteSection from "@/components/events/EventSiteSection";
import { useFormat } from "@/hooks/useFormat";
import { SECTION_LABEL } from "@/lib/events/landing";
import { daysUntil, registerHref, siteColors, siteSections, type SiteColors } from "@/lib/events/eventSite";
import { safeUrl, type PublicEvent, type PublicTokens } from "@/lib/events/public";

const WRAP = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const CTA = "items-center justify-center rounded-md font-semibold no-underline transition-opacity hover:opacity-90 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-current";
const CTA_LARGE = "inline-flex min-h-12 px-7 py-3 text-base";

type Props = { event: PublicEvent; slug: string; tokens: PublicTokens };

/** A day of the event has no time: printed as written, in any viewer's zone. */
function useDay() {
  const locale = useLocale();
  return (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`));
}

/** Why the page has no Register button, in words for the visitor; null when people can register. */
function closedNote(e: PublicEvent): string | null {
  if (e.externalUrl) return "Registration for this event is handled by its organisers. Please contact them.";
  if (e.invitation?.registered) return "You are already registered.";
  if (!e.registration.open) return e.registration.message || "Registration is closed for this event.";
  if (!e.form?.fields.length) return "Registration opens soon.";
  return null;
}

export default function EventSite({ event: e, slug, tokens }: Props) {
  const fmt = useFormat();
  const colors = siteColors(e);
  const hero = e.landing?.sections.find((s) => s.type === "hero" && s.visible);
  const image = safeUrl(hero?.imageUrl) ?? safeUrl(e.landing?.theme?.headerImageUrl) ?? safeUrl(e.bannerUrl);
  const logo = safeUrl(e.logoUrl);
  const sections = siteSections(e);
  const title = hero?.title || e.name;
  const tagline = hero?.subtitle || e.tagline;
  const when = [e.startsOn, e.endsOn !== e.startsOn ? e.endsOn : null].filter((d): d is string => !!d).map((d) => fmt.date(d)).join(" to ");
  const where = [e.venue, e.city].filter(Boolean).join(", ");
  const note = closedNote(e);
  const canRegister = !note && (e.landing?.showRegistrationButton ?? true);
  const register = (label: string, className: string) => (
    <Link href={registerHref(slug, tokens)} className={`${CTA} ${className}`} style={{ backgroundColor: colors.button, color: colors.onButton }}>{label}</Link>
  );

  return (
    <div id="top">
      <header className="sticky top-0 z-20 border-b border-(--row-line) bg-background">
        <div className={`${WRAP} flex h-16 items-center justify-between gap-6`}>
          <a href="#top" className="flex min-w-0 items-center gap-3 text-foreground no-underline">
            {logo && <img src={logo} alt="" className="h-10 w-auto max-w-28 object-contain" />}
            <span className="truncate font-display text-lg font-bold">{e.name}</span>
          </a>
          <div className="flex shrink-0 items-center gap-6">
            {sections.length > 1 && (
              <nav aria-label="On this page" className="hidden gap-6 lg:flex">
                {sections.slice(0, 5).map((s) => (
                  <a key={s.id} href={`#${s.id}`} className="max-w-40 truncate text-sm font-medium text-foreground no-underline hover:underline">{s.title || SECTION_LABEL[s.type]}</a>
                ))}
              </nav>
            )}
            {canRegister && register("Register", "hidden min-h-10 px-5 py-2 text-sm sm:inline-flex")}
          </div>
        </div>
      </header>

      <main>
        {e.preview && <p className="m-0 border-b border-(--row-line) px-5 py-2 text-center text-sm">Preview. Registrations made here are test entries.</p>}
        <section style={{ backgroundColor: colors.main, color: colors.onMain }} className="grid lg:min-h-[34rem] lg:grid-cols-[1.15fr_1fr]">
          <div className="flex min-w-0 flex-col justify-center gap-6 px-5 py-14 sm:px-8 lg:py-20 lg:pr-14 lg:pl-[max(2rem,calc((100vw-72rem)/2+2rem))]">
            {e.organizerName && <p className="m-0 text-base font-medium">{e.organizerName}</p>}
            <h1 className={`m-0 font-display ${title.length > 40 ? "text-[clamp(2rem,4vw,3.25rem)] leading-[1.08]" : "text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.02]"} font-extrabold tracking-tight text-balance break-words`} style={{ color: "inherit" }}>{title}</h1>
            {tagline && <p className="m-0 max-w-xl text-xl leading-snug text-pretty">{tagline}</p>}
            {hero?.content && <p className="m-0 max-w-xl text-base leading-relaxed whitespace-pre-line">{hero.content}</p>}
            {(when || where) && (
              <p className="m-0 text-lg leading-relaxed">
                {when && <strong className="block font-semibold">{when}</strong>}
                {where}
              </p>
            )}
            {e.invitation && !e.invitation.registered && <p className="m-0 text-base">This invitation is for {e.invitation.name}.</p>}
            {canRegister && <div>{register("Register now", CTA_LARGE)}</div>}
            {note && <p className="m-0 max-w-md text-base font-semibold">{note}</p>}
          </div>
          {image
            ? <img src={image} alt="" fetchPriority="high" className="h-64 w-full object-cover sm:h-96 lg:h-full" />
            : e.startsOn && <BigDate start={e.startsOn} end={e.endsOn} colors={colors} />}
        </section>

        <Facts event={e} where={where} />

        {sections.map((s) => <EventSiteSection key={s.id} section={s} colors={colors} />)}

        {canRegister && (
          <section style={{ backgroundColor: colors.main, color: colors.onMain }}>
            <div className={`${WRAP} flex flex-col items-start justify-between gap-6 py-14 md:flex-row md:items-center`}>
              <div className="flex min-w-0 flex-col gap-2">
                <h2 className="m-0 font-display text-3xl font-bold text-balance sm:text-4xl" style={{ color: "inherit" }}>Join us at {e.name}</h2>
                {(when || where) && <p className="m-0 text-lg">{[when, where].filter(Boolean).join(", ")}</p>}
              </div>
              {register("Register now", `${CTA_LARGE} shrink-0`)}
            </div>
          </section>
        )}
      </main>

      <EventFooter className={canRegister ? "pb-20 sm:pb-0" : ""} />
      {canRegister && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-(--row-line) bg-background p-3 sm:hidden">{register("Register now", `${CTA_LARGE} w-full`)}</div>
      )}
    </div>
  );
}

/** Stands in for the picture of an event that has none. */
function BigDate({ start, end, colors }: { start: string; end?: string | null; colors: SiteColors }) {
  const day = useDay();
  const range = !!end && end !== start && end.slice(0, 7) === start.slice(0, 7);
  return (
    <div aria-hidden="true" className="hidden flex-col items-center justify-center lg:flex" style={{ backgroundColor: colors.button, color: colors.onButton }}>
      <span className="text-2xl font-semibold">{day(start, { weekday: "long" })}</span>
      <span className={`font-display leading-[0.95] font-extrabold tracking-tighter tabular-nums ${range ? "text-[9rem]" : "text-[15rem]"}`}>
        {day(start, { day: "numeric" })}{range && `-${day(end, { day: "numeric" })}`}
      </span>
      <span className="text-3xl font-semibold">{day(start, { month: "long", year: "numeric" })}</span>
    </div>
  );
}

const LONG_DAY: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" };

function Facts({ event: e, where }: { event: PublicEvent; where: string }) {
  const day = useDay();
  const days = daysUntil(e.startsOn, new Date());
  const facts: { label: string; value: string; extra?: ReactNode }[] = [];
  if (e.startsOn) facts.push({
    label: "When",
    value: day(e.startsOn, LONG_DAY) + (e.endsOn && e.endsOn !== e.startsOn ? ` to ${day(e.endsOn, LONG_DAY)}` : ""),
    extra: days === null ? null : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`,
  });
  if (where) facts.push({
    label: "Where",
    value: where,
    extra: <a className="font-medium text-foreground underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`}>Open in maps</a>,
  });
  if (e.organizerName) facts.push({ label: "Organised by", value: e.organizerName });
  if (!facts.length) return null;
  return (
    <section aria-label="Date and place" className="border-b border-(--row-line)">
      <dl className={`${WRAP} m-0 flex flex-col gap-8 py-10 md:flex-row md:gap-0`}>
        {facts.map((f, i) => (
          <div key={f.label} className={`flex-1 md:pr-8 ${i ? "md:border-l md:border-(--row-line) md:pl-8" : ""}`}>
            <dt className="text-sm text-muted-foreground">{f.label}</dt>
            <dd className="m-0 mt-1 font-display text-xl leading-snug font-semibold text-balance">{f.value}</dd>
            {f.extra && <dd className="m-0 mt-1 text-sm text-muted-foreground">{f.extra}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

export function EventFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={className}>
      <div className={`${WRAP} flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted-foreground`}>
        <span>Event page by Roster On Wheels</span>
        <span className="flex gap-6">
          <Link href="/terms-and-conditions" className="text-muted-foreground underline-offset-4 hover:underline">Terms of Service</Link>
          <Link href="/privacy-policy" className="text-muted-foreground underline-offset-4 hover:underline">Privacy Policy</Link>
        </span>
      </div>
    </footer>
  );
}
