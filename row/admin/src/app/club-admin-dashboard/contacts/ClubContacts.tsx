"use client";

/**
 * Club admin Contacts and Friends of the club in the AG design. Same API calls, dialogs and rules as the shared
 * ContactsManager (district admin keeps that one); only the layout differs: lead, one toolbar, 2/3 table + 1/3 groups.
 */

import { EMAIL_REGEX } from "@/lib/textInput";
import { useCallback, useEffect, useState } from "react";
import {
  RiAddLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiDownloadLine, RiFileCopyLine, RiPencilLine, RiSendPlaneLine, RiUploadLine,
} from "@remixicon/react";
import {
  getContacts, createContact, updateContact, deleteContact, getContactGroups, createContactGroup,
  renameContactGroup, deleteContactGroup, exportContacts, getClubTags, setContactTags,
  type ClubTag, type Contact, type ContactGroup, type SaveContact,
} from "@/services/api";
import type { PagedResult } from "@/types/member";
import { CONTACT_TYPES, errorText, label } from "@/lib/contacts";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle } from "@/components/icons";
import ContactImportDialog from "@/components/contacts/ContactImportDialog";
import DuplicatesDialog from "@/components/contacts/DuplicatesDialog";
import EventInviteDialog from "@/components/contacts/EventInviteDialog";
import ClubInvitePrompts from "./ClubInvitePrompts";
import MergeHistory from "@/components/contacts/MergeHistory";
import TagChip from "@/components/member-flex/TagChip";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldInput, FieldSelect, FieldTextArea } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { cx } from "@/utils/cx";

const scope = "clubs" as const;
const PAGE_SIZE = 25;
const EMPTY: SaveContact = { name: "", email: "", mobile: "", contactType: "guest", organisation: "", notes: "", groupIds: [] };
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function ClubContacts({ ownerId, friendsOnly = false }: { ownerId: number; friendsOnly?: boolean }) {
  const base = "/club-admin-dashboard/contacts";
  const [data, setData] = useState<PagedResult<Contact> | null>(null);
  const [groups, setGroups] = useState<ContactGroup[] | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState(friendsOnly ? "friend" : "");
  const [dupesOpen, setDupesOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [groupId, setGroupId] = useState(0);
  const [tags, setTags] = useState<ClubTag[]>([]);
  const [tagId, setTagId] = useState(0);
  const [editTags, setEditTags] = useState<number[]>([]);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ id: number | null; form: SaveContact } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Contact | null>(null);
  const [newGroup, setNewGroup] = useState("");
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<ContactGroup | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadContacts = useCallback(() => {
    setData(null);
    getContacts(scope, ownerId, { search: search || undefined, type: type || undefined, groupId: groupId || undefined, tagId: tagId || undefined, page, pageSize: PAGE_SIZE })
      .then(setData)
      .catch((e) => {
        setData({ items: [], totalCount: 0, page: 1, pageSize: PAGE_SIZE, totalPages: 1 });
        setError(errorText(e, "Could not load the contacts."));
      });
  }, [ownerId, search, type, groupId, tagId, page]);
  const loadGroups = useCallback(() => {
    getContactGroups(scope, ownerId).then(setGroups).catch(() => setGroups([]));
  }, [ownerId]);
  useEffect(() => { loadContacts(); }, [loadContacts]);
  useEffect(() => { loadGroups(); }, [loadGroups]);
  useEffect(() => { getClubTags(ownerId).then(setTags).catch(() => setTags([])); }, [ownerId]);

  const refresh = (message: string) => { setSuccess(message); loadContacts(); loadGroups(); };
  const set = (patch: Partial<SaveContact>) => setEditing((e) => e && { ...e, form: { ...e.form, ...patch } });
  const run = async (work: () => Promise<unknown>, done: string, failed: string) => {
    try { await work(); refresh(done); } catch (e) { setError(errorText(e, failed)); }
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.form.name.trim()) { setError("Please enter a name."); return; }
    const email = editing.form.email?.trim();
    if (email && !EMAIL_REGEX.test(email)) { setError("Please enter a valid email address, for example name@example.org."); return; }
    setSaving(true);
    const { id, form } = editing;
    await run(async () => {
      const savedId = id ?? (await createContact(scope, ownerId, form)).id;
      if (id) await updateContact(scope, ownerId, id, form);
      if (tags.length > 0) await setContactTags(ownerId, savedId, editTags);
      setEditing(null);
    }, id ? "Contact updated." : "Contact added.", "Could not save the contact.");
    setSaving(false);
  };

  const download = async (format: "xlsx" | "csv") => {
    setExporting(true);
    try { await exportContacts(scope, ownerId, format, { search: search || undefined, type: type || undefined, groupId: groupId || undefined }); }
    catch (e) { setError(errorText(e, "Could not export the contacts.")); }
    setExporting(false);
  };
  const newContact = () => { setEditTags([]); setEditing({ id: null, form: { ...EMPTY, contactType: friendsOnly ? "friend" : "guest" } }); };
  const editContact = (c: Contact) => {
    setEditTags(c.tagIds ?? []);
    setEditing({ id: c.id, form: { name: c.name, email: c.email ?? "", mobile: c.mobile ?? "", contactType: c.contactType,
      organisation: c.organisation ?? "", notes: c.notes ?? "", groupIds: c.groupIds } });
  };

  const groupName = (id: number) => groups?.find((g) => g.id === id)?.name;
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / PAGE_SIZE)) : 1;
  const filtered = !!(search || groupId || tagId || (!friendsOnly && type));
  const inGroups = (groups ?? []).reduce((s, g) => s + g.contactCount, 0);
  const biggest = Math.max(1, ...(groups ?? []).map((g) => g.contactCount));
  const noun = friendsOnly ? "friend" : "contact";

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#4ADE80">{friendsOnly ? "Friends of the club" : "Contacts"}</HeroChip><HeroChip>Not counted as members</HeroChip></>}
        title={friendsOnly ? "Friends of the club" : "Contacts"}
        lead={friendsOnly
          ? "People who are not members but get your emails and event invites. They are never counted as members, in attendance or in the Rotary.org sync. Pick the Friends list as the recipients in Mass Email or an event invite."
          : "Guests, speakers, sponsors, partners, volunteers and friends who are not members. Groups work as email and event invite lists."}
        action={
          <div className="flex flex-wrap gap-2">
              {friendsOnly ? <ButtonLink variant="secondary" href={base}>All contacts</ButtonLink> : (
                <>
                  <ButtonLink variant="secondary" href={`${base}/friends`}>Friends of the club</ButtonLink>
                  <ButtonLink variant="secondary" href={`/clubs/${ownerId}/rotary-network/potential-members/v2`}>Prospects</ButtonLink>
                </>
              )}
            <Button leadingIcon={RiAddLine} onClick={newContact}>{friendsOnly ? "Add friend" : "Add contact"}</Button>
          </div>
        }
      >
        <HeroTile label={filtered ? "Matching filters" : friendsOnly ? "Friends" : "Contacts"} value={data ? data.totalCount : "-"} sub={filtered ? "With the filters below" : "Everyone on this list"} />
        <HeroTile label="Groups" value={groups ? groups.length : "-"} sub="Email and invite lists" />
        <HeroTile label="Group places" value={groups ? inGroups : "-"} sub="Contacts across all groups" />
        <HeroTile label="Tags" value={tags.length} sub="Club tags you can apply" />
      </AgHero>

      <AgCard className="py-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}>
          <SearchField className="w-full sm:w-72" aria-label="Search contacts by name, email, phone or organisation" placeholder="Name, email, phone, organisation"
            value={searchInput} onChange={setSearchInput} onClear={() => { setPage(1); setSearch(""); }} />
          {!friendsOnly && (
            <FieldSelect aria-label="Type" className="w-full sm:w-44" value={type} onChange={(v) => { setPage(1); setType(v); }}
              options={[{ value: "", label: "All types" }, ...CONTACT_TYPES.map((t) => ({ value: t, label: label(t) }))]} />
          )}
          <FieldSelect aria-label="Group" className="w-full sm:w-44" value={groupId ? String(groupId) : ""} onChange={(v) => { setPage(1); setGroupId(Number(v) || 0); }}
            options={[{ value: "", label: "All groups" }, ...(groups ?? []).map((g) => ({ value: String(g.id), label: g.name }))]} />
          {tags.length > 0 && (
            <FieldSelect aria-label="Tag" className="w-full sm:w-40" value={tagId ? String(tagId) : ""} onChange={(v) => { setPage(1); setTagId(Number(v) || 0); }}
              options={[{ value: "", label: "All tags" }, ...tags.map((t) => ({ value: String(t.id), label: t.name }))]} />
          )}
        </form>
      </AgCard>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AgCard padded={false} className="self-start overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5">
            <AgSectionHead title={friendsOnly ? "Friends" : "People"} hint={data ? `${data.totalCount} ${noun}${data.totalCount === 1 ? "" : "s"}${filtered ? " match the filters" : ""}` : "Loading"} />
            <div className="mb-4 flex flex-wrap gap-2">
              <Button variant="secondary" size="small" leadingIcon={RiSendPlaneLine} onClick={() => setInviteOpen(true)}>Invite to an event</Button>
              {!friendsOnly && <Button variant="secondary" size="small" leadingIcon={RiUploadLine} onClick={() => setImportOpen(true)}>Import</Button>}
              <Button variant="secondary" size="small" leadingIcon={RiDownloadLine} disabled={exporting} onClick={() => download("xlsx")}>Excel</Button>
              <Button variant="secondary" size="small" leadingIcon={RiDownloadLine} disabled={exporting} onClick={() => download("csv")}>CSV</Button>
              <Button variant="secondary" size="small" leadingIcon={RiFileCopyLine} onClick={() => setDupesOpen(true)}>Find duplicates</Button>
            </div>
          </div>
          {data === null ? (
            <div className="flex flex-col gap-3 p-6 pt-0" aria-busy="true">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : data.items.length === 0 ? (
            <div className="m-6 mt-0 rounded-lg border border-dashed border-separator-border p-8">
              <h3 className="m-0 text-headline-semibold text-text-primary">
                {filtered ? `No ${noun}s match these filters` : friendsOnly ? "No friends of the club yet" : "No contacts yet"}
              </h3>
              <p className="m-0 mt-2 max-w-xl text-body-regular text-text-secondary">
                {filtered ? "Clear the search or pick another type, group or tag."
                  : friendsOnly ? "Add one, or set a contact's type to Friend of the club. Friends get your emails and event invites without counting as members."
                    : "Keep guests, speakers, sponsors and partners here, then group them into lists for mass email and event invites. Add one or import a spreadsheet."}
              </p>
              {!filtered && (
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button leadingIcon={RiAddLine} onClick={newContact}>{friendsOnly ? "Add friend" : "Add contact"}</Button>
                  {!friendsOnly && <Button variant="secondary" leadingIcon={RiUploadLine} onClick={() => setImportOpen(true)}>Import a spreadsheet</Button>}
                </div>
              )}
            </div>
          ) : (
            <>
              <AgTable label={friendsOnly ? "Friends of the club" : "Contacts"}>
                <thead>
                  <tr>
                    <th className={agTh}>Name</th><th className={agTh}>Type</th><th className={agTh}>Email</th><th className={agTh}>Phone</th><th className={agTh}>Groups</th>
                    <th className={agTh}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id}>
                      <td className={agTd}>
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar size="md" color="blue" initials={initials(c.name)} />
                          <span className="min-w-0">
                            <span className="block truncate text-text-primary">{c.name}</span>
                            {c.organisation && <span className="block truncate text-caption-1-medium text-text-tertiary">{c.organisation}</span>}
                          </span>
                        </span>
                      </td>
                      <td className={agTd}><Chip variant="caption" color="neutral">{label(c.contactType)}</Chip></td>
                      <td className={cx(agTd, "text-text-secondary")}>{c.email || "-"}</td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{c.mobile || "-"}</td>
                      <td className={cx(agTd, "text-text-secondary")}>
                        {c.groupIds.map(groupName).filter(Boolean).join(", ") || "-"}
                        {!!c.tagIds?.length && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {c.tagIds.map((t) => tags.find((x) => x.id === t)).filter((t): t is ClubTag => !!t).map((t) => <TagChip key={t.id} tag={t} />)}
                          </div>
                        )}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${c.name}`} onClick={() => editContact(c)} />
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${c.name}`} onClick={() => setToDelete(c)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              {totalPages > 1 && (
                <div className="flex justify-center border-t border-separator-border px-6 py-3">
                  <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </div>
              )}
            </>
          )}
        </AgCard>

        <AgCard className="self-start">
          <AgSectionHead title="Groups" hint="Pick a group as the recipients of a mass email or an event invite." />
          <div className="flex flex-col gap-1">
            {groups === null ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />) : groups.map((g) => (
              <div key={g.id} className={cx("rounded-lg px-2 py-2", groupId === g.id && "bg-background-secondary-default")}>
                {renaming?.id === g.id ? (
                  <div className="flex items-center gap-1">
                    <Input aria-label="Group name" autoFocus value={renaming.name} onChange={(v) => setRenaming({ id: g.id, name: v })} className="flex-1" />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiCheckLine} aria-label="Save name"
                      onClick={() => run(() => renameContactGroup(scope, ownerId, g.id, renaming.name).then(() => setRenaming(null)), "Group renamed.", "Could not rename the group.")} />
                    <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label="Cancel" onClick={() => setRenaming(null)} />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1">
                      <button type="button" className="min-w-0 flex-1 truncate text-start text-body-medium text-text-primary"
                        aria-pressed={groupId === g.id} onClick={() => { setPage(1); setGroupId(groupId === g.id ? 0 : g.id); }}>
                        {g.name}
                      </button>
                      <span className="text-body-medium tabular-nums text-text-secondary">{g.contactCount}</span>
                      <Button variant="ghost" size="xs" iconOnly leadingIcon={RiPencilLine} aria-label={`Rename ${g.name}`} onClick={() => setRenaming({ id: g.id, name: g.name })} />
                      {/* the friends list follows the contacts' type, so it is not deleted by hand */}
                      {!g.systemKey && <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${g.name}`} onClick={() => setGroupToDelete(g)} />}
                    </div>
                    <div className="mt-1.5"><AgProgress value={(g.contactCount / biggest) * 100} label={`${g.name}: ${g.contactCount} contacts`} /></div>
                  </>
                )}
              </div>
            ))}
            {groups?.length === 0 && <p className="m-0 py-2 text-body-regular text-text-tertiary">No groups yet. Name one below, then add contacts to it.</p>}
          </div>
          <form className="mt-4 flex items-end gap-2 border-t border-separator-border pt-4" onSubmit={(e) => {
            e.preventDefault();
            if (newGroup.trim()) run(() => createContactGroup(scope, ownerId, newGroup.trim()).then(() => setNewGroup("")), "Group added.", "Could not add the group.");
          }}>
            <Input aria-label="New group" placeholder="New group" maxLength={100} value={newGroup} onChange={setNewGroup} className="flex-1" />
            <Button type="submit" variant="secondary" leadingIcon={RiAddLine} disabled={!newGroup.trim()}>Add</Button>
          </form>
        </AgCard>
      </div>

      {!friendsOnly && <ClubInvitePrompts clubId={ownerId} />}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit contact" : "Add contact"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldInput className="sm:col-span-2" label="Name" isRequired value={editing.form.name} maxLength={200} onChange={(v) => set({ name: v })} />
              <FieldInput label="Email" type="email" value={editing.form.email ?? ""} maxLength={200} onChange={(v) => set({ email: v })} />
              <FieldInput label="Phone" value={editing.form.mobile ?? ""} maxLength={30} onChange={(v) => set({ mobile: v })} />
              <FieldSelect label="Type" value={editing.form.contactType ?? ""} onChange={(v) => set({ contactType: v })}
                options={CONTACT_TYPES.map((t) => ({ value: t, label: label(t) }))} />
              <FieldInput label="Organisation" value={editing.form.organisation ?? ""} maxLength={200} onChange={(v) => set({ organisation: v })} />
              <FieldTextArea className="sm:col-span-2" label="Notes" rows={3} maxLength={1000} value={editing.form.notes ?? ""} onChange={(v) => set({ notes: v })} />
              {!!groups?.some((g) => !g.systemKey) && (
                <div className="flex flex-col gap-2 sm:col-span-2">
                  <Label>Groups</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {groups.filter((g) => !g.systemKey).map((g) => (
                      <Checkbox key={g.id} isSelected={editing.form.groupIds?.includes(g.id) ?? false} onChange={(on) => set({
                        groupIds: on ? [...(editing.form.groupIds ?? []), g.id] : (editing.form.groupIds ?? []).filter((x) => x !== g.id) })}>
                        {g.name}
                      </Checkbox>
                    ))}
                  </div>
                </div>
              )}
              {editing.id && <MergeHistory scope={scope} ownerId={ownerId} contactId={editing.id} />}
              {tags.length > 0 && (
                <div className="flex flex-col gap-2 sm:col-span-2">
                  <Label>Tags</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {tags.map((t) => (
                      <Checkbox key={t.id} isSelected={editTags.includes(t.id)} aria-label={t.name}
                        onChange={(on) => setEditTags((p) => (on ? [...p, t.id] : p.filter((x) => x !== t.id)))}>
                        <TagChip tag={t} />
                      </Checkbox>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={saving} onClick={save}>{saving ? "Saving" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ContactImportDialog open={importOpen} onClose={() => setImportOpen(false)} scope={scope} ownerId={ownerId} groups={groups ?? []}
        onDone={(message) => { setImportOpen(false); refresh(message); }} />
      <EventInviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} scope={scope} ownerId={ownerId} groups={groups ?? []}
        onDone={(message) => { setInviteOpen(false); setSuccess(message); }} />
      <DuplicatesDialog open={dupesOpen} onClose={() => setDupesOpen(false)} scope={scope} ownerId={ownerId}
        onMerged={() => { loadContacts(); loadGroups(); }} />

      <AlertModal open={!!toDelete} onOpenChange={(o) => { if (!o) setToDelete(null); }} icon={AlertTriangle} iconClassName="text-destructive"
        title="Delete contact" description={<>Delete <span className="font-semibold text-foreground">{toDelete?.name}</span>? This removes their details.</>}
        confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={() => { const c = toDelete; setToDelete(null); if (c) run(() => deleteContact(scope, ownerId, c.id), "Contact deleted.", "Could not delete the contact."); }}
        cancelLabel="Cancel" onCancel={() => setToDelete(null)} />
      <AlertModal open={!!groupToDelete} onOpenChange={(o) => { if (!o) setGroupToDelete(null); }} icon={AlertTriangle} iconClassName="text-destructive"
        title="Delete group" description={<>Delete the group <span className="font-semibold text-foreground">{groupToDelete?.name}</span>? Its contacts stay.</>}
        confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={() => {
          const g = groupToDelete; setGroupToDelete(null);
          if (g) run(() => deleteContactGroup(scope, ownerId, g.id).then(() => { if (groupId === g.id) setGroupId(0); }), "Group deleted.", "Could not delete the group.");
        }}
        cancelLabel="Cancel" onCancel={() => setGroupToDelete(null)} />
      <SuccessAlert open={!!success} title="Done" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
