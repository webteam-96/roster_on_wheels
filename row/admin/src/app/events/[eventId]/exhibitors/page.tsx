"use client";

// M21 Exhibitors: review queue by status, add one or import a file, participation detail with stall, exhibitor
// sign-in and actions, stall QR cards, removed list and export.

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import {
  EventsData, Field, Figures, PageTitle, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  ACTION_LABELS, PARTICIPATION_STATUSES, STATUS_LABELS, actionsFor, addExhibitor, assignStalls, exhibitorAction, exportExhibitors,
  getExhibitor, getExhibitorLogin, getExhibitors, getQrCards, getRemoved, getZones, importExhibitors, resendExhibitorInvite,
  restoreExhibitor, setExhibitorLogin, setStall,
  type AddExhibitorBody, type AdminAction, type AdminExhibitor, type ExhibitorLogin, type ExhibitorQuery, type ImportResult, type StallQrCard,
  type Zone,
} from "@/lib/events/exhibitors";

export default function EventExhibitorsPage() {
  const eventId = useEventId();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <PageTitle title="Exhibitors" description="Companies taking a stall: review, stalls, sign-ins and QR cards." />
      {open ? <Detail eventId={eventId} id={open} onClose={() => setOpen(null)} /> : (
        <Tabs defaultValue="list">
          <TabsList>
            <TabsTrigger value="list">Exhibitors</TabsTrigger>
            <TabsTrigger value="add">Add or import</TabsTrigger>
            <TabsTrigger value="qr">QR cards</TabsTrigger>
            <TabsTrigger value="removed">Removed</TabsTrigger>
          </TabsList>
          <TabsContent value="list" className="pt-4"><ListTab eventId={eventId} onOpen={setOpen} /></TabsContent>
          <TabsContent value="add" className="pt-4"><AddTab eventId={eventId} /></TabsContent>
          <TabsContent value="qr" className="pt-4"><QrTab eventId={eventId} /></TabsContent>
          <TabsContent value="removed" className="pt-4"><RemovedTab eventId={eventId} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function useZones(eventId: string) {
  return useEventsData(`exzones:${eventId}`, (s) => getZones(eventId, s));
}

function ZoneSelect({ id, zones, value, onChange, anyLabel }: { id: string; zones: Zone[]; value: string; onChange: (v: string) => void; anyLabel: string }) {
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{anyLabel}</option>
      {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
    </NativeSelect>
  );
}

function ListTab({ eventId, onOpen }: { eventId: string; onOpen: (id: string) => void }) {
  const fmt = useFormat();
  const [q, setQ] = useState<ExhibitorQuery>({ status: "pending", page: 1 });
  const zones = useZones(eventId);
  const state = useEventsData(`exh:${eventId}:${JSON.stringify(q)}`, (s) => getExhibitors(eventId, q, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Status" htmlFor="exStatus">
          <NativeSelect id="exStatus" value={q.status} onChange={(e) => setQ({ ...q, status: e.target.value as ExhibitorQuery["status"], page: 1 })}>
            {PARTICIPATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Zone" htmlFor="exZone"><ZoneSelect id="exZone" zones={zones.data ?? []} value={q.zoneId ?? ""} onChange={(v) => setQ({ ...q, zoneId: v || undefined, page: 1 })} anyLabel="All zones" /></Field>
        <Field label="Search" htmlFor="exQ"><Input id="exQ" placeholder="Company or stall" defaultValue={q.q} onKeyDown={(e) => { if (e.key === "Enter") setQ({ ...q, q: e.currentTarget.value || undefined, page: 1 }); }} /></Field>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportExhibitors(eventId, { status: q.status, q: q.q, zoneId: q.zoneId }, "xlsx"))}>Export</Button>
        <Button variant="outline" disabled={busy} onClick={async () => {
          if (!(await confirmDialog({ title: "Assign stalls", message: "Give a stall number to every approved exhibitor without one?", confirmLabel: "Assign" }))) return;
          const r = await run(() => assignStalls(eventId));
          if (r) { state.reload(); }
        }}>Assign stall numbers</Button>
      </div>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText={`No exhibitors are ${STATUS_LABELS[q.status].toLowerCase()}.`}>
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={d.items} rowKey={(r) => r.id} columns={[
              { header: "Company", cell: (r) => <button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => onOpen(r.id)}>{r.companyName}</button> },
              { header: "Stall", cell: (r) => [r.zone, r.stallNo].filter(Boolean).join(" · ") || "Not set" },
              { header: "Documents", cell: (r) => r.documentTypes.length },
              { header: "Joined", cell: (r) => fmt.date(r.createdAt) },
              { header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => onOpen(r.id)}>Open</Button> },
            ]} />
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => setQ({ ...q, page: p })} />
          </div>
        )}
      </EventsData>
    </div>
  );
}

function Detail({ eventId, id, onClose }: { eventId: string; id: string; onClose: () => void }) {
  const state = useEventsData(`exd:${eventId}:${id}`, (s) => getExhibitor(eventId, id, s));
  return (
    <div className="space-y-4">
      <Button variant="outline" onClick={onClose}>Back to exhibitors</Button>
      <EventsData state={state} skeleton="form">
        {(x) => <DetailBody key={x.updatedAt} eventId={eventId} x={x} onChanged={state.reload} onRemoved={onClose} />}
      </EventsData>
    </div>
  );
}

function DetailBody({ eventId, x, onChanged, onRemoved }: { eventId: string; x: AdminExhibitor; onChanged: () => void; onRemoved: () => void }) {
  const fmt = useFormat();
  const zones = useZones(eventId);
  const [stall, setStallForm] = useState({ zoneId: x.zoneId ?? "", stallNo: x.stallNo ?? "" });
  const { busy, run } = useEventsAction();
  const [rejecting, setRejecting] = useState(false);
  const act = async (a: AdminAction, reason?: string) => {
    if (a === "reject" && !reason) { setRejecting(true); return; }
    if (a !== "reject" && !(await confirmDialog({ title: ACTION_LABELS[a], message: `${ACTION_LABELS[a]} ${x.companyName}?`, destructive: a === "remove" || a === "takedown", confirmLabel: ACTION_LABELS[a] }))) return;
    const r = await run(() => exhibitorAction(eventId, x.id, a, { reason, zoneId: stall.zoneId || undefined, stallNo: stall.stallNo || undefined }), "Done");
    if (r !== undefined) { setRejecting(false); if (a === "remove") onRemoved(); else onChanged(); }
  };
  return (
    <div className="space-y-4">
      <Panel title={x.companyName} description={`${STATUS_LABELS[x.status] ?? x.status} · joined ${fmt.date(x.createdAt)}${x.reviewedAt ? ` · reviewed ${fmt.date(x.reviewedAt)}` : ""}`}
        actions={actionsFor(x.status).map((a) => <Button key={a} size="sm" variant={a === "approve" ? "default" : "outline"} disabled={busy} onClick={() => act(a)}>{ACTION_LABELS[a]}</Button>)}>
        {x.rejectionReason && <p className="text-sm">Reason given: {x.rejectionReason}</p>}
        <p className="text-sm text-muted-foreground">Documents: {x.documentTypes.length ? x.documentTypes.join(", ") : "none"} · QR card {x.qrReady ? "ready" : "not ready"}</p>
      </Panel>
      <Panel title="Stall">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Zone" htmlFor="stZone"><ZoneSelect id="stZone" zones={zones.data ?? []} value={stall.zoneId} onChange={(v) => setStallForm({ ...stall, zoneId: v })} anyLabel="No zone" /></Field>
          <Field label="Stall number" htmlFor="stNo"><Input id="stNo" maxLength={20} value={stall.stallNo} onChange={(e) => setStallForm({ ...stall, stallNo: e.target.value })} /></Field>
          <Button disabled={busy} onClick={async () => { if (await run(() => setStall(eventId, x.id, { zoneId: stall.zoneId || undefined, stallNo: stall.stallNo || undefined }), "Stall saved")) onChanged(); }}>Save stall</Button>
        </div>
      </Panel>
      <LoginPanel eventId={eventId} id={x.id} />
      <RejectDialog open={rejecting} company={x.companyName} busy={busy} onCancel={() => setRejecting(false)} onReject={(reason) => act("reject", reason)} />
    </div>
  );
}

/** Asks for the rejection reason; the exhibitor sees it. */
function RejectDialog({ open, company, busy, onCancel, onReject }: { open: boolean; company: string; busy: boolean; onCancel: () => void; onReject: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const text = reason.trim();
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onCancel(); setReason(""); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject {company}</DialogTitle>
          <DialogDescription>Say why it is rejected. The exhibitor sees this reason.</DialogDescription>
        </DialogHeader>
        <Field label="Reason (required)" htmlFor="rejectReason">
          <Textarea id="rejectReason" rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => { onCancel(); setReason(""); }}>Cancel</Button>
          <Button variant="destructive" disabled={busy || !text} onClick={() => onReject(text)}>Reject</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LoginPanel({ eventId, id }: { eventId: string; id: string }) {
  const state = useEventsData(`exl:${eventId}:${id}`, (s) => getExhibitorLogin(eventId, id, s));
  return (
    <EventsData state={state} skeleton="form">
      {(l) => <LoginForm key={l?.email ?? ""} eventId={eventId} id={id} login={l} onSaved={state.reload} />}
    </EventsData>
  );
}

function LoginForm({ eventId, id, login, onSaved }: { eventId: string; id: string; login: ExhibitorLogin | null; onSaved: () => void }) {
  const fmt = useFormat();
  const [form, setForm] = useState({ email: login?.email ?? "", fullName: login?.fullName ?? "", phone: login?.phone ?? "" });
  const { busy, run } = useEventsAction();
  const status = !login ? "No sign-in yet." : login.passwordSet ? "Signed up." : login.invitedAt ? `Invited ${fmt.date(login.invitedAt)}, not signed up yet.` : "Not invited yet.";
  return (
    <Panel title="Exhibitor sign-in" description={`The person who manages this stall in the exhibitor console. ${status}`}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Email (required)" htmlFor="lgEmail"><Input id="lgEmail" type="email" maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Name" htmlFor="lgName"><Input id="lgName" maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
        <Field label="Phone" htmlFor="lgPhone"><Input id="lgPhone" maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
      </div>
      <div className="flex gap-2">
        <Button disabled={busy || !form.email.trim()} onClick={async () => {
          if (await run(() => setExhibitorLogin(eventId, id, { email: form.email.trim(), fullName: form.fullName.trim() || undefined, phone: form.phone.trim() || undefined }), "Sign-in saved")) onSaved();
        }}>Save sign-in</Button>
        {login && !login.passwordSet && <Button variant="outline" disabled={busy} onClick={async () => { if (await run(() => resendExhibitorInvite(eventId, id), "Invitation sent again")) onSaved(); }}>Send invitation again</Button>}
      </div>
    </Panel>
  );
}

function AddTab({ eventId }: { eventId: string }) {
  const blank: AddExhibitorBody = { companyName: "", contactName: "", email: "", phone: "", sendInvite: true, sendForReview: false };
  const [form, setForm] = useState<AddExhibitorBody>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [opts, setOpts] = useState({ sendInvites: true, sendForReview: false });
  const [result, setResult] = useState<ImportResult | null>(null);
  const { busy, run } = useEventsAction();
  const runImport = async (f: File, dryRun: boolean) => {
    const r = await run(() => importExhibitors(eventId, f, { ...opts, dryRun }), dryRun ? undefined : "Imported");
    if (r) { setResult(r); if (!dryRun) setFile(null); }
  };
  const text = (k: "companyName" | "contactName" | "email" | "phone", label: string, type = "text") => (
    <Field label={label} htmlFor={`add-${k}`}><Input id={`add-${k}`} type={type} maxLength={k === "email" ? 254 : 160} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>
  );
  return (
    <div className="space-y-4">
      <Panel title="Add an exhibitor">
        <div className="grid gap-3 md:grid-cols-2">
          {text("companyName", "Company (required)")}{text("contactName", "Contact person")}{text("email", "Email", "email")}{text("phone", "Phone")}
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm"><Switch checked={form.sendInvite} onCheckedChange={(v) => setForm({ ...form, sendInvite: v })} />Email a sign-in invitation</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={form.sendForReview} onCheckedChange={(v) => setForm({ ...form, sendForReview: v })} />Needs review before going live</label>
        </div>
        <Button disabled={busy || !form.companyName.trim()} onClick={async () => {
          const body = { ...form, companyName: form.companyName.trim(), contactName: form.contactName?.trim() || undefined, email: form.email?.trim() || undefined, phone: form.phone?.trim() || undefined };
          if (await run(() => addExhibitor(eventId, body), "Exhibitor added")) setForm(blank);
        }}>Add exhibitor</Button>
      </Panel>
      <Panel title="Import exhibitors" description="An Excel or CSV file with one company per row. The file is checked first; nothing is saved until you import.">
        <Input type="file" accept=".xlsx,.csv" aria-label="Exhibitor file" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setResult(null); }} />
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm"><Switch checked={opts.sendInvites} onCheckedChange={(v) => setOpts({ ...opts, sendInvites: v })} />Email sign-in invitations</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={opts.sendForReview} onCheckedChange={(v) => setOpts({ ...opts, sendForReview: v })} />Needs review before going live</label>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" disabled={busy || !file} onClick={() => file && runImport(file, true)}>Check file</Button>
          <Button disabled={busy || !file || !result?.dryRun} onClick={() => file && runImport(file, false)}>Import</Button>
        </div>
        {result && (
          <div role="status" className="space-y-2">
            <Figures items={[{ label: "Rows", value: result.total }, { label: "New companies", value: result.created }, { label: "Invited", value: result.invited }, { label: "Errors", value: result.errors }]} />
            {result.rows.filter((r) => r.message).slice(0, 30).map((r) => <p key={r.row} className="text-sm text-destructive">Row {r.row} ({r.company}): {r.message}</p>)}
          </div>
        )}
      </Panel>
    </div>
  );
}

function QrTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`exqr:${eventId}`, (s) => getQrCards(eventId, s));
  return (
    <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No QR cards yet. A card is ready once an exhibitor is approved.">
      {(d) => (
        <Panel title="Stall QR cards" description="Visitors scan a stall's code in the app to save the exhibitor and send an enquiry. Download a code to print it at the stall.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.map((r) => <QrCardItem key={r.participationId} card={r} />)}
          </ul>
        </Panel>
      )}
    </EventsData>
  );
}

// The code holds the bare stall token: the Events scanner accepts it (stall_qr.dart), and Events' own scanUrl is on
// the Kaizen host, which ROW never prints (plan E6 / ask A9).
function QrCardItem({ card }: { card: StallQrCard }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(card.token, { errorCorrectionLevel: "M", margin: 2, width: 480 })
      .then((u) => { if (live) setSrc(u); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [card.token]);
  const stall = [card.zone, card.stallNo].filter(Boolean).join(" · ");
  const file = `stall-qr-${(card.stallNo || card.companyName).replace(/[^\w-]+/g, "-")}.png`;
  return (
    <li className="flex break-inside-avoid flex-col items-center gap-2 rounded-lg border p-4 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- a generated data: URL, nothing for next/image to optimise */}
      {src ? <img src={src} alt={`Stall QR code for ${card.companyName}`} className="h-44 w-44" />
        : failed ? <p className="flex h-44 w-44 items-center text-sm text-destructive">Could not draw this code.</p>
        : <Skeleton className="h-44 w-44" />}
      <div>
        <p className="font-medium" data-no-translate>{card.companyName}</p>
        {stall && <p className="text-sm text-muted-foreground">{stall}</p>}
      </div>
      {src && <Button size="sm" variant="outline" asChild><a href={src} download={file}>Download</a></Button>}
    </li>
  );
}
function RemovedTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const state = useEventsData(`exrm:${eventId}`, (s) => getRemoved(eventId, s));
  const { busy, run } = useEventsAction();
  return (
    <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No removed exhibitors.">
      {(d) => (
        <SimpleTable rows={d} rowKey={(r) => r.participationId} columns={[
          { header: "Company", cell: (r) => r.companyName },
          { header: "Stall", cell: (r) => r.stallNo ?? "" },
          { header: "Removed", cell: (r) => `${fmt.date(r.removedAt)}${r.removedBy ? ` by ${r.removedBy}` : ""}` },
          { header: "", cell: (r) => <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await run(() => restoreExhibitor(eventId, r.participationId), "Restored")) state.reload(); }}>Restore</Button> },
        ]} />
      )}
    </EventsData>
  );
}
