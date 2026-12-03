"use client";

// M12 fee rules (phase 6), read only: the platform fee taken on online payments. Rules are kept in Events.

import { EventsErrorCard, EventsEmptyCard } from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/EventsData";
import { PaymentsGate } from "@/components/events/PaymentsGate";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { listFeeRules, percent } from "@/lib/events/finance";
import { money, platformMoneyAllowed, PAYMENTS_ENABLED } from "@/lib/events/money";
import { useAuth } from "@/contexts/AuthContext";
import { cx } from "@/utils/cx";

export default function FeeRulesPage() {
  const allowed = platformMoneyAllowed(useAuth().isSuperAdmin);
  if (PAYMENTS_ENABLED && allowed) return <AgPage><Rules /></AgPage>;
  return (
    <AgPage>
      <AgHero chips={<HeroChip dot="#F7A81B">Events and QR</HeroChip>} title="Fee rules" lead={LEAD}>
        <HeroTile label="Online payments" value={PAYMENTS_ENABLED ? "On" : "Coming soon"} />
      </AgHero>
      <PaymentsGate>
        <EventsEmptyCard>Only a super admin can see the fee rules.</EventsEmptyCard>
      </PaymentsGate>
    </AgPage>
  );
}

const LEAD = "The fee taken on each online payment. The first active rule that fits an event applies.";
const KIND: Record<string, string> = { exhibition: "Exhibitions", registrant: "Registrations", custom: "Custom events" };

function Rules() {
  const state = useEventsData("fee-rules", (signal) => listFeeRules(signal));
  const rows = state.data ? [...state.data].sort((a, b) => a.priority - b.priority) : [];
  const active = rows.filter((r) => r.isActive).length;
  return (
    <>
      <AgHero
        chips={<HeroChip dot="#F7A81B">Events and QR</HeroChip>}
        title="Fee rules"
        lead={LEAD}
      >
        <HeroTile label="Rules" value={state.data ? rows.length : "-"} />
        <HeroTile label="Active" value={state.data ? active : "-"} />
        <HeroTile label="Off" value={state.data ? rows.length - active : "-"} />
      </AgHero>
      {state.error != null && <EventsErrorCard error={state.error} onRetry={state.reload} />}
      {state.data === undefined ? (
        !state.error && <div aria-busy="true"><TableSkeleton rows={4} /></div>
      ) : rows.length === 0 ? (
        <EventsEmptyCard>No fee rules are set.</EventsEmptyCard>
      ) : (
        <AgCard>
          <AgSectionHead title="Rules in order" hint="Read only. Rules are kept in Events." />
          <AgTable label="Fee rules">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Applies to</th>
                <th scope="col" className={agTh}>Event volume</th>
                <th scope="col" className={cx(agTh, "text-end")}>Fee</th>
                <th scope="col" className={cx(agTh, "text-end")}>Tax on fee</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={agTd}>{r.catchAll ? "Every other event" : KIND[r.eventKind ?? ""] ?? r.eventKind ?? "Any event"}</td>
                  <td className={agTd}>{r.minVolumePaise == null && r.maxVolumePaise == null ? "Any" : `${money(r.minVolumePaise ?? 0)} to ${r.maxVolumePaise == null ? "no limit" : money(r.maxVolumePaise)}`}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{percent(r.rateBasisPoints)}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{percent(r.gstBasisPoints)}</td>
                  <td className={agTd}><AgPill tone={r.isActive ? "good" : "neutral"}>{r.isActive ? "Active" : "Off"}</AgPill></td>
                  <td className={cx(agTd, "text-text-secondary")}>{r.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </AgCard>
      )}
    </>
  );
}
