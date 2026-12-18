"use client";

/**
 * Club Admin · Communication tab
 * --------------------------------------------------------------------------
 * Visual layout:
 *
 *   Navy AgHero: club / email credits / greetings chips, 4 count tiles.
 *   Tab strip, then for the list tabs a bento: the list (8 cols) beside a
 *   content-mix donut and the greetings card (4 cols). Mass email, subgroups
 *   and web links render full width. ?tab=greetings lands on the events view.
 *
 * Data comes from `useClubAdminCache().communication`
 * (ClubAdminCommunicationResponse).
 *
 * "View All" link targets:
 *   - Upcoming Events  → /clubs/[clubId]/upcoming-events           (no v2 yet)
 *   - Announcements    → /clubs/[clubId]/announcements/v2
 *   - Greetings        → /clubs/[clubId]/greetings                 (no v2 yet)
 *   - Documents        → /clubs/[clubId]/documents/v2
 *   - Newsletters      → /clubs/[clubId]/newsletters/v2
 */

import { startTransition, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import Link from "next/link";
import { useSearchParams, usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgBento, AgCard, AgError, AgPage, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { getClubCreditBalance } from "@/services/api";
import { Chip } from "@/components/base/badges/chip";
import { PillTab, PillTabList } from "@/components/base/tabs/pill-tab";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import {
  UpcomingEventsSection,
  AnnouncementsSection,
  DocumentsSection,
  NewslettersSection,
} from "./sections";
import MassEmailSection from "./MassEmailSection";
import SubGroupsSection from "./SubGroupsSection";
import WebLinksSection from "./WebLinksSection";
import { ListPageSkeleton } from "@/components/row/AppKit";

// ──────────────────────────────────────────────────────────────────────────
// Tab keys
// ──────────────────────────────────────────────────────────────────────────

type CommTab = "events" | "announcements" | "documents" | "newsletters" | "greetings" | "massemail" | "subgroups" | "weblinks";
type GreetingsSubTab = "today" | "week" | "month";

const COMM_TABS: { key: CommTab; label: string }[] = [
  { key: "events",        label: "Upcoming Events" },
  { key: "announcements", label: "Announcements" },
  { key: "documents",     label: "Documents" },
  { key: "newsletters",   label: "Newsletters" },
  { key: "massemail",     label: "Mass Email" },
  { key: "subgroups",     label: "Subgroups" },
  { key: "weblinks",      label: "Web Links" },
];

function isCommTab(v: string | null): v is CommTab {
  return v === "events" || v === "announcements" || v === "documents" || v === "newsletters" || v === "greetings" || v === "massemail" || v === "subgroups" || v === "weblinks";
}

// ──────────────────────────────────────────────────────────────────────────
// Page
// ──────────────────────────────────────────────────────────────────────────

export default function ClubAdminCommunicationPage() {
  const { communication, status } = useClubAdminCache();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Main tab from URL ?tab= — default "events" (Upcoming Events selected first).
  const initialTab: CommTab = (() => {
    const t = searchParams?.get("tab");
    return isCommTab(t) ? t : "events";
  })();
  const [activeTab, setActiveTab] = useState<CommTab>(initialTab);

  // Greetings sub-tab (Today / Week / Month) — component state only, no URL
  // persistence (the greetings tab itself is chosen via ?tab=).
  const [greetingsSubTab, setGreetingsSubTab] = useState<GreetingsSubTab>("today");

  // Email credits for the lead card; same balance call the compose screen makes.
  const commsClubId = communication?.club.clubId;
  const [emailCredits, setEmailCredits] = useState<number | null>(null);
  useEffect(() => {
    if (!commsClubId) return;
    getClubCreditBalance(commsClubId).then((b) => setEmailCredits(b?.emailRemaining ?? null)).catch(() => setEmailCredits(null));
  }, [commsClubId]);

  const handleTabChange = (next: CommTab) => {
    startTransition(() => setActiveTab(next));
    const params = new URLSearchParams(Array.from(searchParams?.entries() ?? []));
    if (next === "events") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  if (status === "loading" && !communication) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }
  if (!communication) {
    return <AgError message="Failed to load communication data." />;
  }

  const data = communication;
  const clubId = data.club.clubId;
  const documentsCount = data.documentCount ?? 0;
  const greetingsTodayCount = data.greetingsTodayCount ?? 0;

  // Greetings no longer has its own tab: it sits beside every list. ?tab=greetings still lands here.
  const listTab = activeTab === "greetings" ? "events" : activeTab;
  const isListTab = listTab === "events" || listTab === "announcements" || listTab === "documents" || listTab === "newsletters";
  const mix = [
    { id: "ev", name: "Events", value: data.upcomingEventCount ?? 0, display: fmtInt(data.upcomingEventCount) },
    { id: "an", name: "Announcements", value: data.announcementCount ?? 0, display: fmtInt(data.announcementCount) },
    { id: "nl", name: "Newsletters", value: data.newsletterCount ?? 0, display: fmtInt(data.newsletterCount) },
    { id: "dc", name: "Documents", value: documentsCount, display: fmtInt(documentsCount) },
  ];
  const mixTotal = mix.reduce((t, m) => t + m.value, 0);
  const ryLabel = data.club.yearLabel || "–";

  return (
    <AgPage>
      {/* Phones: the kit's display-size title is wider than the screen for "Communication". */}
      <div className="max-sm:[&_h1]:text-title-1-medium">
      <AgHero
        chips={<>
          <HeroChip>{data.club.clubName}</HeroChip>
          <HeroChip>Email credits {emailCredits === null ? "–" : fmtInt(emailCredits)}</HeroChip>
          <HeroChip>Greetings today {fmtInt(greetingsTodayCount)}</HeroChip>
        </>}
        title="Communication"
        lead="Everything the club sends to members: events, announcements, documents, newsletters and mass email."
      >
        {/* These count everything dated in the selected Rotary year, drafts included; the lists below open on Published. */}
        <HeroTile label="Events" value={fmtInt(data.upcomingEventCount)} sub={`Dated in RY ${ryLabel}, any status`} />
        <HeroTile label="Announcements" value={fmtInt(data.announcementCount)} sub={`Dated in RY ${ryLabel}, any status`} />
        <HeroTile label="Newsletters" value={fmtInt(data.newsletterCount)} sub={`Dated in RY ${ryLabel}, any status`} />
        <HeroTile label="Documents" value={fmtInt(documentsCount)} sub={`Dated in RY ${ryLabel}, any status`} />
      </AgHero>
      </div>

      <CommTabBar active={listTab} onChange={handleTabChange} />

      {/* The four lists stay mounted (hidden when not chosen), so all load once when the page opens and switching
          between them is instant (owner 3 Dec: no loading on tab switches); only the list column crossfades. */}
      <AgTabSwap id={isListTab ? "lists" : listTab}>
      {isListTab ? (
        <AgBento>
          <AgTabSwap className="flex min-w-0 flex-col lg:col-span-8">
            <div hidden={listTab !== "events"}><UpcomingEventsSection clubId={clubId} /></div>
            <div hidden={listTab !== "announcements"}><AnnouncementsSection clubId={clubId} /></div>
            <div hidden={listTab !== "documents"}><DocumentsSection clubId={clubId} /></div>
            <div hidden={listTab !== "newsletters"}><NewslettersSection clubId={clubId} /></div>
          </AgTabSwap>
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
            <AgCard>
              <AgSectionHead title="Content mix" hint={`Items dated in RY ${ryLabel}, any status`} />
              {mixTotal > 0
                ? (
                  <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
                    {mix.map((m) => (
                      <li key={m.id} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-body-medium text-text-primary">{m.name}</span>
                          <span className="text-body-semibold tabular-nums text-text-primary">{m.display}</span>
                        </div>
                        <AgProgress value={(m.value / mixTotal) * 100} label={`${m.name}: ${m.display} of ${fmtInt(mixTotal)}`} />
                      </li>
                    ))}
                  </ul>
                )
                : <p className="m-0 text-body-regular text-text-secondary">Nothing published yet. Add an event or announcement to start.</p>}
            </AgCard>
            <GreetingsColumn
              clubId={clubId}
              tab={greetingsSubTab}
              onTabChange={setGreetingsSubTab}
              birthdays={data.birthdaysThisMonth ?? []}
              anniversaries={data.anniversariesThisMonth ?? []}
            />
          </div>
        </AgBento>
      ) : (
        <>
          {listTab === "massemail" && <MassEmailSection clubId={clubId} />}
          {listTab === "subgroups" && <SubGroupsSection clubId={clubId} />}
          {listTab === "weblinks"  && <WebLinksSection clubId={clubId} />}
        </>
      )}
      </AgTabSwap>
    </AgPage>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tab strip: BoardUI pill tabs
// ──────────────────────────────────────────────────────────────────────────

function CommTabBar({ active, onChange }: { active: CommTab; onChange: (k: CommTab) => void }) {
  return (
    <div className="overflow-x-auto">
      <PillTabList aria-label="Communication sections" className="rounded-2lg bg-background-secondary-default p-1">
        {COMM_TABS.map((t) => (
          <PillTab key={t.key} variant="gray" isSelected={active === t.key} onSelect={() => onChange(t.key)}>
            {t.label}
          </PillTab>
        ))}
      </PillTabList>
    </div>
  );
}


// ──────────────────────────────────────────────────────────────────────────
// Column: Greetings
// ──────────────────────────────────────────────────────────────────────────

function GreetingsColumn({
  clubId, tab, onTabChange, birthdays, anniversaries,
}: {
  clubId: number;
  tab: GreetingsSubTab;
  onTabChange: (t: GreetingsSubTab) => void;
  birthdays: { name: string; mobile: string | null; day: number; kind: string }[];
  anniversaries: { name: string; mobile: string | null; day: number; kind: string }[];
}) {
  const todayDay = new Date().getDate();
  // Inclusive 7-day window starting today. Month wraps are rare (only matters
  // for last-week-of-month tabs), so a simple [today, today+6] is fine.
  const weekEnd = todayDay + 6;
  const all = [...birthdays, ...anniversaries];
  const filtered = all.filter((r) => {
    if (tab === "today") return r.day === todayDay;
    if (tab === "week") return r.day >= todayDay && r.day <= weekEnd;
    return true; // month
  }).sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));

  const tabs: { key: GreetingsSubTab; label: string }[] = [
    { key: "today", label: "Today" },
    { key: "week", label: "This Week" },
    { key: "month", label: "This Month" },
  ];

  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-separator-border px-5 py-3">
        <h3 className="m-0 text-headline-semibold text-text-primary">Greetings</h3>
        <div className="ml-auto flex items-center gap-2.5">
          <Link
            href={`/clubs/${clubId}/greetings?returnTo=${encodeURIComponent("/club-admin-dashboard/communication?tab=greetings")}`}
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
          aria-label="Message type"
          selectedKeys={[tab]}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => onTabChange(k as GreetingsSubTab)); }}
        >
          {tabs.map((t) => <SegmentedControlItem key={t.key} id={t.key}>{t.label}</SegmentedControlItem>)}
        </SegmentedControl>
      </div>
      <AgTabSwap id={tab}>
      {filtered.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-5 py-10 text-center">
          <p className="m-0 text-body-medium text-text-secondary">No greetings {tab === "today" ? "today" : tab === "week" ? "this week" : "this month"}.</p>
        </div>
      ) : (
        <ul className="m-0 max-h-72 flex-1 list-none divide-y divide-separator-border overflow-y-auto p-0">
          {filtered.slice(0, 30).map((r, i) => (
            <li key={i} className="flex items-center gap-2 px-5 py-2">
              <Chip variant="bold" color={r.kind === "birthday" ? "blue" : "purple"} className="w-7 shrink-0 tabular-nums" title={r.kind === "birthday" ? "Birthday" : "Anniversary"}>
                {r.day}
              </Chip>
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-body-medium text-text-primary">{r.name}</p>
                <p className="m-0 truncate text-caption-1-medium text-text-secondary">{r.mobile || "–"}</p>
              </div>
              <span className={`shrink-0 text-caption-1-semibold uppercase ${r.kind === "birthday" ? "text-status-blue-text" : "text-status-purple-text"}`}>
                {r.kind === "birthday" ? "bday" : "anniv"}
              </span>
            </li>
          ))}
        </ul>
      )}
      </AgTabSwap>
    </AgCard>
  );
}
