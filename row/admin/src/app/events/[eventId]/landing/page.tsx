"use client";

// M07 landing page builder: ordered sections shown above the form on the ROW event page (/e/[slug]).

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { EventHero } from "@/components/events/EventHero";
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
import { eventsErrorMessage } from "@/lib/events/http";
import {
  SECTION_LABEL, SECTION_TYPES, deleteLandingPage, getLandingPage, hasContent, hasItems, newSection, publicEventLink, saveLandingPage,
  type LandingItem, type LandingPage, type LandingSection, type SectionType,
} from "@/lib/events/landing";

const ITEM_FIELDS: Record<string, { key: keyof LandingItem; label: string }[]> = {
  faq: [{ key: "question", label: "Question" }, { key: "answer", label: "Answer" }],
  speakers: [{ key: "name", label: "Name" }, { key: "role", label: "Role" }, { key: "imageUrl", label: "Photo address" }],
  schedule: [{ key: "time", label: "Time" }, { key: "title", label: "Title" }, { key: "description", label: "Description" }],
  pricing: [{ key: "name", label: "Package" }, { key: "price", label: "Price (display text)" }, { key: "description", label: "Description" }],
};

export default function LandingBuilderPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const saved = useEventsData(() => getLandingPage(event.id), [event.id]);
  const [page, setPage] = useState<LandingPage | null>(null);
  const [showOnHome, setShowOnHome] = useState(false);
  const [addType, setAddType] = useState<SectionType>("about");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!saved.data) return;
    setPage({ theme: saved.data.page?.theme ?? {}, showRegistrationButton: saved.data.page?.showRegistrationButton ?? true, sections: saved.data.page?.sections ?? [] });
    setShowOnHome(saved.data.showOnHome);
  }, [saved.data]);

  const sections = page?.sections ?? [];
  const setSections = (fn: (s: LandingSection[]) => LandingSection[]) => setPage((p) => (p ? { ...p, sections: fn(p.sections) } : p));
  const patch = (i: number, v: Partial<LandingSection>) => setSections((s) => s.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const move = (i: number, d: number) => setSections((s) => {
    const n = [...s];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });

  async function save() {
    if (!page || !saved.data) return;
    setBusy(true);
    try {
      saved.setData(await saveLandingPage(event.id, saved.data.version, page, showOnHome));
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!(await confirmDialog({ title: "Remove landing page", message: "The event page shows only the event details and the form.", confirmLabel: "Remove", destructive: true }))) return;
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
      <EventHero section="Landing page" lead="Sections shown above the registration form on the event page, in this order." tiles={tiles} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-7">
          <AgSectionHead title="Event page" hint="The public page people open to read about the event and register." />
          <CopyLink url={publicEventLink(event.slug)} label="Event page link" />
        </AgCard>
        <AgCard className="lg:col-span-5">
          <AgSectionHead title="Page options" />
          {page ? (
            <div className="space-y-4">
              <Toggle id="lp-btn" label="Show a Register button" checked={page.showRegistrationButton} onChange={(v) => setPage({ ...page, showRegistrationButton: v })} />
              <Toggle id="lp-home" label="List on the public events page" checked={showOnHome} onChange={setShowOnHome} />
            </div>
          ) : <p className="m-0 text-body-medium text-text-secondary">Shown once the page loads.</p>}
        </AgCard>
      </div>
      <DataState loading={saved.loading || !page} error={saved.error} onRetry={saved.reload}>
        {page && (
          <>
            {sections.length === 0 && (
              <AgCard><AgSectionHead title="No sections yet" hint="Without sections the event page shows the event details and the form. Add a section below." /></AgCard>
            )}
            {sections.map((s, i) => (
              <AgCard key={s.id} ariaLabel={SECTION_LABEL[s.type] ?? s.type}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="m-0 text-headline-semibold text-text-primary"><span className="text-text-tertiary tabular-nums">{i + 1}.</span> {SECTION_LABEL[s.type] ?? s.type}</h2>
                  <div className="flex items-center gap-3">
                    <Toggle id={`vis-${s.id}`} label="Shown" checked={s.visible} onChange={(v) => patch(i, { visible: v })} />
                    <div className="flex items-center gap-0.5">
                      <button type="button" className={iconBtn} aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                      <button type="button" className={iconBtn} aria-label="Move down" disabled={i === sections.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                      <button type="button" className={iconBtn} aria-label="Remove section" onClick={() => setSections((x) => x.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Title" value={s.title} onChange={(v) => patch(i, { title: v })} />
                  <TextField label="Subtitle" value={s.subtitle} onChange={(v) => patch(i, { subtitle: v })} />
                  {s.type === "hero" && <TextField label="Image address" value={s.imageUrl} onChange={(v) => patch(i, { imageUrl: v })} />}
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
                  <Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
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
