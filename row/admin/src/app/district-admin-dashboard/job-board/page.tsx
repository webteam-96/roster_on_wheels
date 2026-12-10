"use client";

/**
 * District Admin Dashboard › Job Board (flag job_board): job postings and business-to-business offers that members of
 * the district post in the app. A post goes live only after an admin approves it; a post with three open abuse reports
 * hides until an admin keeps or removes it. Posts stop showing after their expiry date.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getDistrictJobPosts, reviewJobPost, type JobPost, type JobPostFilter } from "@/services/api";
import ErrorAlert from "@/components/ErrorAlert";
import { RiRefreshLine } from "@remixicon/react";
import { AgBento, AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { PillTab, PillTabList } from "@/components/base/tabs/pill-tab";
import { SkeletonText } from "@/components/base/skeleton/skeleton";

const FILTERS: { key: JobPostFilter; label: string; empty: string }[] = [
  { key: "pending", label: "Waiting for approval", empty: "No posts are waiting for approval." },
  { key: "reported", label: "Reported", empty: "No live post has open reports." },
  { key: "live", label: "Live", empty: "No posts are live right now." },
  { key: "closed", label: "Closed", empty: "No closed posts yet." },
];

const STATUS: Record<JobPost["status"], string> = {
  pending: "Waiting for approval", approved: "Live", rejected: "Rejected", removed: "Removed",
  withdrawn: "Withdrawn by the poster", expired: "Expired",
};

const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function DistrictJobBoardPage() {
  const { selectedDistrictId: districtId } = useAuth();
  const fmt = useFormat();
  const [filter, setFilter] = useState<JobPostFilter>("pending");
  const [posts, setPosts] = useState<JobPost[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!districtId) return;
    setPosts(null);
    getDistrictJobPosts(districtId, filter)
      .then(setPosts)
      .catch((err) => {
        setPosts([]);
        setError(apiMessage(err, "Could not load the job board."));
      });
  }, [districtId, filter]);

  useEffect(load, [load]);

  async function review(p: JobPost, action: "approve" | "reject" | "remove") {
    if (!districtId) return;
    setBusy(p.id);
    try {
      await reviewJobPost(districtId, p.id, action, notes[p.id]?.trim() ?? "");
      setPosts((list) => list?.filter((x) => x.id !== p.id) ?? null);
    } catch (err) {
      setError(apiMessage(err, "Could not save the review."));
    } finally {
      setBusy(null);
    }
  }

  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;
  const current = FILTERS.find((f) => f.key === filter)!;
  const jobs = posts?.filter((p) => p.kind === "job").length ?? 0;
  const offers = (posts?.length ?? 0) - jobs;
  const reported = posts?.filter((p) => p.openReports > 0).length ?? 0;

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>District job board</HeroChip>
          <HeroChip dot={filter === "pending" || filter === "reported" ? "#F7A81B" : undefined}>{current.label}</HeroChip>
        </>}
        title="Job board"
        lead="Jobs and business offers that members of your district post in the app. Members of the district see a post once you approve it, until its expiry date. A post that three members report is hidden until you keep or remove it. Your note is shown to the poster."
        action={<Button variant="secondary" onClick={load} leadingIcon={RiRefreshLine}>Refresh</Button>}
      >
        <HeroTile label={current.label} value={posts ? posts.length : "-"} sub={posts?.length === 1 ? "Post" : "Posts"} />
        <HeroTile label="Jobs" value={posts ? jobs : "-"} sub="Job postings" />
        <HeroTile label="Business offers" value={posts ? offers : "-"} sub="Business-to-business" />
        <HeroTile label="Reported" value={posts ? reported : "-"} sub="With open reports" />
      </AgHero>

      <div className="overflow-x-auto">
        <PillTabList aria-label="Posts" className="rounded-2lg bg-background-secondary-default p-1">
          {FILTERS.map((f) => (
            <PillTab key={f.key} variant="gray" isSelected={filter === f.key} onSelect={() => startTransition(() => setFilter(f.key))}>
              {f.label}
            </PillTab>
          ))}
        </PillTabList>
      </div>

      <AgBento>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          <AgTabSwap id={filter}>
            {posts == null ? (
              <AgCard ariaLabel="Loading posts"><div aria-busy="true"><SkeletonText lines={6} /></div></AgCard>
            ) : posts.length === 0 ? (
              <AgCard>
                <AgSectionHead title={current.label} hint="Nothing to review here" />
                <p className="m-0 text-body-regular text-text-secondary">{current.empty}</p>
              </AgCard>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-4 p-0">
                {posts.map((p) => (
                  <li key={p.id}>
                    <AgCard>
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip variant="subtle" color={p.kind === "job" ? "blue" : "purple"}>{p.kind === "job" ? "Job" : "Business offer"}</Chip>
                        <Chip variant="subtle" color="gray">{STATUS[p.status]}</Chip>
                        {p.openReports > 0 && <Chip variant="bold" color="rose">{p.openReports} open reports</Chip>}
                      </div>
                      <h2 className="m-0 mt-3 text-headline-semibold text-text-primary" data-no-translate>{p.title}</h2>
                      <p className="m-0 mt-1 text-body-regular text-text-secondary">
                        {[p.company, p.location].filter(Boolean).length > 0 && (
                          <><span data-no-translate>{[p.company, p.location].filter(Boolean).join(", ")}</span>{". "}</>
                        )}
                        Posted by <span data-no-translate>{p.postedBy ?? "a former member"}</span>
                        {p.clubName && <> of <span data-no-translate>{p.clubName}</span></>} on {fmt.date(p.createdAt)}.
                        {" "}Runs until {fmt.date(p.expiresOn.slice(0, 10))}.
                      </p>
                      <p className="m-0 mt-3 whitespace-pre-wrap wrap-break-word rounded-lg bg-background-secondary-default p-3 text-body-regular text-text-primary" data-no-translate>
                        {p.description}
                      </p>
                      <dl className="m-0 mt-3 grid gap-x-6 gap-y-1 text-body-regular sm:grid-cols-[auto_1fr]">
                        <dt className="text-text-secondary">Contact</dt>
                        <dd className="m-0 break-all text-text-primary" data-no-translate>{p.contact}</dd>
                        {p.reviewNote && (<>
                          <dt className="text-text-secondary">Note</dt>
                          <dd className="m-0 text-text-primary" data-no-translate>{p.reviewNote}</dd>
                        </>)}
                      </dl>
                      {p.reports && p.reports.length > 0 && (
                        <ul className="m-0 mt-3 list-none space-y-1 border-t border-separator-border p-0 pt-3 text-body-regular text-text-secondary">
                          {p.reports.map((r) => (
                            <li key={r.id}>
                              Reported by <span data-no-translate>{r.reporterName ?? "a former member"}</span> on {fmt.dateTime(r.reportedAt)}
                              {r.reason ? <>: <span className="text-text-primary" data-no-translate>{r.reason}</span></> : ", no reason given."}
                            </li>
                          ))}
                        </ul>
                      )}
                      {(p.status === "pending" || p.status === "approved") && (
                        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-separator-border pt-4">
                          <div className="w-full sm:me-auto sm:w-80">
                            <Input size="small" maxLength={500} placeholder="Note for the poster (optional)"
                              aria-label="Note for the poster" value={notes[p.id] ?? ""}
                              onChange={(v) => setNotes({ ...notes, [p.id]: v })} />
                          </div>
                          <Button size="small" variant="secondary" disabled={busy === p.id} onClick={() => review(p, "remove")}>Remove</Button>
                          {p.status === "pending" && (
                            <Button size="small" variant="secondary" disabled={busy === p.id} onClick={() => review(p, "reject")}>Reject</Button>
                          )}
                          {(p.status === "pending" || p.openReports > 0) && (
                            <Button size="small" disabled={busy === p.id} onClick={() => review(p, "approve")}>
                              {p.status === "pending" ? "Approve" : "Keep, close the reports"}
                            </Button>
                          )}
                        </div>
                      )}
                    </AgCard>
                  </li>
                ))}
              </ul>
            )}
          </AgTabSwap>
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <AgCard>
            <AgSectionHead title="In this list" hint={current.label} />
            {posts && posts.length > 0 ? (
              <AgDonut
                items={[
                  { id: "job", name: "Jobs", value: jobs, display: String(jobs) },
                  { id: "offer", name: "Business offers", value: offers, display: String(offers) },
                ]}
                metric="posts"
                total={String(posts.length)}
              />
            ) : (
              <p className="m-0 text-body-regular text-text-secondary">{posts == null ? "Loading..." : "No posts in this list."}</p>
            )}
            {reported > 0 && <p className="m-0 mt-3 text-body-medium text-text-primary">{reported} with open reports</p>}
          </AgCard>
          <AgCard>
            <AgSectionHead title="How review works" />
            <ol className="m-0 list-decimal space-y-2 ps-5 text-body-regular text-text-secondary">
              <li>A member posts a job or offer in the app. It waits here for approval.</li>
              <li>Approve it and members of the district see it until its expiry date.</li>
              <li>Three reports hide a live post until you keep or remove it.</li>
              <li>Your note, if you add one, is shown to the poster.</li>
            </ol>
          </AgCard>
        </div>
      </AgBento>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
