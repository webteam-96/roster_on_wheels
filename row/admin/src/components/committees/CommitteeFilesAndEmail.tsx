"use client";

/**
 * Private documents and committee email of one committee: a club committee, a district committee group or one of its
 * sub-groups. The API checks every call against the committee itself. `readOnly` hides the upload and compose forms
 * (an admin looking at a Rotary year they do not hold).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle } from "@/components/icons";
import { RiDeleteBinLine, RiDownloadLine, RiSendPlaneLine, RiUploadLine } from "@remixicon/react";
import AlertModal from "@/components/AlertModal";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { FieldInput, FieldTextArea } from "@/app/club-admin-dashboard/volunteers/boardFields";
import {
  deleteCommitteePrivateDocument, downloadCommitteePrivateDocument, getCommitteeMessages, getCommitteePrivateDocuments,
  sendCommitteeMessage, uploadCommitteePrivateDocument,
  type CommitteeDocumentRow, type CommitteeKind, type CommitteeMessageRow,
} from "@/services/api";
import { cx } from "@/utils/cx";

interface CardProps { kind: CommitteeKind; id: number; readOnly?: boolean; onChanged?: () => void }

export default function CommitteeFilesAndEmail(props: CardProps) {
  return (
    <>
      <DocumentsCard {...props} />
      <MessagesCard {...props} />
    </>
  );
}

function DocumentsCard({ kind, id, readOnly, onChanged }: CardProps) {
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
  }, [kind, id]);

  useEffect(() => { load(); }, [load]);

  const run = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
      onChanged?.();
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
      <AgSectionHead title="Private documents" hint={`Visible only to this committee's members and the ${kind === "club" ? "club" : "district"}'s administrators.`} />
      {docs === null ? (
        <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : docs.length === 0 ? (
        <p className="m-0 rounded-lg border border-dashed border-separator-border p-4 text-body-regular text-text-secondary">{readOnly ? "No documents yet." : "No documents yet. Upload minutes, plans or budgets below."}</p>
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
                  {d.canDelete && !readOnly && <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy} onClick={() => setRemoving(d)} aria-label={`Remove ${d.title}`} />}
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}

      {!readOnly && (
        <>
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
        </>
      )}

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

function MessagesCard({ kind, id, readOnly, onChanged }: CardProps) {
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
  }, [kind, id]);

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
      onChanged?.();
    } catch (err) {
      setError(apiMessage(err, "Could not send the message."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Committee email" hint="Sent to every member of this committee through mass email (uses email credits)." />
      {!readOnly && (
        <>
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
        </>
      )}

      <div className={cx(!readOnly && "mt-6 border-t border-separator-border pt-4")}>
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
