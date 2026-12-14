"use client";

// M17 Badges & QR: template designer (fields, QR placement, live preview), print jobs, blank badges and badge emails.
// Pass mapping removed 9 Dec (Events D-56: always one badge per registration).

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import { EventHero } from "@/components/events/EventHero";
import {
  EventsData, Field, Figures, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  QR_FIELD, badgeSendAction, cancelPrintJob, clampField, createTemplate, deleteTemplate, generateBlanks,
  getBadgeFields, getBadgeSendStats, getBadgeSends, getBlankBatches, getCategories, getGateSettings,
  checkLongText, getPrintJobs, getTemplate, getTemplates, previewTemplate, printJobLink, removeTemplateDesign,
  saveAutoSend, saveTemplate, startBadgeSend, startPrintJob, uploadTemplateDesign,
  type BadgeField, type BadgeFieldCatalog, type BadgeTemplateDetail, type Category, type LongTextReport,
  type StartPrintJobBody,
} from "@/lib/events/badges";

export default function EventBadgesPage() {
  const eventId = useEventId();
  // ?tab= opens a section (links from the event setup checklist).
  const asked = useSearchParams()?.get("tab") ?? "";
  const tab = ["design", "print", "blank", "send"].includes(asked) ? asked : "design";
  return (
    <div className="space-y-6">
      <EventHero section="Badges" lead="Design the badge, print it, and email it to registrants." />
      <Tabs defaultSelectedKey={tab}>
        <TabList aria-label="Badges sections" className="overflow-x-auto">
          <Tab id="design">Templates</Tab>
          <Tab id="print">Print</Tab>
          <Tab id="blank">Blank badges</Tab>
          <Tab id="send">Email badges</Tab>
        </TabList>
        <TabPanel id="design"><TemplatesTab eventId={eventId} /></TabPanel>
        <TabPanel id="print"><PrintTab eventId={eventId} /></TabPanel>
        <TabPanel id="blank"><BlankTab eventId={eventId} /></TabPanel>
        <TabPanel id="send"><SendTab eventId={eventId} /></TabPanel>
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
            { header: "Template", cell: (r) => <><strong>{r.name}</strong><span className="block text-caption-1-medium text-text-secondary">{r.categoryName ?? "Default"} · {r.pageSize}</span></> },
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
  const [longText, setLongText] = useState<LongTextReport | null>(null);
  const { busy, run } = useEventsAction();
  const showPreview = async (badgeId?: string) => {
    const blob = await run(() => previewTemplate(eventId, template.id, layout, pageSize, badgeId));
    if (blob) setPreviewUrl(URL.createObjectURL(blob));
  };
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
        <Button variant="outline" disabled={busy} onClick={() => showPreview()}>Preview with sample data</Button>
        <Button variant="outline" disabled={busy} onClick={async () => setLongText((await run(() => checkLongText(eventId, template.id, layout, pageSize))) ?? null)}>Check long names</Button>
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
                className={`absolute flex cursor-move items-center overflow-hidden border text-[14px] text-slate-800 ${selected === f.field_id ? "border-primary" : "border-dashed border-slate-400"}`}
                style={{
                  left: `${(f.x / size.widthMm) * 100}%`, top: `${(f.y / size.heightMm) * 100}%`,
                  width: `${((f.width ?? 20) / size.widthMm) * 100}%`, height: `${((f.height ?? 8) / size.heightMm) * 100}%`,
                  justifyContent: f.text_align === "center" ? "center" : f.text_align === "right" ? "flex-end" : "flex-start",
                  fontStyle: f.font_style === "italic" ? "italic" : undefined, textTransform: f.text_transform === "uppercase" ? "uppercase" : undefined,
                  letterSpacing: f.letter_spacing ? `${f.letter_spacing}pt` : undefined, whiteSpace: f.fit === "shrink" ? "nowrap" : undefined,
                }}>
                {f.field_id === QR_FIELD ? "QR code" : labels[f.field_id] ?? f.field_id}
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-caption-1-medium text-text-secondary">Drag a field, or select it and use the arrow keys (Shift for 5 mm).</p>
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
            <fieldset className="space-y-2 rounded-2lg border border-separator-border p-3">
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
                        {catalog.fontFamilies?.length
                          ? [...new Set(catalog.fontFamilies.map((x) => x.group))].map((g) => (
                            <optgroup key={g} label={g}>
                              {catalog.fontFamilies!.filter((x) => x.group === g).flatMap((x) => [
                                <option key={x.regular} value={x.regular}>{x.label}</option>,
                                ...(x.bold ? [<option key={x.bold} value={x.bold}>{x.label} bold</option>] : []),
                              ])}
                            </optgroup>
                          ))
                          : catalog.fonts.map((f) => <option key={f} value={f}>{f}</option>)}
                      </NativeSelect>
                    </Field>
                    <Field label="Style" htmlFor="f-style">
                      <NativeSelect id="f-style" value={field.font_style ?? "normal"} onChange={(e) => update(field.field_id, { font_style: e.target.value === "italic" ? "italic" : undefined })}>
                        <option value="normal">Normal</option><option value="italic">Italic</option>
                      </NativeSelect>
                    </Field>
                    <Field label="Capitals" htmlFor="f-case">
                      <NativeSelect id="f-case" value={field.text_transform ?? "none"} onChange={(e) => update(field.field_id, { text_transform: e.target.value === "uppercase" ? "uppercase" : undefined })}>
                        <option value="none">As typed</option><option value="uppercase">ALL CAPS</option>
                      </NativeSelect>
                    </Field>
                    <Field label="Letter spacing (pt)" htmlFor="f-spacing"><Input id="f-spacing" type="number" min={0} max={20} step={0.5} value={field.letter_spacing ?? ""} onChange={(e) => { const v = num(e.target.value); update(field.field_id, { letter_spacing: v == null ? undefined : Math.min(20, Math.max(0, v)) }); }} /></Field>
                    <Field label="Long text" htmlFor="f-fit">
                      <NativeSelect id="f-fit" value={field.fit ?? "wrap"} onChange={(e) => update(field.field_id, { fit: e.target.value === "shrink" ? "shrink" : undefined })}>
                        <option value="wrap">Wrap onto more lines</option><option value="shrink">Shrink to fit one line</option>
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
      {longText && (
        <Panel title="Long names" description={`${longText.checked} badge${longText.checked === 1 ? "" : "s"} checked${longText.truncated ? " (the first ones only)" : ""}. Texts below ${longText.minSizePt} pt, that do not fit, or that are cut. Pick one to see its badge.`}
          actions={<Button size="sm" variant="outline" onClick={() => setLongText(null)}>Close</Button>}>
          {longText.rows.length === 0 ? <p className="text-sm">Every text fits at a readable size.</p> : (
            <SimpleTable rows={longText.rows} rowKey={(r) => `${r.badgeId}|${r.fieldId}`} columns={[
              { header: "Badge", cell: (r) => <button type="button" className="text-left underline" onClick={() => showPreview(r.badgeId)}>{r.name ?? r.code}</button> },
              { header: "Field", cell: (r) => r.fieldLabel },
              { header: "Text", cell: (r) => r.text },
              { header: "Prints at", cell: (r) => `${r.sizePt} pt (set ${r.fontSizePt})${r.cut ? ", cut" : !r.fits ? ", does not fit" : ""}` },
            ]} />
          )}
        </Panel>
      )}
      {previewUrl && (
        <Panel title="Preview" actions={<Button size="sm" variant="outline" onClick={() => setPreviewUrl(null)}>Close</Button>}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a blob: URL, not an optimisable asset */}
          <img src={previewUrl} alt="Badge preview with sample data" className="mx-auto max-h-128 border" />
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
