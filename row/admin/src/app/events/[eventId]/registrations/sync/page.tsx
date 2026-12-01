"use client";

// M09 Google Form intake and Google Sheet sync settings for the event's registrations.

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

  return (
    <>
      <Link href={`/events/${event.id}/registrations`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All registrations
      </Link>

      <Card>
        <CardContent className="space-y-3 p-5">
          <h3 className="font-semibold">Google Form</h3>
          <p className="text-sm text-muted-foreground">Answers sent through a Google Form become registrations here. Connect, then paste the script into the form&apos;s Apps Script editor.</p>
          <DataState loading={gf.loading} error={gf.error} onRetry={gf.reload} skeleton={<p className="text-sm text-muted-foreground">Loading...</p>}>
            {gf.data ? (
              <div className="space-y-3 text-sm">
                <Toggle id="gf-on" label="Receiving answers" checked={gf.data.isActive} disabled={busy}
                  onChange={(v) => run(() => updateGoogleForm(event.id, { isActive: v }), gf.reload)} />
                <p>
                  Rows received {fmt.number(gf.data.rowsReceived)}, added {fmt.number(gf.data.rowsAdded)}
                  {gf.data.lastReceivedAt ? `, last ${fmt.dateTime(gf.data.lastReceivedAt)}` : ""}.
                </p>
                {!gf.data.hasPhoneColumn && <p className="text-destructive">The form has no phone column. Add one so registrations can be matched.</p>}
                {gf.data.lastError && <p className="text-destructive">Last problem: {gf.data.lastError}</p>}
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={busy}
                    onClick={() => run(async () => setScript((await connectGoogleForm(event.id)).script), gf.reload)}>New link and script</Button>
                  <Button size="sm" variant="ghost" disabled={busy}
                    onClick={async () => { if (await ask("Disconnect Google Form", "New answers stop arriving. Registrations already added stay.")) run(() => disconnectGoogleForm(event.id), gf.reload); }}>
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => run(async () => setScript((await connectGoogleForm(event.id)).script), gf.reload)}>Connect a Google Form</Button>
            )}
          </DataState>
          {script && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Paste this into the form&apos;s Apps Script editor. It is shown only now.</p>
              <Textarea readOnly rows={8} className="font-mono text-xs" value={script} aria-label="Apps Script" />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-5">
          <h3 className="font-semibold">Google Sheet</h3>
          <p className="text-sm text-muted-foreground">Keeps a Google Sheet up to date with every registration.</p>
          <DataState loading={sheet.loading} error={sheet.error} onRetry={sheet.reload} skeleton={<p className="text-sm text-muted-foreground">Loading...</p>}>
            {sheet.data ? (
              <div className="space-y-3 text-sm">
                {sheetUrl && <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Open the sheet</a>}
                <Toggle id="sh-on" label="Syncing" checked={sheet.data.isActive} disabled={busy} onChange={(v) => run(() => updateSheet(event.id, v), sheet.reload)} />
                <p>
                  {sheet.data.lastSyncedAt ? `Last synced ${fmt.dateTime(sheet.data.lastSyncedAt)}. ` : ""}
                  {sheet.data.pending ? `${fmt.number(sheet.data.pending)} changes waiting.` : "Up to date."}
                </p>
                {sheet.data.lastError && <p className="text-destructive">Last problem: {sheet.data.lastError}</p>}
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => resyncSheet(event.id), sheet.reload)}>Sync everything again</Button>
                  <Button size="sm" variant="ghost" disabled={busy}
                    onClick={async () => { if (await ask("Disconnect Google Sheet", "The sheet stays in Google Drive but stops updating.")) run(() => disconnectSheet(event.id), sheet.reload); }}>
                    Disconnect
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Input className="max-w-xs" type="email" placeholder="Share with (email)" value={shareWith} onChange={(e) => setShareWith(e.target.value)} aria-label="Share the sheet with" />
                <Button size="sm" disabled={busy} onClick={() => run(() => connectSheet(event.id, shareWith.trim()), sheet.reload)}>Create the sheet</Button>
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
