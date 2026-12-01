"use client";

// One event: header and the section tabs. Part 1 sections: overview, form, landing, registrations, members, team,
// coupons, reports. Part 2 sections (pages built separately): messaging, badges, gate, content, exhibitors,
// engagement, cct, analytics.

import { ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import DataState from "@/components/events/EventsStates";
import { EventContext } from "@/components/events/EventContext";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { STATUS_LABEL, getEvent } from "@/lib/events/events";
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

export default function EventLayout({ children }: { children: ReactNode }) {
  const { eventId } = useParams<{ eventId: string }>();
  const pathname = usePathname() ?? "";
  const fmt = useFormat();
  const ev = useEventsData(() => getEvent(eventId), [eventId]);
  const base = `/events/${eventId}`;
  const rest = pathname.slice(pathname.indexOf(base) + base.length).replace(/^\//, "");
  const section = rest.split("/")[0];

  return (
    <div className="space-y-4 p-6">
      <DataState
        loading={ev.loading && !ev.data}
        error={ev.error}
        onRetry={ev.reload}
        skeleton={<div className="space-y-2"><Skeleton className="h-8 w-72" /><Skeleton className="h-4 w-48" /></div>}
      >
        {ev.data && (
          <EventContext.Provider value={{ event: ev.data, setEvent: ev.setData, reload: ev.reload }}>
            <div>
              <Link href={`/events/org/${ev.data.organizationId}`} className="text-sm text-muted-foreground hover:text-foreground">
                {ev.data.organizationName}
              </Link>
              <h1 className="text-2xl font-bold tracking-tight text-primary">{ev.data.name}</h1>
              <p className="text-sm text-muted-foreground">
                {[
                  STATUS_LABEL[ev.data.status] ?? ev.data.status,
                  ev.data.startsOn ? fmt.date(ev.data.startsOn) : null,
                  [ev.data.venue, ev.data.city].filter(Boolean).join(", ") || null,
                ].filter(Boolean).join(" · ")}
              </p>
            </div>
            <nav className="flex gap-1 overflow-x-auto border-b border-[color:var(--row-line)]" aria-label="Event sections">
              {SECTIONS.map((s) => (
                <Link
                  key={s.path}
                  href={s.path ? `${base}/${s.path}` : base}
                  aria-current={section === s.path ? "page" : undefined}
                  className={cn(
                    "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
                    section === s.path ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
            <div className="space-y-6 pt-2">{children}</div>
          </EventContext.Provider>
        )}
      </DataState>
    </div>
  );
}
