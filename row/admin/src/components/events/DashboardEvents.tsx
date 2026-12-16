"use client";

// The Events tab of a district's or club's dashboard (owner 16 Dec): its events right here, no second dashboard.

import { AgPage } from "@/components/ag/AgUi";
import DataState from "@/components/events/EventsStates";
import OrgEvents from "@/components/events/OrgEvents";
import { useEventsData } from "@/components/events/useEventsData";
import { rememberOrgScope } from "@/lib/events/frame";
import { getEventsLink, syncRoles, type ScopeType } from "@/lib/events/orgs";

const copied = new Set<string>();

/** The Events org of this district or club; made on the first visit. Its admins are copied into Events once a visit. */
async function openOrg(scopeType: ScopeType, scopeId: number): Promise<string> {
  const link = await getEventsLink(scopeType, scopeId);
  if (!link.eventsOrgId) throw new Error("Events could not be opened for this district or club.");
  rememberOrgScope(link.eventsOrgId, { scopeType, scopeId });
  const key = `${scopeType}-${scopeId}`;
  if (!copied.has(key)) {
    // A failed copy is no reason to hide the events: the nightly copy runs too.
    await syncRoles(scopeType, scopeId).then(() => copied.add(key), () => {});
  }
  return link.eventsOrgId;
}

export default function DashboardEvents({ scopeType, scopeId }: { scopeType: ScopeType; scopeId: number | null }) {
  const org = useEventsData(scopeId ? () => openOrg(scopeType, scopeId) : null, [scopeType, scopeId]);
  if (org.data && !org.loading) return <OrgEvents key={org.data} orgId={org.data} />;
  return <AgPage><DataState loading={!org.error} error={org.error} onRetry={org.reload}>{null}</DataState></AgPage>;
}
