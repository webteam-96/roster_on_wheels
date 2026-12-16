"use client";

// The public pages of an event on ROW (no sign-in): the event's website (app/e/[slug], mode "page") and its
// registration form (app/register/[slug], mode "form").

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import EventSite, { EventFooter } from "@/components/events/EventSite";
import DataState from "@/components/events/EventsStates";
import PublicForm from "@/components/events/PublicForm";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { eventHref } from "@/lib/events/eventSite";
import { getPublicEvent, safeUrl, type PublicEvent, type PublicTokens } from "@/lib/events/public";

export default function PublicEventPage({ mode }: { mode: "page" | "form" }) {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  // Events' own emails put the token in the fragment (/register/{slug}#invite=...); ROW's links use the query.
  const [hash] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.hash.slice(1)));
  const preview = search?.get("preview") ?? hash.get("preview");
  const invite = search?.get("invite") ?? hash.get("invite");
  const tokens = useMemo(() => ({ preview, invite }), [preview, invite]);
  const ev = useEventsData(() => getPublicEvent(slug, tokens), [slug, tokens]);
  const name = ev.data?.name;

  useEffect(() => {
    if (name) document.title = mode === "form" ? `Register: ${name}` : name;
  }, [name, mode]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {ev.data && !ev.loading ? (
        mode === "page" ? <EventSite event={ev.data} slug={slug} tokens={tokens} /> : <RegisterPage event={ev.data} slug={slug} tokens={tokens} />
      ) : (
        <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <DataState loading={ev.loading} error={ev.error} onRetry={ev.reload}
            skeleton={<div className="space-y-5"><Skeleton className="h-80 w-full" /><Skeleton className="h-9 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>}>
            {null}
          </DataState>
        </main>
      )}
    </div>
  );
}

function RegisterPage({ event: e, slug, tokens }: { event: PublicEvent; slug: string; tokens: PublicTokens }) {
  const fmt = useFormat();
  const logo = safeUrl(e.logoUrl);
  const when = [e.startsOn, e.endsOn !== e.startsOn ? e.endsOn : null].filter((d): d is string => !!d).map((d) => fmt.date(d)).join(" to ");
  const where = [e.venue, e.city].filter(Boolean).join(", ");
  const message = e.externalUrl ? "Registration for this event is handled by its organisers. Please contact them."
    : !e.registration.open ? e.registration.message || "Registration is closed for this event."
    : !e.form?.fields.length ? "The registration form is not ready yet." : null;

  return (
    <>
      <header className="border-b border-(--row-line)">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-5 sm:px-8">
          <Link href={eventHref(slug, tokens)} className="text-sm font-semibold text-foreground underline underline-offset-4">Back to the event page</Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-5 py-10 sm:px-8 lg:grid-cols-[18rem_1fr] lg:py-16">
        <div className="flex min-w-0 flex-col items-start gap-4">
          {logo && <img src={logo} alt="" className="h-16 w-auto max-w-40 object-contain" />}
          <h1 className="m-0 font-display text-3xl leading-tight font-bold text-balance break-words text-primary">Register for {e.name}</h1>
          {(when || where) && <p className="m-0 text-base leading-relaxed">{when && <strong className="block font-semibold">{when}</strong>}{where}</p>}
          {e.invitation && <p className="m-0 text-base">Invitation for {e.invitation.name}.{e.invitation.registered ? " You are already registered." : ""}</p>}
          {(e.contactEmail || e.contactPhone) && (
            <p className="m-0 max-w-full text-base break-words text-muted-foreground">
              Questions?
              {e.contactEmail && <span className="block">{e.contactEmail}</span>}
              {e.contactPhone && <span className="block">{e.contactPhone}</span>}
            </p>
          )}
        </div>
        <section aria-label="Registration form" className="flex max-w-2xl min-w-0 flex-col gap-4">
          {e.preview && <p className="m-0 rounded-md border px-3 py-2 text-sm">Preview. Registrations made here are test entries.</p>}
          <div className="rounded-md border border-(--row-line) bg-card p-5 sm:p-8">
            {message || !e.form ? <p className="m-0 text-base">{message}</p> : <PublicForm slug={slug} form={e.form} tokens={tokens} />}
          </div>
        </section>
      </main>
      <EventFooter />
    </>
  );
}
