"use client";

/**
 * Club Admin Dashboard › Grants › one application: the form while the club may change it, files, the next step
 * (submit, send information, resubmit, final report, cancel) and the history. Flagged module "grants".
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiArrowLeftLine, RiUploadLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import ErrorAlert from "@/components/ErrorAlert";
import { FieldInput, FieldSelect, FieldTextArea } from "../../volunteers/boardFields";
import GrantForm from "@/components/grants/GrantForm";
import { ActionPanel, AttachmentList, DetailSkeleton, GrantHeader, GrantHistory, GrantSummary, Section } from "@/components/grants/GrantParts";
import { useAuth } from "@/contexts/AuthContext";
import {
  deleteGrantAttachment, getGrantApplication, grantAction, grantComment, submitGrantInterimReport, updateGrantApplication,
  uploadGrantFileOfKind,
} from "@/services/api";
import { ATTACHMENT_KIND_LABEL, STATUS_LABEL } from "@/lib/grants";
import type { GrantActionBody, GrantApplication, SaveGrantApplication } from "@/types/grants";

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png";

export default function ClubGrantApplicationPage() {
  const { selectedClubId: clubId } = useAuth();
  const id = Number(useParams().applicationId);
  const [app, setApp] = useState<GrantApplication | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<SaveGrantApplication | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileKind, setFileKind] = useState("");

  useEffect(() => {
    if (!clubId || !id) return;
    setApp(null);
    getGrantApplication("club", clubId, id).then(setApp).catch(() => setMissing(true));
  }, [clubId, id]);

  const onChange = useCallback((body: SaveGrantApplication) => {
    pending.current = body;
  }, []);

  const run = async (work: () => Promise<GrantApplication>, done: (a: GrantApplication) => string) => {
    setBusy(true);
    setNotice(null);
    try {
      const next = await work();
      setApp(next);
      setNotice(done(next));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  if (missing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body-regular text-text-primary">This grant application was not found for your club.</p>
        <Link href="/club-admin-dashboard/grants" className="text-body-medium text-accent-500 underline">Back to grants</Link>
      </div>
    );
  }
  if (!app) return <DetailSkeleton />;

  // A submit sends what is on screen: the open form is saved first.
  const act = (action: string, body: GrantActionBody) => run(async () => {
    if (app.editable && pending.current) await updateGrantApplication(clubId, id, pending.current);
    return grantAction("club", clubId, id, action, body);
  }, (a) => `Done. The application is now ${STATUS_LABEL[a.status].toLowerCase()}.`);

  const upload = (file: File) => run(async () => {
    await uploadGrantFileOfKind(clubId, id, file, kind);
    return getGrantApplication("club", clubId, id);
  }, () => "File added.");

  const kind = app.attachmentKinds.includes(fileKind as never) ? fileKind : app.attachmentKinds[0] ?? "";

  const remove = async (attachmentId: number) => {
    if (!(await confirmDialog({ message: "Remove this file?", destructive: true }))) return;
    run(async () => {
      await deleteGrantAttachment(clubId, id, attachmentId);
      return getGrantApplication("club", clubId, id);
    }, () => "File removed.");
  };

  return (
    <div className="flex flex-col gap-5">
      <ButtonLink href="/club-admin-dashboard/grants" variant="secondary" size="small" leadingIcon={RiArrowLeftLine} className="self-start">
        All grant applications
      </ButtonLink>
      <GrantHeader app={app} />
      {notice && <p className="m-0 text-body-medium text-status-lime-text" role="status">{notice}</p>}
      {app.qualificationWarning && (
        <p className="m-0 rounded-2lg bg-status-orange-background p-3 text-body-regular text-status-orange-text" role="status">
          {app.qualificationWarning}{" "}
          {app.qualificationRequired
            ? "Your district requires qualification, so this application cannot be submitted until the district records it."
            : "You can still submit, but the district may ask about it."}
        </p>
      )}

      {app.editable ? (
        <GrantForm key={app.updatedAt} app={app} clubId={clubId} busy={busy} onChange={onChange}
          onSave={(body) => run(() => updateGrantApplication(clubId, id, body), () => "Saved.")} />
      ) : (
        <GrantSummary app={app} />
      )}

      <AttachmentList app={app} side="club" scopeId={clubId} onDelete={app.attachmentKinds.length ? remove : undefined}>
        {app.attachmentKinds.length > 0 && (
          <div className="flex flex-col items-start gap-1">
            {app.attachmentKinds.length > 1 && (
              <FieldSelect label="Kind of file" className="w-full max-w-xs" value={kind} onChange={setFileKind}
                options={app.attachmentKinds.map((k) => ({ value: k, label: ATTACHMENT_KIND_LABEL[k] ?? k }))} />
            )}
            <input ref={fileInput} type="file" accept={ACCEPT} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
            <Button variant="secondary" size="small" leadingIcon={RiUploadLine} disabled={busy} onClick={() => fileInput.current?.click()}>
              Add {(ATTACHMENT_KIND_LABEL[kind] ?? "").toLowerCase()} file
            </Button>
            <p className="m-0 text-caption-1-medium text-text-secondary">PDF, Word, Excel, PowerPoint, JPG or PNG, up to 20 MB. At most 20 files.</p>
          </div>
        )}
      </AttachmentList>

      {app.canSubmitInterimReport && (
        <InterimReportForm key={app.interimReports.length} busy={busy}
          onSave={(body) => run(() => submitGrantInterimReport(clubId, id, body), () => "Interim report filed.")} />
      )}

      <ActionPanel key={`${app.status}-${app.events.length}`} app={app} busy={busy} onAct={act}
        onComment={(comment) => run(() => grantComment("club", clubId, id, comment), () => "Comment posted.")} />
      <GrantHistory app={app} />

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

/** A progress report while the grant runs; it does not change the grant's status. */
function InterimReportForm({ busy, onSave }: { busy: boolean; onSave: (body: { progress: string; amountSpent: number | null }) => void }) {
  const [progress, setProgress] = useState("");
  const [spent, setSpent] = useState("");
  return (
    <Section title="File an interim report">
      <form className="flex flex-col gap-3" onSubmit={(e) => {
        e.preventDefault();
        onSave({ progress: progress.trim(), amountSpent: spent.trim() === "" ? null : Number(spent) });
      }}>
        <FieldTextArea label="Progress so far" rows={4} maxLength={8000} isRequired value={progress} onChange={setProgress}
          placeholder="What has been done, what is left, any problems." />
        <FieldInput label="Amount spent so far" className="max-w-xs" type="number" min={0} step="0.01" isRequired value={spent} onChange={setSpent} />
        <p className="m-0 text-caption-1-medium text-text-secondary">Add progress photos and receipts to the document archive above.</p>
        <Button type="submit" className="self-start" disabled={busy || !progress.trim() || !spent.trim()}>File interim report</Button>
      </form>
    </Section>
  );
}
