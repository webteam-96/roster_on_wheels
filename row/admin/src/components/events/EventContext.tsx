"use client";

import { createContext, useContext } from "react";
import type { EventDetail } from "@/lib/events/events";

export interface EventContextValue {
  event: EventDetail;
  /** Replace the event after a save, or reload it from Events. */
  setEvent: (e: EventDetail) => void;
  reload: () => void;
}

export const EventContext = createContext<EventContextValue | null>(null);

/** The event the `events/[eventId]` layout loaded. Use only under that layout. */
export function useEvent(): EventContextValue {
  const v = useContext(EventContext);
  if (!v) throw new Error("useEvent outside events/[eventId]/layout");
  return v;
}
