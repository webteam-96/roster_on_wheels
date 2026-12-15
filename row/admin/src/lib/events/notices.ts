// The Events panel bell (me/notifications?box=panel): setup handoffs, setup comments and approval decisions
// (Events 1b5b70b6, ef89a01b, 14 Dec). Events links them to its own panel; ROW turns that into the ROW page.
import { eventsFetch } from "./http";
import { setupHref } from "./setup";

export interface EventsNotice {
  id: string;
  title: string;
  body?: string | null;
  read: boolean;
  createdAt: string;
  deepLink?: string | null;
}

export const getNotices = () => eventsFetch<{ items: EventsNotice[]; unread: number }>("me/notifications?box=panel");
export const markNoticesRead = () => eventsFetch<{ unread: number }>("me/notifications/read-all?box=panel", { method: "POST" });

/** Events panel paths whose ROW page has another name; the rest keep theirs. */
const PAGES: Record<string, string> = {
  "#event-details": "/edit",
  "/gate/categories": "/gate?tab=categories",
  "/gate/templates": "/badges",
  "/gate/booths": "/gate?tab=booths",
  "/gate/deliveries": "/badges?tab=send",
};
const SAME = new Set(["", "/landing", "/content", "/form", "/payments", "/messaging", "/finance"]);

/** The ROW page for an Events panel link, or undefined when it is not an event link. */
export function noticeHref(link: string | null | undefined): string | undefined {
  const m = /^\/event\/([0-9a-f-]{36})(.*)$/i.exec(link ?? "");
  if (!m) return undefined;
  const [, id, rest] = m;
  const key = /^\?comments=([\w.-]+)$/.exec(rest)?.[1];
  if (key && setupHref(key, id)) return `/events/${id}?comments=${key}`;
  return `/events/${id}${PAGES[rest] ?? (SAME.has(rest) ? rest : "")}`;
}
