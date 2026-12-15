"use client";

// Public payment pages: whether the club or district being paid collects online (the Online / Offline switch on its
// Payments page). With it off the page shows this notice in place of the Pay button.

import { useEffect, useState } from "react";
import { getCollectsOnline, type PaymentPageKind } from "@/services/api";

/** The text to show when payments are taken offline only, otherwise null. "loading" until the answer is known. */
export function useOfflineOnly(kind: PaymentPageKind, id: number): string | null | "loading" {
  const [message, setMessage] = useState<string | null | "loading">("loading");
  useEffect(() => {
    let live = true;
    // On an error the button stays: the API refuses an offline club's payment itself.
    getCollectsOnline(kind, id).then((r) => r.message, () => null).then((m) => { if (live) setMessage(m); });
    return () => { live = false; };
  }, [kind, id]);
  return message;
}

export function OfflineOnlyNotice({ message }: { message: string }) {
  return <div role="status" className="rounded-md border border-border-button-default bg-background-secondary-default p-3 text-sm text-text-primary">{message}</div>;
}
