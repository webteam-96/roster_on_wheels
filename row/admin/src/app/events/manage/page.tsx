"use client";

// M05: the districts and clubs this admin manages where the Events and QR module is on (plan E12: the API links each
// one to Events on the way), and the way into its events.

import { useState } from "react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { cx } from "@/utils/cx";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { NoticesCard } from "@/components/events/NoticesCard";
import { MySetupCard } from "@/components/events/SetupChecklist";
import { eventsErrorMessage } from "@/lib/events/http";
import { getEventsLink, getEventsLinks, syncRoles, type EventsLink } from "@/lib/events/orgs";

const key = (l: EventsLink) => `${l.scopeType}-${l.scopeId}`;

export default function EventsHubPage() {
  const links = useEventsData(() => getEventsLinks(), []);
  const { isSuperAdmin } = useAuth();
  const fmt = useFormat();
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
  const districts = rows.filter((l) => l.scopeType === "district").length;
  const linked = rows.filter((l) => l.eventsOrgId).length;
  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#F7A81B">Events and QR</HeroChip>{isSuperAdmin && <HeroChip>Super admin</HeroChip>}</>}
        title="Events"
        lead="Registered and ticketed events: conferences, fundraisers, expos. Open a district or club to create events, build the registration form and follow registrations."
      >
        <HeroTile label="Districts and clubs" value={links.data ? fmt.number(rows.length) : "-"} sub="With Events and QR on" />
        <HeroTile label="Districts" value={links.data ? fmt.number(districts) : "-"} />
        <HeroTile label="Clubs" value={links.data ? fmt.number(rows.length - districts) : "-"} />
        <HeroTile label="Connected" value={links.data ? `${fmt.number(linked)} of ${fmt.number(rows.length)}` : "-"} sub="Reached in Events" />
      </AgHero>
      {rows.length > 0 && <NoticesCard />}
      {rows.length > 0 && <MySetupCard />}
      <DataState
        loading={links.loading}
        error={links.error}
        onRetry={links.reload}
        empty={rows.length === 0}
        emptyText="Events and QR is not switched on for any district or club you manage. A super admin can assign the module."
      >
        <AgCard>
          <AgSectionHead title="Your districts and clubs" hint="Refresh admins copies this district's or club's admins into Events." />
          <AgTable label="Districts and clubs">
            <thead>
              <tr>
                <th scope="col" className={agTh}>District or club</th>
                <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={key(l)}>
                  <td className={agTd}>
                    <div className="text-body-semibold">{l.name}</div>
                    <div className="text-caption-1-medium text-text-secondary">{l.scopeType === "district" ? "District" : "Club"}</div>
                  </td>
                  <td className={agTd}>
                    {l.eventsOrgId ? (
                      <div className="flex justify-end gap-2">
                        <Button size="small" variant="secondary" disabled={busy === key(l)} onClick={() => sync(l)}>Refresh admins</Button>
                        <ButtonLink size="small" href={`/events/org/${l.eventsOrgId}`}>Open events</ButtonLink>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <span className="text-body-regular text-text-secondary">Events could not be reached.</span>
                        <Button size="small" variant="secondary" disabled={busy === key(l)} onClick={() => retry(l)}>Retry</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      </DataState>
      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
      <SuccessAlert open={!!note} title="Done" description={note || ""} onOk={() => setNote(null)} />
    </AgPage>
  );
}
