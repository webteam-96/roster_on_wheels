"use client";


import { AgCard } from "@/components/ag/AgUi";
import { useAuth } from "@/contexts/AuthContext";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Coins } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";

const cards = [
  {
    title: "Credit Management",
    description: "Manage email credits for clubs & districts",
    icon: Coins,
    href: "/settings/credit-management",
  },
];

export default function EmailCreditsPage() {
  const { isSuperAdmin } = useAuth();

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/settings" aria-label="Back" title="Back"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="m-0 text-title-1-medium text-text-primary">Email Credits</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Manage email credits across clubs and districts</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card) => (
            <Link key={card.href} href={card.href}>
              <AgCard padded={false} className="hover:border-primary/50 hover:shadow-md transition-all cursor-pointer h-full">
                <CardContent className="p-6 flex flex-col items-center text-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <card.icon className="h-7 w-7" />
                  </div>
                  <h3 className="text-lg font-semibold text-primary">{card.title}</h3>
                  <p className="text-sm text-text-secondary">{card.description}</p>
                </CardContent>
              </AgCard>
            </Link>
          ))}
        </div>
      </div>
    </ProtectedRoute>
  );
}
