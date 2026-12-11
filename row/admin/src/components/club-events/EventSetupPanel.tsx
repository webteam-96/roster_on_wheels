"use client";

/**
 * A club's event types and saved event templates, under the club's events list (api/Controllers/ClubEventSetupController.cs).
 * Templates are made from the Add Event form ("Save as template"); here they can be removed.
 */

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "@/components/icons";
import { confirmDialog } from "@/lib/confirm";
import {
  addEventType, deleteEventTemplate, deleteEventType, getEventTemplates, getEventTypes, renameEventType,
} from "@/services/api";
import type { EventTemplate, EventType } from "@/types/clubGaps";
import { SkeletonRows } from "@/components/row/AppKit";

const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function EventSetupPanel({ clubId }: { clubId: number }) {
  const [types, setTypes] = useState<EventType[] | null>(null);
  const [templates, setTemplates] = useState<EventTemplate[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The type being renamed and the text in its box.
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);

  useEffect(() => {
    Promise.all([getEventTypes(clubId), getEventTemplates(clubId)])
      .then(([t, tpl]) => { setTypes(t); setTemplates(tpl); })
      .catch((err) => { setTypes([]); setTemplates([]); setError(message(err, "Could not load event types and templates.")); });
  }, [clubId]);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const t = await addEventType(clubId, name.trim());
      setTypes((list) => [...(list ?? []), t].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
    } catch (err) {
      setError(message(err, "Could not add the type."));
    } finally {
      setBusy(false);
    }
  };

  const rename = async () => {
    if (!editing || !editing.name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const t = await renameEventType(clubId, editing.id, editing.name.trim());
      setTypes((list) => (list ?? []).map((x) => (x.id === t.id ? { ...x, name: t.name } : x)).sort((a, b) => a.name.localeCompare(b.name)));
      setEditing(null);
    } catch (err) {
      setError(message(err, "Could not rename the type."));
    } finally {
      setBusy(false);
    }
  };

  const removeType = async (t: EventType) => {
    if (!(await confirmDialog({ title: "Remove type?", message: `"${t.name}" disappears from the pickers. Events that have it keep showing it.`, confirmLabel: "Remove", destructive: true }))) return;
    try {
      await deleteEventType(clubId, t.id);
      setTypes((list) => (list ?? []).filter((x) => x.id !== t.id));
    } catch (err) {
      setError(message(err, "Could not remove the type."));
    }
  };

  const removeTemplate = async (t: EventTemplate) => {
    if (!(await confirmDialog({ title: "Delete template?", message: `"${t.name}" is deleted. Events made from it stay.`, confirmLabel: "Delete", destructive: true }))) return;
    try {
      await deleteEventTemplate(clubId, t.id);
      setTemplates((list) => (list ?? []).filter((x) => x.id !== t.id));
    } catch (err) {
      setError(message(err, "Could not delete the template."));
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="bg-card rounded-2xl border border-slate-200 p-5" aria-labelledby="event-types-heading">
        <h3 id="event-types-heading" className="text-sm font-semibold text-slate-800">Event types</h3>
        <p className="text-xs text-slate-500 mt-0.5">For example Club meeting, Fellowship, Fundraiser. Members see the type in the app calendar.</p>
        <div className="mt-3 flex gap-2">
          <input
            type="text" maxLength={60} aria-label="New event type" placeholder="New type"
            value={name} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { e.preventDefault(); add(); } }}
            className="flex-1 h-10 px-3 text-sm border border-slate-200 rounded-[12px]"
          />
          <button
            type="button" onClick={add} disabled={busy || !name.trim()}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold rounded-full bg-[#17458F] text-white disabled:opacity-50"
          >
            <Plus size={13} /> Add
          </button>
        </div>
        {!types ? <SkeletonRows /> : types.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No types yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {types.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                {editing?.id === t.id ? (
                  <>
                    <input
                      type="text" maxLength={60} aria-label={`New name for ${t.name}`} autoFocus
                      value={editing.name} onChange={(e) => setEditing({ id: t.id, name: e.target.value })}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(); } if (e.key === "Escape") setEditing(null); }}
                      className="min-w-0 flex-1 h-9 px-3 text-sm border border-slate-200 rounded-[12px]"
                    />
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={rename} disabled={busy || !editing.name.trim()}
                        className="h-8 px-3 text-xs font-semibold rounded-full bg-[#17458F] text-white disabled:opacity-50">Save</button>
                      <button type="button" onClick={() => setEditing(null)}
                        className="h-8 px-3 text-xs font-semibold rounded-full border border-slate-200 text-slate-600">Cancel</button>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 break-words">{t.name}</span>
                    <span className="flex shrink-0">
                      <button type="button" onClick={() => { setError(null); setEditing({ id: t.id, name: t.name }); }} aria-label={`Rename type ${t.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:text-slate-800">
                        <Pencil size={14} />
                      </button>
                      <button type="button" onClick={() => removeType(t)} aria-label={`Remove type ${t.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:text-rose-600">
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-card rounded-2xl border border-slate-200 p-5" aria-labelledby="event-templates-heading">
        <h3 id="event-templates-heading" className="text-sm font-semibold text-slate-800">Event templates</h3>
        <p className="text-xs text-slate-500 mt-0.5">Save one from the Add Event form, then pick it there to fill the form.</p>
        {!templates ? <SkeletonRows /> : templates.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No templates yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {templates.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  {t.name}
                  <span className="block text-xs text-slate-500">{[t.title, t.startTime].filter(Boolean).join(" · ")}</span>
                </span>
                <button type="button" onClick={() => removeTemplate(t)} aria-label={`Delete template ${t.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:text-rose-600">
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <p role="alert" className="md:col-span-2 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
