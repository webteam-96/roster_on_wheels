"use client";

// M05: the districts and clubs this admin manages where the Events and QR module is on (plan E12: the API links each
// one to Events on the way), and the way into its events.

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import DataState, { EventsHeader } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { eventsErrorMessage } from "@/lib/events/http";
import { getEventsLink, getEventsLinks, syncRoles, type EventsLink } from "@/lib/events/orgs";

const key = (l: EventsLink) => `${l.scopeType}-${l.scopeId}`;

export default function EventsHubPage() {
  const links = useEventsData(() => getEventsLinks(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function retry(l: EventsLink) {
    setBusy(key(l));
    try {
      const row = await getEventsLink(l.scopeType, l.scopeId);
      links.setData((links.data ?? []).map((x) => (key(x) === key(l) ? { ...x, ...row, name: row.name || x.name } : x)));
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function sync(l: EventsLink) {
    setBusy(key(l));
    try {
      await syncRoles(l.scopeType, l.scopeId);
      setNote(`Admins of ${l.name} are up to date in Events.`);
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const rows = links.data ?? [];
  return (
    <div className="space-y-6 p-6">
      <EventsHeader
        title="Events"
        text="Registered and ticketed events: conferences, fundraisers, expos. Open a district or club to create events, build the registration form and follow registrations."
      />
      <DataState
        loading={links.loading}
        error={links.error}
        onRetry={links.reload}
        empty={rows.length === 0}
        emptyText="Events and QR is not switched on for any district or club you manage. A super admin can assign the module."
      >
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">District or club</th>
                  <th className="p-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={key(l)} className="border-b last:border-0">
                    <td className="p-3">
                      <div className="font-medium">{l.name}</div>
                      <div className="text-xs text-muted-foreground">{l.scopeType === "district" ? "District" : "Club"}</div>
                    </td>
                    <td className="p-3">
                      {l.eventsOrgId ? (
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" disabled={busy === key(l)} onClick={() => sync(l)}>Refresh admins</Button>
                          <Button asChild size="sm">
                            <Link href={`/events/org/${l.eventsOrgId}`}>Open events</Link>
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-3">
                          <span className="text-muted-foreground">Events could not be reached.</span>
                          <Button variant="outline" size="sm" disabled={busy === key(l)} onClick={() => retry(l)}>Retry</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
      <SuccessAlert open={!!note} title="Done" description={note || ""} onOk={() => setNote(null)} />
    </div>
  );
}
