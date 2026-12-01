"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { getEventsLinks } from "@/lib/events/orgs";
import { eventsMenuVisible, readScopeCount, writeScopeCount } from "@/lib/events/menu";

/** True when the "Events" menu entry should show (lib/events/menu.ts). */
export function useEventsMenuVisible(): boolean {
  const { user, isSuperAdmin } = useAuth();
  const featureOn = useFeatureLoadedOn("events_qr");
  const memberId = user?.memberId ?? 0;
  const needScopes = featureOn && !isSuperAdmin && memberId > 0;
  const [fetched, setFetched] = useState<number | null>(null);
  // Feature switches load after mount, so this first runs in the browser (no hydration mismatch).
  const cached = needScopes ? readScopeCount(memberId) : null;

  useEffect(() => {
    if (!needScopes || cached !== null) return;
    let live = true;
    getEventsLinks()
      .then((rows) => {
        writeScopeCount(memberId, rows.length);
        if (live) setFetched(rows.length);
      })
      // Not cached on failure, so the next page asks again; hidden meanwhile.
      .catch(() => {});
    return () => { live = false; };
  }, [needScopes, memberId, cached]);

  return eventsMenuVisible(featureOn, isSuperAdmin, needScopes ? cached ?? fetched : null);
}
