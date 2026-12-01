"use client";

// M17 Badges & QR: template designer (fields, QR placement, live preview), print jobs, blank badges, badge emails and
// the pass mapping that turns registrations into badges.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import {
  EventsData, Field, Figures, PageTitle, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  QR_FIELD, applyPassMapping, badgeSendAction, cancelPrintJob, clampField, createTemplate, deleteTemplate, generateBlanks,
  getBadgeFields, getBadgeSendStats, getBadgeSends, getBlankBatches, getCategories, getGateSettings, getPassMapping,
  getPrintJobs, getTemplate, getTemplates, previewPassMapping, previewTemplate, printJobLink, removeTemplateDesign,
  saveAutoSend, savePassMapping, saveTemplate, startBadgeSend, startPrintJob, suggestPassMapping, uploadTemplateDesign,
  type BadgeField, type BadgeFieldCatalog, type BadgeTemplateDetail, type Category, type PassMapping, type PassMappingView,
  type PassPreview, type StartPrintJobBody,
} from "@/lib/events/badges";

export default function EventBadgesPage() {
  const eventId = useEventId();
  return (
    <div className="space-y-6">
      <PageTitle title="Badges" description="Design the badge, print it, and email it to registrants." />
      <Tabs defaultValue="design">
        <TabsList>
          <TabsTrigger value="design">Templates</TabsTrigger>
          <TabsTrigger value="print">Print</TabsTrigger>
          <TabsTrigger value="blank">Blank badges</TabsTrigger>
          <TabsTrigger value="send">Email badges</TabsTrigger>
          <TabsTrigger value="mapping">Pass mapping</TabsTrigger>
        </TabsList>
        <TabsContent value="design" className="pt-4"><TemplatesTab eventId={eventId} /></TabsContent>
        <TabsContent value="print" className="pt-4"><PrintTab eventId={eventId} /></TabsContent>
        <TabsContent value="blank" className="pt-4"><BlankTab eventId={eventId} /></TabsContent>
        <TabsContent value="send" className="pt-4"><SendTab eventId={eventId} /></TabsContent>
        <TabsContent value="mapping" className="pt-4"><MappingTab eventId={eventId} /></TabsContent>
      </Tabs>
    </div>
  );
}

function useCategories(eventId: string) {
  return useEventsData(`cats:${eventId}`, (s) => getCategories(eventId, s));
}

function CategorySelect({ id, categories, value, onChange, anyLabel = "All categories" }: { id: string; categories: Category[]; value: string; onChange: (v: string) => void; anyLabel?: string }) {
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{anyLabel}</option>
      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </NativeSelect>
  );
}

function TemplatesTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const list = useEventsData(`tpls:${eventId}`, (s) => getTemplates(eventId, s));
  const cats = useCategories(eventId);
  const catalog = useEventsData(`fields:${eventId}`, (s) => getBadgeFields(eventId, s));
  const [editing, setEditing] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const { busy, run } = useEventsAction();
  if (editing && catalog.data) return <Designer eventId={eventId} templateId={editing} catalog={catalog.data} onClose={() => { setEditing(null); list.reload(); }} />;
  return (
    <div className="space-y-4">
      <Panel title="New template" description="One template per category; a template without a category is the default.">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Category" htmlFor="newTplCat"><CategorySelect id="newTplCat" categories={cats.data ?? []} value={newCat} onChange={setNewCat} anyLabel="Default (no category)" /></Field>
          <Button disabled={busy} onClick={async () => {
            const t = await run(() => createTemplate(eventId, { categoryId: newCat || null }), "Template created");
            if (t) setEditing(t.id);
          }}>Create template</Button>
        </div>
      </Panel>
      <EventsData state={list} isEmpty={(d) => d.length === 0} emptyText="No badge templates yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(r) => r.id} columns={[
            { header: "Template", cell: (r) => <><strong>{r.name}</strong><span className="block text-xs text-muted-foreground">{r.categoryName ?? "Default"} · {r.pageSize}</span></> },
            { header: "Background", cell: (r) => (r.hasDesign ? "Uploaded" : "None") },
            { header: "Updated", cell: (r) => fmt.dateTime(r.updatedAt) },
            { header: "", cell: (r) => (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={!catalog.data} onClick={() => setEditing(r.id)}>Design</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: "Delete template", message: `Delete "${r.name}"?`, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => deleteTemplate(eventId, r.id), "Template deleted")) list.reload();
                }}>Delete</Button>
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function Designer({ eventId, templateId, catalog, onClose }: { eventId: string; templateId: string; catalog: BadgeFieldCatalog; onClose: () => void }) {
  const state = useEventsData(`tpl:${eventId}:${templateId}`, (s) => getTemplate(eventId, templateId, s));
  return (
    <EventsData state={state} skeleton="form">
      {(t) => <DesignerForm key={t.updatedAt} eventId={eventId} template={t} catalog={catalog} onClose={onClose} onReload={state.reload} />}
    </EventsData>
  );
}

function DesignerForm({ eventId, template, catalog, onClose, onReload }: { eventId: string; template: BadgeTemplateDetail; catalog: BadgeFieldCatalog; onClose: () => void; onReload: () => void }) {
  const [name, setName] = useState(template.name);
  const [pageSize, setPageSize] = useState(template.pageSize);
  const [layout, setLayout] = useState<BadgeField[]>(template.layout);
  const [selected, setSelected] = useState<string | null>(layout[0]?.field_id ?? null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const { busy, run } = useEventsAction();
  const size = catalog.pageSizes.find((p) => p.key === pageSize) ?? { widthMm: template.widthMm, heightMm: template.heightMm };
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const labels: Record<string, string> = Object.fromEntries([
    ...catalog.standard.map((f) => [f.id, f.label]),
    ...catalog.customKeys.map((k) => [`custom:${k}`, k]),
    ...catalog.formFields.map((f) => [`form:${f.id}`, f.label ?? f.id]),
  ]);
  const addable = Object.keys(labels).filter((id) => !layout.some((f) => f.field_id === id));
  const field = layout.find((f) => f.field_id === selected);
  const update = (id: string, patch: Partial<BadgeField>) =>
    setLayout((l) => l.map((f) => (f.field_id === id ? clampField({ ...f, ...patch }, size.widthMm, size.heightMm) : f)));

  const mmPerPx = () => size.widthMm / (canvas.current?.clientWidth || 1);
  const onDown = (e: ReactPointerEvent, f: BadgeField) => {
    setSelected(f.field_id);
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect) return;
    drag.current = { id: f.field_id, dx: (e.clientX - rect.left) * mmPerPx() - f.x, dy: (e.clientY - rect.top) * mmPerPx() - f.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    const rect = canvas.current?.getBoundingClientRect();
    if (!d || !rect) return;
    update(d.id, { x: (e.clientX - rect.left) * mmPerPx() - d.dx, y: (e.clientY - rect.top) * mmPerPx() - d.dy });
  };

  const num = (v: string) => (v === "" ? undefined : Number(v));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Template name" htmlFor="tplName"><Input id="tplName" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Page size" htmlFor="tplSize">
          <NativeSelect id="tplSize" value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
            {catalog.pageSizes.map((p) => <option key={p.key} value={p.key}>{p.key} ({p.widthMm} x {p.heightMm} mm)</option>)}
          </NativeSelect>
        </Field>
        <Button disabled={busy} onClick={async () => { if (await run(() => saveTemplate(eventId, template.id, { name, pageSize, layout }), "Template saved")) onReload(); }}>Save</Button>
        <Button variant="outline" disabled={busy} onClick={async () => {
          const blob = await run(() => previewTemplate(eventId, template.id, layout, pageSize));
          if (blob) setPreviewUrl(URL.createObjectURL(blob));
        }}>Preview with sample data</Button>
        <Button variant="outline" onClick={onClose}>Back to templates</Button>
      </div>
      {!layout.some((f) => f.field_id === QR_FIELD) && <p className="text-sm text-destructive">This badge has no QR code. Add the QR code field so the gate can scan it.</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          <div ref={canvas} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
            className="relative mx-auto w-full max-w-md touch-none select-none border bg-white"
            style={{ aspectRatio: `${size.widthMm} / ${size.heightMm}` }} aria-label="Badge layout">
            {layout.filter((f) => f.visible !== false).map((f) => (
              <div key={f.field_id} role="button" tabIndex={0} aria-label={labels[f.field_id] ?? f.field_id}
                onPointerDown={(e) => onDown(e, f)} onFocus={() => setSelected(f.field_id)}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 5 : 0.5;
                  const moves: Record<string, Partial<BadgeField>> = { ArrowLeft: { x: f.x - step }, ArrowRight: { x: f.x + step }, ArrowUp: { y: f.y - step }, ArrowDown: { y: f.y + step } };
                  if (moves[e.key]) { e.preventDefault(); update(f.field_id, moves[e.key]); }
                }}
                className={`absolute flex cursor-move items-center overflow-hidden border text-[10px] text-slate-800 ${selected === f.field_id ? "border-primary" : "border-dashed border-slate-400"}`}
                style={{
                  left: `${(f.x / size.widthMm) * 100}%`, top: `${(f.y / size.heightMm) * 100}%`,
                  width: `${((f.width ?? 20) / size.widthMm) * 100}%`, height: `${((f.height ?? 8) / size.heightMm) * 100}%`,
                  justifyContent: f.text_align === "center" ? "center" : f.text_align === "right" ? "flex-end" : "flex-start",
                }}>
                {f.field_id === QR_FIELD ? "QR code" : labels[f.field_id] ?? f.field_id}
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">Drag a field, or select it and use the arrow keys (Shift for 5 mm).</p>
        </div>
        <div className="space-y-3">
          <Field label="Add a field" htmlFor="addField">
            <NativeSelect id="addField" value="" onChange={(e) => {
              const id = e.target.value;
              if (!id) return;
              setLayout((l) => [...l, clampField({ field_id: id, x: 5, y: 5, width: id === QR_FIELD ? 30 : 60, height: id === QR_FIELD ? 30 : 8, font_size: 12, text_align: "left", visible: true }, size.widthMm, size.heightMm)]);
              setSelected(id);
            }}>
              <option value="">Choose a field</option>
              {addable.map((id) => <option key={id} value={id}>{labels[id]}</option>)}
            </NativeSelect>
          </Field>
          {field && (
            <fieldset className="space-y-2 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">{labels[field.field_id] ?? field.field_id}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["x", "y", "width", "height"] as const).map((k) => (
                  <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} (mm)`} htmlFor={`f-${k}`}>
                    <Input id={`f-${k}`} type="number" step="0.5" value={field[k] ?? ""} onChange={(e) => update(field.field_id, { [k]: num(e.target.value) ?? 0 })} />
                  </Field>
                ))}
                {field.field_id !== QR_FIELD && (
                  <>
                    <Field label="Font size" htmlFor="f-font"><Input id="f-font" type="number" min={6} max={96} value={field.font_size ?? ""} onChange={(e) => update(field.field_id, { font_size: num(e.target.value) })} /></Field>
                    <Field label="Align" htmlFor="f-align">
                      <NativeSelect id="f-align" value={field.text_align ?? "left"} onChange={(e) => update(field.field_id, { text_align: e.target.value as BadgeField["text_align"] })}>
                        <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
                      </NativeSelect>
                    </Field>
                    <Field label="Font" htmlFor="f-family">
                      <NativeSelect id="f-family" value={field.font_family ?? ""} onChange={(e) => update(field.field_id, { font_family: e.target.value || undefined })}>
                        <option value="">Default</option>
                        {catalog.fonts.map((f) => <option key={f} value={f}>{f}</option>)}
                      </NativeSelect>
                    </Field>
                    <Field label="Colour" htmlFor="f-color"><Input id="f-color" type="color" value={field.font_color ?? "#111111"} onChange={(e) => update(field.field_id, { font_color: e.target.value })} /></Field>
                  </>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => { setLayout((l) => l.filter((f) => f.field_id !== field.field_id)); setSelected(null); }}>Remove field</Button>
            </fieldset>
          )}
          <Panel title="Background design" description={template.hasDesign ? "A background image is uploaded." : "Optional printed background (PNG or JPG)."}>
            <Input type="file" accept="image/png,image/jpeg" aria-label="Upload background design" disabled={busy}
              onChange={async (e) => { const file = e.target.files?.[0]; if (file && await run(() => uploadTemplateDesign(eventId, template.id, file), "Background uploaded")) onReload(); }} />
            {template.hasDesign && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => removeTemplateDesign(eventId, template.id), "Background removed")) onReload(); }}>Remove background</Button>}
          </Panel>
        </div>
      </div>
      {previewUrl && (
        <Panel title="Preview" actions={<Button size="sm" variant="outline" onClick={() => setPreviewUrl(null)}>Close</Button>}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a blob: URL, not an optimisable asset */}
          <img src={previewUrl} alt="Badge preview with sample data" className="mx-auto max-h-[32rem] border" />
        </Panel>
      )}
    </div>
  );
}

function PrintTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const jobs = useEventsData(`print:${eventId}`, (s) => getPrintJobs(eventId, s));
  const cats = useCategories(eventId);
  const [body, setBody] = useState<StartPrintJobBody>({ kind: "badges", format: "pdf" });
  const { busy, run } = useEventsAction();
  const active = jobs.data?.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!active) return;
    const id = setInterval(jobs.reload, 4000);
    return () => clearInterval(id);
  }, [active, jobs.reload]);
  return (
    <div className="space-y-4">
      <Panel title="Print badges" description="Builds one print file in the background. Large events take a few minutes.">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Category" htmlFor="printCat"><CategorySelect id="printCat" categories={cats.data ?? []} value={body.categoryId ?? ""} onChange={(v) => setBody({ ...body, categoryId: v || undefined })} /></Field>
          <Field label="Which badges" htmlFor="printWhich">
            <NativeSelect id="printWhich" value={body.printed === false ? "new" : "all"} onChange={(e) => setBody({ ...body, printed: e.target.value === "new" ? false : undefined })}>
              <option value="all">All active badges</option><option value="new">Not printed yet</option>
            </NativeSelect>
          </Field>
          <Field label="File" htmlFor="printFormat">
            <NativeSelect id="printFormat" value={body.format} onChange={(e) => setBody({ ...body, format: e.target.value as StartPrintJobBody["format"] })}>
              <option value="pdf">PDF</option><option value="png_zip">Images (ZIP)</option>
            </NativeSelect>
          </Field>
          <Button disabled={busy} onClick={async () => { if (await run(() => startPrintJob(eventId, { ...body, status: "active" }), "Print file started")) jobs.reload(); }}>Start</Button>
        </div>
      </Panel>
      <EventsData state={jobs} isEmpty={(d) => d.length === 0} emptyText="No print files yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(r) => r.id} columns={[
            { header: "Started", cell: (r) => fmt.dateTime(r.createdAt) },
            { header: "Kind", cell: (r) => `${r.kind === "blank" ? "Blank badges" : "Badges"}, ${r.format === "pdf" ? "PDF" : "ZIP"}` },
            { header: "Progress", cell: (r) => `${r.doneCount} of ${r.total}${r.failedCount ? `, ${r.failedCount} failed` : ""}` },
            { header: "Status", cell: (r) => r.status },
            { header: "", cell: (r) => (
              <div className="flex gap-2">
                {r.status === "done" && r.hasOutput && <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  const link = await run(() => printJobLink(eventId, r.id));
                  if (link?.url.startsWith("https://")) window.open(link.url, "_blank", "noopener,noreferrer");
                }}>Download</Button>}
                {(r.status === "queued" || r.status === "running") && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => cancelPrintJob(eventId, r.id), "Cancelled")) jobs.reload(); }}>Cancel</Button>}
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function BlankTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const batches = useEventsData(`blank:${eventId}`, (s) => getBlankBatches(eventId, s));
  const cats = useCategories(eventId);
  const [form, setForm] = useState({ quantity: 50, prefix: "", categoryId: "" });
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-4">
      <Panel title="Generate blank badges" description="Pre-printed badges with a QR code, activated at the desk when handed out.">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="How many" htmlFor="blankQty"><Input id="blankQty" type="number" min={1} max={5000} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></Field>
          <Field label="Code prefix" htmlFor="blankPrefix"><Input id="blankPrefix" maxLength={8} value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })} /></Field>
          <Field label="Category" htmlFor="blankCat"><CategorySelect id="blankCat" categories={cats.data ?? []} value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })} anyLabel="None" /></Field>
          <Button disabled={busy || form.quantity < 1 || !form.prefix} onClick={async () => {
            const r = await run(() => generateBlanks(eventId, { quantity: form.quantity, prefix: form.prefix, categoryId: form.categoryId || undefined }));
            if (r) { batches.reload(); }
          }}>Generate</Button>
        </div>
      </Panel>
      <EventsData state={batches} isEmpty={(d) => d.length === 0} emptyText="No blank badges yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(r) => r.batchId} columns={[
            { header: "Codes", cell: (r) => `${r.firstCode} to ${r.lastCode}` },
            { header: "Category", cell: (r) => r.categoryName ?? "None" },
            { header: "Available / active / voided", cell: (r) => `${r.available} / ${r.active} / ${r.voided}` },
            { header: "Printed", cell: (r) => `${r.printed} of ${r.total}` },
            { header: "Created", cell: (r) => fmt.date(r.createdAt) },
            { header: "", cell: (r) => <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => startPrintJob(eventId, { kind: "blank", format: "pdf", batchId: r.batchId }), "Print file started (see Print)")}>Print</Button> },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function SendTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const sends = useEventsData(`sends:${eventId}`, (s) => getBadgeSends(eventId, s));
  const stats = useEventsData(`sendstats:${eventId}`, (s) => getBadgeSendStats(eventId, s));
  const settings = useEventsData(`gateset:${eventId}`, (s) => getGateSettings(eventId, s));
  const cats = useCategories(eventId);
  const [form, setForm] = useState({ categoryId: "", onlyNeverSent: true });
  const { busy, run } = useEventsAction();
  const refresh = () => { sends.reload(); stats.reload(); };
  return (
    <div className="space-y-4">
      <EventsData state={stats} skeleton="tiles">
        {(s) => <Figures items={[{ label: "Badges emailed", value: s.badgesSent }, { label: "Never emailed", value: s.badgesNeverSent }]} />}
      </EventsData>
      <Panel title="Email badges" description="Sends each person their badge with its QR code.">
        {settings.data && (
          <div className="flex items-center gap-3">
            <Switch id="autoSend" checked={!!settings.data.autoSendBadgeEmail} disabled={busy}
              onCheckedChange={async (v) => { if (await run(() => saveAutoSend(eventId, v), v ? "Badges will be emailed on confirmation" : "Automatic email off")) settings.reload(); }} />
            <label htmlFor="autoSend" className="text-sm">Email the badge automatically when a registration is confirmed</label>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Category" htmlFor="sendCat"><CategorySelect id="sendCat" categories={cats.data ?? []} value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })} /></Field>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="neverSent" checked={form.onlyNeverSent} onCheckedChange={(v) => setForm({ ...form, onlyNeverSent: v })} />
            <label htmlFor="neverSent" className="text-sm">Only people never emailed</label>
          </div>
          <Button disabled={busy} onClick={async () => {
            if (!(await confirmDialog({ title: "Email badges", message: "Email badges to the chosen people now?", confirmLabel: "Send" }))) return;
            if (await run(() => startBadgeSend(eventId, { categoryId: form.categoryId || undefined, onlyNeverSent: form.onlyNeverSent }), "Badge emails started")) refresh();
          }}>Send</Button>
        </div>
      </Panel>
      <EventsData state={sends} isEmpty={(d) => d.length === 0} emptyText="No badge sends yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(r) => r.id} columns={[
            { header: "Started", cell: (r) => fmt.dateTime(r.createdAt) },
            { header: "Progress", cell: (r) => `${r.processed} of ${r.total}` },
            { header: "Skipped", cell: (r) => Object.values(r.skipped).reduce((a, b) => a + b, 0) },
            { header: "Failed", cell: (r) => r.failed },
            { header: "Status", cell: (r) => r.status },
            { header: "", cell: (r) => (
              <div className="flex gap-2">
                {(r.status === "queued" || r.status === "running") && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => badgeSendAction(eventId, r.id, "cancel"), "Cancelled")) refresh(); }}>Cancel</Button>}
                {r.failed > 0 && r.status === "done" && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => badgeSendAction(eventId, r.id, "retry-failed"), "Retrying failed emails")) refresh(); }}>Retry failed</Button>}
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function MappingTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`passmap:${eventId}`, (s) => getPassMapping(eventId, s));
  const cats = useCategories(eventId);
  return (
    <EventsData state={state} skeleton="form">
      {(v) => <MappingForm key={JSON.stringify(v.mapping)} eventId={eventId} view={v} categories={cats.data ?? []} onSaved={state.reload} />}
    </EventsData>
  );
}

function MappingForm({ eventId, view, categories, onSaved }: { eventId: string; view: PassMappingView; categories: Category[]; onSaved: () => void }) {
  const [mapping, setMapping] = useState<PassMapping>(view.mapping ?? { passTypeFieldKey: "", passTypes: [] });
  const [preview, setPreview] = useState<PassPreview | null>(null);
  const { busy, run } = useEventsAction();
  const field = view.fields.find((f) => f.key === mapping.passTypeFieldKey);
  const pickField = (key: string) => {
    const f = view.fields.find((x) => x.key === key);
    setMapping({ passTypeFieldKey: key, passTypes: (f?.options ?? []).map((o) => mapping.passTypes.find((p) => p.option === o.value) ?? { option: o.value, code: "", categoryId: null }) });
  };
  const setType = (option: string, patch: Partial<PassMapping["passTypes"][number]>) =>
    setMapping({ ...mapping, passTypes: mapping.passTypes.map((p) => (p.option === option ? { ...p, ...patch } : p)) });
  return (
    <div className="space-y-4">
      <Panel title="Pass mapping" description="Which registration form answer decides the badge category and the code prefix."
        actions={<Button size="sm" variant="outline" disabled={busy} onClick={async () => { const s = await run(() => suggestPassMapping(eventId)); if (s) setMapping(s); }}>Suggest from the form</Button>}>
        {view.fields.length === 0 ? <p className="text-sm text-muted-foreground">The registration form has no choice field yet. Add one in the form builder first.</p> : (
          <Field label="Form field with the pass type" htmlFor="passField">
            <NativeSelect id="passField" value={mapping.passTypeFieldKey} onChange={(e) => pickField(e.target.value)}>
              <option value="">Choose a field</option>
              {view.fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </NativeSelect>
          </Field>
        )}
        {field && (
          <SimpleTable rows={mapping.passTypes} rowKey={(r) => r.option} columns={[
            { header: "Answer", cell: (r) => field.options.find((o) => o.value === r.option)?.label ?? r.option },
            { header: "Code prefix", cell: (r) => <Input aria-label={`Code prefix for ${r.option}`} maxLength={8} value={r.code} onChange={(e) => setType(r.option, { code: e.target.value.toUpperCase() })} /> },
            { header: "Category", cell: (r) => (
              <NativeSelect aria-label={`Category for ${r.option}`} value={r.categoryId ?? ""} onChange={(e) => setType(r.option, { categoryId: e.target.value || null })}>
                <option value="">None</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            ) },
            { header: "Badges per registration", cell: (r) => <Input aria-label={`Badges for ${r.option}`} type="number" min={1} max={50} value={r.count?.fixed ?? 1} onChange={(e) => setType(r.option, { count: { fixed: Number(e.target.value) || 1 } })} /> },
          ]} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !mapping.passTypeFieldKey} onClick={async () => { if (await run(() => savePassMapping(eventId, mapping), "Pass mapping saved")) onSaved(); }}>Save</Button>
          <Button variant="outline" disabled={busy || !mapping.passTypeFieldKey} onClick={async () => setPreview((await run(() => previewPassMapping(eventId, mapping))) ?? null)}>Preview</Button>
          <Button variant="outline" disabled={busy || !view.mapping} onClick={async () => {
            if (!(await confirmDialog({ title: "Apply pass mapping", message: "Create, cancel or reactivate badges for every registration to match the saved mapping?", confirmLabel: "Apply" }))) return;
            const r = await run(() => applyPassMapping(eventId));
            if (r) setPreview(null);
            if (r) onSaved();
          }}>Apply to registrations</Button>
        </div>
      </Panel>
      {preview && (
        <Panel title="What the mapping would do">
          <Figures items={[{ label: "Registrations", value: preview.registrations }, { label: "Badges", value: preview.badges }, { label: "Problems", value: preview.problems.length }]} />
          {preview.perCategory.length > 0 && <ul className="text-sm">{preview.perCategory.map((c) => <li key={c.categoryId}>{c.name}: {c.count}</li>)}</ul>}
          {preview.problems.length > 0 && (
            <SimpleTable rows={preview.problems.slice(0, 50)} rowKey={(r) => r.registrationId} columns={[
              { header: "Registration", cell: (r) => `${r.reference}${r.name ? `, ${r.name}` : ""}` },
              { header: "Problem", cell: (r) => r.warnings.join("; ") || (r.noBadge ? "No badge" : "") },
            ]} />
          )}
        </Panel>
      )}
    </div>
  );
}
