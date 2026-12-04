// When the "Events" menu entry shows (plan E12: Events and QR is a normal ROW module). The platform switch events_qr
// must be on, and the user must manage at least one district or club with the module assigned
// (GET /api/events-links answers only those). A SuperAdmin sees it whenever the switch is on.

export const EVENTS_MENU_PATH = "/events/manage";

/** `scopeCount` is null while the scopes are unknown (not loaded, or the call failed): hidden until known. */
export function eventsMenuVisible(featureOn: boolean, isSuperAdmin: boolean, scopeCount: number | null): boolean {
  if (!featureOn) return false;
  return isSuperAdmin || (scopeCount ?? 0) > 0;
}

/** The Events entry: the workspace itself, or its page inside the club and district layouts (side menu, 4 Dec). */
const EVENTS_ENTRY = /^\/(?:events\/manage|(?:club|district)-admin-dashboard\/events)$/;

/** Nav filter: every other entry passes. */
export function keepNavItem(to: string, eventsVisible: boolean): boolean {
  return eventsVisible || !EVENTS_ENTRY.test(to);
}

const cacheKey = (memberId: number) => `events_menu_scopes:${memberId}`;

/** The scope count cached for this tab's session (one /api/events-links call per sign-in, not per page). */
export function readScopeCount(memberId: number): number | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(memberId));
    return raw === null ? null : Number(raw);
  } catch {
    return null;
  }
}

export function writeScopeCount(memberId: number, count: number): void {
  try {
    sessionStorage.setItem(cacheKey(memberId), String(count));
  } catch {
    /* storage blocked: the next page asks again */
  }
}
