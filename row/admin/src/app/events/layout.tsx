"use client";

// The frame around /events/**. A district's or club's events sit inside that district's or club's own dashboard (owner
// 16 Dec: no second dashboard). Only the platform pages (all districts and clubs, approvals) have a frame of their own,
// for Super Admins. Events itself decides who sees which org and event (plan E2).

import { ReactNode, Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { RiArrowLeftLine } from "@remixicon/react";
import ProtectedRoute from "@/components/ProtectedRoute";
import FeatureGate from "@/components/FeatureGate";
import RoleGate from "@/components/RoleGate";
import NavigationProgress from "@/components/NavigationProgress";
import AgShell from "@/components/ag/AgShell";
import RotaryLoader from "@/components/RotaryLoader";
import { ButtonLink } from "@/components/base/buttons/button";
import { PLATFORM_EVENTS_ICONS, PLATFORM_EVENTS_MENU } from "@/components/events/OrgNav";
import { useAuth } from "@/contexts/AuthContext";
import { findScope, isPlatformPath, knownScope, type EventsScope } from "@/lib/events/frame";
import DistrictAdminDashboardLayoutClient from "@/app/district-admin-dashboard/DistrictAdminDashboardLayoutClient";
import ClubAdminDashboardLayoutClient from "@/app/club-admin-dashboard/ClubAdminDashboardLayoutClient";

export default function EventsLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <NavigationProgress />
        {/* RootShell leaves /events bare (the public site has pages there too), so the gates are put here. */}
        <FeatureGate><RoleGate><EventsFrame>{children}</EventsFrame></RoleGate></FeatureGate>
      </Suspense>
    </ProtectedRoute>
  );
}

function EventsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const { isSuperAdmin, selectedDistrictId, selectedClubId, selectScope } = useAuth();
  const platform = isPlatformPath(pathname);
  const [found, setFound] = useState<{ pathname: string; scope: EventsScope | null } | null>(null);
  // undefined: not known yet; null: no dashboard of the caller's fits (a helper of a single event).
  const scope = platform ? null : knownScope(pathname) ?? (found?.pathname === pathname ? found.scope : undefined);

  useEffect(() => {
    if (platform || scope !== undefined) return;
    let live = true;
    findScope(pathname)
      .catch(() => null) // the page below shows its own error
      .then((s) => { if (live) setFound({ pathname, scope: s }); });
    return () => { live = false; };
  }, [platform, scope, pathname]);

  const district = scope?.scopeType === "district" ? scope.scopeId : null;
  const club = scope?.scopeType === "club" ? scope.scopeId : null;
  const open = district !== null ? selectedDistrictId === district : club !== null ? selectedClubId === club : true;
  useEffect(() => {
    if (open) return;
    selectScope(district !== null ? { districtId: district } : { clubId: club });
  }, [open, district, club, selectScope]);

  if (scope === undefined || !open)
    return <div className="flex h-screen items-center justify-center"><RotaryLoader /></div>;
  if (district !== null) return <DistrictAdminDashboardLayoutClient>{children}</DistrictAdminDashboardLayoutClient>;
  if (club !== null) return <ClubAdminDashboardLayoutClient>{children}</ClubAdminDashboardLayoutClient>;
  return (
    <AgShell
      kind={isSuperAdmin ? "super-admin" : "district-admin"}
      roleLabel={isSuperAdmin ? "Super Admin" : "Event team"}
      nav={platform ? PLATFORM_EVENTS_MENU : []}
      icons={PLATFORM_EVENTS_ICONS}
      pageTitle="Events"
      topbarEnd={<ButtonLink href="/admin" variant="secondary" leadingIcon={RiArrowLeftLine}>Back to dashboard</ButtonLink>}
    >
      {children}
    </AgShell>
  );
}
