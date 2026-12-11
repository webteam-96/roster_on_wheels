"use client";

/**
 * District admin view of the enhanced committees module, in the AG design (fork of club-admin-dashboard/committees/ClubCommittees.tsx). Same API calls and rules as the shared
 * CommitteesWorkspace (district admin keeps that one): tree per Rotary year, move under another committee, private
 * documents and committee email. Only the layout differs: lead, ranked committees, 1/3 list + 2/3 detail.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "@/components/icons";
import { RiDeleteBinLine, RiDownloadLine, RiSendPlaneLine, RiUploadLine } from "@remixicon/react";
import AlertModal from "@/components/AlertModal";
import { withBase } from "@/lib/basePath";
import { AgCard, AgPage, AgPageSkeleton, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { useAgData } from "@/components/ag/useAgData";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { flattenTree, subtreeIds } from "@/components/committees/CommitteesWorkspace";
import { FieldInput, FieldSelect, FieldTextArea } from "@/app/club-admin-dashboard/volunteers/boardFields";
import {
  deleteCommitteePrivateDocument, downloadCommitteePrivateDocument, getCommitteeDetail, getCommitteeMessages,
  getCommitteePrivateDocuments, getCommitteeTree, getRotaryYears, sendCommitteeMessage, setCommitteeParent,
  uploadCommitteePrivateDocument,
  type CommitteeDetail, type CommitteeDocumentRow, type CommitteeMessageRow, type CommitteeNode,
} from "@/services/api";
import { cx } from "@/utils/cx";

const kind = "district" as const;
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function DistrictCommittees({ scopeId }: { scopeId: number }) {
  const years = useAgData("rotary-years", getRotaryYears);
  const [yearId, setYearId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const yearList = years.data ?? [];
  const year = yearId ?? (yearList.find((y) => y.isCurrent) ?? yearList[0])?.id ?? null;
  const tree = useAgData<CommitteeNode[]>(year ? `district-committees:${scopeId}:${year}` : null, () => getCommitteeTree(kind, scopeId, year!));
  const nodes = tree.data;
  const rows = useMemo(() => flattenTree(nodes ?? []), [nodes]);
  const yearLabel = yearList.find((y) => y.id === year)?.yearLabel ?? "";
  const loadError = years.error ? apiMessage(years.error, "Could not load the Rotary years.")
    : tree.error ? apiMessage(tree.error, "Could not load the committees.") : null;

  const move = async (id: number, parentId: number | null) => {
    setBusy(true);
    setMoveError(null);
    try {
      await setCommitteeParent(kind, id, parentId);
      tree.reload();
    } catch (err) {
      setMoveError(apiMessage(err, "Could not move the committee."));
    } finally {
      setBusy(false);
    }
  };

  if (!nodes && !loadError) return <AgPageSkeleton />;
  const all = nodes ?? [];
  const members = all.reduce((s, n) => s + n.memberCount, 0);
  const docs = all.reduce((s, n) => s + n.documentCount, 0);
  const msgs = all.reduce((s, n) => s + n.messageCount, 0);
  const subs = rows.filter((r) => r.depth > 0).length;
  const shown = q.trim() ? rows.filter((r) => r.node.name.toLowerCase().includes(q.trim().toLowerCase())) : rows;
  const ranked = [...all].sort((a, b) => b.memberCount - a.memberCount).slice(0, 8);
  const top = Math.max(1, ...ranked.map((n) => n.memberCount));

  return (
    <AgPage>
      <AgHero
        chips={<>{yearLabel && <HeroChip dot="#4ADE80">RY {yearLabel}</HeroChip>}<HeroChip>District committees</HeroChip></>}
        title="Committees"
        lead="Put committees under other committees to build subcommittees. Documents and messages of a committee are visible only to its members and to the district's administrators."
        action={
          <FieldSelect aria-label="Rotary year" className="w-40" value={year ? String(year) : ""} onChange={(v) => { setYearId(Number(v)); setSelected(null); }}
            options={yearList.map((y) => ({ value: String(y.id), label: y.yearLabel }))} />
        }
      >
        <HeroTile label="Committees" value={all.length} sub={`${all.length - subs} top level`} />
        <HeroTile label="Subcommittees" value={subs} sub="Placed under another committee" />
        <HeroTile label="Seats filled" value={members} sub="Members across all committees" />
        <HeroTile label="Private files" value={docs} sub={`${msgs} committee emails sent`} />
      </AgHero>

      {loadError && <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{loadError}</p></AgCard>}
      {moveError && <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{moveError}</p></AgCard>}

      {all.length === 0 && !loadError ? (
        <AgCard>
          <AgSectionHead title="No committees in this year yet" hint="Committees and their members are edited under District Committee. Once they exist they show here as a tree, with private documents and committee email for each." />
          <a href={withBase("/district-admin-dashboard/district-committee")} className="text-body-medium text-accent-500 underline-offset-2 hover:underline">Open District Committee</a>
        </AgCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <AgCard padded={false} className="self-start overflow-hidden">
            <div className="p-5 pb-3">
              <AgSectionHead title="Committee tree" hint={`${all.length} committees. Pick one to open it.`} />
              <SearchField aria-label="Find a committee" placeholder="Find a committee" value={q} onChange={setQ} />
            </div>
            <ul className="m-0 max-h-[640px] list-none overflow-y-auto p-2 pt-0">
              {shown.map(({ node, depth }) => (
                <li key={node.id}>
                  <button type="button" onClick={() => setSelected(node.id)} aria-current={selected === node.id ? "true" : undefined}
                    className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start",
                      selected === node.id ? "bg-background-secondary-default" : "hover:bg-background-primary-hover")}
                    style={{ paddingInlineStart: 12 + depth * 18 }}>
                    {depth > 0 && <span aria-hidden className="h-4 w-2 shrink-0 border-b border-s border-separator-border" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-medium text-text-primary" data-no-translate>{node.name}</span>
                      <span className="block text-caption-1-medium text-text-tertiary">
                        {node.memberCount} members, {node.documentCount} documents, {node.messageCount} messages
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-4 text-body-regular text-text-secondary">No committee matches that name.</li>}
            </ul>
          </AgCard>

          {selected && nodes ? (
            <CommitteePanel key={selected} id={selected} nodes={nodes} busy={busy} onMove={move} onSelect={setSelected} onChanged={tree.reload} />
          ) : (
            <AgCard className="self-start">
              <AgSectionHead title="Largest committees" hint="Members per committee. Open one to see its members, documents and messages." />
              <div className="flex flex-col gap-4">
                {ranked.map((n) => (
                  <button key={n.id} type="button" onClick={() => setSelected(n.id)} className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-4 gap-y-1.5 text-start sm:grid-cols-[minmax(0,14rem)_1fr_3rem]">
                    <span className="truncate text-body-medium text-text-primary" data-no-translate>{n.name}</span>
                    <span className="order-last col-span-2 sm:order-none sm:col-span-1"><AgProgress value={(n.memberCount / top) * 100} label={`${n.name}: ${n.memberCount} members`} /></span>
                    <span className="text-end text-body-medium tabular-nums text-text-secondary">{n.memberCount}</span>
                  </button>
                ))}
              </div>
            </AgCard>
          )}
        </div>
      )}
    </AgPage>
  );
}

function CommitteePanel({ id, nodes, busy, onMove, onSelect, onChanged }: {
  id: number; nodes: CommitteeNode[]; busy: boolean; onMove: (id: number, parentId: number | null) => void;
  onSelect: (id: number) => void; onChanged: () => void;
}) {
  const [detail, setDetail] = useState<CommitteeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const node = nodes.find((n) => n.id === id);

  useEffect(() => {
    getCommitteeDetail(kind, id).then(setDetail).catch((err) => setError(apiMessage(err, "Could not load the committee.")));
  }, [id]);

  if (error) return <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{error}</p></AgCard>;
  if (!detail) {
    return (
      <AgCard className="flex flex-col gap-3" ariaLabel="Loading committee">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-24 w-full" />
      </AgCard>
    );
  }
  const blocked = subtreeIds(nodes, id);
  const parentValue = node?.parentId != null && nodes.some((n) => n.id === node.parentId) ? String(node.parentId) : "";

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AgCard>
        <nav aria-label="Committee path" className="flex flex-wrap items-center gap-1 text-caption-1-medium text-text-tertiary" data-no-translate>
          {detail.path.map((c, i) => (
            <span key={c.id} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden>/</span>}
              {c.id === detail.id ? <span className="text-text-secondary">{c.name}</span>
                : <button type="button" className="hover:underline" onClick={() => onSelect(c.id)}>{c.name}</button>}
            </span>
          ))}
        </nav>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h2 className="m-0 text-title-2-medium text-text-primary" data-no-translate>{detail.name}</h2>
          {node && (
            <FieldSelect label="Sits under" className="w-full sm:w-72" isDisabled={busy}
              value={parentValue} onChange={(v) => onMove(id, v ? Number(v) : null)}
              options={[{ value: "", label: "Top level" }, ...nodes.filter((n) => !blocked.has(n.id)).map((n) => ({ value: String(n.id), label: `Under ${n.name}` }))]} />
          )}
        </div>
        {detail.children.length > 0 && (
          <p className="m-0 mt-3 text-body-regular text-text-secondary">
            Subcommittees:{" "}
            {detail.children.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                <button type="button" className="text-accent-500 hover:underline" onClick={() => onSelect(c.id)} data-no-translate>{c.name}</button>
              </span>
            ))}
          </p>
        )}
        <div className="mt-5 border-t border-separator-border pt-4">
          <h3 className="m-0 text-body-medium text-text-secondary">Members ({detail.members.length})</h3>
          {detail.members.length === 0 ? (
            <p className="m-0 mt-2 text-body-regular text-text-tertiary">No members yet. Add them under District Committee.</p>
          ) : (
            <ul className="m-0 mt-3 grid list-none gap-3 p-0 sm:grid-cols-2" data-no-translate>
              {detail.members.map((m, i) => (
                <li key={`${m.memberId ?? "x"}-${i}`} className="flex min-w-0 items-center gap-3">
                  <Avatar size="md" color="blue" initials={initials(m.name)} />
                  <span className="min-w-0">
                    <span className="block truncate text-body-medium text-text-primary">{m.name}</span>
                    {m.designation && <span className="block truncate text-caption-1-medium text-text-tertiary">{m.designation}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AgCard>
      <DocumentsCard id={id} onChanged={onChanged} />
      <MessagesCard id={id} onChanged={onChanged} />
    </div>
  );
}

function DocumentsCard({ id, onChanged }: { id: number; onChanged: () => void }) {
  const [docs, setDocs] = useState<CommitteeDocumentRow[] | null>(null);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CommitteeDocumentRow | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setDocs(await getCommitteePrivateDocuments(kind, id));
    } catch (err) {
      setDocs([]);
      setError(apiMessage(err, "Could not load the documents."));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
      onChanged();
    } catch (err) {
      setError(apiMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const upload = () => run(async () => {
    if (!file) return;
    await uploadCommitteePrivateDocument(kind, id, title.trim(), file);
    setTitle("");
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }, "Could not upload the document.");

  const download = async (d: CommitteeDocumentRow) => {
    setError(null);
    try {
      await downloadCommitteePrivateDocument(kind, id, d);
    } catch (err) {
      setError(apiMessage(err, "Could not download the document."));
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Private documents" hint="Visible only to this committee's members and the district's administrators." />
      {docs === null ? (
        <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : docs.length === 0 ? (
        <p className="m-0 rounded-lg border border-dashed border-separator-border p-4 text-body-regular text-text-secondary">No documents yet. Upload minutes, plans or budgets below.</p>
      ) : (
        <AgTable label="Private documents">
          <thead><tr><th className={agTh}>Document</th><th className={agTh}>Uploaded by</th><th className={agTh}>Date</th><th className={cx(agTh, "text-end")}>Size</th><th className={agTh}><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td className={agTd}>
                  <span className="block text-text-primary" data-no-translate>{d.title}</span>
                  <span className="block max-w-64 truncate text-caption-1-medium text-text-tertiary" data-no-translate>{d.originalName}</span>
                </td>
                <td className={cx(agTd, "whitespace-nowrap")} data-no-translate>{d.uploadedByName ?? "Unknown"}</td>
                <td className={cx(agTd, "whitespace-nowrap")}>{fmtDate(d.createdDate)}</td>
                <td className={cx(agTd, "text-end tabular-nums whitespace-nowrap")}>{Math.max(1, Math.round(d.sizeBytes / 1024))} KB</td>
                <td className={cx(agTd, "whitespace-nowrap text-end")}>
                  <Button variant="ghost" size="small" iconOnly leadingIcon={RiDownloadLine} onClick={() => download(d)} aria-label={`Download ${d.title}`} />
                  {d.canDelete && <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy} onClick={() => setRemoving(d)} aria-label={`Remove ${d.title}`} />}
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}

      <div className="mt-5 grid gap-4 border-t border-separator-border pt-5 sm:grid-cols-2">
        <FieldInput label="Title" value={title} maxLength={200} onChange={setTitle} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-body-medium text-text-secondary">File</span>
          <div className="flex min-w-0 items-center gap-3">
            <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()}>Choose file</Button>
            <span className="min-w-0 truncate text-body-regular text-text-secondary" data-no-translate>{file?.name ?? "No file chosen"}</span>
          </div>
          <input ref={fileInput} type="file" className="sr-only" aria-label="File" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <span className="text-caption-1-medium text-text-tertiary">PDF, Word, Excel, PowerPoint, JPG, PNG; up to 20 MB</span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span>{error && <span className="text-body-medium text-status-rose-text" role="alert">{error}</span>}</span>
        <Button type="button" leadingIcon={RiUploadLine} onClick={upload} disabled={busy || !file || !title.trim()}>Upload</Button>
      </div>

      <AlertModal
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Remove document"
        description={removing ? `Remove ${removing.title}?` : ""}
        confirmLabel="Remove"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={() => {
          const target = removing;
          setRemoving(null);
          if (target) run(() => deleteCommitteePrivateDocument(kind, id, target.id), "Could not remove the document.");
        }}
        cancelLabel="Cancel"
        onCancel={() => setRemoving(null)}
      />
    </AgCard>
  );
}

function MessagesCard({ id, onChanged }: { id: number; onChanged: () => void }) {
  const [messages, setMessages] = useState<CommitteeMessageRow[] | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMessages(await getCommitteeMessages(kind, id));
    } catch (err) {
      setMessages([]);
      setError(apiMessage(err, "Could not load the messages."));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendCommitteeMessage(kind, id, subject.trim(), body.trim());
      setSubject("");
      setBody("");
      setNotice("Message sent to the committee. Delivery status updates in the archive.");
      await load();
      onChanged();
    } catch (err) {
      setError(apiMessage(err, "Could not send the message."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Committee email" hint="Sent to every member of this committee through mass email (uses email credits)." />
      <div className="grid gap-4">
        <FieldInput label="Subject" value={subject} maxLength={200} onChange={setSubject} />
        <FieldTextArea label="Message" rows={5} value={body} maxLength={20000} onChange={setBody} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span>
          {error && <span className="text-body-medium text-status-rose-text" role="alert">{error}</span>}
          {notice && <span className="text-body-medium text-status-lime-text" role="status">{notice}</span>}
        </span>
        <Button type="button" leadingIcon={RiSendPlaneLine} onClick={send} disabled={busy || !subject.trim() || !body.trim()}>Send</Button>
      </div>

      <div className="mt-6 border-t border-separator-border pt-4">
        <h3 className="m-0 text-body-medium text-text-secondary">Archive</h3>
        {messages === null ? (
          <div className="mt-2 flex flex-col gap-2" aria-busy="true"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
        ) : messages.length === 0 ? (
          <p className="m-0 mt-2 text-body-regular text-text-tertiary">No messages yet.</p>
        ) : (
          <ul className="m-0 mt-2 list-none divide-y divide-separator-border p-0">
            {messages.map((m) => (
              <li key={m.id} className="py-3">
                <details>
                  <summary className="cursor-pointer">
                    <span className="text-body-medium text-text-primary" data-no-translate>{m.subject}</span>
                    <span className="block text-caption-1-medium text-text-tertiary">
                      <span data-no-translate>{m.sentByName ?? "Unknown"}</span>, {fmtDate(m.createdDate)}, {m.status ?? "Unknown"}
                      {m.totalRecipients > 0 ? `, ${m.sentCount} of ${m.totalRecipients} delivered` : ""}
                    </span>
                  </summary>
                  <p className="m-0 mt-2 whitespace-pre-wrap text-body-regular text-text-secondary" data-no-translate>{m.body}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AgCard>
  );
}
