"use client";

// M09 Google Form intake and Google Sheet sync settings for the event's registrations.

import { useState } from "react";
import { ArrowLeft } from "@/components/icons";
import { AgCard, AgPage, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/ui/input";
import { EventHero } from "@/components/events/EventHero";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Textarea } from "@/components/ui/textarea";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import { Toggle } from "@/components/events/EventForm";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import { safeUrl } from "@/lib/events/public";
import {
  connectGoogleForm, connectSheet, disconnectGoogleForm, disconnectSheet, getGoogleForm, getSheetSync, resyncSheet, updateGoogleForm, updateSheet,
} from "@/lib/events/registrations";

export default function RegistrationSyncPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const gf = useEventsData(() => getGoogleForm(event.id), [event.id]);
  const sheet = useEventsData(() => getSheetSync(event.id), [event.id]);
  const [script, setScript] = useState<string | null>(null);
  const [shareWith, setShareWith] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, reload: () => void) {
    setBusy(true);
    try {
      await work();
      reload();
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const ask = (title: string, message: string) => confirmDialog({ title, message, confirmLabel: "Disconnect", destructive: true });
  const sheetUrl = safeUrl(sheet.data?.spreadsheetUrl);

  const state = (on: boolean | undefined, connected: boolean) => !connected ? "Not connected" : on ? "On" : "Paused";
  const tiles = [
    { label: "Google Form", value: gf.loading ? "..." : state(gf.data?.isActive, !!gf.data) },
    { label: "Rows added", value: gf.data ? fmt.number(gf.data.rowsAdded) : "0", sub: gf.data ? `of ${fmt.number(gf.data.rowsReceived)} received` : undefined },
    { label: "Google Sheet", value: sheet.loading ? "..." : state(sheet.data?.isActive, !!sheet.data) },
    { label: "Waiting to sync", value: sheet.data ? fmt.number(sheet.data.pending ?? 0) : "0", sub: sheet.data?.lastSyncedAt ? `Last ${fmt.dateTime(sheet.data.lastSyncedAt)}` : undefined },
  ];

  return (
    <AgPage>
      <EventHero
        section="Google Form and Sheet"
        lead="Take registrations in from a Google Form, and keep a Google Sheet up to date with every registration."
        action={<ButtonLink size="small" variant="secondary" leadingIcon={ArrowLeft} href={`/events/${event.id}/registrations`}>All registrations</ButtonLink>}
        tiles={tiles}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <AgCard>
        <AgSectionHead title="Google Form" hint="Answers sent through a Google Form become registrations here. Connect, then paste the script into the form's Apps Script editor." action={gf.data ? <AgPill tone={gf.data.isActive ? "good" : "neutral"}>{gf.data.isActive ? "Receiving" : "Paused"}</AgPill> : undefined} />
        <div className="space-y-3">
          <DataState loading={gf.loading} error={gf.error} onRetry={gf.reload} skeleton={<Skeleton className="h-24 rounded-lg" />}>
            {gf.data ? (
              <div className="space-y-3 text-body-medium text-text-primary">
                <Toggle id="gf-on" label="Receiving answers" checked={gf.data.isActive} disabled={busy}
                  onChange={(v) => run(() => updateGoogleForm(event.id, { isActive: v }), gf.reload)} />
                <p className="m-0">
                  Rows received {fmt.number(gf.data.rowsReceived)}, added {fmt.number(gf.data.rowsAdded)}
                  {gf.data.lastReceivedAt ? `, last ${fmt.dateTime(gf.data.lastReceivedAt)}` : ""}.
                </p>
                {!gf.data.hasPhoneColumn && <p className="m-0 text-text-error-primary">The form has no phone column. Add one so registrations can be matched.</p>}
                {gf.data.lastError && <p className="m-0 text-text-error-primary">Last problem: {gf.data.lastError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="small" variant="secondary" disabled={busy}
                    onClick={() => run(async () => setScript((await connectGoogleForm(event.id)).script), gf.reload)}>New link and script</Button>
                  <Button size="small" variant="ghost" disabled={busy}
                    onClick={async () => { if (await ask("Disconnect Google Form", "New answers stop arriving. Registrations already added stay.")) run(() => disconnectGoogleForm(event.id), gf.reload); }}>
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="small" disabled={busy} onClick={() => run(async () => setScript((await connectGoogleForm(event.id)).script), gf.reload)}>Connect a Google Form</Button>
            )}
          </DataState>
          {script && (
            <div className="space-y-1.5">
              <p className="m-0 text-body-medium text-text-primary">Paste this into the form&apos;s Apps Script editor. It is shown only now.</p>
              <Textarea readOnly rows={8} className="font-mono text-xs" value={script} aria-label="Apps Script" />
            </div>
          )}
        </div>
      </AgCard>

      <AgCard>
        <AgSectionHead title="Google Sheet" hint="Keeps a Google Sheet up to date with every registration." action={sheet.data ? <AgPill tone={sheet.data.isActive ? "good" : "neutral"}>{sheet.data.isActive ? "Syncing" : "Paused"}</AgPill> : undefined} />
        <div className="space-y-3">
          <DataState loading={sheet.loading} error={sheet.error} onRetry={sheet.reload} skeleton={<Skeleton className="h-24 rounded-lg" />}>
            {sheet.data ? (
              <div className="space-y-3 text-body-medium text-text-primary">
                {sheetUrl && <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="rounded-sm text-body-semibold text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">Open the sheet</a>}
                <Toggle id="sh-on" label="Syncing" checked={sheet.data.isActive} disabled={busy} onChange={(v) => run(() => updateSheet(event.id, v), sheet.reload)} />
                <p className="m-0">
                  {sheet.data.lastSyncedAt ? `Last synced ${fmt.dateTime(sheet.data.lastSyncedAt)}. ` : ""}
                  {sheet.data.pending ? `${fmt.number(sheet.data.pending)} changes waiting.` : "Up to date."}
                </p>
                {sheet.data.lastError && <p className="m-0 text-text-error-primary">Last problem: {sheet.data.lastError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="small" variant="secondary" disabled={busy} onClick={() => run(() => resyncSheet(event.id), sheet.reload)}>Sync everything again</Button>
                  <Button size="small" variant="ghost" disabled={busy}
                    onClick={async () => { if (await ask("Disconnect Google Sheet", "The sheet stays in Google Drive but stops updating.")) run(() => disconnectSheet(event.id), sheet.reload); }}>
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Input className="max-w-xs" type="email" placeholder="Share with (email)" value={shareWith} onChange={(e) => setShareWith(e.target.value)} aria-label="Share the sheet with" />
                <Button size="small" disabled={busy} onClick={() => run(() => connectSheet(event.id, shareWith.trim()), sheet.reload)}>Create the sheet</Button>
              </div>
            )}
          </DataState>
        </div>
      </AgCard>
      </div>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
