"use client";

// M12 fee rules (phase 6), read only: the platform fee taken on online payments. Rules are kept in Events.

import { useParams } from "next/navigation";
import { EventsHeader } from "@/components/events/EventsStates";
import { EventsData, EventsEmpty, SimpleTable, useEventsData } from "@/components/events/EventsData";
import OrgNav from "@/components/events/OrgNav";
import { PaymentsGate } from "@/components/events/PaymentsGate";
import { listFeeRules, percent } from "@/lib/events/finance";
import { money, platformMoneyAllowed } from "@/lib/events/money";
import { useAuth } from "@/contexts/AuthContext";

export default function FeeRulesPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const allowed = platformMoneyAllowed(useAuth().isSuperAdmin);
  return (
    <div className="space-y-6 p-6">
      <OrgNav orgId={orgId} />
      <EventsHeader title="Fee rules" text="The fee taken on each online payment. The first active rule that fits an event applies." />
      <PaymentsGate>{allowed ? <Rules /> : <EventsEmpty>Only a super admin can see the fee rules.</EventsEmpty>}</PaymentsGate>
    </div>
  );
}

const KIND: Record<string, string> = { exhibition: "Exhibitions", registrant: "Registrations", custom: "Custom events" };

function Rules() {
  const state = useEventsData("fee-rules", (signal) => listFeeRules(signal));
  return (
    <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No fee rules are set.">
      {(rows) => (
        <SimpleTable rows={[...rows].sort((a, b) => a.priority - b.priority)} rowKey={(r) => r.id} columns={[
          { header: "Applies to", cell: (r) => (r.catchAll ? "Every other event" : KIND[r.eventKind ?? ""] ?? r.eventKind ?? "Any event") },
          { header: "Event volume", cell: (r) => (r.minVolumePaise == null && r.maxVolumePaise == null ? "Any" : `${money(r.minVolumePaise ?? 0)} to ${r.maxVolumePaise == null ? "no limit" : money(r.maxVolumePaise)}`) },
          { header: "Fee", className: "text-right tabular-nums", cell: (r) => percent(r.rateBasisPoints) },
          { header: "Tax on fee", className: "text-right tabular-nums", cell: (r) => percent(r.gstBasisPoints) },
          { header: "Status", cell: (r) => (r.isActive ? "Active" : "Off") },
          { header: "Note", cell: (r) => r.note ?? "" },
        ]} />
      )}
    </EventsData>
  );
}
