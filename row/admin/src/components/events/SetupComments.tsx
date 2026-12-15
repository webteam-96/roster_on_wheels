"use client";

// The comment thread under one setup item ("Which bank account?"). Plain text only. One's own comment can be changed or
// deleted for 15 minutes; a super admin can delete any. The item's owners are told in their Events notices.

import { useState } from "react";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Button } from "@/components/base/buttons/button";
import { Textarea } from "@/components/ui/textarea";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import { addSetupComment, deleteSetupComment, editSetupComment, getSetupComments } from "@/lib/events/setup";

const MAX = 1000;

export function SetupComments({ eventId, itemKey, label, onChanged }: { eventId: string; itemKey: string; label: string; onChanged: () => void }) {
  const thread = useEventsData(() => getSetupComments(eventId, itemKey), [eventId, itemKey]);
  const fmt = useFormat();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, done?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await work();
      done?.();
      onChanged();
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
      thread.reload();
    }
  }

  async function remove(id: string) {
    if (await confirmDialog({ title: "Delete comment", message: "It is removed for everyone.", confirmLabel: "Delete", destructive: true }))
      run(() => deleteSetupComment(eventId, id));
  }

  return (
    <div className="space-y-2 px-2 pb-3 ps-8">
      {thread.loading && !thread.data && <Skeleton className="h-10 w-full rounded-md" />}
      {!!thread.error && <p role="alert" className="m-0 text-caption-1-medium text-text-error-primary">The comments could not be loaded.</p>}
      {thread.data?.length === 0 && <p className="m-0 text-caption-1-medium text-text-secondary">No comments yet. Ask a question or leave a note.</p>}
      {!!thread.data?.length && (
        <ul className="m-0 list-none space-y-2 p-0" aria-label={`Comments on ${label}`}>
          {thread.data.map((c) => (
            <li key={c.id} className="rounded-md bg-background-secondary-default p-2">
              <p className="m-0 text-caption-1-medium text-text-secondary">
                <span className="text-text-primary">{c.authorName}</span>
                {`, ${fmt.dateTime(c.createdAt)}${c.editedAt ? " (edited)" : ""}`}
              </p>
              {editing?.id === c.id ? (
                <div className="mt-1 space-y-2">
                  <Textarea aria-label="Change your comment" maxLength={MAX} value={editing.text} onChange={(e) => setEditing({ id: c.id, text: e.target.value })} />
                  <div className="flex gap-2">
                    <Button size="small" disabled={busy || !editing.text.trim()} onClick={() => run(() => editSetupComment(eventId, c.id, editing.text), () => setEditing(null))}>Save</Button>
                    <Button size="small" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="m-0 whitespace-pre-wrap break-words text-body-regular text-text-primary">{c.text}</p>
                  {(c.canEdit || c.canDelete) && (
                    <div className="mt-1 flex gap-2">
                      {c.canEdit && <Button size="small" variant="ghost" disabled={busy} onClick={() => setEditing({ id: c.id, text: c.text })}>Edit</Button>}
                      {c.canDelete && <Button size="small" variant="ghost" disabled={busy} onClick={() => remove(c.id)}>Delete</Button>}
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Textarea aria-label={`Comment on ${label}`} placeholder="Write a comment" maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p role="alert" className="m-0 text-caption-1-medium text-text-error-primary">{error}</p>}
      <div className="flex justify-end">
        <Button size="small" variant="secondary" disabled={busy || !text.trim()} onClick={() => run(() => addSetupComment(eventId, itemKey, text), () => setText(""))}>Post comment</Button>
      </div>
    </div>
  );
}
