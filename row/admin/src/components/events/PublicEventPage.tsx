"use client";

// A public event page on ROW (no sign-in): the event, its landing page sections and its registration form.
// mode "form" (app/register/[slug]) shows the form alone.

import { useMemo, useState } from "react";
import Image from "next/image";
import { useParams, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import DataState from "@/components/events/EventsStates";
import PublicForm from "@/components/events/PublicForm";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { withBase } from "@/lib/basePath";
import { getPublicEvent, safeUrl, type PublicEvent } from "@/lib/events/public";
import type { LandingSection } from "@/lib/events/landing";

export default function PublicEventPage({ mode }: { mode: "page" | "form" }) {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  // Events' own emails put the token in the fragment (/register/{slug}#invite=...); ROW's links use the query.
  const [hash] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.hash.slice(1)));
  const preview = search?.get("preview") ?? hash.get("preview");
  const invite = search?.get("invite") ?? hash.get("invite");
  const tokens = useMemo(() => ({ preview, invite }), [preview, invite]);
  const ev = useEventsData(() => getPublicEvent(slug, tokens), [slug, tokens]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-(--row-line) px-4 py-3 sm:px-8">
        <Image src={withBase("/brand/row-logo.png")} alt="Roster On Wheels" width={120} height={52} className="h-8 w-auto" />
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <DataState
          loading={ev.loading}
          error={ev.error}
          onRetry={ev.reload}
          skeleton={<div className="space-y-3"><Skeleton className="h-9 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-64 w-full" /></div>}
        >
          {ev.data && <EventBody event={ev.data} mode={mode} slug={slug} tokens={tokens} />}
        </DataState>
      </main>
    </div>
  );
}

function EventBody({ event: e, mode, slug, tokens }: { event: PublicEvent; mode: "page" | "form"; slug: string; tokens: { preview: string | null; invite: string | null } }) {
  const fmt = useFormat();
  const banner = safeUrl(e.bannerUrl);
  const when = [e.startsOn ? fmt.date(e.startsOn) : null, e.endsOn && e.endsOn !== e.startsOn ? fmt.date(e.endsOn) : null].filter(Boolean).join(" to ");
  const where = [e.venue, e.city].filter(Boolean).join(", ");
  const sections = mode === "page" ? (e.landing?.sections ?? []).filter((s) => s.visible) : [];

  return (
    <>
      {e.preview && <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">Preview. Registrations made here are test entries.</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- stored event images live on other hosts */}
      {mode === "page" && banner && <img src={banner} alt="" className="max-h-72 w-full rounded-md object-cover" />}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-primary">{e.name}</h1>
        {e.tagline && <p className="mt-1 text-lg">{e.tagline}</p>}
        {(when || where) && <p className="mt-2 text-sm text-muted-foreground">{[when, where].filter(Boolean).join(" · ")}</p>}
        {e.organizerName && <p className="text-sm text-muted-foreground">Organised by {e.organizerName}</p>}
      </div>
      {mode === "page" && e.description && <p className="whitespace-pre-line">{e.description}</p>}
      {sections.map((s) => <Section key={s.id} section={s} />)}

      <section id="register" aria-labelledby="register-title" className="space-y-3">
        <h2 id="register-title" className="text-xl font-semibold">Register</h2>
        {e.invitation && <p className="text-sm">Invitation for {e.invitation.name}.{e.invitation.registered ? " You are already registered." : ""}</p>}
        {e.externalUrl ? (
          <p className="text-sm text-muted-foreground">Registration for this event is handled by its organisers. Please contact them.</p>
        ) : !e.registration.open ? (
          <Card><CardContent className="p-5 text-sm">{e.registration.message || "Registration is closed for this event."}</CardContent></Card>
        ) : !e.form || e.form.fields.length === 0 ? (
          <Card><CardContent className="p-5 text-sm text-muted-foreground">The registration form is not ready yet.</CardContent></Card>
        ) : (
          <Card><CardContent className="p-5"><PublicForm slug={slug} form={e.form} tokens={tokens} /></CardContent></Card>
        )}
      </section>

      {(e.contactEmail || e.contactPhone) && (
        <p className="text-sm text-muted-foreground">
          Questions? {[e.contactEmail, e.contactPhone].filter(Boolean).join(", ")}
        </p>
      )}
    </>
  );
}

function Section({ section: s }: { section: LandingSection }) {
  const items = s.items ?? [];
  return (
    <section className="space-y-2">
      {s.title && <h2 className="text-xl font-semibold">{s.title}</h2>}
      {s.subtitle && <p className="text-muted-foreground">{s.subtitle}</p>}
      {s.content && <p className="whitespace-pre-line">{s.content}</p>}
      {s.type === "contact" && (
        <p className="text-sm">{[s.email, s.phone, s.address].filter(Boolean).join(" · ")}</p>
      )}
      {items.length > 0 && (
        <dl className="divide-y rounded-md border">
          {items.map((it, i) => (
            <div key={i} className="p-3 text-sm">
              <dt className="font-medium">
                {s.type === "faq" ? it.question : s.type === "schedule" ? [it.time, it.title].filter(Boolean).join("  ") : it.name}
              </dt>
              <dd className="text-muted-foreground">
                {s.type === "faq" ? it.answer : s.type === "speakers" ? it.role : s.type === "pricing" ? [it.price, ...(it.features ?? [])].filter(Boolean).join(", ") : it.description}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
