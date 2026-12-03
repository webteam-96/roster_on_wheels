"use client";

/**
 * Business directory for club and district admins: the review queue (members add or edit their listing in the app;
 * every edit waits here for approval) and a search of the district's approved listings, the same list members see in
 * the app and visitors see on the club websites.
 */

import { useCallback, useEffect, useState } from "react";
import { RiCheckLine, RiCloseLine, RiSearchLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SearchField } from "@/components/base/search-field/search-field";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import ErrorAlert from "@/components/ErrorAlert";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useFormat } from "@/hooks/useFormat";
import {
  getBusinessListingsForReview, reviewBusinessListing, searchBusinessDirectory,
  type BusinessListing, type ListingStatus, type MapScope,
} from "@/services/api";

const STATUSES: { key: ListingStatus | ""; label: string }[] = [
  { key: "pending", label: "Waiting for approval" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Not approved" },
  { key: "", label: "All" },
];
const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const safeUrl = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : undefined);

function ListingText({ l }: { l: BusinessListing }) {
  return (
    <div className="min-w-0 space-y-1 text-body-medium text-text-primary">
      <p className="m-0 text-body-semibold">{l.businessName}</p>
      <p className="m-0 text-text-secondary">
        {[l.classification, l.memberName, l.clubName].filter(Boolean).join(", ")}
      </p>
      {l.description && <p className="m-0">{l.description}</p>}
      <p className="m-0 flex flex-wrap gap-x-4 text-text-secondary">
        {safeUrl(l.website) && <a className="break-all text-text-primary underline underline-offset-2" href={safeUrl(l.website)} target="_blank" rel="noopener noreferrer">{l.website}</a>}
        {l.phone && <span>{l.phone}</span>}
      </p>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2lg bg-background-secondary-default px-6 py-10 text-center">
      <p className="m-0 text-headline-semibold text-text-primary">{title}</p>
      <p className="m-0 mx-auto mt-1 max-w-[52ch] text-body-regular text-text-secondary">{body}</p>
    </div>
  );
}

type Counts = { status: ListingStatus | ""; list: BusinessListing[] | null };

/** `lead` is the one line under the title in the navy lead card (club and district word it differently). */
export default function BusinessDirectoryAdmin({ scope, id, lead }: { scope: MapScope; id: number; lead?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<Counts>({ status: "pending", list: null });
  const [found, setFound] = useState<{ q: string; list: BusinessListing[] | null }>({ q: "", list: null });
  const statusLabel = STATUSES.find((s) => s.key === review.status)?.label ?? "All";
  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>{scope === "district" ? "District" : "Club"}</HeroChip>
          <HeroChip dot="#F7A81B">Approval before listing</HeroChip>
        </>}
        title="Business directory"
        lead={lead ?? "Members' businesses, listed for everyone in the district and on the club websites once approved."}
      >
        <HeroTile label={statusLabel} value={review.list ? review.list.length : "-"} sub="Listings in the review list" />
        <HeroTile label="Directory" value={found.list ? found.list.length : "-"} sub={found.q ? "Listings matching the search" : "Approved listings"} />
        <HeroTile label="Clubs" value={found.list ? new Set(found.list.map((l) => l.clubName).filter(Boolean)).size : "-"} sub={found.q ? "Clubs in the results" : "Clubs with a listing"} />
        <HeroTile label="Classifications" value={found.list ? new Set(found.list.map((l) => l.classification).filter(Boolean)).size : "-"} sub="Different classifications" />
      </AgHero>
      <ReviewSection scope={scope} id={id} onError={setError} onList={setReview} />
      <SearchSection scope={scope} id={id} onError={setError} onList={setFound} />
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}

function ReviewSection({ scope, id, onError, onList }: { scope: MapScope; id: number; onError: (m: string) => void; onList: (c: Counts) => void }) {
  const fmt = useFormat();
  const [status, setStatus] = useState<ListingStatus | "">("pending");
  const [list, setList] = useState<BusinessListing[] | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    setList(null);
    getBusinessListingsForReview(scope, id, status || undefined)
      .then(setList)
      .catch((err) => { setList([]); onError(message(err, "Could not load the listings.")); });
  }, [scope, id, status, onError]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { onList({ status, list }); }, [status, list, onList]);

  const review = async (l: BusinessListing, approve: boolean) => {
    const note = notes[l.id]?.trim();
    if (!approve && !note) { onError("Write a short reason first, so the member knows what to change."); return; }
    setBusy(l.id);
    try {
      await reviewBusinessListing(l.id, approve, note);
      setNotes((n) => ({ ...n, [l.id]: "" }));
      load();
    } catch (err) {
      onError(message(err, "Could not save the review."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Listings to review"
        hint="Members add their business from the app. A listing shows in the directory only after you approve it, and comes back here whenever the member edits it." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Listing status">
        {STATUSES.map((s) => (
          <Button key={s.key || "all"} size="small" variant={status === s.key ? "primary" : "secondary"} onClick={() => setStatus(s.key)}
            role="tab" aria-selected={status === s.key}>
            {s.label}
          </Button>
        ))}
      </div>
      {list === null ? (
        <TableSkeleton rows={3} />
      ) : list.length === 0 ? (
        <Empty
          title={status === "pending" ? "Nothing waiting for approval" : "No listings here"}
          body="When a member adds or edits their business in the member app, it lands here for you to approve before anyone else sees it." />
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {list.map((l) => (
            <li key={l.id} className="flex flex-col gap-4 border-t border-separator-border py-4 first:border-t-0 first:pt-0 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0 space-y-1">
                <ListingText l={l} />
                <p className="m-0 text-caption-1-medium text-text-secondary">
                  {l.status === "pending" ? "Waiting for approval" : l.status === "approved" ? "Approved" : "Not approved"}, updated{" "}
                  {fmt.dateTime(l.modifiedUtc)}
                  {l.reviewNote ? `. Note: ${l.reviewNote}` : ""}
                </p>
              </div>
              <div className="flex w-full shrink-0 flex-col gap-2 md:w-80">
                <Input aria-label="Reason for not approving" placeholder="Reason, if not approving" value={notes[l.id] ?? ""} maxLength={500}
                  onChange={(v) => setNotes((n) => ({ ...n, [l.id]: v }))} />
                <div className="flex flex-wrap justify-end gap-2">
                  {l.status !== "rejected" && (
                    <Button size="small" variant="secondary" leadingIcon={RiCloseLine} disabled={busy === l.id} onClick={() => review(l, false)}>Do not approve</Button>
                  )}
                  {l.status !== "approved" && (
                    <Button size="small" leadingIcon={RiCheckLine} disabled={busy === l.id} onClick={() => review(l, true)}>
                      {busy === l.id ? "Saving" : "Approve"}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AgCard>
  );
}

function SearchSection({ scope, id, onError, onList }: {
  scope: MapScope; id: number; onError: (m: string) => void; onList: (f: { q: string; list: BusinessListing[] | null }) => void;
}) {
  const [q, setQ] = useState("");
  const [searched, setSearched] = useState("");
  const [list, setList] = useState<BusinessListing[] | null>(null);

  const search = useCallback((text: string) => {
    setList(null);
    setSearched(text);
    searchBusinessDirectory(scope, id, text)
      .then(setList)
      .catch((err) => { setList([]); onError(message(err, "Could not search the directory.")); });
  }, [scope, id, onError]);
  useEffect(() => { search(""); }, [search]);
  useEffect(() => { onList({ q: searched, list }); }, [searched, list, onList]);

  return (
    <AgCard>
      <AgSectionHead title="District business directory" hint="Approved listings of every club in the district." />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center" onSubmit={(e) => { e.preventDefault(); search(q); }}>
        <SearchField aria-label="Search the directory" className="w-full sm:max-w-md" value={q} onChange={setQ}
          placeholder="Business, classification, member or club" maxLength={100} />
        <Button type="submit" variant="secondary" leadingIcon={RiSearchLine} className="shrink-0">Search</Button>
      </form>
      {list === null ? (
        <TableSkeleton rows={4} />
      ) : list.length === 0 ? (
        <Empty title={q ? "No approved listings match" : "No approved listings yet"}
          body={q ? "Try a shorter word, a classification or a club name." : "Listings show here once a club admin approves them."} />
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2">
          {list.map((l) => (
            <li key={l.id} className="min-w-0 rounded-2lg border border-separator-border p-4"><ListingText l={l} /></li>
          ))}
        </ul>
      )}
    </AgCard>
  );
}
