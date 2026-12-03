"use client";

/**
 * Member lists for a club (member flexibility): filter members by tags, profile fields, member type, join date and
 * committee; save a filter as a smart list; export a list as CSV or start a mass email draft to it. Tags and profile
 * fields are managed on the Settings tab. Every filter is checked and run on the server.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import Link from "next/link";
import {
  getClubTags, getProfileFields, getClubCommittees, getSmartLists, previewSmartList, createSmartList, updateSmartList,
  deleteSmartList, exportSmartList, smartListMassEmail,
  type ClubTag, type FieldCondition, type ProfileField, type SmartList, type SmartListFilter, type SmartListMember,
} from "@/services/api";
import type { PagedResult } from "@/types/member";
import { errorText } from "@/lib/contacts";
import { fmtDate } from "@/components/dashboard/formatters";
import { ErrorState, SkeletonRows } from "@/components/row/AppKit";
import { parseDate } from "@internationalized/date";
import {
  RiAddLine, RiArrowDownSLine, RiArrowUpSLine, RiCloseLine, RiDeleteBinLine, RiDownloadLine, RiEdit2Line, RiFilter3Line,
  RiMailLine, RiSaveLine,
} from "@remixicon/react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button as BButton } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Chip } from "@/components/base/badges/chip";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input as BInput } from "@/components/base/input/input";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Select, SelectItem } from "@/components/base/select/select";
import { cx } from "@/utils/cx";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, Loader2 } from "@/components/icons";
import TagChip from "./TagChip";
import MemberProfileDialog from "./MemberProfileDialog";
import TagsAndFieldsSettings from "./TagsAndFieldsSettings";

const PAGE_SIZE = 25;
const OPS: Record<string, { value: string; label: string }[]> = {
  text: [{ value: "eq", label: "is" }, { value: "contains", label: "contains" }],
  number: [{ value: "eq", label: "=" }, { value: "gt", label: "more than" }, { value: "lt", label: "less than" }],
  date: [{ value: "eq", label: "on" }, { value: "before", label: "before" }, { value: "after", label: "after" }],
  choice: [{ value: "eq", label: "is" }],
  yesno: [{ value: "eq", label: "is" }],
};
const ANY_VALUE_OPS = [{ value: "set", label: "has an answer" }, { value: "notset", label: "has no answer" }];

const toggle = (list: number[] | undefined, id: number) => (list ?? []).includes(id) ? (list ?? []).filter((x) => x !== id) : [...(list ?? []), id];

export default function MemberListsManager({ clubId }: { clubId: number }) {
  const [tab, setTab] = useState<"lists" | "settings">("lists");
  const [tags, setTags] = useState<ClubTag[] | null>(null);
  const [fields, setFields] = useState<ProfileField[] | null>(null);
  const [committees, setCommittees] = useState<{ id: number; name: string }[]>([]);
  const [lists, setLists] = useState<SmartList[] | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [draft, setDraft] = useState<SmartListFilter>({});
  const [applied, setApplied] = useState<SmartListFilter>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PagedResult<SmartListMember> | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [current, setCurrent] = useState<SmartList | null>(null);

  const [editing, setEditing] = useState<SmartListMember | null>(null);
  const [nameDialog, setNameDialog] = useState<string | null>(null);
  const [emailDialog, setEmailDialog] = useState<{ subject: string; draftId: number | null } | null>(null);
  const [listToDelete, setListToDelete] = useState<SmartList | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSetup = useCallback(() => {
    setSetupError(null);
    Promise.all([getClubTags(clubId), getProfileFields(clubId), getSmartLists(clubId), getClubCommittees(clubId)])
      .then(([tg, fl, sl, cm]) => { setTags(tg); setFields(fl); setLists(sl); setCommittees(cm); })
      .catch((e) => { setTags([]); setFields([]); setLists([]); setSetupError(errorText(e, "Could not load tags, fields and lists.")); });
  }, [clubId]);
  useEffect(() => { loadSetup(); }, [loadSetup]);

  const loadMembers = useCallback(() => {
    setData(null); setDataError(null);
    previewSmartList(clubId, applied, page, PAGE_SIZE)
      .then(setData)
      .catch((e) => { setData({ items: [], totalCount: 0, page: 1, pageSize: PAGE_SIZE, totalPages: 1 }); setDataError(errorText(e, "Could not load the members.")); });
  }, [clubId, applied, page]);
  useEffect(() => { loadMembers(); }, [loadMembers]);

  const apply = (f: SmartListFilter) => { setPage(1); setApplied(f); };
  const setD = (patch: Partial<SmartListFilter>) => setDraft((d) => ({ ...d, ...patch }));
  const setCond = (i: number, patch: Partial<FieldCondition>) =>
    setD({ fields: (draft.fields ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const done = (message: string) => { setSuccess(message); loadSetup(); loadMembers(); };
  const run = async (work: () => Promise<unknown>, ok: string, failed: string) => {
    setBusy(true);
    try { await work(); done(ok); return true; } catch (e) { setError(errorText(e, failed)); return false; } finally { setBusy(false); }
  };

  const openList = (l: SmartList) => { setCurrent(l); setDraft(l.filter); apply(l.filter); };
  const clear = () => { setCurrent(null); setDraft({}); apply({}); };

  const saveAsNew = async (name: string) => {
    let id = 0;
    const ok = await run(async () => { id = (await createSmartList(clubId, { name, filter: draft })).id; }, "List saved.", "Could not save the list.");
    if (ok) { setNameDialog(null); setCurrent({ id, name, filter: draft, createdDate: "", modifiedDate: null }); apply(draft); }
  };
  const saveCurrent = () => current && run(() => updateSmartList(clubId, current.id, { name: current.name, filter: draft }).then(() => apply(draft)),
    "List updated.", "Could not update the list.");

  const download = async (l: SmartList) => {
    try {
      const blob = await exportSmartList(clubId, l.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `${l.name.replace(/[^\w -]/g, "").trim() || "list"}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(errorText(e, "Could not export the list.")); }
  };

  const createDraft = async () => {
    if (!current || !emailDialog) return;
    setBusy(true);
    try {
      const r = await smartListMassEmail(clubId, current.id, { subject: emailDialog.subject.trim() || undefined });
      setEmailDialog({ ...emailDialog, draftId: r.massEmailId });
    } catch (e) { setError(errorText(e, "Could not create the email draft.")); } finally { setBusy(false); }
  };

  const tagById = (id: number) => tags?.find((x) => x.id === id);
  const fieldById = (id: number) => fields?.find((x) => x.id === id);
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / PAGE_SIZE)) : 1;
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);

  const conditionCount = (f: SmartListFilter) =>
    (f.search ? 1 : 0) + (f.memberType ? 1 : 0) + (f.joinedFrom || f.joinedTo ? 1 : 0) + (f.tagIds?.length ? 1 : 0)
    + (f.subGroupIds?.length ? 1 : 0) + (f.fields?.length ?? 0);
  const fieldLabel = "mb-1.5 block text-body-medium text-text-secondary";

  return (
    <div className="flex w-full flex-col gap-5">
      <AgHero
        chips={<><HeroChip>Member lists</HeroChip>{current && <HeroChip dot="#4ADE80">{current.name}</HeroChip>}</>}
        title="Member Lists"
        lead="Filter members, save the filter as a list, then export it or email it."
        action={
          <SegmentedControl aria-label="Member lists view" selectedKeys={[tab]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k) startTransition(() => setTab(k as "lists" | "settings")); }}>
            <SegmentedControlItem id="lists">Lists</SegmentedControlItem>
            <SegmentedControlItem id="settings">Tags and fields</SegmentedControlItem>
          </SegmentedControl>
        }
      >
        <HeroTile label="Members matching" value={data ? data.totalCount : "-"} sub={current ? "In this saved list" : "With the current filter"} />
        <HeroTile label="Saved lists" value={lists ? lists.length : "-"} sub="Ready to export or email" />
        <HeroTile label="Tags" value={tags ? tags.length : "-"} sub="To group members" />
        <HeroTile label="Profile fields" value={fields ? fields.length : "-"} sub="Extra details per member" />
      </AgHero>

      {setupError && <ErrorState message={setupError} onRetry={loadSetup} retryLabel="Try again" />}

      <AgTabSwap id={tab}>
      {tab === "settings" ? (
        <TagsAndFieldsSettings clubId={clubId} tags={tags} fields={fields} onChanged={done} onError={setError} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <AgCard padded={false} className="lg:col-span-4 xl:col-span-3">
            <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
              <h2 className="m-0 text-headline-semibold text-text-primary">Saved lists</h2>
              {lists && lists.length > 0 && <Chip variant="caption" color="soft">{lists.length}</Chip>}
            </div>
            {lists === null ? <div className="px-5 pb-5"><SkeletonRows rows={3} /></div> : lists.length === 0 ? (
              <div className="mx-5 mb-5 rounded-2lg border border-dashed border-border-button-default bg-background-secondary-default p-5">
                <p className="m-0 text-body-medium text-text-primary">No saved lists yet</p>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">Set a filter, then choose Save as list. Saved lists can be exported or emailed.</p>
              </div>
            ) : (
              <ul className="m-0 list-none border-t border-separator-border p-0">
                {lists.map((l) => {
                  const active = current?.id === l.id;
                  const n = conditionCount(l.filter);
                  return (
                    <li key={l.id} className={cx("flex items-center gap-1 border-b border-separator-border pr-2 last:border-b-0", active && "bg-background-secondary-default")}>
                      <button type="button" onClick={() => openList(l)} aria-current={active ? "true" : undefined}
                        className="min-w-0 flex-1 cursor-pointer px-5 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                        <span className={cx("block truncate text-body-medium", active ? "text-accent-700" : "text-text-primary")}>{l.name}</span>
                        <span className="block truncate text-caption-1-medium text-text-tertiary">
                          {n === 0 ? "All members" : `${n} condition${n === 1 ? "" : "s"}`}
                          {(l.modifiedDate || l.createdDate) ? `, updated ${fmtDate((l.modifiedDate || l.createdDate)!)}` : ""}
                        </span>
                      </button>
                      <BButton variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${l.name}`} onClick={() => setListToDelete(l)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </AgCard>

          <div className="flex min-w-0 flex-col gap-4 lg:col-span-8 xl:col-span-9">
            <AgCard>
              <AgSectionHead title={current ? current.name : "Filter members"}
                hint={current ? "Saved list. Change the filter and choose Update list to keep it." : "Every part of the filter must match."}
                action={(current || Object.keys(applied).length > 0) ? <BButton variant="secondary" size="small" leadingIcon={RiCloseLine} onClick={clear}>Clear</BButton> : undefined} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-12">
                <div className="sm:col-span-2 xl:col-span-4">
                  <span className={fieldLabel} id="f-search-l">Name or email</span>
                  <SearchField aria-labelledby="f-search-l" placeholder="Search members" value={draft.search ?? ""} maxLength={100}
                    onChange={(v) => setD({ search: v || undefined })} onSubmit={() => apply(draft)} />
                </div>
                <div className="xl:col-span-3">
                  <Select label="Member type" className="w-full" selectedKey={draft.memberType || "all"}
                    onSelectionChange={(k) => setD({ memberType: (k === "all" || k == null ? undefined : String(k)) as SmartListFilter["memberType"] })}>
                    <SelectItem id="all" textValue="All members">All members</SelectItem>
                    <SelectItem id="active" textValue="Active">Active</SelectItem>
                    <SelectItem id="honorary" textValue="Honorary">Honorary</SelectItem>
                  </Select>
                </div>
                <div className="xl:col-span-5">
                  <span className={fieldLabel}>Joined between</span>
                  <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
                    <DatePicker aria-label="Joined from" className="min-w-0 flex-1" value={draft.joinedFrom ? parseDate(draft.joinedFrom) : null}
                      onChange={(d) => setD({ joinedFrom: d ? d.toString() : undefined })} />
                    <span className="hidden text-body-medium text-text-tertiary sm:inline">to</span>
                    <DatePicker aria-label="Joined to" className="min-w-0 flex-1" value={draft.joinedTo ? parseDate(draft.joinedTo) : null}
                      onChange={(d) => setD({ joinedTo: d ? d.toString() : undefined })} />
                    {(draft.joinedFrom || draft.joinedTo) && (
                      <BButton variant="ghost" size="xs" iconOnly leadingIcon={RiCloseLine} aria-label="Clear join dates"
                        onClick={() => setD({ joinedFrom: undefined, joinedTo: undefined })} />
                    )}
                  </div>
                </div>
              </div>

              {!!tags?.length && (
                <div className="mt-5 border-t border-separator-border pt-5">
                  <div className="mb-2 flex flex-wrap items-center gap-3">
                    <span className="text-body-medium text-text-secondary">Tags</span>
                    <Select aria-label="Tag match" size="sm" selectedKey={draft.tagMode ?? "any"}
                      onSelectionChange={(k) => { if (k != null) setD({ tagMode: String(k) as "any" | "all" }); }}>
                      <SelectItem id="any" textValue="any of these">any of these</SelectItem>
                      <SelectItem id="all" textValue="all of these">all of these</SelectItem>
                    </Select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tg) => {
                      const on = draft.tagIds?.includes(tg.id) ?? false;
                      return (
                        <button key={tg.id} type="button" aria-pressed={on} onClick={() => setD({ tagIds: toggle(draft.tagIds, tg.id) })}
                          className={cx("cursor-pointer rounded-md p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", on ? "ring-2 ring-accent-500" : "opacity-70")}>
                          <TagChip tag={tg} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {committees.length > 0 && (
                <div className="mt-5 border-t border-separator-border pt-5">
                  <CommitteePicker committees={committees} selected={draft.subGroupIds ?? []}
                    onChange={(ids) => setD({ subGroupIds: ids.length ? ids : undefined })} />
                </div>
              )}

              {!!fields?.length && (
                <div className="mt-5 border-t border-separator-border pt-5">
                  <p className="m-0 mb-2 text-body-medium text-text-secondary">Profile fields</p>
                  <div className="flex flex-col gap-2">
                    {(draft.fields ?? []).map((c, i) => {
                      const f = fieldById(c.fieldId);
                      const ops = [...(f ? OPS[f.fieldType] : []), ...ANY_VALUE_OPS];
                      const needsValue = c.op !== "set" && c.op !== "notset";
                      return (
                        <div key={i} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto]">
                          <Select aria-label="Field" className="w-full" selectedKey={String(c.fieldId)}
                            onSelectionChange={(k) => { if (k != null) setCond(i, { fieldId: Number(k), op: "eq", value: "" }); }}>
                            {[...(!f ? [{ id: c.fieldId, label: "Deleted field" }] : []), ...fields].map((x) => (
                              <SelectItem key={x.id} id={String(x.id)} textValue={x.label}>{x.label}</SelectItem>
                            ))}
                          </Select>
                          <Select aria-label="Condition" className="w-full" selectedKey={c.op} onSelectionChange={(k) => { if (k != null) setCond(i, { op: String(k) }); }}>
                            {ops.map((o) => <SelectItem key={o.value} id={o.value} textValue={o.label}>{o.label}</SelectItem>)}
                          </Select>
                          {needsValue && f ? (f.fieldType === "choice" || f.fieldType === "yesno" ? (
                            <Select aria-label="Value" className="w-full" placeholder="Pick" selectedKey={c.value || null}
                              onSelectionChange={(k) => setCond(i, { value: k == null ? "" : String(k) })}>
                              {(f.fieldType === "yesno" ? ["yes", "no"] : f.options).map((o) => (
                                <SelectItem key={o} id={o} textValue={o}>{f.fieldType === "yesno" ? (o === "yes" ? "Yes" : "No") : o}</SelectItem>
                              ))}
                            </Select>
                          ) : f.fieldType === "date" ? (
                            <DatePicker aria-label="Value" className="w-full" value={c.value ? safeDate(c.value) : null}
                              onChange={(d) => setCond(i, { value: d ? d.toString() : "" })} />
                          ) : (
                            <BInput aria-label="Value" type={f.fieldType === "number" ? "number" : "text"} value={c.value ?? ""}
                              onChange={(v) => setCond(i, { value: v })} />
                          )) : <span />}
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label="Remove condition"
                            onClick={() => setD({ fields: (draft.fields ?? []).filter((_, j) => j !== i) })} />
                        </div>
                      );
                    })}
                    <div>
                      <BButton variant="ghost" size="small" leadingIcon={RiAddLine}
                        onClick={() => setD({ fields: [...(draft.fields ?? []), { fieldId: fields[0].id, op: "eq", value: "" }] })}>
                        Add field condition
                      </BButton>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-separator-border pt-5">
                <div className="flex flex-wrap gap-2">
                  {current && <BButton variant="secondary" size="small" leadingIcon={RiDownloadLine} onClick={() => download(current)}>Export CSV</BButton>}
                  {current && <BButton variant="secondary" size="small" leadingIcon={RiMailLine} onClick={() => setEmailDialog({ subject: current.name, draftId: null })}>Email this list</BButton>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {current && <BButton variant="secondary" size="small" leadingIcon={RiSaveLine} disabled={busy} onClick={saveCurrent}>Update list</BButton>}
                  <BButton variant="secondary" size="small" leadingIcon={RiSaveLine} onClick={() => setNameDialog("")}>Save as list</BButton>
                  <BButton variant="primary" size="small" leadingIcon={RiFilter3Line} onClick={() => apply(draft)} disabled={!dirty}>Apply filter</BButton>
                </div>
              </div>
            </AgCard>

            <AgCard>
              <AgSectionHead title="Members" hint={data ? `${data.totalCount} member${data.totalCount === 1 ? "" : "s"} match${data.totalCount === 1 ? "es" : ""} this filter${totalPages > 1 ? `, showing ${(page - 1) * PAGE_SIZE + 1} to ${Math.min(page * PAGE_SIZE, data.totalCount)}` : ""}` : "Loading"} />
              {dataError ? <ErrorState message={dataError} onRetry={loadMembers} retryLabel="Try again" />
                : data === null ? <SkeletonRows rows={6} /> : data.items.length === 0 ? (
                  <div className="rounded-2lg border border-dashed border-border-button-default bg-background-secondary-default px-6 py-10 text-center">
                    <p className="m-0 text-body-medium text-text-primary">No members match this filter</p>
                    <p className="m-0 mt-1 text-body-regular text-text-secondary">Loosen a condition or choose Clear to see every member.</p>
                  </div>
                ) : (
                <>
                  <AgTable label="Members">
                    <thead>
                      <tr>
                        <th scope="col" className={agTh}>Member</th>
                        <th scope="col" className={agTh}>Joined</th>
                        <th scope="col" className={agTh}>Tags</th>
                        <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((m) => (
                        <tr key={m.memberId}>
                          <td className={agTd}>
                            <div className="flex min-w-[220px] items-center gap-3">
                              <Avatar size="md" color={m.isHonorary ? "lime" : "blue"} initials={initials(m.name)} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-body-medium text-text-primary">{m.name}</span>
                                  {m.isHonorary && <Chip variant="caption" color="lime">Honorary</Chip>}
                                </div>
                                <div className="truncate text-caption-1-medium text-text-tertiary">{m.email ?? "No email"}</div>
                              </div>
                            </div>
                          </td>
                          <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{m.joinedDate ? fmtDate(m.joinedDate) : "-"}</td>
                          <td className={agTd}>
                            <div className="flex flex-wrap gap-1">
                              {m.tagIds.map(tagById).filter((x): x is ClubTag => !!x).map((x) => <TagChip key={x.id} tag={x} />)}
                            </div>
                          </td>
                          <td className={cx(agTd, "text-end")}>
                            <BButton variant="ghost" size="xs" iconOnly leadingIcon={RiEdit2Line} aria-label={`Edit tags and fields of ${m.name}`} onClick={() => setEditing(m)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </AgTable>
                  {totalPages > 1 && (
                    <div className="mt-4">
                      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </div>
                  )}
                </>
              )}
            </AgCard>
          </div>
        </div>
      )}
      </AgTabSwap>

      <MemberProfileDialog clubId={clubId} member={editing} tags={tags ?? []} onClose={() => setEditing(null)}
        onSaved={(message) => { setEditing(null); done(message); }} />

      <Dialog open={nameDialog !== null} onOpenChange={(o) => { if (!o) setNameDialog(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Save as a list</DialogTitle></DialogHeader>
          <div className="space-y-1"><Label htmlFor="list-name">List name</Label>
            <Input id="list-name" value={nameDialog ?? ""} maxLength={100} onChange={(e) => setNameDialog(e.target.value)} /></div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNameDialog(null)}>Cancel</Button>
            <Button className="bg-azure text-white hover:bg-mint-ink" disabled={busy || !nameDialog?.trim()} onClick={() => saveAsNew(nameDialog!.trim())}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!emailDialog} onOpenChange={(o) => { if (!o) setEmailDialog(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Email this list</DialogTitle></DialogHeader>
          {emailDialog?.draftId ? (
            <div className="space-y-3 text-sm text-slate-700">
              <p>A mass email draft addressed to the list&apos;s current members is ready. Write the message and send it from Mass Email.</p>
              <Link href="/club-admin-dashboard/communication?tab=massemail" className="inline-flex h-9 items-center rounded-full bg-azure px-4 font-medium text-white hover:bg-mint-ink">
                Open Mass Email
              </Link>
            </div>
          ) : (
            <div className="space-y-1"><Label htmlFor="email-subject">Subject</Label>
              <Input id="email-subject" value={emailDialog?.subject ?? ""} maxLength={200}
                onChange={(e) => emailDialog && setEmailDialog({ ...emailDialog, subject: e.target.value })} />
              <p className="text-xs text-slate-500">Recipients are the members on the list right now. Nothing is sent yet.</p>
            </div>
          )}
          <DialogFooter>
            {emailDialog?.draftId ? <Button variant="outline" onClick={() => setEmailDialog(null)}>Close</Button> : (
              <>
                <Button variant="outline" onClick={() => setEmailDialog(null)}>Cancel</Button>
                <Button className="bg-azure text-white hover:bg-mint-ink" disabled={busy} onClick={createDraft}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create draft
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal open={!!listToDelete} onOpenChange={(o) => { if (!o) setListToDelete(null); }} icon={AlertTriangle} iconClassName="text-destructive"
        title="Delete list" description={<>Delete the list <span className="font-semibold text-foreground">{listToDelete?.name}</span>? Members are not changed.</>}
        confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={() => {
          const l = listToDelete; setListToDelete(null);
          if (l) run(() => deleteSmartList(clubId, l.id).then(() => { if (current?.id === l.id) clear(); }), "List deleted.", "Could not delete the list.");
        }}
        cancelLabel="Cancel" onCancel={() => setListToDelete(null)} />
      <SuccessAlert open={!!success} title="Done" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const safeDate = (v: string) => { try { return parseDate(v.slice(0, 10)); } catch { return null; } };

/** Committees as a searchable multi-select: chosen ones show as removable chips; the full list opens on demand. */
function CommitteePicker({ committees, selected, onChange }: {
  committees: { id: number; name: string }[]; selected: number[]; onChange: (ids: number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chosen = committees.filter((c) => selected.includes(c.id));
  const shown = committees.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-medium text-text-secondary">
          Committees <span className="text-text-tertiary">(member is on any of them)</span>
        </span>
        <BButton variant="secondary" size="small" trailingIcon={open ? RiArrowUpSLine : RiArrowDownSLine} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Close list" : `Choose committees (${committees.length})`}
        </BButton>
      </div>
      {chosen.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {chosen.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1 rounded-md bg-background-secondary-default py-1 ps-2 pe-1 text-body-medium text-text-primary">
              {c.name}
              <button type="button" aria-label={`Remove ${c.name}`} onClick={() => onChange(selected.filter((x) => x !== c.id))}
                className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-foreground-icon-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiCloseLine className="size-4" aria-hidden />
              </button>
            </span>
          ))}
          <BButton variant="ghost" size="xs" onClick={() => onChange([])}>Clear all</BButton>
        </div>
      ) : !open && <p className="m-0 text-body-regular text-text-tertiary">Any committee</p>}
      {open && (
        <div className="mt-3 rounded-2lg border border-border-button-default">
          <div className="border-b border-separator-border p-3">
            <SearchField aria-label="Search committees" placeholder="Search committees" value={q} onChange={setQ} />
          </div>
          <div className="grid max-h-64 grid-cols-1 gap-x-4 gap-y-2 overflow-y-auto p-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.length === 0 ? <p className="m-0 text-body-regular text-text-tertiary">No committee matches.</p> : shown.map((c) => (
              <Checkbox key={c.id} isSelected={selected.includes(c.id)} onChange={() => onChange(toggle(selected, c.id))}>{c.name}</Checkbox>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
