"use client";

// Kaizen Events in ROW (docs/plans/2026-12-01-events-qr-integration.md). One workspace for every district and club
// the signed-in admin manages; Events itself decides who sees which org and event (plan E2).
// Frame (3 Dec): the admin shell (AgShell: header, navy sidebar), with the Events menu in the sidebar.

import { ReactNode, Suspense } from "react";
import { usePathname } from "next/navigation";
import { RiArrowLeftLine } from "@remixicon/react";
import ProtectedRoute from "@/components/ProtectedRoute";
import NavigationProgress from "@/components/NavigationProgress";
import AgShell from "@/components/ag/AgShell";
import { ButtonLink } from "@/components/base/buttons/button";
import { eventsMenuIcons, eventsMenu } from "@/components/events/OrgNav";
import { useAuth } from "@/contexts/AuthContext";

export default function EventsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const { isSuperAdmin } = useAuth();
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
      <AgShell
        kind={isSuperAdmin ? "super-admin" : "district-admin"}
        roleLabel={isSuperAdmin ? "Super Admin" : "Admin"}
        nav={eventsMenu(pathname, isSuperAdmin)}
        icons={eventsMenuIcons(pathname)}
        pageTitle="Events"
        topbarEnd={<ButtonLink href="/admin" variant="secondary" leadingIcon={RiArrowLeftLine}>Back to dashboard</ButtonLink>}
      >
        {children}
      </AgShell>
    </ProtectedRoute>
  );
}
