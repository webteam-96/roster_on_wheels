"use client";

// M07 landing page builder: ordered sections shown above the form on the ROW event page (/e/[slug]).

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

  return (
    <>
      <Card>
        <CardContent className="space-y-2 p-5">
          <h3 className="font-semibold">Event page</h3>
          <CopyLink url={publicEventLink(event.slug)} label="Event page link" />
        </CardContent>
      </Card>
      <DataState loading={saved.loading || !page} error={saved.error} onRetry={saved.reload}>
        {page && (
          <>
            <Card>
              <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
                <Toggle id="lp-btn" label="Show a Register button" checked={page.showRegistrationButton} onChange={(v) => setPage({ ...page, showRegistrationButton: v })} />
                <Toggle id="lp-home" label="List on the public events page" checked={showOnHome} onChange={setShowOnHome} />
              </CardContent>
            </Card>

            {sections.length === 0 && <Card><CardContent className="p-5 text-sm text-muted-foreground">No sections yet. Add one below.</CardContent></Card>}
            {sections.map((s, i) => (
              <Card key={s.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold">{SECTION_LABEL[s.type] ?? s.type}</h4>
                    <div className="flex items-center gap-1">
                      <Toggle id={`vis-${s.id}`} label="Shown" checked={s.visible} onChange={(v) => patch(i, { visible: v })} />
                      <Button size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label="Move down" disabled={i === sections.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label="Remove section" onClick={() => setSections((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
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
                    <div className="space-y-1.5">
                      <Label htmlFor={`c-${s.id}`}>Text</Label>
                      <Textarea id={`c-${s.id}`} rows={4} value={s.content ?? ""} onChange={(e) => patch(i, { content: e.target.value })} />
                    </div>
                  )}
                  {hasItems(s.type) && (
                    <div className="space-y-2">
                      {(s.items ?? []).map((it, k) => (
                        <div key={k} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                          {ITEM_FIELDS[s.type].map((fd) => (
                            <Input key={fd.key} aria-label={fd.label} placeholder={fd.label} value={(it[fd.key] as string) ?? ""}
                              onChange={(e) => patch(i, { items: (s.items ?? []).map((x, j) => (j === k ? { ...x, [fd.key]: e.target.value } : x)) })} />
                          ))}
                          <Button size="icon" variant="ghost" aria-label="Remove item" onClick={() => patch(i, { items: (s.items ?? []).filter((_, j) => j !== k) })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => patch(i, { items: [...(s.items ?? []), {}] })}>
                        <Plus className="h-4 w-4" /> Add item
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}

            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect className="max-w-[200px]" value={addType} onChange={(e) => setAddType(e.target.value as SectionType)} aria-label="Section type">
                {SECTION_TYPES.map((t) => <option key={t} value={t}>{SECTION_LABEL[t]}</option>)}
              </NativeSelect>
              <Button variant="outline" className="gap-1.5" onClick={() => setSections((s) => [...s, newSection(addType)])}><Plus className="h-4 w-4" /> Add section</Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {saved.data?.savedAt ? `Saved ${fmt.dateTime(saved.data.savedAt)}${saved.data.savedByName ? ` by ${saved.data.savedByName}` : ""}` : "Not saved yet."}
              </p>
              <div className="flex gap-2">
                {!!saved.data?.version && <Button variant="outline" disabled={busy} onClick={reset}>Remove landing page</Button>}
                <Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save"}</Button>
              </div>
            </div>
          </>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not save" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}

function TextField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return (
    <Label className="block space-y-1.5">
      <span>{label}</span>
      <Input value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </Label>
  );
}
