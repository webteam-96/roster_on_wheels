"use client";

// One event: header and the section tabs. Part 1 sections: overview, form, landing, registrations, members, team,
// coupons, reports. Part 2 sections (pages built separately): messaging, badges, gate, content, exhibitors,
// engagement, cct, analytics.

import { ReactNode } from "react";
import Link from "next/link";
import { notFound, useParams, usePathname } from "next/navigation";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { ArrowLeft } from "@/components/icons";
import DataState from "@/components/events/EventsStates";
import { EventContext } from "@/components/events/EventContext";
import { useEventsData } from "@/components/events/useEventsData";
import { cn } from "@/lib/utils";
import { getEvent } from "@/lib/events/events";
import { orgName } from "@/lib/events/orgs";
import { PAYMENTS_ENABLED } from "@/lib/events/money";

const SECTIONS: { path: string; label: string }[] = [
  { path: "", label: "Overview" },
  { path: "form", label: "Form" },
  { path: "landing", label: "Landing page" },
  { path: "registrations", label: "Registrations" },
  { path: "members", label: "Invite list" },
  { path: "team", label: "Team" },
  { path: "coupons", label: "Coupons" },
  { path: "reports", label: "Reports" },
  { path: "messaging", label: "Messaging" },
  { path: "badges", label: "Badges" },
  { path: "gate", label: "Gate" },
  { path: "content", label: "Content" },
  { path: "exhibitors", label: "Exhibitors" },
  { path: "engagement", label: "Engagement" },
  { path: "cct", label: "Contact exchange" },
  { path: "analytics", label: "Analytics" },
  // Phase 6 money tabs: only while NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED is on.
  ...(PAYMENTS_ENABLED
    ? [{ path: "payments", label: "Payments" }, { path: "cash", label: "Cash and kiosk" }, { path: "finance", label: "Finance" }, { path: "wallet", label: "Wallets" }]
    : []),
];

// /events/manage and /events/org/.. are pages of their own, so a deeper URL such as /events/manage/analytics lands
// here with "manage" as the event id. That is no event: show Page Not Found and do not ask Events for it.
const NOT_EVENT_IDS = ["manage", "org"];

export default function EventLayout({ children }: { children: ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const pathname = usePathname() ?? "";
  const isEvent = !NOT_EVENT_IDS.includes(eventId);
  const ev = useEventsData(isEvent ? () => getEvent(eventId) : null, [eventId]);
  if (!isEvent) notFound();
  const base = `/events/${eventId}`;
  const rest = pathname.slice(pathname.indexOf(base) + base.length).replace(/^\//, "");
  const section = rest.split("/")[0];

  return (
    <div className="flex flex-col gap-4">
      <DataState
        loading={ev.loading && !ev.data}
        error={ev.error}
        onRetry={ev.reload}
        skeleton={<div className="space-y-4"><Skeleton className="h-[260px] w-full rounded-2lg" /><Skeleton className="h-9 w-full" /></div>}
      >
        {ev.data && (
          <EventContext.Provider value={{ event: ev.data, setEvent: ev.setData, reload: ev.reload }}>
            {/* Each section page opens with the navy EventHero (event name, status, dates), so no title here. */}
            <Link href={`/events/org/${ev.data.organizationId}`} className="inline-flex items-center gap-1.5 self-start rounded-sm text-body-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <ArrowLeft className="size-4" aria-hidden /> {orgName(ev.data.organizationName)}
            </Link>
            <nav className="flex gap-1 overflow-x-auto border-b border-separator-border" aria-label="Event sections">
              {SECTIONS.map((s) => (
                <Link
                  key={s.path}
                  href={s.path ? `${base}/${s.path}` : base}
                  aria-current={section === s.path ? "page" : undefined}
                  className={cn(
                    "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                    section === s.path ? "border-accent-500 text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
            <div className="pt-2">{children}</div>
          </EventContext.Provider>
        )}
      </DataState>
    </div>
  );
}
