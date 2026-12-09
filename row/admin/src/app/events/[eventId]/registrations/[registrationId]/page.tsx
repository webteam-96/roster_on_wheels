"use client";

// M09 one registration: answers, files, edit answers, cancel. Payment parts of the record are not shown.

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Download } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/ui/input";
import { EventHero } from "@/components/events/EventHero";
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

  const tiles = [
    { label: "Status", value: r ? REG_STATUS_LABEL[r.status] ?? r.status : "...", sub: r?.cancelledAt ? `Cancelled ${fmt.date(r.cancelledAt)}` : undefined },
    { label: "Registered", value: r ? fmt.date(r.createdAt) : "...", sub: r ? `From ${SOURCE_LABEL[r.source] ?? r.source}` : undefined },
    { label: "Check-in", value: r ? (r.checkIn ? "Checked in" : "Not yet") : "...", sub: r?.checkIn ? fmt.dateTime(r.checkIn.at) : undefined },
    { label: "Files", value: r ? (r.files?.length ?? 0) : "..." },
  ];
  const canChange = !!r && r.status !== "cancelled" && !editing;

  return (
    <AgPage>
      <EventHero
        section={r?.reference ? `Registration ${r.reference}` : "Registration"}
        lead={r ? `${r.name ?? r.reference ?? "Not confirmed yet"}${r.cancelReason ? `. Cancelled: ${r.cancelReason}` : ""}` : "One registration: the answers given, uploaded files, edits and cancelling."}
        action={<>
          <ButtonLink size="small" variant="secondary" leadingIcon={ArrowLeft} href={`/events/${event.id}/registrations`}>All registrations</ButtonLink>
          {canChange && <Button size="small" variant="secondary" onClick={startEdit}>Edit answers</Button>}
          {canChange && <Button size="small" variant="danger" onClick={() => setCancelling("")}>Cancel registration</Button>}
        </>}
        tiles={tiles}
      />
      <DataState loading={reg.loading && !r} error={reg.error} onRetry={reg.reload}>
        {r && (
          <>
            {cancelling != null && (
              <AgCard ariaLabel="Cancel registration">
                <AgSectionHead title="Cancel this registration" hint="The registrant's place is released. The record stays with its answers." />
                <label className="block space-y-1.5 text-body-medium text-text-primary">
                  <span>Reason (optional, kept with the registration)</span>
                  <Input value={cancelling} maxLength={500} onChange={(e) => setCancelling(e.target.value)} />
                </label>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button size="small" variant="ghost" onClick={() => setCancelling(null)}>Keep it</Button>
                  <Button size="small" variant="danger" disabled={busy}
                    onClick={async () => { if (await run(() => cancelRegistration(event.id, r.id, cancelling))) setCancelling(null); }}>
                    Cancel registration
                  </Button>
                </div>
              </AgCard>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <AgCard className={r.files?.length ? "lg:col-span-8" : "lg:col-span-12"}>
                <AgSectionHead title="Answers" hint={editing ? "Text answers can be changed. Choices, names and files keep what was given." : `${r.answers.length} answers on the form.`} />
                <dl className="m-0">
                  {r.answers.map((a) => (
                    <div key={a.fieldId} className="grid gap-1 border-t border-separator-border py-3 first:border-t-0 first:pt-0 sm:grid-cols-[220px_1fr]">
                      <dt className="text-body-medium text-text-secondary">{a.label}</dt>
                      <dd className="m-0 text-body-medium text-text-primary">
                        {editing && a.fieldId in editing ? (
                          <Input aria-label={a.label} value={editing[a.fieldId]} onChange={(e) => setEditing({ ...editing, [a.fieldId]: e.target.value })} />
                        ) : (
                          <span className="whitespace-pre-line">{a.value}</span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                {editing && (
                  <div className="mt-4 flex justify-end gap-2 border-t border-separator-border pt-4">
                    <Button size="small" variant="ghost" onClick={() => setEditing(null)}>Discard</Button>
                    <Button size="small" disabled={busy} onClick={saveEdit}>{busy ? "Saving..." : "Save answers"}</Button>
                  </div>
                )}
              </AgCard>

              {!!r.files?.length && (
                <AgCard className="lg:col-span-4">
                  <AgSectionHead title="Uploaded files" />
                  <ul className="m-0 list-none space-y-3 p-0">
                    {r.files.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-3 first:border-t-0 first:pt-0">
                        <div className="min-w-0">
                          <div className="truncate text-body-medium text-text-primary">{f.fileName}</div>
                          <div className="text-caption-1-medium text-text-secondary">
                            {fmt.number(Math.ceil(f.sizeBytes / 1024))} KB
                            {f.scanStatus === "not_scanned" && !f.removed && ", not scanned for viruses"}
                            {f.removed && ", removed"}
                          </div>
                        </div>
                        {!f.removed && <Button size="small" variant="secondary" leadingIcon={Download} onClick={() => openFile(f.id, f.fileName)}>Download</Button>}
                      </li>
                    ))}
                  </ul>
                </AgCard>
              )}
            </div>
          </>
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
