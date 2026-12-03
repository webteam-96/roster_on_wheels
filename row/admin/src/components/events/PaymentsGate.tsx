"use client";

// The money screens (payments, cash, finance, wallet, fee rules) behind NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED: while it
// is off the page shows a notice and its content is never mounted, so no money call is made.

import type { ReactNode } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { PAYMENTS_ENABLED } from "@/lib/events/money";
import { EventsEmpty } from "@/components/events/EventsData";

export function PaymentsGate({ children }: { children: ReactNode }) {
  if (!PAYMENTS_ENABLED) {
    return (
      <EventsEmpty>
        <span className="block text-body-semibold text-text-primary">Online payments are coming soon</span>
        <span className="mt-1 block">Payments, cash, finance and wallets open here once online payment is switched on.</span>
      </EventsEmpty>
    );
  }
  return <>{children}</>;
}

/** The sub-sections of one money page, as a BoardUI segmented control. */
export function SectionSwitch<K extends string>({ value, onChange, items, label }: { value: K; onChange: (k: K) => void; items: { key: K; label: string }[]; label: string }) {
  return (
    <div className="overflow-x-auto">
      <SegmentedControl aria-label={label} selectedKeys={[value]} onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) onChange(String(k) as K); }}>
        {items.map((i) => <SegmentedControlItem key={i.key} id={i.key}>{i.label}</SegmentedControlItem>)}
      </SegmentedControl>
    </div>
  );
}
