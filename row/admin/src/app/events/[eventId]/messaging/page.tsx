"use client";

// M16 Event messaging: sender settings, email templates per trigger, invitations and reminders to the member list,
// announcements with push, and the delivery log. Email + push only (ROW has no WhatsApp).

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import {
  EventsData, Field, Figures, PageTitle, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { splitList } from "@/lib/events/shared";
import {
  ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX, AUDIENCES, AUDIENCE_LABELS, MESSAGE_STATUS_LABELS, TRIGGERS, canRetry,
  createAnnouncement, getAnnouncementAudience, getAnnouncements, getEmailTemplates, getMessageLog, getMessaging, getSenders,
  previewEmailTemplate, retryMessage, saveEmailTemplate, saveMessaging, sendMemberMessages, testEmailTemplate, triggerLabel,
  type Audience, type EventMessaging, type MessageFilters, type MessagePreview, type MessageTemplate, type MessageTemplates,
  type MemberMessagesResult,
} from "@/lib/events/messaging";

export default function EventMessagingPage() {
  const eventId = useEventId();
  return (
    <div className="space-y-6">
      <PageTitle title="Messaging" description="Emails, push notifications and announcements for this event." />
      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Email templates</TabsTrigger>
          <TabsTrigger value="send">Invite and remind</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="log">Delivery log</TabsTrigger>
          <TabsTrigger value="settings">Sender</TabsTrigger>
        </TabsList>
        <TabsContent value="templates" className="pt-4"><Templates eventId={eventId} /></TabsContent>
        <TabsContent value="send" className="pt-4"><SendToMembers eventId={eventId} /></TabsContent>
        <TabsContent value="announcements" className="pt-4"><Announcements eventId={eventId} /></TabsContent>
        <TabsContent value="log" className="pt-4"><DeliveryLog eventId={eventId} /></TabsContent>
        <TabsContent value="settings" className="pt-4"><SenderSettings eventId={eventId} /></TabsContent>
      </Tabs>
    </div>
  );
}

function SenderSettings({ eventId }: { eventId: string }) {
  const state = useEventsData(`msg:${eventId}`, (s) => getMessaging(eventId, s));
  return <EventsData state={state} skeleton="form">{(d) => <SenderForm eventId={eventId} initial={d} onSaved={state.reload} />}</EventsData>;
}

function SenderForm({ eventId, initial, onSaved }: { eventId: string; initial: EventMessaging; onSaved: () => void }) {
  const senders = useEventsData(`senders:${eventId}`, (s) => getSenders(eventId, s));
  const [form, setForm] = useState({
    emailEnabled: initial.emailEnabled, senderName: initial.senderName ?? "", replyTo: initial.replyTo ?? "", senderId: initial.senderId ?? "",
  });
  const { busy, run } = useEventsAction();
  return (
    <Panel title="Sender" description={initial.fromEmail ? `Emails go out from ${initial.fromEmail}.` : "Emails go out from the platform address."}>
      <div className="flex items-center gap-3">
        <Switch id="emailEnabled" checked={form.emailEnabled} onCheckedChange={(v) => setForm({ ...form, emailEnabled: v })} />
        <label htmlFor="emailEnabled" className="text-sm">Send emails for this event</label>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Sender name" htmlFor="senderName">
          <Input id="senderName" maxLength={120} value={form.senderName} onChange={(e) => setForm({ ...form, senderName: e.target.value })} />
        </Field>
        <Field label="Reply-to address" htmlFor="replyTo">
          <Input id="replyTo" type="email" maxLength={254} value={form.replyTo} onChange={(e) => setForm({ ...form, replyTo: e.target.value })} />
        </Field>
        <Field label="Sending address" htmlFor="senderId" hint="Only verified addresses can send.">
          <NativeSelect id="senderId" value={form.senderId} onChange={(e) => setForm({ ...form, senderId: e.target.value })}>
            <option value="">Platform address</option>
            {(senders.data ?? []).map((s) => <option key={s.id} value={s.id} disabled={!s.usable}>{s.name} ({s.email}){s.usable ? "" : " - not ready"}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <Button disabled={busy} onClick={async () => { if (await run(() => saveMessaging(eventId, form), "Sender saved")) onSaved(); }}>Save</Button>
    </Panel>
  );
}

function Templates({ eventId }: { eventId: string }) {
  const state = useEventsData(`tpl:${eventId}`, (s) => getEmailTemplates(eventId, s));
  const [trigger, setTrigger] = useState<string>(TRIGGERS[0]);
  return (
    <EventsData state={state} skeleton="form">
      {(d) => (
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="Email triggers" className="flex flex-col gap-1">
            {TRIGGERS.map((t) => {
              const row = d.templates.find((x) => x.trigger === t);
              return (
                <button key={t} type="button" onClick={() => setTrigger(t)} aria-current={trigger === t}
                  className={`rounded-md border px-3 py-2 text-left text-sm ${trigger === t ? "border-primary bg-primary/5 font-medium" : "border-transparent hover:bg-muted"}`}>
                  {triggerLabel(t)}
                  <span className="block text-xs text-muted-foreground">{row?.isActive ? "On" : "Off"}</span>
                </button>
              );
            })}
          </nav>
          <TemplateEditor key={trigger} eventId={eventId} trigger={trigger} all={d} saved={d.templates.find((x) => x.trigger === trigger)} onSaved={state.reload} />
        </div>
      )}
    </EventsData>
  );
}

function TemplateEditor({ eventId, trigger, all, saved, onSaved }: { eventId: string; trigger: string; all: MessageTemplates; saved?: MessageTemplate; onSaved: () => void }) {
  const [form, setForm] = useState({
    isActive: saved?.isActive ?? false, subject: saved?.subject ?? "", bodyHtml: saved?.bodyHtml ?? "", replyTo: saved?.replyTo ?? "",
    cc: (saved?.cc ?? []).join(", "), bcc: (saved?.bcc ?? []).join(", "),
  });
  const [preview, setPreview] = useState<MessagePreview | null>(null);
  const { busy, run } = useEventsAction();
  const body = { ...form, cc: splitList(form.cc), bcc: splitList(form.bcc) };
  const placeholders = all.placeholders.filter((p) => p.triggers.length === 0 || p.triggers.includes(trigger));
  return (
    <Panel title={triggerLabel(trigger)} description="The email sent for this step. Placeholders in double braces are filled per person.">
      <div className="flex items-center gap-3">
        <Switch id="tplActive" checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
        <label htmlFor="tplActive" className="text-sm">Send this email</label>
      </div>
      <Field label="Subject" htmlFor="subject"><Input id="subject" maxLength={250} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
      <Field label="Body (HTML)" htmlFor="bodyHtml">
        <Textarea id="bodyHtml" rows={12} className="font-mono text-sm" value={form.bodyHtml} onChange={(e) => setForm({ ...form, bodyHtml: e.target.value })} />
      </Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Reply-to" htmlFor="tplReply"><Input id="tplReply" type="email" value={form.replyTo} onChange={(e) => setForm({ ...form, replyTo: e.target.value })} /></Field>
        <Field label="Cc" htmlFor="cc" hint="Separate addresses with commas."><Input id="cc" value={form.cc} onChange={(e) => setForm({ ...form, cc: e.target.value })} /></Field>
        <Field label="Bcc" htmlFor="bcc"><Input id="bcc" value={form.bcc} onChange={(e) => setForm({ ...form, bcc: e.target.value })} /></Field>
      </div>
      {placeholders.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">Placeholders</summary>
          <ul className="mt-2 grid gap-1 md:grid-cols-2">
            {placeholders.map((p) => <li key={p.name}><code>{`{{${p.name}}}`}</code>: {p.description}</li>)}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={async () => { if (await run(() => saveEmailTemplate(eventId, trigger, body), "Template saved")) onSaved(); }}>Save</Button>
        <Button variant="outline" disabled={busy} onClick={async () => setPreview((await run(() => previewEmailTemplate(eventId, trigger, body))) ?? null)}>Preview</Button>
        <Button variant="outline" disabled={busy} onClick={() => run(() => testEmailTemplate(eventId, trigger), "Test email queued to the saved test recipients")}>Send test</Button>
      </div>
      {preview && (
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-sm"><strong>From:</strong> {preview.fromName} {preview.fromEmail && `<${preview.fromEmail}>`}</p>
          <p className="text-sm"><strong>Subject:</strong> {preview.subject}</p>
          {preview.unknownPlaceholders.length > 0 && <p className="text-sm text-destructive">Unknown placeholders: {preview.unknownPlaceholders.join(", ")}</p>}
          {/* The HTML is the admin's own template rendered by Events; a sandboxed frame keeps its scripts and styles out. */}
          <iframe title="Email preview" sandbox="" srcDoc={preview.html ?? ""} className="h-96 w-full rounded border bg-white" />
        </div>
      )}
    </Panel>
  );
}

function SendToMembers({ eventId }: { eventId: string }) {
  const [trigger, setTrigger] = useState<"invitation" | "registration_reminder">("invitation");
  const [result, setResult] = useState<MemberMessagesResult | null>(null);
  const { busy, run } = useEventsAction();
  const send = async (after?: { name: string; id: string }) => {
    if (!after && !(await confirmDialog({ title: "Send emails", message: `Send the ${triggerLabel(trigger).toLowerCase()} email to every member on the list who has not registered?`, confirmLabel: "Send" }))) return;
    const r = await run(() => sendMemberMessages(eventId, { trigger, channels: ["email"], after }), "Emails queued");
    if (r) setResult(r);
  };
  return (
    <Panel title="Invite and remind" description="Emails the event's member list. Members who already registered are skipped. Up to 500 per send.">
      <Field label="Email" htmlFor="sendTrigger">
        <NativeSelect id="sendTrigger" value={trigger} onChange={(e) => { setTrigger(e.target.value as typeof trigger); setResult(null); }}>
          <option value="invitation">Invitation</option>
          <option value="registration_reminder">Registration reminder</option>
        </NativeSelect>
      </Field>
      <Button disabled={busy} onClick={() => send()}>Send to members</Button>
      {result && (
        <div className="space-y-2">
          <Figures items={[
            { label: "Members reached", value: result.members }, { label: "Emails queued", value: result.email },
            { label: "Already registered", value: result.skippedRegistered }, { label: "No email address", value: result.skippedNoAddress },
          ]} />
          {(result.skippedRecent > 0 || result.failed > 0) && <p className="text-sm text-muted-foreground">Sent recently: {result.skippedRecent}. Failed: {result.failed}.</p>}
          {result.remaining > 0 && result.nextAfter && (
            <Button variant="outline" disabled={busy} onClick={() => send(result.nextAfter ?? undefined)}>Send to the next {Math.min(500, result.remaining)} ({result.remaining} left)</Button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Announcements({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const [page, setPage] = useState(1);
  const list = useEventsData(`ann:${eventId}:${page}`, (s) => getAnnouncements(eventId, page, s));
  const [form, setForm] = useState({ title: "", body: "", audience: "everyone" as Audience, push: true });
  const reach = useEventsData(`reach:${eventId}:${form.audience}`, (s) => getAnnouncementAudience(eventId, form.audience, s));
  const { busy, run } = useEventsAction();
  const submit = async () => {
    if (!form.title.trim() || !form.body.trim()) return;
    if (!(await confirmDialog({ title: "Send announcement", message: `Send "${form.title.trim()}" to ${AUDIENCE_LABELS[form.audience].toLowerCase()}?`, confirmLabel: "Send" }))) return;
    if (await run(() => createAnnouncement(eventId, { ...form, title: form.title.trim(), body: form.body.trim() }), "Announcement sent")) {
      setForm({ ...form, title: "", body: "" });
      list.reload();
    }
  };
  return (
    <div className="space-y-4">
      <Panel title="New announcement" description="Shows in the event inbox in the app, with a push notification if chosen.">
        <Field label="Title" htmlFor="annTitle"><Input id="annTitle" maxLength={ANNOUNCEMENT_TITLE_MAX} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Message" htmlFor="annBody" hint={`${form.body.length} of ${ANNOUNCEMENT_BODY_MAX}`}>
          <Textarea id="annBody" rows={4} maxLength={ANNOUNCEMENT_BODY_MAX} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        </Field>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Audience" htmlFor="annAudience">
            <NativeSelect id="annAudience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as Audience })}>
              {AUDIENCES.map((a) => <option key={a} value={a}>{AUDIENCE_LABELS[a]}</option>)}
            </NativeSelect>
          </Field>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="annPush" checked={form.push} onCheckedChange={(v) => setForm({ ...form, push: v })} />
            <label htmlFor="annPush" className="text-sm">Also send a push notification</label>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {reach.data ? `Reaches ${reach.data.people} people, ${reach.data.withDevice} with the app on a phone.` : reach.error ? "Could not count the audience." : "Counting the audience..."}
        </p>
        <Button disabled={busy || !form.title.trim() || !form.body.trim()} onClick={submit}>Send announcement</Button>
      </Panel>
      <EventsData state={list} isEmpty={(d) => d.items.length === 0} emptyText="No announcements yet.">
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={d.items} rowKey={(r) => r.id} columns={[
              { header: "Title", cell: (r) => <><strong>{r.title}</strong><p className="text-muted-foreground">{r.body}</p></> },
              { header: "Audience", cell: (r) => AUDIENCE_LABELS[r.audience] ?? r.audience },
              { header: "Reached", cell: (r) => `${r.recipients}${r.push ? `, ${r.pushQueued} push` : ""}` },
              { header: "Status", cell: (r) => (r.status === "sent" ? "Sent" : "Sending") },
              { header: "Created", cell: (r) => fmt.dateTime(r.createdAt) },
            ]} />
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </div>
        )}
      </EventsData>
    </div>
  );
}

function DeliveryLog({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const [f, setF] = useState<MessageFilters>({ page: 1 });
  const state = useEventsData(`log:${eventId}:${JSON.stringify(f)}`, (s) => getMessageLog(eventId, f, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Input aria-label="Search recipient or subject" placeholder="Search recipient or subject" className="max-w-xs" defaultValue={f.search}
          onKeyDown={(e) => { if (e.key === "Enter") setF({ ...f, search: e.currentTarget.value, page: 1 }); }} />
        <NativeSelect aria-label="Channel" value={f.channel ?? ""} onChange={(e) => setF({ ...f, channel: (e.target.value || undefined) as MessageFilters["channel"], page: 1 })}>
          <option value="">Email and push</option><option value="email">Email</option><option value="push">Push</option>
        </NativeSelect>
        <NativeSelect aria-label="Status" value={f.status ?? ""} onChange={(e) => setF({ ...f, status: e.target.value || undefined, page: 1 })}>
          <option value="">Any status</option>
          {Object.entries(MESSAGE_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </NativeSelect>
      </div>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No messages match.">
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={d.items.filter((m) => m.channel !== "whatsapp")} rowKey={(r) => r.id} columns={[
              { header: "Recipient", cell: (r) => r.recipient },
              { header: "Message", cell: (r) => <>{r.summary}<span className="block text-xs text-muted-foreground">{r.channel === "push" ? "Push" : "Email"} · {r.purpose}</span></> },
              { header: "Status", cell: (r) => <>{MESSAGE_STATUS_LABELS[r.status] ?? r.status}{r.deliveryStatus && <span className="block text-xs text-muted-foreground">{r.deliveryStatus}</span>}{r.lastError && <span className="block text-xs text-destructive">{r.lastError}</span>}</> },
              { header: "Sent", cell: (r) => fmt.dateTime(r.sentAt ?? r.createdAt) },
              { header: "", cell: (r) => canRetry(r) && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => retryMessage(eventId, r.id), "Queued again")) state.reload(); }}>Retry</Button> },
            ]} />
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => setF({ ...f, page: p })} />
          </div>
        )}
      </EventsData>
    </div>
  );
}
