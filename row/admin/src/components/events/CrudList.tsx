"use client";

// A list with add / edit / delete for the simple event content records (sessions, schedule, sponsors, zones).

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { confirmDialog } from "@/lib/confirm";
import { EventsData, Field, Panel, SimpleTable, useEventsAction, type Column, type DataState } from "@/components/events/EventsData";

export interface CrudField {
  key: string;
  label: string;
  type?: "text" | "textarea" | "datetime" | "url" | "email" | "switch" | "color" | "number";
  required?: boolean;
  max?: number;
  hint?: string;
}

type Values = Record<string, string | boolean>;

/** "2026-12-01T10:00" in the viewer's zone for a datetime-local input. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function toValues(fields: CrudField[], row?: Record<string, unknown>): Values {
  return Object.fromEntries(fields.map((f) => {
    const v = row?.[f.key];
    if (f.type === "switch") return [f.key, v === undefined ? true : Boolean(v)];
    if (f.type === "datetime") return [f.key, typeof v === "string" ? toLocalInput(v) : ""];
    return [f.key, v == null ? "" : String(v)];
  }));
}

/**
 * Body for the API: times go as UTC instants, numbers as numbers. On create an empty optional field is left out. On
 * edit the loaded record is the base, so fields this form does not show go back unchanged (sessions and schedule PUT
 * replace every field), and an emptied text field goes as "" (sponsors and zones read null as "unchanged" and "" as
 * "clear"; the replace-all routes read "" as empty too).
 */
export function toBody(fields: CrudField[], v: Values, row?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = row ? { ...row } : {};
  for (const f of fields) {
    const x = v[f.key];
    if (f.type === "switch") out[f.key] = Boolean(x);
    else if (typeof x === "string" && x.trim() !== "") out[f.key] = f.type === "datetime" ? new Date(x).toISOString() : f.type === "number" ? Number(x) : x.trim();
    else if (row && f.type === "number") delete out[f.key]; // an emptied number: left out, the server keeps its own
    else if (row) out[f.key] = "";
  }
  return out;
}

interface CrudListProps<T extends { id: string }> {
  title: string;
  description?: string;
  noun: string;
  state: DataState<T[]>;
  fields: CrudField[];
  columns: Column<T>[];
  label: (row: T) => string;
  onSave: (id: string | null, body: Record<string, unknown>) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  emptyText: string;
  extraActions?: React.ReactNode;
}

export function CrudList<T extends { id: string }>({ title, description, noun, state, fields, columns, label, onSave, onDelete, emptyText, extraActions }: CrudListProps<T>) {
  const [edit, setEdit] = useState<{ id: string | null; values: Values; row?: Record<string, unknown> } | null>(null);
  const { busy, run } = useEventsAction();
  const missing = edit ? fields.some((f) => f.required && !String(edit.values[f.key] ?? "").trim()) : true;
  const save = async () => {
    if (!edit || missing) return;
    if (await run(() => onSave(edit.id, toBody(fields, edit.values, edit.row)), `${noun} saved`)) { setEdit(null); state.reload(); }
  };
  return (
    <div className="space-y-4">
      <Panel title={edit ? (edit.id ? `Edit ${noun.toLowerCase()}` : `New ${noun.toLowerCase()}`) : title} description={edit ? undefined : description}
        actions={!edit && <>{extraActions}<Button size="sm" onClick={() => setEdit({ id: null, values: toValues(fields) })}>Add {noun.toLowerCase()}</Button></>}>
        {edit && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              {fields.map((f) => {
                const id = `crud-${f.key}`;
                const v = edit.values[f.key];
                const set = (x: string | boolean) => setEdit({ ...edit, values: { ...edit.values, [f.key]: x } });
                if (f.type === "switch") {
                  return <div key={f.key} className="flex items-center gap-2"><Switch id={id} checked={Boolean(v)} onCheckedChange={set} /><label htmlFor={id} className="text-sm">{f.label}</label></div>;
                }
                const label = f.required ? `${f.label} (required)` : f.label;
                return (
                  <div key={f.key} className={f.type === "textarea" ? "md:col-span-2" : undefined}>
                    <Field label={label} htmlFor={id} hint={f.hint}>
                      {f.type === "textarea"
                        ? <Textarea id={id} rows={4} maxLength={f.max ?? 4000} value={String(v)} onChange={(e) => set(e.target.value)} />
                        : <Input id={id} maxLength={f.max ?? 250} value={String(v)} onChange={(e) => set(e.target.value)}
                            type={f.type === "datetime" ? "datetime-local" : f.type === "url" ? "url" : f.type === "email" ? "email" : f.type === "color" ? "color" : f.type === "number" ? "number" : "text"} />}
                    </Field>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2"><Button disabled={busy || missing} onClick={save}>Save</Button><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button></div>
          </div>
        )}
      </Panel>
      <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText={emptyText}>
        {(rows) => (
          <SimpleTable rows={rows} rowKey={(r) => r.id} columns={[
            ...columns,
            { header: "", cell: (r) => (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { const row = r as unknown as Record<string, unknown>; setEdit({ id: r.id, values: toValues(fields, row), row }); }}>Edit</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: `Delete ${noun.toLowerCase()}`, message: `Delete "${label(r)}"?`, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => onDelete(r.id), `${noun} deleted`)) state.reload();
                }}>Delete</Button>
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}
