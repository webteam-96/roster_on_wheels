"use client";

// M08 form builder: fields, options, pages, field rules, page rules, templates, a live server preview and a
// preview link. Prices are not edited in ROW until Stripe (lib/events/forms.ts).

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Switch } from "@/components/base/switch/switch";
import { EventHero } from "@/components/events/EventHero";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import ErrorAlert from "@/components/ErrorAlert";
import CopyLink from "@/components/events/CopyLink";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import { FieldRulesEditor, PageRulesEditor } from "@/components/events/RuleEditors";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { adminUrl } from "@/lib/basePath";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  FIELD_TYPE_LABEL, FORM_TEMPLATES, applyTemplate, createPreviewLink, evaluateForm, getForm, isChoice, newField, normalizeSchema,
  revokePreviewLinks, saveForm, type FieldType, type FormEvaluation, type FormField, type FormSchema,
} from "@/lib/events/forms";

type Tab = "fields" | "fieldRules" | "pageRules";

export default function FormBuilderPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const saved = useEventsData(() => getForm(event.id), [event.id]);
  const [schema, setSchema] = useState<FormSchema | null>(null);
  const [tab, setTab] = useState<Tab>("fields");
  const [addType, setAddType] = useState<FieldType>("text");
  const [preview, setPreview] = useState<FormEvaluation | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (saved.data) setSchema(normalizeSchema(saved.data.schema)); }, [saved.data]);

  // Live server preview: Events evaluates the unsaved schema with empty answers (debounced).
  useEffect(() => {
    if (!schema || schema.fields.length === 0) return;
    const t = setTimeout(() => {
      evaluateForm(event.id, schema, {})
        .then((r) => { setPreview(r); setPreviewError(null); })
        .catch((e) => setPreviewError(eventsErrorMessage(e)));
    }, 600);
    return () => clearTimeout(t);
  }, [event.id, schema]);

  const fields = schema?.fields ?? [];
  const setFields = (fn: (f: FormField[]) => FormField[]) => setSchema((s) => (s ? { ...s, fields: fn(s.fields) } : s));
  const patch = (i: number, v: Partial<FormField>) => setFields((f) => f.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const move = (i: number, d: number) => setFields((f) => {
    const n = [...f];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });
  const breakAfter = (i: number) => schema?.pageBreaks.find((b) => b.position === i + 1);
  const toggleBreak = (i: number) => setSchema((s) => {
    if (!s) return s;
    const has = s.pageBreaks.some((b) => b.position === i + 1);
    const pageBreaks = has ? s.pageBreaks.filter((b) => b.position !== i + 1) : [...s.pageBreaks, { position: i + 1 }].sort((a, b) => a.position - b.position);
    return { ...s, pageBreaks };
  });
  function removeField(i: number) {
    // Page breaks after the removed field move up one place.
    setSchema((s) => s && ({
      ...s,
      fields: s.fields.filter((_, j) => j !== i),
      pageBreaks: s.pageBreaks.filter((b) => b.position !== i + 1).map((b) => (b.position > i + 1 ? { ...b, position: b.position - 1 } : b)),
    }));
  }

  async function pickTemplate(id: string) {
    const t = FORM_TEMPLATES.find((x) => x.id === id);
    if (!t || !schema) return;
    if (fields.length && !(await confirmDialog({ title: "Use template", message: "The template replaces the fields on this form.", confirmLabel: "Replace" }))) return;
    setSchema({ ...schema, ...applyTemplate(t), basePrice: schema.basePrice, pricingFormula: schema.pricingFormula, pricingRules: schema.pricingRules });
  }

  async function save() {
    if (!schema || !saved.data) return;
    setBusy(true);
    try {
      saved.setData(await saveForm(event.id, saved.data.version, schema));
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeLink() {
    setBusy(true);
    try {
      const p = await createPreviewLink(event.id);
      setLink(adminUrl(`/register/${encodeURIComponent(event.slug)}?preview=${encodeURIComponent(p.token)}`));
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function revokeLinks() {
    setBusy(true);
    try {
      await revokePreviewLinks(event.id);
      setLink(null);
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const tiles = [
    { label: "Fields", value: schema ? fields.length : "..." },
    { label: "Pages", value: schema ? schema.pageBreaks.length + 1 : "..." },
    { label: "Required", value: schema ? fields.filter((f) => f.required).length : "..." },
    { label: "Saved version", value: saved.data ? (saved.data.savedAt ? saved.data.version : "Not yet") : "...", sub: saved.data?.savedAt ? fmt.date(saved.data.savedAt) : undefined },
  ];
  const iconBtn = "inline-flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary hover:bg-background-secondary-hover disabled:opacity-40";

  return (
    <AgPage>
    <EventHero section="Registration form" lead="Fields, pages and rules of the form people fill in to register. The preview checks unsaved changes." tiles={tiles} />
    <DataState loading={saved.loading || !schema} error={saved.error} onRetry={saved.reload}>
      {schema && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
            {saved.data?.chargesMoney && (
              <AgCard ariaLabel="Prices"><p className="m-0 text-body-medium text-text-primary">This form has prices set in Events. Prices are kept as they are; online payment in ROW comes with Stripe.</p></AgCard>
            )}
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Form parts">
              {([["fields", "Fields and pages"], ["fieldRules", "Field rules"], ["pageRules", "Page rules"]] as [Tab, string][]).map(([k, l]) => (
                <Button key={k} role="tab" aria-selected={tab === k} size="small" variant={tab === k ? "primary" : "secondary"} onClick={() => setTab(k)}>{l}</Button>
              ))}
            </div>

            {tab === "fields" && (
              <>
                {fields.length === 0 && (
                  <AgCard>
                    <AgSectionHead title="No fields yet" hint="Start from a template or add fields one by one." />
                    <div className="grid gap-2 sm:grid-cols-2">
                      {FORM_TEMPLATES.map((t) => (
                        <button key={t.id} type="button" onClick={() => pickTemplate(t.id)}
                          className="rounded-lg border border-border-button-default p-3 text-start outline-none hover:border-accent-500 focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                          <div className="text-body-semibold text-text-primary">{t.name}</div>
                          <div className="text-caption-1-medium text-text-secondary">{t.description}</div>
                        </button>
                      ))}
                    </div>
                  </AgCard>
                )}
                {fields.map((f, i) => (
                  <div key={`${f.id}-${i}`}>
                    <AgCard className="space-y-3" ariaLabel={f.label || f.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-body-medium text-text-secondary"><span className="tabular-nums text-text-tertiary">{i + 1}.</span> {FIELD_TYPE_LABEL[f.type] ?? f.type}, {f.id}</span>
                          <div className="flex items-center gap-0.5">
                            <button type="button" className={iconBtn} aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                            <button type="button" className={iconBtn} aria-label="Move down" disabled={i === fields.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                            <button type="button" className={iconBtn} aria-label="Remove field" onClick={() => removeField(i)}><Trash2 className="size-4" /></button>
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Labelled label="Label"><Input value={f.label ?? ""} maxLength={500} onChange={(e) => patch(i, { label: e.target.value })} /></Labelled>
                          {f.type === "rich_text" ? (
                            <Labelled label="Text"><Input value={f.content ?? ""} onChange={(e) => patch(i, { content: e.target.value })} /></Labelled>
                          ) : (
                            <Labelled label="Help text"><Input value={f.helpText ?? ""} onChange={(e) => patch(i, { helpText: e.target.value })} /></Labelled>
                          )}
                          {!isChoice(f.type) && !["section_header", "rich_text", "terms_checkbox", "file_upload"].includes(f.type) && (
                            <Labelled label="Placeholder"><Input value={f.placeholder ?? ""} onChange={(e) => patch(i, { placeholder: e.target.value })} /></Labelled>
                          )}
                          <Labelled label="Width">
                            <NativeSelect value={f.width ?? "full"} onChange={(e) => patch(i, { width: e.target.value as "full" | "half" })}>
                              <option value="full">Full width</option>
                              <option value="half">Half width</option>
                            </NativeSelect>
                          </Labelled>
                        </div>
                        {!["section_header", "rich_text"].includes(f.type) && (
                          <Switch isSelected={f.required} onChange={(v) => patch(i, { required: v })}>Required</Switch>
                        )}
                        {isChoice(f.type) && (
                          <div className="space-y-2">
                            <span className="text-body-medium text-text-primary">Options</span>
                            {(f.options ?? []).map((o, k) => (
                              <div key={k} className="flex gap-2">
                                <Input aria-label="Option label" value={o.label}
                                  onChange={(e) => patch(i, { options: (f.options ?? []).map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} />
                                <Input aria-label="Option value" className="max-w-[160px]" value={o.value}
                                  onChange={(e) => patch(i, { options: (f.options ?? []).map((x, j) => (j === k ? { ...x, value: e.target.value } : x)) })} />
                                <button type="button" className={iconBtn} aria-label="Remove option" onClick={() => patch(i, { options: (f.options ?? []).filter((_, j) => j !== k) })}>
                                  <Trash2 className="size-4" />
                                </button>
                              </div>
                            ))}
                            <Button size="small" variant="secondary" leadingIcon={Plus}
                              onClick={() => { const n = (f.options?.length ?? 0) + 1; patch(i, { options: [...(f.options ?? []), { label: `Option ${n}`, value: `option_${n}` }] }); }}>
                              Option
                            </Button>
                          </div>
                        )}
                    </AgCard>
                    {i < fields.length - 1 && (
                      <div className="flex flex-wrap items-center gap-2 py-1">
                        <Button size="xs" variant="ghost" onClick={() => toggleBreak(i)}>{breakAfter(i) ? "Remove page break" : "Page break here"}</Button>
                        {breakAfter(i) && (
                          <Input className="max-w-xs" placeholder="Next page title" aria-label="Next page title" value={breakAfter(i)?.title ?? ""}
                            onChange={(e) => setSchema((s) => s && ({ ...s, pageBreaks: s.pageBreaks.map((b) => (b.position === i + 1 ? { ...b, title: e.target.value } : b)) }))} />
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-dashed border-border-button-default p-4">
                  <NativeSelect className="max-w-[200px]" value={addType} onChange={(e) => setAddType(e.target.value as FieldType)} aria-label="Field type">
                    {(Object.keys(FIELD_TYPE_LABEL) as FieldType[]).map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
                  </NativeSelect>
                  <Button size="small" variant="secondary" leadingIcon={Plus} onClick={() => setFields((f) => [...f, newField(addType, f)])}>Add field</Button>
                  {fields.length > 0 && (
                    <NativeSelect className="max-w-[220px]" value="" onChange={(e) => e.target.value && pickTemplate(e.target.value)} aria-label="Replace with a template">
                      <option value="">Replace with a template</option>
                      {FORM_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </NativeSelect>
                  )}
                </div>
              </>
            )}
            {tab === "fieldRules" && <FieldRulesEditor schema={schema} onChange={setSchema} />}
            {tab === "pageRules" && <PageRulesEditor schema={schema} onChange={setSchema} />}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-separator-border pt-4">
              <p className="m-0 text-caption-1-medium text-text-secondary">
                {saved.data?.savedAt ? `Version ${saved.data.version}, saved ${fmt.dateTime(saved.data.savedAt)}${saved.data.savedByName ? ` by ${saved.data.savedByName}` : ""}` : "Not saved yet."}
              </p>
              <Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save form"}</Button>
            </div>
          </div>

          <aside className="flex min-w-0 flex-col gap-4 lg:col-span-4">
            <AgCard>
                <AgSectionHead title="Preview" hint="As a new registrant sees it: crossed out fields start hidden. Unsaved changes are included." />
                {fields.length === 0 ? (
                  <p className="m-0 text-body-medium text-text-secondary">Add fields to see the preview.</p>
                ) : previewError ? (
                  <p className="m-0 text-body-medium text-text-error-primary">{previewError}</p>
                ) : !preview ? (
                  <p className="m-0 text-body-medium text-text-secondary" aria-busy="true">Checking the form...</p>
                ) : (
                  <ol className="m-0 list-none space-y-3 p-0 text-body-medium text-text-primary">
                    {preview.pagePath.map((p) => (
                      <li key={p}>
                        <div className="text-body-semibold">Page {p}</div>
                        <ul className="m-0 mt-1 list-disc ps-5">
                          {pageFields(schema, p).map((f) => (
                            <li key={f.id} className={preview.hiddenFieldIds.includes(f.id) ? "text-text-tertiary line-through" : ""}>
                              {f.label || f.id}{f.required ? " (required)" : ""}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                )}
            </AgCard>
            <AgCard>
                <AgSectionHead title="Preview link" hint="A private link to try the saved form before the event is published. Registrations made with it are test entries." />
                {link && <div className="mb-3"><CopyLink url={link} label="Preview link" /></div>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="small" variant="ghost" disabled={busy} onClick={revokeLinks}>Stop all preview links</Button>
                  <Button size="small" variant="secondary" disabled={busy} onClick={makeLink}>New preview link</Button>
                </div>
            </AgCard>
          </aside>
          <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
        </div>
      )}
    </DataState>
    </AgPage>
  );
}

/** The fields on page p (1-based); page breaks hold the number of fields before them. */
function pageFields(s: FormSchema, p: number): FormField[] {
  const cuts = [0, ...s.pageBreaks.map((b) => b.position), s.fields.length];
  return s.fields.slice(cuts[p - 1] ?? 0, cuts[p] ?? s.fields.length);
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return <Label className="block space-y-1.5"><span className="text-body-medium text-text-primary">{label}</span>{children}</Label>;
}
