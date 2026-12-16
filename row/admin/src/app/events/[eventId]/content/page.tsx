"use client";

// M20 Content & programme: schedule, sessions and speakers, sponsors, zones (the venue map's halls and areas),
// gallery and about details, and the event's feature switches.

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Switch } from "@/components/base/switch/switch";
import { EventHero } from "@/components/events/EventHero";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useFormat } from "@/hooks/useFormat";
import { CrudList, type CrudField } from "@/components/events/CrudList";
import {
  EventsData, Field, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  FEATURES, GALLERY_MAX, deleteScheduleItem, deleteSession, deleteSponsor, deleteZone, getContentSettings, getEventFeatures,
  getSchedule, getSessions, getSponsors, getZones, importContent, orderSponsors, saveContentSettings, saveEventFeatures, saveSponsorTierOrder, sponsorTiers,
  saveScheduleItem, saveSession, saveSponsor, saveZone,
  type AdminSponsor, type ContentImportKind, type ContentImportResult, type ContentSettings, type EventFeaturesView,
} from "@/lib/events/content";

// The Events server refuses a section whose feature the event does not have, so its tab is left out.
const CONTENT_TABS: { key: string; label: string; feature?: string; Tab: (p: { eventId: string }) => React.ReactNode }[] = [
  { key: "schedule", label: "Schedule", feature: "schedule", Tab: ScheduleTab },
  { key: "sessions", label: "Sessions", feature: "sessions", Tab: SessionsTab },
  { key: "speakers", label: "Speakers", feature: "sessions", Tab: SpeakersTab },
  { key: "sponsors", label: "Sponsors", feature: "sponsors", Tab: SponsorsTab },
  { key: "zones", label: "Venue zones", Tab: ZonesTab },
  { key: "about", label: "About and gallery", Tab: AboutTab },
];

export default function EventContentPage() {
  const eventId = useEventId();
  const features = useEventsData(`feat:${eventId}`, (s) => getEventFeatures(eventId, s));
  return (
    <AgPage>
      <EventHero section="Content" lead="What attendees see in the app: programme, speakers, sponsors, venue and gallery." />
      <EventsData state={features} skeleton="form">
        {(event) => {
          const tabs = CONTENT_TABS.filter((t) => !t.feature || event.features.includes(t.feature));
          return (
            <Tabs defaultValue={tabs[0].key}>
              <TabsList>
                {tabs.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
                <TabsTrigger value="features">Features</TabsTrigger>
              </TabsList>
              {tabs.map(({ key, Tab }) => <TabsContent key={key} value={key} className="pt-4"><Tab eventId={eventId} /></TabsContent>)}
              <TabsContent value="features" className="pt-4">
                <FeaturesForm key={event.features.join()} eventId={eventId} event={event} onSaved={features.reload} />
              </TabsContent>
            </Tabs>
          );
        }}
      </EventsData>
    </AgPage>
  );
}

function ImportButton({ eventId, kind, onDone }: { eventId: string; kind: ContentImportKind; onDone: () => void }) {
  const [result, setResult] = useState<ContentImportResult | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const { busy, run } = useEventsAction();
  const go = async (f: File, dryRun: boolean) => {
    const r = await run(() => importContent(eventId, kind, f, dryRun), dryRun ? undefined : "Imported");
    if (r) { setResult(r); if (!dryRun) { setFile(null); onDone(); } }
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="inline-flex cursor-pointer items-center rounded-sm text-body-semibold text-accent-500 underline focus-within:ring-2 focus-within:ring-border-focus-ring">
        Import from Excel or CSV
        <input type="file" className="sr-only" accept=".xlsx,.csv" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setFile(f); void go(f, true); } }} />
      </label>
      {result && (
        <div role="status" className="space-y-2 rounded-lg border border-separator-border p-3 text-body-medium text-text-primary">
          <p>{result.dryRun ? "Check only, nothing saved: " : "Done: "}{result.total} rows, {result.created} new, {result.errors} with errors.</p>
          {result.rows.filter((r) => r.message).slice(0, 20).map((r) => <p key={r.row} className="m-0 text-text-error-primary">Row {r.row}: {r.message}</p>)}
          <div className="flex gap-2">
            {result.dryRun && file && result.errors < result.total && <Button size="small" disabled={busy} onClick={() => go(file, false)}>Import now</Button>}
            <Button size="small" variant="secondary" onClick={() => { setResult(null); setFile(null); }}>Close</Button>
          </div>
        </div>
      )}
    </div>
  );
}

const SCHEDULE_FIELDS: CrudField[] = [
  { key: "title", label: "Title", required: true, max: 200 },
  { key: "startAt", label: "Starts", type: "datetime", required: true },
  { key: "endAt", label: "Ends", type: "datetime" },
  { key: "sortOrder", label: "Order", type: "number" },
  { key: "description", label: "Description", type: "textarea", max: 2000 },
];

function ScheduleTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const state = useEventsData(`sched:${eventId}`, (s) => getSchedule(eventId, s));
  return (
    <CrudList title="Schedule" description="The day-by-day programme." noun="Item" state={state} fields={SCHEDULE_FIELDS}
      label={(r) => r.title} emptyText="No schedule items yet."
      extraActions={<ImportButton eventId={eventId} kind="schedule" onDone={state.reload} />}
      onSave={(id, body) => saveScheduleItem(eventId, id, body)} onDelete={(id) => deleteScheduleItem(eventId, id)}
      columns={[
        { header: "When", cell: (r) => `${fmt.dateTime(r.startAt)}${r.endAt ? ` to ${fmt.dateTime(r.endAt)}` : ""}` },
        { header: "Item", cell: (r) => <><strong>{r.title}</strong>{r.description && <p className="text-muted-foreground">{r.description}</p>}</> },
      ]} />
  );
}

const SESSION_FIELDS: CrudField[] = [
  { key: "title", label: "Title", required: true, max: 200 },
  { key: "speakerName", label: "Speaker", required: true, max: 120 },
  { key: "speakerTitle", label: "Speaker's role", max: 160 },
  { key: "speakerPhotoUrl", label: "Speaker photo link", type: "url", max: 500 },
  { key: "startAt", label: "Starts", type: "datetime", required: true },
  { key: "endAt", label: "Ends", type: "datetime" },
  { key: "zone", label: "Hall or zone", max: 80 },
  { key: "description", label: "Description", type: "textarea", max: 2000 },
];

function SessionsTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const state = useEventsData(`sess:${eventId}`, (s) => getSessions(eventId, s));
  return (
    <CrudList title="Sessions" description="Talks and panels with their speakers." noun="Session" state={state} fields={SESSION_FIELDS}
      label={(r) => r.title} emptyText="No sessions yet."
      extraActions={<ImportButton eventId={eventId} kind="sessions" onDone={state.reload} />}
      onSave={(id, body) => saveSession(eventId, id, body)} onDelete={(id) => deleteSession(eventId, id)}
      columns={[
        { header: "When", cell: (r) => fmt.dateTime(r.startAt) },
        { header: "Session", cell: (r) => <><strong>{r.title}</strong>{r.zone && <span className="block text-xs text-muted-foreground">{r.zone}</span>}</> },
        { header: "Speaker", cell: (r) => <>{r.speakerName}{r.speakerTitle && <span className="block text-xs text-muted-foreground">{r.speakerTitle}</span>}</> },
      ]} />
  );
}

/** Speakers come from the sessions; edit a speaker on their session. */
function SpeakersTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`sess:${eventId}`, (s) => getSessions(eventId, s));
  return (
    <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No speakers yet. Speakers are added with their sessions.">
      {(d) => {
        const speakers = new Map<string, { name: string; title?: string | null; sessions: string[] }>();
        for (const s of d) {
          const k = s.speakerName.trim().toLowerCase();
          const sp = speakers.get(k) ?? { name: s.speakerName, title: s.speakerTitle, sessions: [] };
          sp.sessions.push(s.title);
          speakers.set(k, sp);
        }
        return (
          <SimpleTable rows={[...speakers.entries()].map(([id, v]) => ({ id, ...v }))} rowKey={(r) => r.id} columns={[
            { header: "Speaker", cell: (r) => <><strong>{r.name}</strong>{r.title && <span className="block text-xs text-muted-foreground">{r.title}</span>}</> },
            { header: "Sessions", cell: (r) => r.sessions.join(", ") },
          ]} />
        );
      }}
    </EventsData>
  );
}

const SPONSOR_FIELDS: CrudField[] = [
  { key: "name", label: "Name", required: true, max: 160 },
  { key: "tier", label: "Tier", max: 60, hint: "For example Title, Gold, Partner." },
  { key: "logoUrl", label: "Logo link", type: "url", max: 500 },
  { key: "bannerUrl", label: "Banner link", type: "url", max: 500 },
  { key: "website", label: "Website", type: "url", max: 500 },
  { key: "contactEmail", label: "Contact email", type: "email", max: 254 },
  { key: "contactPhone", label: "Contact phone", max: 30 },
  { key: "isActive", label: "Shown in the app", type: "switch" },
  { key: "showBannerOnHome", label: "Banner on the event home", type: "switch" },
  { key: "description", label: "Description", type: "textarea", max: 2000 },
];

function SponsorsTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`spons:${eventId}`, (s) => getSponsors(eventId, s));
  const { busy, run } = useEventsAction();
  const move = async (rows: AdminSponsor[], i: number, by: -1 | 1) => {
    const ids = rows.map((r) => r.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    if (await run(() => orderSponsors(eventId, ids))) state.reload();
  };
  const rows = [...(state.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  // Tier order (Events f198661b): which tier the app lists first, in both sponsor orders; each move saves.
  const settings = useEventsData(`cset:${eventId}`, (s) => getContentSettings(eventId, s));
  const tiers = sponsorTiers(rows, settings.data?.sponsorTierOrder ?? []);
  const moveTier = async (i: number, by: -1 | 1) => {
    const keys = tiers.map((t) => t.key);
    [keys[i], keys[i + by]] = [keys[i + by], keys[i]];
    if (await run(() => saveSponsorTierOrder(eventId, keys), "Tier order saved")) settings.reload();
  };
  return (
    <div className="space-y-4">
    <CrudList title="Sponsors" noun="Sponsor" state={state} fields={SPONSOR_FIELDS} label={(r) => r.name} emptyText="No sponsors yet."
      extraActions={<ImportButton eventId={eventId} kind="sponsors" onDone={state.reload} />}
      onSave={(id, body) => saveSponsor(eventId, id, body)} onDelete={(id) => deleteSponsor(eventId, id)}
      columns={[
        { header: "Order", cell: (r) => {
          const i = rows.findIndex((x) => x.id === r.id);
          return (
            <div className="flex gap-1">
              <Button size="xs" variant="ghost" aria-label={`Move ${r.name} up`} disabled={busy || i <= 0} onClick={() => move(rows, i, -1)}>Up</Button>
              <Button size="xs" variant="ghost" aria-label={`Move ${r.name} down`} disabled={busy || i >= rows.length - 1} onClick={() => move(rows, i, 1)}>Down</Button>
            </div>
          );
        } },
        { header: "Sponsor", cell: (r) => <><strong>{r.name}</strong>{r.tier && <span className="block text-xs text-muted-foreground">{r.tier}</span>}</> },
        { header: "Shown", cell: (r) => (r.isActive ? "Yes" : "No") },
      ]} />
    {tiers.length >= 2 && settings.data && (
      <Panel title="Tier order" description="The app shows the tiers in this order, also when sponsors are A to Z. Sponsors without a tier come last.">
        <ol className="m-0 list-none divide-y divide-separator-border rounded-lg border border-separator-border p-0">
          {tiers.map((t, i) => (
            <li key={t.key} className="flex items-center justify-between gap-2 px-4 py-2">
              <span className="text-body-medium text-text-primary"><span className="me-2 tabular-nums text-text-secondary">{i + 1}.</span>{t.label}</span>
              <span className="flex gap-1">
                <Button size="xs" variant="ghost" aria-label={`Move ${t.label} up`} disabled={busy || i === 0} onClick={() => moveTier(i, -1)}>Up</Button>
                <Button size="xs" variant="ghost" aria-label={`Move ${t.label} down`} disabled={busy || i === tiers.length - 1} onClick={() => moveTier(i, 1)}>Down</Button>
              </span>
            </li>
          ))}
        </ol>
      </Panel>
    )}
    </div>
  );
}

const ZONE_FIELDS: CrudField[] = [
  { key: "name", label: "Name", required: true, max: 80 },
  { key: "code", label: "Short code", max: 10 },
  { key: "hall", label: "Hall", max: 80 },
  { key: "color", label: "Colour on the map", type: "color" },
  { key: "sortOrder", label: "Order", type: "number" },
];

function ZonesTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`zones:${eventId}`, (s) => getZones(eventId, s));
  return (
    <CrudList title="Venue zones" description="Halls and areas of the venue. Stalls and sessions are placed in a zone." noun="Zone" state={state} fields={ZONE_FIELDS}
      label={(r) => r.name} emptyText="No zones yet."
      onSave={(id, body) => saveZone(eventId, id, body)} onDelete={(id) => deleteZone(eventId, id)}
      columns={[
        { header: "Zone", cell: (r) => <span className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3 rounded-sm border" style={{ background: r.color ?? "transparent" }} />{r.name}{r.code && ` (${r.code})`}</span> },
        { header: "Hall", cell: (r) => r.hall ?? "" },
      ]} />
  );
}

function AboutTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`cset:${eventId}`, (s) => getContentSettings(eventId, s));
  return <EventsData state={state} skeleton="form">{(d) => <AboutForm eventId={eventId} initial={d} onSaved={state.reload} />}</EventsData>;
}

function AboutForm({ eventId, initial, onSaved }: { eventId: string; initial: ContentSettings; onSaved: () => void }) {
  const [form, setForm] = useState(initial);
  const [gallery, setGallery] = useState(initial.gallery.join("\n"));
  const { busy, run } = useEventsAction();
  const links = gallery.split("\n").map((s) => s.trim()).filter(Boolean);
  const badLink = links.find((l) => !/^https:\/\//i.test(l));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title="Event figures" description="Shown on the event's About page in the app.">
        <div className="grid gap-3 md:grid-cols-3">
          {(["exhibitors", "delegates", "visitors"] as const).map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)} htmlFor={`stat-${k}`}>
              <Input id={`stat-${k}`} maxLength={20} placeholder="e.g. 250+" value={form.stats[k] ?? ""} onChange={(e) => setForm({ ...form, stats: { ...form.stats, [k]: e.target.value } })} />
            </Field>
          ))}
        </div>
      </Panel>
      <Panel title="Secretariat" description="Who attendees contact.">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Phone" htmlFor="secPhone"><Input id="secPhone" maxLength={30} value={form.secretariat.phone ?? ""} onChange={(e) => setForm({ ...form, secretariat: { ...form.secretariat, phone: e.target.value } })} /></Field>
          <Field label="Email" htmlFor="secEmail"><Input id="secEmail" type="email" maxLength={254} value={form.secretariat.email ?? ""} onChange={(e) => setForm({ ...form, secretariat: { ...form.secretariat, email: e.target.value } })} /></Field>
          <Field label="Website" htmlFor="secWeb"><Input id="secWeb" type="url" maxLength={500} value={form.secretariat.web ?? ""} onChange={(e) => setForm({ ...form, secretariat: { ...form.secretariat, web: e.target.value } })} /></Field>
        </div>
      </Panel>
      <Panel title="Gallery" description={`Image links, one per line, up to ${GALLERY_MAX}.`}>
        <Textarea aria-label="Gallery image links" rows={6} value={gallery} onChange={(e) => setGallery(e.target.value)} />
        {badLink && <p className="m-0 text-body-medium text-text-error-primary">Each link must start with https://</p>}
        {links.length > GALLERY_MAX && <p className="m-0 text-body-medium text-text-error-primary">At most {GALLERY_MAX} images.</p>}
      </Panel>
      <Panel title="Sponsors in the app">
        <div className="flex items-center gap-2">
          <Switch isSelected={form.sponsorsButton} onChange={(v) => setForm({ ...form, sponsorsButton: v })}>Show the Sponsors button on the event home</Switch>
        </div>
        <Field label="Sponsor order" htmlFor="sponsOrder">
          <NativeSelect id="sponsOrder" value={form.sponsorOrder} onChange={(e) => setForm({ ...form, sponsorOrder: e.target.value as ContentSettings["sponsorOrder"] })}>
            <option value="custom">As arranged</option><option value="az">A to Z</option>
          </NativeSelect>
        </Field>
      </Panel>
      <div className="flex justify-end lg:col-span-2">
        <Button disabled={busy || !!badLink || links.length > GALLERY_MAX} onClick={async () => {
          if (await run(() => saveContentSettings(eventId, { gallery: links, stats: form.stats, secretariat: form.secretariat, sponsorsButton: form.sponsorsButton, sponsorOrder: form.sponsorOrder }), "Saved")) onSaved();
        }}>Save</Button>
      </div>
    </div>
  );
}

function FeaturesForm({ eventId, event, onSaved }: { eventId: string; event: EventFeaturesView; onSaved: () => void }) {
  const [on, setOn] = useState<string[]>(event.features);
  const { busy, run } = useEventsAction();
  const editable = event.kind === "custom";
  const missing = FEATURES.filter((f) => on.includes(f.key) && f.needs && !on.includes(f.needs));
  return (
    <Panel title="Features" description={editable ? "Choose what this event offers in the app." : "This kind of event has a fixed set of features. To choose them, for example to add a schedule or speakers, change the event's type to Custom under Edit."}>
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.key} className="flex items-center gap-2">
            <Switch isSelected={on.includes(f.key)} isDisabled={!editable}
              onChange={(v) => setOn(v ? [...on, f.key] : on.filter((x) => x !== f.key))}>
              {f.label}{f.needs && <span className="text-text-secondary"> (needs {FEATURES.find((x) => x.key === f.needs)?.label})</span>}
            </Switch>
          </li>
        ))}
      </ul>
      {missing.length > 0 && <p className="m-0 text-body-medium text-text-error-primary">Turn on {missing.map((m) => FEATURES.find((x) => x.key === m.needs)?.label).join(", ")} too.</p>}
      {editable && <div className="mt-4 flex justify-end"><Button disabled={busy || missing.length > 0} onClick={async () => { if (await run(() => saveEventFeatures(eventId, on), "Features saved")) onSaved(); }}>Save</Button></div>}
    </Panel>
  );
}

/** Section of the About and Features tabs: AG card with a heading (EventsData's Panel had the old look). */
function Panel({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <AgCard><AgSectionHead title={title} hint={description} /><div className="space-y-3">{children}</div></AgCard>;
}
