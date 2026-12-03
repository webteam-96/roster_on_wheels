"use client";

// M22 Visitor engagement: dashboard, reviews moderation, and the meetings and enquiries each exhibitor received.

import { useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import { EventHero } from "@/components/events/EventHero";
import {
  EventsData, Field, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  exportExhibitorEngagement, getEngagement, getExhibitorEngagement, getReviews, moderateReview,
  type AdminReview, type EngagementSort, type Range, type ReviewAction, type ReviewStatus,
} from "@/lib/events/engagement";

export default function EventEngagementPage() {
  const eventId = useEventId();
  const [range, setRange] = useState<Range>({});
  return (
    <div className="space-y-6">
      <EventHero section="Engagement" lead="How visitors used the event: stall visits, enquiries, meetings and reviews." />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From" htmlFor="engFrom"><Input id="engFrom" type="date" value={range.from ?? ""} onChange={(e) => setRange({ ...range, from: e.target.value || undefined })} /></Field>
        <Field label="To" htmlFor="engTo"><Input id="engTo" type="date" value={range.to ?? ""} onChange={(e) => setRange({ ...range, to: e.target.value || undefined })} /></Field>
      </div>
      <Tabs defaultSelectedKey="dashboard">
        <TabList aria-label="Engagement sections" className="overflow-x-auto">
          <Tab id="dashboard">Dashboard</Tab>
          <Tab id="exhibitors">Meetings and enquiries</Tab>
          <Tab id="reviews">Reviews</Tab>
        </TabList>
        <TabPanel id="dashboard"><Dashboard eventId={eventId} range={range} /></TabPanel>
        <TabPanel id="exhibitors"><PerExhibitor eventId={eventId} range={range} /></TabPanel>
        <TabPanel id="reviews"><Reviews eventId={eventId} /></TabPanel>
      </Tabs>
    </div>
  );
}

function Dashboard({ eventId, range }: { eventId: string; range: Range }) {
  const fmt = useFormat();
  const state = useEventsData(`eng:${eventId}:${JSON.stringify(range)}`, (s) => getEngagement(eventId, range, s));
  return (
    <EventsData state={state} skeleton="tiles">
      {(a) => !a.totals.exhibitorsEnabled ? <p className="m-0 rounded-2lg border border-dashed border-border-button-default bg-background-secondary-default px-6 py-8 text-center text-body-regular text-text-secondary">Exhibitors are not part of this event, so there is no visitor engagement to show.</p> : (
        <div className="space-y-4">
          <Figures items={[
            { label: "Stall visits", value: a.totals.stallScans }, { label: "Visitors engaged", value: a.totals.engagedVisitors },
            { label: "Enquiries", value: `${a.totals.leads} (${a.totals.answered} answered)` }, { label: "Meetings", value: a.totals.meetings },
            { label: "Reviews", value: a.totals.reviews }, { label: "Average rating", value: a.totals.avgRating == null ? "None" : a.totals.avgRating.toFixed(1) },
            { label: "Saved stalls", value: a.totals.bookmarks }, { label: "Exhibitors approved", value: `${a.totals.approved} of ${a.totals.exhibitors}` },
          ]} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Most enquiries">
              {a.topByLeads.length === 0 ? <p className="text-body-regular text-text-secondary">No enquiries yet.</p> : (
                <SimpleTable rows={a.topByLeads} rowKey={(r) => r.participationId} columns={[
                  { header: "Exhibitor", cell: (r) => `${r.company}${r.stallNo ? ` (${r.stallNo})` : ""}` },
                  { header: "Enquiries", cell: (r) => r.leads }, { header: "Visits", cell: (r) => r.stallScans },
                ]} />
              )}
            </Panel>
            <Panel title="Best rated">
              {a.topRated.length === 0 ? <p className="text-body-regular text-text-secondary">No reviews yet.</p> : (
                <SimpleTable rows={a.topRated} rowKey={(r) => r.participationId} columns={[
                  { header: "Exhibitor", cell: (r) => r.company },
                  { header: "Rating", cell: (r) => (r.rating == null ? "" : `${r.rating.toFixed(1)} (${r.reviews})`) },
                ]} />
              )}
            </Panel>
          </div>
          <Panel title="Where enquiries came from">
            <Figures items={[{ label: "Enquiry form", value: a.leadSources.enquiryForm }, { label: "Stall QR scan", value: a.leadSources.qrScan }, { label: "Booth visit", value: a.leadSources.boothVisit }]} />
          </Panel>
          {a.daily.length > 0 && (
            <Panel title="Day by day">
              <SimpleTable rows={a.daily} rowKey={(r) => r.day} columns={[
                { header: "Day", cell: (r) => fmt.date(r.day) }, { header: "Stall visits", cell: (r) => r.stallScans },
                { header: "Enquiries", cell: (r) => r.leads }, { header: "Meetings", cell: (r) => r.meetings }, { header: "Reviews", cell: (r) => r.reviews },
              ]} />
            </Panel>
          )}
        </div>
      )}
    </EventsData>
  );
}

function PerExhibitor({ eventId, range }: { eventId: string; range: Range }) {
  const [sort, setSort] = useState<EngagementSort>("meetings");
  const [page, setPage] = useState(1);
  const state = useEventsData(`enx:${eventId}:${JSON.stringify(range)}:${sort}:${page}`, (s) => getExhibitorEngagement(eventId, { ...range, sort, page }, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Sort by" htmlFor="enSort">
          <NativeSelect id="enSort" value={sort} onChange={(e) => { setSort(e.target.value as EngagementSort); setPage(1); }}>
            <option value="meetings">Meetings</option><option value="leads">Enquiries</option><option value="unanswered">Unanswered enquiries</option>
            <option value="stallScans">Stall visits</option><option value="rating">Rating</option><option value="company">Company</option>
          </NativeSelect>
        </Field>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportExhibitorEngagement(eventId, range, "xlsx"))}>Export</Button>
      </div>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No exhibitor activity yet.">
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={d.items} rowKey={(r) => r.participationId} columns={[
              { header: "Exhibitor", cell: (r) => <>{r.company}<span className="block text-caption-1-medium text-text-secondary">{[r.zone, r.stallNo].filter(Boolean).join(" · ")}</span></> },
              { header: "Meetings", cell: (r) => r.meetings },
              { header: "Enquiries", cell: (r) => r.leads },
              { header: "Unanswered", cell: (r) => <span className={r.unanswered > 0 ? "text-destructive" : ""}>{r.unanswered}</span> },
              { header: "Call-backs", cell: (r) => r.callbacks },
              { header: "Visits", cell: (r) => `${r.stallScans} (${r.uniqueVisitors} people)` },
              { header: "Rating", cell: (r) => (r.rating == null ? "" : `${r.rating.toFixed(1)} (${r.reviews})`) },
            ]} />
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </div>
        )}
      </EventsData>
    </div>
  );
}

const REVIEW_ACTIONS: Record<ReviewStatus, ReviewAction[]> = { visible: ["hide", "remove"], hidden: ["restore", "remove"], removed: ["restore"] };
const REVIEW_ACTION_LABELS: Record<ReviewAction, string> = { hide: "Hide", remove: "Remove", restore: "Show again" };

function Reviews({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const [status, setStatus] = useState<ReviewStatus | "">("");
  const [more, setMore] = useState<AdminReview[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const state = useEventsData(`rev:${eventId}:${status}`, (s) => getReviews(eventId, status || undefined, undefined, s));
  const { busy, run } = useEventsAction();
  const next = cursor === undefined ? state.data?.nextCursor : cursor;
  const loadMore = async () => {
    if (!next) return;
    const p = await run(() => getReviews(eventId, status || undefined, next));
    if (p) { setMore([...more, ...p.items]); setCursor(p.nextCursor ?? null); }
  };
  const moderate = async (r: AdminReview, a: ReviewAction) => {
    if (a === "remove" && !(await confirmDialog({ title: "Remove review", message: `Remove ${r.author}'s review of ${r.company}?`, destructive: true, confirmLabel: "Remove" }))) return;
    if (await run(() => moderateReview(eventId, r.id, a), "Review updated")) { setMore([]); setCursor(undefined); state.reload(); }
  };
  return (
    <div className="space-y-3">
      <Field label="Show" htmlFor="revStatus">
        <NativeSelect id="revStatus" value={status} onChange={(e) => { setStatus(e.target.value as ReviewStatus | ""); setMore([]); setCursor(undefined); }}>
          <option value="">All reviews</option><option value="visible">Visible</option><option value="hidden">Hidden</option><option value="removed">Removed</option>
        </NativeSelect>
      </Field>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No reviews here.">
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={[...d.items, ...more]} rowKey={(r) => r.id} columns={[
              { header: "Exhibitor", cell: (r) => r.company },
              { header: "Review", cell: (r) => <><strong>{r.rating} of 5</strong>{r.flagged && <span className="ml-2 text-xs text-destructive">Flagged</span>}{r.comment && <p>{r.comment}</p>}<span className="block text-caption-1-medium text-text-secondary">{r.author} · {fmt.date(r.createdAt)}</span></> },
              { header: "Status", cell: (r) => <>{r.status}{r.moderationReason && <span className="block text-caption-1-medium text-text-secondary">{r.moderationReason}</span>}</> },
              { header: "", cell: (r) => <div className="flex gap-2">{REVIEW_ACTIONS[r.status].map((a) => <Button key={a} size="sm" variant="outline" disabled={busy} onClick={() => moderate(r, a)}>{REVIEW_ACTION_LABELS[a]}</Button>)}</div> },
            ]} />
            {next && <Button variant="outline" disabled={busy} onClick={loadMore}>Show more</Button>}
          </div>
        )}
      </EventsData>
    </div>
  );
}
