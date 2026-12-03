"use client";

import { useAuth } from "@/contexts/AuthContext";
import { AgCard } from "@/components/ag/AgUi";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiArrowLeftLine, RiArrowRightSLine } from "@remixicon/react";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";

// Cashfree KYC is not offered on ROW (India-only payment provider).
const cards = [
  {
    title: "Shirt & Food Preference Master",
    description: "T-shirt sizes and food preferences for event registrations",
    href: "/settings/event-masters",
  },
  // {
  //   title: "Event Payment Links",
  //   description: "Create & manage event payment links",
  //   href: "/settings/event-payment-links",
  // },
  {
    title: "Club Dues",
    description: "Payment links clubs send to their members for dues",
    href: "/settings/membership-dues",
  },
  {
    title: "District Dues",
    description: "Dues each district collects from its clubs",
    href: "/settings/club-dues",
  },
];

export default function PaymentsAndDuesPage() {
  const { isSuperAdmin } = useAuth();

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-muted-foreground mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex min-w-0 items-center gap-3">
          <ButtonLink href="/settings" variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back to settings" />
          <div className="min-w-0">
            <h1 className="m-0 text-title-1-medium text-text-primary">Payments & Dues</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Event payment masters, club dues and district dues.</p>
          </div>
        </header>

        <AgCard padded={false}>
          <ul className="m-0 list-none p-0">
            {cards.map((card, i) => (
              <li key={card.href} className={i ? "border-t border-separator-border" : undefined}>
                <Link href={card.href} className="flex items-center gap-4 px-6 py-5 outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                  <div className="min-w-0 flex-1">
                    <div className="text-headline-medium text-text-primary">{card.title}</div>
                    <div className="mt-0.5 text-body-regular text-text-secondary">{card.description}</div>
                  </div>
                  <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary rtl:rotate-180" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
