"use client";

// Navy AG lead card for one event section page: event name as title, section and status chips, one-line lead, the
// page's main actions, and figure tiles. Pages pass tiles from data they load; without them the tiles show the
// event's own dates, registration window and capacity (from the event the layout already loaded).

import type { ReactNode } from "react";
import { AG } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useEvent } from "@/components/events/EventContext";
import { useFormat } from "@/hooks/useFormat";
import { KIND_LABEL, STATUS_LABEL } from "@/lib/events/events";

export interface HeroFigure { label: string; value: ReactNode; sub?: ReactNode }

export function EventHero({ section, lead, action, tiles }: { section: string; lead: ReactNode; action?: ReactNode; tiles?: HeroFigure[] }) {
  const { event: e } = useEvent();
  const fmt = useFormat();
  const place = [e.venue, e.city].filter(Boolean).join(", ");
  const fallback: HeroFigure[] = [
    { label: "Starts", value: e.startsOn ? fmt.date(e.startsOn) : "Not set", sub: e.endsOn ? `Ends ${fmt.date(e.endsOn)}` : undefined },
    { label: "Registration", value: e.registrationEnabled ? "Open" : "Closed", sub: e.registrationClosesAt ? `Closes ${fmt.date(e.registrationClosesAt)}` : undefined },
    { label: "Places", value: e.maxRegistrations != null ? fmt.number(e.maxRegistrations) : "No limit" },
    { label: "Access", value: e.registrationVisibility === "invited_only" ? "Invited" : "Public", sub: KIND_LABEL[e.kind] ?? e.kind },
  ];
  return (
    <AgHero
      chips={<>
        <HeroChip>{section}</HeroChip>
        <HeroChip dot={e.status === "active" ? "#4ADE80" : e.status === "paused" ? AG.gold : undefined}>{STATUS_LABEL[e.status] ?? e.status}</HeroChip>
        {place && <HeroChip>{place}</HeroChip>}
      </>}
      title={e.name}
      lead={lead}
      action={action && <div className="flex flex-wrap items-end gap-2">{action}</div>}
    >
      {(tiles ?? fallback).map((t) => <HeroTile key={t.label} label={t.label} value={t.value} sub={t.sub} />)}
    </AgHero>
  );
}
