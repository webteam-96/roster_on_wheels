"use client";

// Kaizen Events in ROW (docs/plans/2026-12-01-events-qr-integration.md). One workspace for every district and club
// the signed-in admin manages; Events itself decides who sees which org and event (plan E2).

import { ReactNode, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import NavigationProgress from "@/components/NavigationProgress";
import { ArrowLeft } from "@/components/icons";
import { withBase } from "@/lib/basePath";

export default function EventsLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
      <div className="min-h-screen bg-background">
        <header className="flex items-center justify-between gap-3 border-b border-[color:var(--row-line)] px-6 py-3">
          <Link href="/events/manage" className="flex items-center gap-3">
            <Image src={withBase("/brand/row-logo.png")} alt="Roster On Wheels" width={120} height={52} className="h-8 w-auto" />
            <span className="text-sm font-semibold text-primary">Events</span>
          </Link>
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </Link>
        </header>
        <main className="mx-auto max-w-6xl">{children}</main>
      </div>
    </ProtectedRoute>
  );
}
