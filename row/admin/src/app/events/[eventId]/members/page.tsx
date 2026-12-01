"use client";

// M10 invite list: people invited to the event, from ROW members or a CSV file, and their invitation links.
// Each link opens the ROW event page (/e/[slug]?invite=); a new link stops the older ones working.

import { FormEvent, useState } from "react";
import { Download, Upload } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import Pagination from "@/components/Pagination";
import ErrorAlert from "@/components/ErrorAlert";
import CopyLink from "@/components/events/CopyLink";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import RowMemberPicker, { type PickedMember } from "@/components/events/RowMemberPicker";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { adminUrl } from "@/lib/basePath";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  addMember, deleteMember, exportMembers, importMembers, listMembers, membersCsv, revokeInvitation, sendInvitation,
  type EventMember, type MemberImportResult, type MemberQuery,
} from "@/lib/events/members";

const PAGE_SIZE = 25;
const INVITE_LABEL: Record<string, string> = { none: "Not invited", live: "Invited", expired: "Link expired", revoked: "Link stopped" };

export default function InviteListPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const [status, setStatus] = useState<MemberQuery["status"]>("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState<"row" | "one" | "csv" | null>(null);
  const [one, setOne] = useState({ name: "", phone: "", email: "" });
  const [imported, setImported] = useState<MemberImportResult | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useEventsData(() => listMembers(event.id, { search: query, status, page, pageSize: PAGE_SIZE }), [event.id, query, status, page]);

  async function run<T>(work: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    try {
      const r = await work();
      list.reload();
      return r;
    } catch (e) {
      setError(eventsErrorMessage(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File) {
    const r = await run(() => importMembers(event.id, file));
    if (r) { setImported(r); setAdding(null); }
  }

  function importRow(picked: PickedMember[]) {
    const withPhone = picked.filter((m) => m.phone);
    if (withPhone.length < picked.length) setError(`${picked.length - withPhone.length} picked members have no phone number in ROW and were left out.`);
    if (withPhone.length) importFile(new File([membersCsv(withPhone)], "row-members.csv", { type: "text/csv" }));
  }

  async function addOne(e: FormEvent) {
    e.preventDefault();
    const r = await run(() => addMember(event.id, { name: one.name.trim(), phone: one.phone.trim(), email: one.email.trim() || undefined }));
    if (r) { setOne({ name: "", phone: "", email: "" }); setAdding(null); }
  }

  async function invite(m: EventMember) {
    const r = await run(() => sendInvitation(event.id, m.id));
    if (r) setLink({ name: m.name, url: adminUrl(`/e/${encodeURIComponent(event.slug)}?invite=${encodeURIComponent(r.token)}`) });
  }

  async function remove(m: EventMember) {
    if (await confirmDialog({ title: "Remove from invite list", message: `Remove ${m.name}? A registration they made stays.`, confirmLabel: "Remove", destructive: true }))
      run(() => deleteMember(event.id, m.id));
  }

  return (
    <>
      {event.registrationVisibility !== "invited_only" && (
        <p className="text-sm text-muted-foreground">Anyone can register for this event. Turn on Invited members only on the overview to limit it to this list.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={adding === "row" ? "default" : "outline"} onClick={() => setAdding(adding === "row" ? null : "row")}>Add from members</Button>
          <Button size="sm" variant={adding === "one" ? "default" : "outline"} onClick={() => setAdding(adding === "one" ? null : "one")}>Add one person</Button>
          <Button size="sm" variant={adding === "csv" ? "default" : "outline"} className="gap-1.5" onClick={() => setAdding(adding === "csv" ? null : "csv")}><Upload className="h-4 w-4" /> Import CSV</Button>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5" disabled={busy}
          onClick={() => run(() => exportMembers(event.id, { search: query, status }, `${event.slug}-invite-list.csv`))}>
          <Download className="h-4 w-4" /> Export
        </Button>
      </div>

      {adding === "row" && (
        <Card><CardContent className="p-5"><RowMemberPicker orgId={event.organizationId} multiple actionLabel="Add to invite list" busy={busy} onPick={importRow} /></CardContent></Card>
      )}
      {adding === "one" && (
        <Card>
          <CardContent className="p-5">
            <form onSubmit={addOne} className="flex flex-wrap gap-2">
              <Input className="max-w-[220px]" placeholder="Name" required value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} aria-label="Name" />
              <Input className="max-w-[180px]" placeholder="Phone" required value={one.phone} onChange={(e) => setOne({ ...one, phone: e.target.value })} aria-label="Phone" />
              <Input className="max-w-[240px]" type="email" placeholder="Email (optional)" value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} aria-label="Email" />
              <Button type="submit" disabled={busy}>Add</Button>
            </form>
          </CardContent>
        </Card>
      )}
      {adding === "csv" && (
        <Card>
          <CardContent className="space-y-2 p-5 text-sm">
            <p>A .csv file with a header row: name, phone, email. At most 5000 rows and 1 MB. People already on the list are skipped.</p>
            <Input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} aria-label="CSV file" />
          </CardContent>
        </Card>
      )}
      {imported && (
        <Card>
          <CardContent className="space-y-1 p-4 text-sm" role="status">
            <p>Added {fmt.number(imported.added)}, skipped {fmt.number(imported.skipped)}{imported.errorCount ? `, ${fmt.number(imported.errorCount)} rows could not be read` : ""}.</p>
            {imported.errors.slice(0, 10).map((er) => <p key={er.row} className="text-destructive">Row {er.row}: {er.message}</p>)}
            <Button size="sm" variant="ghost" onClick={() => setImported(null)}>Close</Button>
          </CardContent>
        </Card>
      )}
      {link && (
        <Card>
          <CardContent className="space-y-2 p-4">
            <p className="text-sm">Invitation link for {link.name}. It works for 30 days; send it to them by email or message.</p>
            <CopyLink url={link.url} label="Invitation link" />
            <Button size="sm" variant="ghost" onClick={() => setLink(null)}>Close</Button>
          </CardContent>
        </Card>
      )}

      <form onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }} className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Name, phone or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search invite list" />
        <NativeSelect className="max-w-[200px]" value={status} onChange={(e) => { setStatus(e.target.value as MemberQuery["status"]); setPage(1); }} aria-label="Registration">
          <option value="">Everyone</option>
          <option value="registered">Registered</option>
          <option value="not_registered">Not registered yet</option>
        </NativeSelect>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      <DataState
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={(list.data?.items.length ?? 0) === 0}
        emptyText={query || status ? "Nobody matches." : "The invite list is empty. Add people from your members or a CSV file."}
      >
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Name</th><th className="p-3 font-medium">Contact</th><th className="p-3 font-medium">Registration</th>
                  <th className="p-3 font-medium">Invitation</th><th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{m.name}</td>
                    <td className="p-3"><div>{m.phone}</div><div className="text-xs text-muted-foreground">{m.email}</div></td>
                    <td className="p-3">{m.registrationReference ?? <span className="text-muted-foreground">Not yet</span>}</td>
                    <td className="p-3">
                      {INVITE_LABEL[m.invitation.status] ?? m.invitation.status}
                      {m.invitation.status === "live" && m.invitation.expiresAt && <div className="text-xs text-muted-foreground">until {fmt.date(m.invitation.expiresAt)}</div>}
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => invite(m)}>{m.invitation.status === "none" ? "Invitation link" : "New link"}</Button>
                        {m.invitation.status === "live" && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => revokeInvitation(event.id, m.id))}>Stop link</Button>}
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(m)}>Remove</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        {list.data && list.data.total > PAGE_SIZE && (
          <Pagination page={page} totalPages={Math.ceil(list.data.total / PAGE_SIZE)} totalCount={list.data.total} pageSize={PAGE_SIZE} onPageChange={setPage} />
        )}
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
