"use client";

// M10 invite list: people invited to the event, from ROW members or a CSV file, and their invitation links.
// Each link opens the ROW event page (/e/[slug]?invite=); a new link stops the older ones working.

import { FormEvent, useState } from "react";
import { Download, Upload } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { EventHero } from "@/components/events/EventHero";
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

  const items = list.data?.items ?? [];
  const tiles = [
    { label: query || status ? "Matching" : "On the list", value: list.data ? list.data.total : "..." },
    { label: "Registered", value: list.data ? items.filter((m) => m.registrationReference).length : "...", sub: list.data && list.data.total > items.length ? "On this page" : undefined },
    { label: "Invitation live", value: list.data ? items.filter((m) => m.invitation.status === "live").length : "...", sub: list.data && list.data.total > items.length ? "On this page" : undefined },
    { label: "Registration", value: event.registrationVisibility === "invited_only" ? "Invited only" : "Open to all" },
  ];
  const panel = (title: string, hint: string, body: React.ReactNode) => (
    <AgCard><AgSectionHead title={title} hint={hint} action={<Button size="small" variant="ghost" onClick={() => setAdding(null)}>Close</Button>} />{body}</AgCard>
  );

  return (
    <AgPage>
      <EventHero
        section="Invite list"
        lead={event.registrationVisibility === "invited_only"
          ? "Only the people on this list can register. Send each one their invitation link."
          : "Anyone can register for this event. Turn on Invited members only on the overview to limit it to this list."}
        action={<>
          <Button size="small" variant={adding === "row" ? "primary" : "secondary"} aria-pressed={adding === "row"} onClick={() => setAdding(adding === "row" ? null : "row")}>Add from members</Button>
          <Button size="small" variant={adding === "one" ? "primary" : "secondary"} aria-pressed={adding === "one"} onClick={() => setAdding(adding === "one" ? null : "one")}>Add one person</Button>
          <Button size="small" variant={adding === "csv" ? "primary" : "secondary"} aria-pressed={adding === "csv"} leadingIcon={Upload} onClick={() => setAdding(adding === "csv" ? null : "csv")}>Import CSV</Button>
        </>}
        tiles={tiles}
      />

      {adding === "row" && panel("Add from members", "Pick ROW members. Members without a phone number are left out.",
        <RowMemberPicker orgId={event.organizationId} multiple actionLabel="Add to invite list" busy={busy} onPick={importRow} />)}
      {adding === "one" && panel("Add one person", "Name and phone are needed; email is optional.",
        <form onSubmit={addOne} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <Input placeholder="Name" required value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} aria-label="Name" />
          <Input placeholder="Phone" required value={one.phone} onChange={(e) => setOne({ ...one, phone: e.target.value })} aria-label="Phone" />
          <Input type="email" placeholder="Email (optional)" value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} aria-label="Email" />
          <Button type="submit" size="small" disabled={busy}>Add</Button>
        </form>)}
      {adding === "csv" && panel("Import a CSV file", "A .csv file with a header row: name, phone, email. At most 5000 rows and 1 MB. People already on the list are skipped.",
        <Input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} aria-label="CSV file" />)}
      {imported && (
        <AgCard ariaLabel="Import result">
          <div role="status" className="space-y-1 text-body-medium text-text-primary">
            <p className="m-0">Added {fmt.number(imported.added)}, skipped {fmt.number(imported.skipped)}{imported.errorCount ? `, ${fmt.number(imported.errorCount)} rows could not be read` : ""}.</p>
            {imported.errors.slice(0, 10).map((er) => <p key={er.row} className="m-0 text-text-error-primary">Row {er.row}: {er.message}</p>)}
          </div>
          <div className="mt-3 flex justify-end"><Button size="small" variant="ghost" onClick={() => setImported(null)}>Close</Button></div>
        </AgCard>
      )}
      {link && (
        <AgCard ariaLabel="Invitation link">
          <AgSectionHead title={`Invitation link for ${link.name}`} hint="It works for 30 days; send it to them by email or message." action={<Button size="small" variant="ghost" onClick={() => setLink(null)}>Close</Button>} />
          <CopyLink url={link.url} label="Invitation link" />
        </AgCard>
      )}

      <AgCard>
        <AgSectionHead
          title="People on the list"
          hint={`${PAGE_SIZE} a page. A new invitation link stops the older ones working.`}
          action={<Button size="small" variant="secondary" leadingIcon={Download} disabled={busy}
            onClick={() => run(() => exportMembers(event.id, { search: query, status }, `${event.slug}-invite-list.csv`))}>Export</Button>}
        />
        <form onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }} className="mb-4 flex flex-wrap items-center gap-2">
          <SearchField className="w-72 max-w-full" placeholder="Name, phone or email" value={search} onChange={setSearch} aria-label="Search invite list" />
          <NativeSelect className="max-w-[200px]" value={status} onChange={(e) => { setStatus(e.target.value as MemberQuery["status"]); setPage(1); }} aria-label="Registration">
            <option value="">Everyone</option>
            <option value="registered">Registered</option>
            <option value="not_registered">Not registered yet</option>
          </NativeSelect>
          <Button type="submit" size="small" variant="secondary">Search</Button>
        </form>
        <DataState
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          empty={items.length === 0}
          emptyText={query || status ? "Nobody matches." : "The invite list is empty. Add people from your members or a CSV file."}
        >
          <AgTable label="Invite list">
            <thead>
              <tr>
                <th className={agTh}>Name</th><th className={agTh}>Contact</th><th className={agTh}>Registration</th>
                <th className={agTh}>Invitation</th><th className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id}>
                  <td className={agTd}>{m.name}</td>
                  <td className={agTd}><div>{m.phone}</div><div className="text-caption-1-medium text-text-secondary">{m.email}</div></td>
                  <td className={agTd}>{m.registrationReference ?? <span className="text-text-secondary">Not yet</span>}</td>
                  <td className={agTd}>
                    {INVITE_LABEL[m.invitation.status] ?? m.invitation.status}
                    {m.invitation.status === "live" && m.invitation.expiresAt && <div className="text-caption-1-medium text-text-secondary">until {fmt.date(m.invitation.expiresAt)}</div>}
                  </td>
                  <td className={agTd}>
                    <div className="flex justify-end gap-2">
                      <Button size="small" variant="secondary" disabled={busy} onClick={() => invite(m)}>{m.invitation.status === "none" ? "Invitation link" : "New link"}</Button>
                      {m.invitation.status === "live" && <Button size="small" variant="ghost" disabled={busy} onClick={() => run(() => revokeInvitation(event.id, m.id))}>Stop link</Button>}
                      <Button size="small" variant="ghost" disabled={busy} onClick={() => remove(m)}>Remove</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
          {list.data && list.data.total > PAGE_SIZE && (
            <div className="mt-4">
              <Pagination page={page} totalPages={Math.ceil(list.data.total / PAGE_SIZE)} totalCount={list.data.total} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          )}
        </DataState>
      </AgCard>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
