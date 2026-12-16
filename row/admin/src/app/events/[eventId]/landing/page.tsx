"use client";

// M07 landing page builder: the sections of the event's public website (/e/[slug]).

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { EventHero } from "@/components/events/EventHero";
import { EventImageField } from "@/components/events/EventImageField";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import ErrorAlert from "@/components/ErrorAlert";
import CopyLink from "@/components/events/CopyLink";
import { useEvent } from "@/components/events/EventContext";
import { Toggle } from "@/components/events/EventForm";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { DEFAULT_MAIN } from "@/lib/events/eventSite";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  SECTION_LABEL, SECTION_TYPES, deleteLandingPage, getLandingPage, hasContent, hasItems, newSection, publicEventLink, saveLandingPage,
  type LandingItem, type LandingPage, type LandingSection, type SectionType,
} from "@/lib/events/landing";

const ITEM_FIELDS: Record<string, { key: keyof LandingItem; label: string }[]> = {
  faq: [{ key: "question", label: "Question" }, { key: "answer", label: "Answer" }],
  speakers: [{ key: "name", label: "Name" }, { key: "role", label: "Role" }],
  schedule: [{ key: "time", label: "Time" }, { key: "title", label: "Title" }, { key: "description", label: "Description" }],
  pricing: [{ key: "name", label: "Package" }, { key: "price", label: "Price (display text)" }],
};

/** Lines left empty while typing what a package includes are not saved. */
const withoutBlankLines = (page: LandingPage): LandingPage => ({
  ...page,
  sections: page.sections.map((s) => ({ ...s, items: s.items?.map((it) => (it.features ? { ...it, features: it.features.map((f) => f.trim()).filter(Boolean) } : it)) })),
});

export default function LandingBuilderPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const saved = useEventsData(() => getLandingPage(event.id), [event.id]);
  const [page, setPage] = useState<LandingPage | null>(null);
  const [showOnHome, setShowOnHome] = useState(false);
  const [addType, setAddType] = useState<SectionType>("about");
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const onUpload = (on: boolean) => setUploads((n) => n + (on ? 1 : -1));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!saved.data) return;
    setPage({ theme: saved.data.page?.theme ?? {}, showRegistrationButton: saved.data.page?.showRegistrationButton ?? true, sections: saved.data.page?.sections ?? [] });
    setShowOnHome(saved.data.showOnHome);
  }, [saved.data]);

  const sections = page?.sections ?? [];
  const setSections = (fn: (s: LandingSection[]) => LandingSection[]) => setPage((p) => (p ? { ...p, sections: fn(p.sections) } : p));
  const patch = (i: number, v: Partial<LandingSection>) => setSections((s) => s.map((x, j) => (j === i ? { ...x, ...v } : x)));
  // By id and from the latest state: a picture may finish uploading after other edits.
  const setPicture = (id: string, url: string, item?: number) => setSections((list) => list.map((x) => x.id !== id ? x
    : item === undefined ? { ...x, imageUrl: url || undefined }
    : { ...x, items: x.items?.map((it, k) => (k === item ? { ...it, imageUrl: url || undefined } : it)) }));
  const move = (i: number, d: number) => setSections((s) => {
    const n = [...s];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });

  async function save() {
    if (!page || !saved.data) return;
    setBusy(true);
    try {
      saved.setData(await saveLandingPage(event.id, saved.data.version, withoutBlankLines(page), showOnHome));
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!(await confirmDialog({ title: "Remove landing page", message: "The event page then shows only what is in the event details.", confirmLabel: "Remove", destructive: true }))) return;
    setBusy(true);
    try {
      await deleteLandingPage(event.id);
      saved.reload();
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const tiles = [
    { label: "Sections", value: page ? sections.length : "..." },
    { label: "Shown", value: page ? sections.filter((x) => x.visible).length : "...", sub: page && sections.some((x) => !x.visible) ? "Others hidden" : undefined },
    { label: "Register button", value: page ? (page.showRegistrationButton ? "On" : "Off") : "..." },
    { label: "Last saved", value: saved.data?.savedAt ? fmt.date(saved.data.savedAt) : saved.data ? "Not yet" : "...", sub: saved.data?.savedByName ?? undefined },
  ];
  const iconBtn = "inline-flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary hover:bg-background-secondary-hover disabled:opacity-40";

  return (
    <AgPage>
      <EventHero section="Landing page" lead="The public website of this event. Sections show in this order. The Register button opens the form on its own page." tiles={tiles} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-7">
          <AgSectionHead title="Event page" hint="The website people open to read about the event. Share this link." />
          <CopyLink url={publicEventLink(event.slug)} label="Event page link" />
        </AgCard>
        <AgCard className="lg:col-span-5">
          <AgSectionHead title="Page options" />
          {page ? (
            <div className="space-y-4">
              <Toggle id="lp-btn" label="Show a Register button" checked={page.showRegistrationButton} onChange={(v) => setPage({ ...page, showRegistrationButton: v })} />
              <Toggle id="lp-home" label="List on the public events page" checked={showOnHome} onChange={setShowOnHome} />
              <div className="flex items-center gap-3">
                <input id="lp-color" type="color" className="h-9 w-14 cursor-pointer rounded border border-separator-border" value={page.theme.primaryColor ?? DEFAULT_MAIN}
                  onChange={(e) => setPage({ ...page, theme: { ...page.theme, primaryColor: e.target.value } })} />
                <Label htmlFor="lp-color">Main colour of the page</Label>
              </div>
            </div>
          ) : <p className="m-0 text-body-medium text-text-secondary">Shown once the page loads.</p>}
        </AgCard>
      </div>
      <DataState loading={saved.loading || !page} error={saved.error} onRetry={saved.reload}>
        {page && (
          <>
            {sections.length === 0 && (
              <AgCard><AgSectionHead title="No sections yet" hint="The page already shows the name, banner, date, place, description and contact from the event details. Add sections for speakers, programme, packages and questions." /></AgCard>
            )}
            {sections.map((s, i) => (
              <AgCard key={s.id} ariaLabel={SECTION_LABEL[s.type] ?? s.type}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="m-0 text-headline-semibold text-text-primary"><span className="text-text-tertiary tabular-nums">{i + 1}.</span> {SECTION_LABEL[s.type] ?? s.type}</h2>
                  <div className="flex items-center gap-3">
                    <Toggle id={`vis-${s.id}`} label="Shown" checked={s.visible} onChange={(v) => patch(i, { visible: v })} />
                    <div className="flex items-center gap-0.5">
                      <button type="button" className={iconBtn} aria-label="Move up" disabled={i === 0 || uploads > 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                      <button type="button" className={iconBtn} aria-label="Move down" disabled={i === sections.length - 1 || uploads > 0} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                      <button type="button" className={iconBtn} aria-label="Remove section" onClick={() => setSections((x) => x.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Title" value={s.title} onChange={(v) => patch(i, { title: v })} />
                  <TextField label="Subtitle" value={s.subtitle} onChange={(v) => patch(i, { subtitle: v })} />
                  {s.type === "hero" && (
                    <EventImageField id={`img-${s.id}`} label="Picture" hint="Shown beside the title. Without one, the event banner is used." value={s.imageUrl ?? ""}
                      onChange={(v) => setPicture(s.id, v)} onBusy={onUpload} />
                  )}
                  {s.type === "contact" && (
                    <>
                      <TextField label="Email" value={s.email} onChange={(v) => patch(i, { email: v })} />
                      <TextField label="Phone" value={s.phone} onChange={(v) => patch(i, { phone: v })} />
                      <TextField label="Address" value={s.address} onChange={(v) => patch(i, { address: v })} />
                    </>
                  )}
                </div>
                {hasContent(s.type) && (
                  <div className="mt-4 space-y-1.5">
                    <Label htmlFor={`c-${s.id}`}>Text</Label>
                    <Textarea id={`c-${s.id}`} rows={4} value={s.content ?? ""} onChange={(e) => patch(i, { content: e.target.value })} />
                  </div>
                )}
                {hasItems(s.type) && (
                  <div className="mt-4 space-y-2">
                    {(s.items ?? []).map((it, k) => (
                      <div key={k} className="grid gap-2 rounded-lg border border-separator-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                        {ITEM_FIELDS[s.type].map((fd) => (
                          <Input key={fd.key} aria-label={fd.label} placeholder={fd.label} value={(it[fd.key] as string) ?? ""}
                            onChange={(e) => patch(i, { items: (s.items ?? []).map((x, j) => (j === k ? { ...x, [fd.key]: e.target.value } : x)) })} />
                        ))}
                        {s.type === "pricing" && (
                          <Textarea aria-label="What is included" placeholder="What is included, one per line" rows={2} value={(it.features ?? []).join("\n")}
                            onChange={(e) => patch(i, { items: (s.items ?? []).map((x, j) => (j === k ? { ...x, features: e.target.value.split("\n") } : x)) })} />
                        )}
                        {s.type === "speakers" && (
                          <EventImageField id={`img-${s.id}-${k}`} label="Photo" hint="Without one, the initials are shown." value={it.imageUrl ?? ""}
                            onChange={(v) => setPicture(s.id, v, k)} onBusy={onUpload} />
                        )}
                        <button type="button" className={iconBtn} aria-label="Remove item" onClick={() => patch(i, { items: (s.items ?? []).filter((_, j) => j !== k) })}>
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))}
                    <Button size="small" variant="secondary" leadingIcon={Plus} onClick={() => patch(i, { items: [...(s.items ?? []), {}] })}>Add item</Button>
                  </div>
                )}
              </AgCard>
            ))}

            <AgCard>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <NativeSelect className="max-w-[200px]" value={addType} onChange={(e) => setAddType(e.target.value as SectionType)} aria-label="Section type">
                    {SECTION_TYPES.map((t) => <option key={t} value={t}>{SECTION_LABEL[t]}</option>)}
                  </NativeSelect>
                  <Button size="small" variant="secondary" leadingIcon={Plus} onClick={() => setSections((s) => [...s, newSection(addType)])}>Add section</Button>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <p className="m-0 text-caption-1-medium text-text-secondary">
                    {saved.data?.savedAt ? `Saved ${fmt.dateTime(saved.data.savedAt)}${saved.data.savedByName ? ` by ${saved.data.savedByName}` : ""}` : "Not saved yet."}
                  </p>
                  {!!saved.data?.version && <Button variant="secondary" disabled={busy} onClick={reset}>Remove landing page</Button>}
                  <Button disabled={busy || uploads > 0} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
                </div>
              </div>
            </AgCard>
          </>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not save" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}

function TextField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return (
    <Label className="block space-y-1.5">
      <span className="text-body-medium text-text-primary">{label}</span>
      <Input value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </Label>
  );
}
