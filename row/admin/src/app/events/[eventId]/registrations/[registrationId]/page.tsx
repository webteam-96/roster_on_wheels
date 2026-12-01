"use client";

// M09 one registration: answers, files, edit answers, cancel. Payment parts of the record are not shown.

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { eventsDownload, eventsErrorMessage } from "@/lib/events/http";
import { REG_STATUS_LABEL, cancelRegistration, editRegistration, fileLink, getRegistration } from "@/lib/events/registrations";
import { SOURCE_LABEL } from "@/lib/events/reports";

// Answers edited as text; choice, name and file answers keep their stored shape.
const TEXT_TYPES = new Set(["text", "email", "phone", "number", "date", "time", "textarea", "dropdown", "radio", "rating"]);

export default function RegistrationDetailPage() {
  const { event } = useEvent();
  const { registrationId } = useParams<{ registrationId: string }>();
  const fmt = useFormat();
  const reg = useEventsData(() => getRegistration(event.id, registrationId), [event.id, registrationId]);
  const [editing, setEditing] = useState<Record<string, string> | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = reg.data;

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      reg.reload();
      return true;
    } catch (e) {
      setError(eventsErrorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startEdit() {
    if (!r) return;
    const values: Record<string, string> = {};
    for (const a of r.answers) if (TEXT_TYPES.has(a.type)) {
      const raw = r.answerValues?.[a.fieldId];
      values[a.fieldId] = typeof raw === "string" || typeof raw === "number" ? String(raw) : a.value;
    }
    setEditing(values);
  }

  async function saveEdit() {
    if (!r || !editing) return;
    const answers = { ...(r.answerValues ?? {}), ...editing };
    if (await run(() => editRegistration(event.id, r.id, r.editVersion, answers))) setEditing(null);
  }

  async function openFile(uploadId: string, fileName: string) {
    if (!r) return;
    try {
      // The signed link points at Events; only its path is used, fetched through the ROW bridge (people never visit Events).
      const { url } = await fileLink(event.id, r.id, uploadId);
      const u = new URL(url, "http://x");
      await eventsDownload(`${u.pathname.replace(/^\/api\/v1\//, "")}${u.search}`, fileName);
    } catch (e) {
      setError(eventsErrorMessage(e));
    }
  }

  return (
    <>
      <Link href={`/events/${event.id}/registrations`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All registrations
      </Link>
      <DataState loading={reg.loading && !r} error={reg.error} onRetry={reg.reload}>
        {r && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold">{r.name ?? r.reference}</h3>
                <p className="text-sm text-muted-foreground">
                  {r.reference} · {REG_STATUS_LABEL[r.status] ?? r.status} · {SOURCE_LABEL[r.source] ?? r.source} · {fmt.dateTime(r.createdAt)}
                </p>
                {r.checkIn && <p className="text-sm">Checked in {fmt.dateTime(r.checkIn.at)}</p>}
                {r.cancelledAt && <p className="text-sm">Cancelled {fmt.dateTime(r.cancelledAt)}{r.cancelReason ? `: ${r.cancelReason}` : ""}</p>}
              </div>
              {r.status !== "cancelled" && !editing && (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={startEdit}>Edit answers</Button>
                  <Button variant="destructive" onClick={() => setCancelling("")}>Cancel registration</Button>
                </div>
              )}
            </div>

            {cancelling != null && (
              <Card>
                <CardContent className="flex flex-wrap items-end gap-2 p-4">
                  <label className="flex-1 space-y-1.5 text-sm">
                    <span>Reason (optional, kept with the registration)</span>
                    <Input value={cancelling} maxLength={500} onChange={(e) => setCancelling(e.target.value)} />
                  </label>
                  <Button variant="ghost" onClick={() => setCancelling(null)}>Keep it</Button>
                  <Button variant="destructive" disabled={busy}
                    onClick={async () => { if (await run(() => cancelRegistration(event.id, r.id, cancelling))) setCancelling(null); }}>
                    Cancel registration
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="p-0">
                <dl className="divide-y text-sm">
                  {r.answers.map((a) => (
                    <div key={a.fieldId} className="grid gap-1 p-3 sm:grid-cols-[220px_1fr]">
                      <dt className="text-muted-foreground">{a.label}</dt>
                      <dd>
                        {editing && a.fieldId in editing ? (
                          <Input aria-label={a.label} value={editing[a.fieldId]} onChange={(e) => setEditing({ ...editing, [a.fieldId]: e.target.value })} />
                        ) : (
                          <span className="whitespace-pre-line">{a.value}</span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
            {editing && (
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEditing(null)}>Discard</Button>
                <Button disabled={busy} onClick={saveEdit}>{busy ? "Saving..." : "Save answers"}</Button>
              </div>
            )}

            {!!r.files?.length && (
              <Card>
                <CardContent className="space-y-2 p-4">
                  <h4 className="font-semibold">Uploaded files</h4>
                  <ul className="space-y-1 text-sm">
                    {r.files.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center gap-2">
                        <span>{f.fileName}</span>
                        <span className="text-xs text-muted-foreground">{fmt.number(Math.ceil(f.sizeBytes / 1024))} KB</span>
                        {f.scanStatus === "not_scanned" && !f.removed && <span className="text-xs text-muted-foreground">Not scanned for viruses</span>}
                        {f.removed ? <span className="text-xs text-muted-foreground">Removed</span>
                          : <Button size="sm" variant="outline" onClick={() => openFile(f.id, f.fileName)}>Download</Button>}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
