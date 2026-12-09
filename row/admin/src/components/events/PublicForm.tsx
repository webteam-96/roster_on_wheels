"use client";

// The registration form of a public event page, drawn from the Events form schema. Events decides visibility, page
// order, validation and price (evaluate); this only renders and sends answers. A form that would charge money stops
// at "Online payment coming soon": ROW payments wait for Stripe (plan E8).

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  evaluatePublicForm, pageErrors, submitRegistration, uploadFile,
  type PublicEvaluation, type PublicField, type PublicForm as Form, type PublicTokens, type Receipt,
} from "@/lib/events/public";

interface Props {
  slug: string;
  form: Form;
  tokens: PublicTokens;
}

type Answers = Record<string, unknown>;
const DISPLAY_ONLY = new Set(["section_header", "rich_text", "price"]);

export default function PublicForm({ slug, form, tokens }: Props) {
  const [answers, setAnswers] = useState<Answers>({});
  const [evaluation, setEvaluation] = useState<PublicEvaluation | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [paymentNeeded, setPaymentNeeded] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [key] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));

  // Visibility and page order follow the answers; Events works them out (debounced).
  useEffect(() => {
    const t = setTimeout(() => {
      evaluatePublicForm(slug, tokens, answers, false).then(setEvaluation).catch(() => undefined);
    }, 350);
    return () => clearTimeout(t);
  }, [slug, tokens, answers]);

  const hidden = evaluation?.hiddenFieldIds ?? [];
  const path = evaluation?.pagePath?.length ? evaluation.pagePath : form.pages.map((p) => p.number);
  const pageNumber = path[Math.min(pageIndex, path.length - 1)] ?? 1;
  const page = form.pages.find((p) => p.number === pageNumber) ?? form.pages[0];
  const byId = useMemo(() => new Map(form.fields.map((f) => [f.id, f])), [form.fields]);
  const fields = (page?.fieldIds ?? form.fields.map((f) => f.id)).map((id) => byId.get(id)).filter((f): f is PublicField => !!f && !hidden.includes(f.id));
  const last = pageIndex >= path.length - 1;

  const set = (id: string, v: unknown) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((e) => { const n = { ...e }; delete n[id]; return n; });
  };

  async function next(e: FormEvent) {
    e.preventDefault();
    setFailure(null);
    setBusy(true);
    try {
      const ev = await evaluatePublicForm(slug, tokens, answers, true);
      setEvaluation(ev);
      const pageErr = pageErrors(page?.fieldIds ?? [], ev.hiddenFieldIds, ev.fieldErrors);
      if (Object.keys(pageErr).length) return setErrors(pageErr);
      if (!last) return setPageIndex((i) => i + 1);
      const all = pageErrors(form.fields.map((f) => f.id), ev.hiddenFieldIds, ev.fieldErrors);
      if (Object.keys(all).length) return setErrors(all);
      if (ev.price.total > 0) return setPaymentNeeded(true);
      setReceipt(await submitRegistration(slug, tokens, ev.formVersion || form.version, answers, key));
    } catch (err) {
      setFailure(eventsErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (receipt) {
    return (
      <Card>
        <CardContent className="space-y-2 p-6" role="status">
          {/* No reference until the registration is confirmed (Events D-61). */}
          <h2 className="text-xl font-semibold text-primary">{receipt.reference ? "You are registered" : "Registration received"}</h2>
          {receipt.reference ? <>
            <p>{receipt.name ? `Thank you, ${receipt.name}.` : "Thank you."} Your reference is <strong>{receipt.reference}</strong>.</p>
            <p className="text-sm text-muted-foreground">Keep the reference. A confirmation is sent to your email when you gave one.</p>
          </> : (
            <p>{receipt.name ? `Thank you, ${receipt.name}.` : "Thank you."} Your reference number is given once the registration is confirmed.</p>
          )}
        </CardContent>
      </Card>
    );
  }

  if (paymentNeeded) {
    return (
      <Card>
        <CardContent className="space-y-2 p-6" role="status">
          <h2 className="text-xl font-semibold text-primary">Online payment coming soon</h2>
          <p className="text-sm text-muted-foreground">This registration has a fee. Paying online is not open yet, so the registration was not sent. Please contact the organisers.</p>
          <Button variant="outline" onClick={() => setPaymentNeeded(false)}>Back to the form</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={next} noValidate className="space-y-5">
      {page?.title && <h2 className="text-lg font-semibold">{page.title}</h2>}
      {path.length > 1 && <p className="text-xs text-muted-foreground">Page {pageIndex + 1} of {path.length}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.id} className={f.width === "half" ? "" : "sm:col-span-2"}>
            <FieldInput field={f} value={answers[f.id]} error={errors[f.id]} onChange={(v) => set(f.id, v)} slug={slug} tokens={tokens} uploadKey={key} />
          </div>
        ))}
      </div>
      {failure && <p className="text-sm text-destructive" role="alert">{failure}</p>}
      <div className="flex justify-between gap-2">
        {pageIndex > 0 ? <Button type="button" variant="outline" onClick={() => setPageIndex((i) => i - 1)}>Back</Button> : <span />}
        <Button type="submit" disabled={busy}>{busy ? "Please wait..." : last ? "Register" : "Next"}</Button>
      </div>
    </form>
  );
}

const plain = (html: string) => html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "").trim();

function FieldInput({ field: f, value, error, onChange, slug, tokens, uploadKey }: {
  field: PublicField; value: unknown; error?: string; onChange: (v: unknown) => void; slug: string; tokens: PublicTokens; uploadKey: string;
}) {
  const id = `f-${f.id}`;
  const label = (
    <Label htmlFor={id}>
      {f.label}{f.required && <span className="text-destructive" aria-hidden="true"> *</span>}
    </Label>
  );
  const foot = (
    <>
      {f.helpText && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{f.helpText}</p>}
      {error && <p id={`${id}-err`} className="text-xs text-destructive">{error}</p>}
    </>
  );
  const aria = { "aria-invalid": !!error || undefined, "aria-describedby": error ? `${id}-err` : f.helpText ? `${id}-hint` : undefined };
  const disabled = f.visibility === "disabled";
  const text = typeof value === "string" ? value : "";

  if (DISPLAY_ONLY.has(f.type)) {
    if (f.type === "section_header") return <h3 className="border-b pb-1 text-base font-semibold">{f.label}</h3>;
    if (f.type === "rich_text") return <p className="whitespace-pre-line text-sm">{plain(f.content ?? "")}</p>;
    return null;
  }

  if (f.type === "name") {
    const parts = (value && typeof value === "object" ? value : {}) as Record<string, string>;
    const keys = f.showMiddleName ? ["first", "middle", "last"] : ["first", "last"];
    return (
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{f.label}{f.required && <span className="text-destructive" aria-hidden="true"> *</span>}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {keys.map((k) => (
            <Input key={k} aria-label={`${k} name`} placeholder={`${k[0].toUpperCase()}${k.slice(1)} name`} value={parts[k] ?? ""} disabled={disabled} {...aria}
              onChange={(e) => onChange({ ...parts, [k]: e.target.value })} />
          ))}
        </div>
        {foot}
      </fieldset>
    );
  }

  if (f.type === "radio" || f.type === "checkbox") {
    const picked = Array.isArray(value) ? (value as string[]) : [];
    return (
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{f.label}{f.required && <span className="text-destructive" aria-hidden="true"> *</span>}</legend>
        {(f.options ?? []).map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input
              type={f.type}
              name={id}
              disabled={disabled}
              checked={f.type === "radio" ? value === o.value : picked.includes(o.value)}
              onChange={(e) => onChange(f.type === "radio" ? o.value : e.target.checked ? [...picked, o.value] : picked.filter((p) => p !== o.value))}
            />
            {o.label}
          </label>
        ))}
        {foot}
      </fieldset>
    );
  }

  if (f.type === "terms_checkbox") {
    return (
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm">
          <input id={id} type="checkbox" checked={value === true} disabled={disabled} onChange={(e) => onChange(e.target.checked)} {...aria} />
          <span>{f.label}{f.required && <span className="text-destructive" aria-hidden="true"> *</span>}</span>
        </label>
        {foot}
      </div>
    );
  }

  if (f.type === "file_upload") return <FileInput field={f} id={id} label={label} foot={foot} value={value} onChange={onChange} slug={slug} tokens={tokens} uploadKey={uploadKey} />;

  return (
    <div className="space-y-1.5">
      {label}
      {f.type === "dropdown" ? (
        <NativeSelect id={id} value={text} disabled={disabled} onChange={(e) => onChange(e.target.value)} {...aria}>
          <option value="">Choose</option>
          {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      ) : f.type === "textarea" ? (
        <Textarea id={id} rows={4} value={text} placeholder={f.placeholder ?? undefined} maxLength={f.maxLength ?? undefined} disabled={disabled} onChange={(e) => onChange(e.target.value)} {...aria} />
      ) : (
        <Input
          id={id}
          type={{ email: "email", phone: "tel", date: "date", time: "time", number: "number", rating: "number" }[f.type] ?? "text"}
          min={f.type === "rating" ? 1 : f.minValue ?? undefined}
          max={f.type === "rating" ? f.maxRating ?? 5 : f.maxValue ?? undefined}
          maxLength={f.maxLength ?? undefined}
          placeholder={f.placeholder ?? undefined}
          value={text}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
        />
      )}
      {foot}
    </div>
  );
}

function FileInput({ field: f, id, label, foot, value, onChange, slug, tokens, uploadKey }: {
  field: PublicField; id: string; label: React.ReactNode; foot: React.ReactNode; value: unknown; onChange: (v: unknown) => void;
  slug: string; tokens: PublicTokens; uploadKey: string;
}) {
  const [state, setState] = useState<{ name?: string; busy?: boolean; error?: string }>({});
  async function pick(file: File | undefined) {
    if (!file) return;
    if (f.maxSizeMb && file.size > f.maxSizeMb * 1024 * 1024) return setState({ error: `The file is larger than ${f.maxSizeMb} MB.` });
    setState({ busy: true, name: file.name });
    try {
      const saved = await uploadFile(slug, tokens, f.id, uploadKey, file);
      onChange(saved.id);
      setState({ name: saved.fileName });
    } catch (e) {
      onChange(undefined);
      setState({ error: eventsErrorMessage(e) });
    }
  }
  return (
    <div className="space-y-1.5">
      {label}
      <Input id={id} type="file" accept={f.accept?.join(",") || undefined} onChange={(e) => pick(e.target.files?.[0])} />
      {state.busy && <p className="text-xs text-muted-foreground">Uploading {state.name}...</p>}
      {!state.busy && typeof value === "string" && state.name && <p className="text-xs text-muted-foreground">Uploaded: {state.name}</p>}
      {state.error && <p className="text-xs text-destructive">{state.error}</p>}
      {foot}
    </div>
  );
}
