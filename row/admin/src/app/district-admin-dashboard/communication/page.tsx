"use client";

/**
 * District Admin · Communication tab
 * --------------------------------------------------------------------------
 * Visual layout — mirrors /club-admin-dashboard/communication:
 *
 *   AG design (3 Dec): navy AgHero with 4 count tiles, then the tab strip, then a bento: the selected list (8 cols)
 *   beside a content-mix donut and the greetings card (4 cols). Greetings tab = full-width greetings card.
 *
 *
 * Data sources:
 *   - Events / Announcements / Documents / Newsletters — district-scoped
 *     endpoints (see ./sections.tsx). Add/Edit deep-link to the v1 pages
 *     under /districts/[id]/{module}/(add|[id]/edit).
 *   - Greetings — aggregated across all clubs in the district, taken
 *     straight from useDistrictAdminCache().communication.greetings.
 */

import { startTransition, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import type { DistrictAdminGreetingItem } from "@/types/districtAdminDashboard";
import DistrictCommunicationTabBar from "@/components/dashboard/DistrictCommunicationTabBar";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgBento, AgCard, AgError, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import {
  UpcomingEventsSection,
  AnnouncementsSection,
  DocumentsSection,
  NewslettersSection,
} from "./sections";
import { ListPageSkeleton } from "@/components/row/AppKit";

type CommTab = "events" | "announcements" | "documents" | "newsletters" | "greetings";
type GreetingsBucket = "today" | "this_week" | "next_week";

function isCommTab(v: string | null): v is CommTab {
  return v === "events" || v === "announcements" || v === "documents" || v === "newsletters" || v === "greetings";
}

export default function DistrictAdminCommunicationPage() {
  const { communication, status } = useDistrictAdminCache();
  const searchParams = useSearchParams();

  // Active tab is URL-driven (?tab=) so the constant DistrictCommunicationTabBar —
  // here AND on the standalone add/edit pages — stays in sync. Default = events.
  const tabParam = searchParams?.get("tab") ?? null;
  const activeTab: CommTab = isCommTab(tabParam) ? tabParam : "events";

  // Greetings sub-tab (component state only — the outer tab is chosen via ?tab=).
  const [greetingsBucket, setGreetingsBucket] = useState<GreetingsBucket>("today");

  if (status === "loading" && !communication) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }
  if (!communication) return <AgError message="Failed to load communication data." />;

  const data = communication;
  const districtId = data.district.districtId;
  const documentsCount = data.documentCount ?? 0;
  const greetingsTodayCount = data.greetingsTodayCount ?? 0;
  const mix = [
    { id: "ev", name: "Upcoming events", value: data.upcomingEventCount ?? 0, display: fmtInt(data.upcomingEventCount) },
    { id: "an", name: "Announcements", value: data.announcementCount ?? 0, display: fmtInt(data.announcementCount) },
    { id: "nl", name: "GML", value: data.newsletterCount ?? 0, display: fmtInt(data.newsletterCount) },
    { id: "dc", name: "Documents", value: documentsCount, display: fmtInt(documentsCount) },
  ];
  const mixTotal = mix.reduce((t, m) => t + m.value, 0);

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>District {data.district.districtNumber}</HeroChip>
          {data.district.yearLabel && <HeroChip>RY {data.district.yearLabel}</HeroChip>}
          <HeroChip>Greetings today {fmtInt(greetingsTodayCount)}</HeroChip>
        </>}
        title="Communication"
        lead="What the district shares with its clubs and members: events, announcements, documents, the GML and greetings."
      >
        <HeroTile label="Upcoming events" value={fmtInt(data.upcomingEventCount)} sub="Scheduled ahead" />
        <HeroTile label="Announcements" value={fmtInt(data.announcementCount)} sub="Currently published" />
        <HeroTile label="GML" value={fmtInt(data.newsletterCount)} sub="Total published" />
        <HeroTile label="Documents" value={fmtInt(documentsCount)} sub="Available to members" />
      </AgHero>

      {/* Tab strip (constant — shared with the add/edit pages) */}
      <DistrictCommunicationTabBar />

      <AgTabSwap id={activeTab}>
        {activeTab === "greetings" ? (
          <GreetingsSection
            districtId={districtId}
            bucket={greetingsBucket}
            onBucketChange={setGreetingsBucket}
            greetings={data.greetings ?? []}
            tall
          />
        ) : (
          <AgBento>
            <div className="flex min-w-0 flex-col lg:col-span-8">
              {activeTab === "events"        && <UpcomingEventsSection districtId={districtId} />}
              {activeTab === "announcements" && <AnnouncementsSection  districtId={districtId} />}
              {activeTab === "documents"     && <DocumentsSection      districtId={districtId} />}
              {activeTab === "newsletters"   && <NewslettersSection    districtId={districtId} />}
            </div>
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
              <AgCard>
                <AgSectionHead title="Content mix" hint="What members can see right now" />
                {mixTotal > 0
                  ? <AgDonut items={mix} metric="items" total={fmtInt(mixTotal)} />
                  : <p className="m-0 text-body-regular text-text-secondary">Nothing published yet. Add an event or announcement to start.</p>}
              </AgCard>
              <GreetingsSection
                districtId={districtId}
                bucket={greetingsBucket}
                onBucketChange={setGreetingsBucket}
                greetings={data.greetings ?? []}
              />
            </div>
          </AgBento>
        )}
      </AgTabSwap>
    </AgPage>
  );
}

// Greetings — aggregated across all clubs in the district

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function fmtGreetingDate(s: string | null | undefined): string {
  if (!s) return "–";
  // Backend returns either "MM-DD" or "YYYY-MM-DD".
  const mmdd = s.length === 5 ? s : s.slice(5);
  const [m, d] = mmdd.split("-").map((x) => parseInt(x, 10));
  if (!m || !d) return s;
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${d} ${months[m - 1] ?? ""}`.trim();
}

function GreetingsSection({
  districtId, bucket, onBucketChange, greetings, tall = false,
}: {
  districtId: number;
  bucket: GreetingsBucket;
  onBucketChange: (b: GreetingsBucket) => void;
  greetings: DistrictAdminGreetingItem[];
  tall?: boolean;
}) {
  const filtered = greetings.filter((g) => g.bucket === bucket);
  const tabs: { key: GreetingsBucket; label: string }[] = [
    { key: "today",     label: "Today" },
    { key: "this_week", label: "This Week" },
    { key: "next_week", label: "Next Week" },
  ];

  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-separator-border px-5 py-3">
        <h3 className="m-0 text-headline-semibold text-text-primary">Greetings</h3>
        <div className="ml-auto flex items-center gap-2.5">
          <Link
            href={`/districts/${districtId}/greetings?returnTo=${encodeURIComponent("/district-admin-dashboard/communication?tab=greetings")}`}
            className="text-body-medium text-accent-500 hover:underline"
            title="Edit birthday & anniversary messages"
          >
            Edit messages
          </Link>
          <Chip variant="bold" color="rose">{fmtInt(filtered.length)}</Chip>
        </div>
      </div>
      <div className="border-b border-separator-border px-3 py-2">
        <SegmentedControl
          aria-label="When"
          selectedKeys={[bucket]}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => onBucketChange(k as GreetingsBucket)); }}
        >
          {tabs.map((t) => <SegmentedControlItem key={t.key} id={t.key}>{t.label}</SegmentedControlItem>)}
        </SegmentedControl>
      </div>
      <AgTabSwap id={bucket}>
        {filtered.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-5 py-10 text-center">
            <p className="m-0 text-body-medium text-text-secondary">
              No greetings {bucket === "today" ? "today" : bucket === "this_week" ? "this week" : "next week"}.
            </p>
          </div>
        ) : (
          <ul className={`m-0 flex-1 list-none divide-y divide-separator-border overflow-y-auto p-0 ${tall ? "max-h-[600px]" : "max-h-80"}`}>
            {filtered.map((g) => (
              <li key={g.memberId + "-" + g.kind + "-" + g.date} className="flex items-center gap-3 px-5 py-2.5">
                <Avatar size="md" src={g.photoPath ?? undefined} alt={g.name} initials={initials(g.name)} />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-body-medium text-text-primary">{g.name}</p>
                  <p className="m-0 truncate text-caption-1-medium text-text-secondary">{g.clubName ?? "–"}</p>
                </div>
                <div className="shrink-0 text-end">
                  <Chip variant="subtle" color={g.kind === "birthday" ? "blue" : "purple"}>
                    {g.kind === "birthday" ? "Birthday" : "Anniversary"}
                  </Chip>
                  <p className="m-0 mt-0.5 text-caption-1-medium tabular-nums text-text-secondary">{fmtGreetingDate(g.date)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AgTabSwap>
    </AgCard>
  );
}
