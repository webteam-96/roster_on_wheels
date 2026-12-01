"use client";

// M08 form builder: fields, options, pages, field rules, page rules, templates, a live server preview and a
// preview link. Prices are not edited in ROW until Stripe (lib/events/forms.ts).

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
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

  return (
    <DataState loading={saved.loading || !schema} error={saved.error} onRetry={saved.reload}>
      {schema && (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {saved.data?.chargesMoney && (
              <p className="rounded-md border px-3 py-2 text-sm">This form has prices set in Events. Prices are kept as they are; online payment in ROW comes with Stripe.</p>
            )}
            <div className="flex flex-wrap gap-2" role="tablist">
              {([["fields", "Fields and pages"], ["fieldRules", "Field rules"], ["pageRules", "Page rules"]] as [Tab, string][]).map(([k, l]) => (
                <Button key={k} role="tab" aria-selected={tab === k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{l}</Button>
              ))}
            </div>

            {tab === "fields" && (
              <>
                {fields.length === 0 && (
                  <Card>
                    <CardContent className="space-y-3 p-5">
                      <p className="text-sm text-muted-foreground">No fields yet. Start from a template or add fields one by one.</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {FORM_TEMPLATES.map((t) => (
                          <button key={t.id} type="button" onClick={() => pickTemplate(t.id)} className="rounded-md border p-3 text-left hover:border-primary">
                            <div className="font-medium">{t.name}</div>
                            <div className="text-xs text-muted-foreground">{t.description}</div>
                          </button>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
                {fields.map((f, i) => (
                  <div key={`${f.id}-${i}`}>
                    <Card>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs uppercase tracking-wide text-muted-foreground">{FIELD_TYPE_LABEL[f.type] ?? f.type} · {f.id}</span>
                          <div className="flex items-center gap-1">
                            <Button size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" aria-label="Move down" disabled={i === fields.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" aria-label="Remove field" onClick={() => removeField(i)}><Trash2 className="h-4 w-4" /></Button>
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
                          <label className="flex items-center gap-2 text-sm">
                            <Switch checked={f.required} onCheckedChange={(v) => patch(i, { required: v })} aria-label="Required" /> Required
                          </label>
                        )}
                        {isChoice(f.type) && (
                          <div className="space-y-2">
                            <span className="text-sm font-medium">Options</span>
                            {(f.options ?? []).map((o, k) => (
                              <div key={k} className="flex gap-2">
                                <Input aria-label="Option label" value={o.label}
                                  onChange={(e) => patch(i, { options: (f.options ?? []).map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} />
                                <Input aria-label="Option value" className="max-w-[160px]" value={o.value}
                                  onChange={(e) => patch(i, { options: (f.options ?? []).map((x, j) => (j === k ? { ...x, value: e.target.value } : x)) })} />
                                <Button size="icon" variant="ghost" aria-label="Remove option" onClick={() => patch(i, { options: (f.options ?? []).filter((_, j) => j !== k) })}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            ))}
                            <Button size="sm" variant="outline" className="gap-1.5"
                              onClick={() => { const n = (f.options?.length ?? 0) + 1; patch(i, { options: [...(f.options ?? []), { label: `Option ${n}`, value: `option_${n}` }] }); }}>
                              <Plus className="h-4 w-4" /> Option
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    {i < fields.length - 1 && (
                      <div className="flex items-center gap-2 py-1">
                        <Button size="sm" variant="ghost" onClick={() => toggleBreak(i)}>{breakAfter(i) ? "Remove page break" : "Page break here"}</Button>
                        {breakAfter(i) && (
                          <Input className="max-w-xs" placeholder="Next page title" aria-label="Next page title" value={breakAfter(i)?.title ?? ""}
                            onChange={(e) => setSchema((s) => s && ({ ...s, pageBreaks: s.pageBreaks.map((b) => (b.position === i + 1 ? { ...b, title: e.target.value } : b)) }))} />
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <NativeSelect className="max-w-[200px]" value={addType} onChange={(e) => setAddType(e.target.value as FieldType)} aria-label="Field type">
                    {(Object.keys(FIELD_TYPE_LABEL) as FieldType[]).map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
                  </NativeSelect>
                  <Button variant="outline" className="gap-1.5" onClick={() => setFields((f) => [...f, newField(addType, f)])}><Plus className="h-4 w-4" /> Add field</Button>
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <p className="text-xs text-muted-foreground">
                {saved.data?.savedAt ? `Version ${saved.data.version}, saved ${fmt.dateTime(saved.data.savedAt)}${saved.data.savedByName ? ` by ${saved.data.savedByName}` : ""}` : "Not saved yet."}
              </p>
              <Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save form"}</Button>
            </div>
          </div>

          <aside className="space-y-4">
            <Card>
              <CardContent className="space-y-2 p-4">
                <h3 className="font-semibold">Preview</h3>
                {fields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Add fields to see the preview.</p>
                ) : previewError ? (
                  <p className="text-sm text-destructive">{previewError}</p>
                ) : !preview ? (
                  <p className="text-sm text-muted-foreground" aria-busy="true">Checking the form...</p>
                ) : (
                  <ol className="space-y-2 text-sm">
                    {preview.pagePath.map((p) => (
                      <li key={p}>
                        <div className="font-medium">Page {p}</div>
                        <ul className="ml-3 list-disc">
                          {pageFields(schema, p).map((f) => (
                            <li key={f.id} className={preview.hiddenFieldIds.includes(f.id) ? "text-muted-foreground line-through" : ""}>
                              {f.label || f.id}{f.required ? " (required)" : ""}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="text-xs text-muted-foreground">As a new registrant sees it: crossed out fields start hidden. Unsaved changes are included.</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-2 p-4">
                <h3 className="font-semibold">Preview link</h3>
                <p className="text-xs text-muted-foreground">A private link to try the saved form before the event is published. Registrations made with it are test entries.</p>
                {link && <CopyLink url={link} label="Preview link" />}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={makeLink}>New preview link</Button>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={revokeLinks}>Stop all preview links</Button>
                </div>
              </CardContent>
            </Card>
          </aside>
          <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
        </div>
      )}
    </DataState>
  );
}

/** The fields on page p (1-based); page breaks hold the number of fields before them. */
function pageFields(s: FormSchema, p: number): FormField[] {
  const cuts = [0, ...s.pageBreaks.map((b) => b.position), s.fields.length];
  return s.fields.slice(cuts[p - 1] ?? 0, cuts[p] ?? s.fields.length);
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return <Label className="block space-y-1.5"><span>{label}</span>{children}</Label>;
}
