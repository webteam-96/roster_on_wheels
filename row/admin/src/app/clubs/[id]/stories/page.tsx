"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorAlert from "@/components/ErrorAlert";
import { Button, Textarea, Label } from "@/components/sa/SaUi";
import { deleteClubStory, getClubStories, reviewClubStory, type ClubStory } from "@/services/api";
import { confirmDialog } from "@/lib/confirm";
import { appLocale } from "@/lib/appFormat";
import { Chip } from "@/components/base/badges/chip";
import { AgCard } from "@/components/ag/AgUi";
import { SaBack, SaEmpty, SaFormHeader } from "@/components/sa/SaModuleKit";
import { ListPageSkeleton } from "@/components/row/AppKit";

const FILTERS = [
  { key: "Pending", label: "Waiting" },
  { key: "ChangesRequested", label: "Sent back" },
  { key: "Approved", label: "Approved" },
  { key: "Rejected", label: "Rejected" },
] as const;
const STATUS_LABEL: Record<ClubStory["status"], string> = {
  Pending: "Waiting for review", ChangesRequested: "Changes requested", Approved: "Approved", Rejected: "Rejected",
};

/** One story with the editor's decision controls (only while it waits for review). */
function StoryCard({ story, onReview, onRemove }: {
  story: ClubStory; onReview: (decision: "approve" | "reject" | "changes", note: string | null) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async (d: "approve" | "reject" | "changes") => {
    setBusy(true);
    await onReview(d, note.trim() || null);
    setBusy(false);
  };
  const when = (d: string) => new Date(d).toLocaleDateString(appLocale(), { day: "numeric", month: "short", year: "numeric" });

  return (
    <AgCard as="article" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="m-0 text-headline-semibold text-text-primary">{story.title}</h3>
          <p className="m-0 mt-0.5 text-caption-1-medium text-text-secondary">{story.authorName ?? "A member"}, sent {when(story.submittedDate)}</p>
        </div>
        <Chip variant="subtle" color={story.status === "Approved" ? "lime" : story.status === "Rejected" ? "rose" : story.status === "ChangesRequested" ? "orange" : "neutral"}>{STATUS_LABEL[story.status]}</Chip>
      </div>
      <p className="m-0 whitespace-pre-wrap text-body-regular text-text-primary">{story.body}</p>
      {story.reviewNote && (
        <p className="m-0 text-caption-1-medium text-text-secondary">Note from {story.reviewerName ?? "the editor"}: {story.reviewNote}</p>
      )}
      {story.status === "Pending" && (
        <div className="flex flex-col gap-2 border-t border-separator-border pt-3">
          <Label htmlFor={`note-${story.id}`}>Note to the author (needed to send back or reject)</Label>
          <Textarea id={`note-${story.id}`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => decide("approve")} disabled={busy}>Approve</Button>
            <Button variant="outline" onClick={() => decide("changes")} disabled={busy || !note.trim()}>Ask for changes</Button>
            <Button variant="destructive" onClick={() => decide("reject")} disabled={busy || !note.trim()}>Reject</Button>
          </div>
        </div>
      )}
      {story.status === "Approved" && (
        <div className="flex justify-end border-t border-separator-border pt-3">
          <Button variant="destructive" disabled={busy} onClick={async () => { setBusy(true); await onRemove(); setBusy(false); }}>Remove story</Button>
        </div>
      )}
    </AgCard>
  );
}

// Story approval (gap #6): members send stories from the app; editors decide here. Approved stories can go into a
// bulletin and show on the club website.
export default function ClubStoriesPage() {
  const clubId = Number(useParams().id);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("Pending");
  const [data, setData] = useState<{ canReview: boolean; items: ClubStory[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setData(null);
    try {
      setData(await getClubStories(clubId, filter));
    } catch (err: any) {
      setLoadError(err?.response?.data?.message || "The stories could not be loaded.");
    }
  }, [clubId, filter]);

  useEffect(() => { load(); }, [load]);

  const review = async (id: number, decision: "approve" | "reject" | "changes", note: string | null) => {
    try {
      await reviewClubStory(clubId, id, decision, note);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || "The decision could not be saved.");
    }
  };

  const remove = async (story: ClubStory) => {
    if (!(await confirmDialog({ title: "Remove story?", message: `"${story.title}" comes off the club website and can no longer go into a bulletin.`, confirmLabel: "Remove", destructive: true }))) return;
    try {
      await deleteClubStory(clubId, story.id);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || "The story could not be removed.");
    }
  };

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader
          back={<SaBack href={`/clubs/${clubId}/bulletins`} label="Back to bulletins" />}
          title="Member stories"
          lead="Members send stories from the app. Approve them to use them in a bulletin and show them on the club website."
        />

        <div role="tablist" aria-label="Story status" className="flex w-fit flex-wrap gap-1 rounded-2lg border border-border-button-default bg-background-primary-default p-1">
          {FILTERS.map((f) => (
            <Button key={f.key} role="tab" aria-selected={filter === f.key} size="sm" variant={filter === f.key ? "default" : "ghost"}
              onClick={() => setFilter(f.key)}>{f.label}</Button>
          ))}
        </div>

        {loadError ? <SaEmpty title="Stories did not load" body={loadError} action={<Button variant="outline" onClick={load}>Try again</Button>} />
          : data === null ? <ListPageSkeleton />
          : !data.canReview ? (
            <SaEmpty title="Only editors review stories" body="The club's managers and the Public Image or Bulletin Editor office on this year's board review stories." />
          ) : data.items.length === 0 ? (
            <SaEmpty
              title={`No ${FILTERS.find((f) => f.key === filter)?.label.toLowerCase()} stories`}
              body="Stories members send from the app land under Waiting. Once you decide, they move to Sent back, Approved or Rejected."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {data.items.map((s) => <StoryCard key={s.id} story={s} onReview={(d, n) => review(s.id, d, n)} onRemove={() => remove(s)} />)}
            </div>
          )}
      </div>
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </ProtectedRoute>
  );
}
