"use client";

// The money screens (payments, cash, finance, wallet, fee rules) behind NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED: while it
// is off the page shows a notice and its content is never mounted, so no money call is made.

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PAYMENTS_ENABLED } from "@/lib/events/money";
import { EventsEmpty } from "@/components/events/EventsData";

export function PaymentsGate({ children }: { children: ReactNode }) {
  if (!PAYMENTS_ENABLED) {
    return (
      <EventsEmpty>
        <span className="block font-medium text-foreground">Online payments are coming soon</span>
        <span className="mt-1 block text-sm">Payments, cash, finance and wallets open here once online payment is switched on.</span>
      </EventsEmpty>
    );
  }
  return <>{children}</>;
}

/** The sub-sections of one money page, as a row of toggles. */
export function SectionSwitch<K extends string>({ value, onChange, items, label }: { value: K; onChange: (k: K) => void; items: { key: K; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {items.map((i) => (
        <button
          key={i.key}
          type="button"
          aria-pressed={value === i.key}
          onClick={() => onChange(i.key)}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm font-medium",
            value === i.key ? "border-primary bg-primary text-primary-foreground" : "border-[color:var(--row-line)] text-muted-foreground hover:text-foreground",
          )}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}
