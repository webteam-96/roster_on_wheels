"use client";

// What Events tells this admin: it is your turn on a setup step, someone commented, a request was approved or rejected.

import { useState } from "react";
import Link from "next/link";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { getNotices, markNoticesRead, noticeHref } from "@/lib/events/notices";

export function NoticesCard() {
  const notices = useEventsData(() => getNotices(), []);
  const fmt = useFormat();
  const [busy, setBusy] = useState(false);
  const unread = notices.data?.items.filter((n) => !n.read) ?? [];
  // A helper card: nothing new, or a failed read, shows nothing.
  if (unread.length === 0) return null;

  async function clear() {
    setBusy(true);
    try {
      await markNoticesRead();
    } catch {
      /* still listed after the reload */
    }
    setBusy(false);
    notices.reload();
  }

  return (
    <AgCard ariaLabel="Event notices">
      <AgSectionHead
        title="Event notices"
        action={<Button size="small" variant="secondary" disabled={busy} onClick={clear}>Mark all as read</Button>}
      />
      <ul className="m-0 list-none divide-y divide-separator-border p-0">
        {unread.map((n) => {
          const href = noticeHref(n.deepLink);
          return (
            <li key={n.id} className="py-3">
              {href ? (
                <Link href={href} className="text-body-medium font-semibold text-text-primary hover:underline">{n.title}</Link>
              ) : (
                <span className="text-body-medium font-semibold text-text-primary">{n.title}</span>
              )}
              {n.body && <p className="m-0 break-words text-body-regular text-text-secondary">{n.body}</p>}
              <p className="m-0 text-caption-1-medium text-text-secondary">{fmt.dateTime(n.createdAt)}</p>
            </li>
          );
        })}
      </ul>
    </AgCard>
  );
}
