"use client";

import DashboardEvents from "@/components/events/DashboardEvents";
import { useAuth } from "@/contexts/AuthContext";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";

export default function ClubEventsPage() {
  const { selectedClubId } = useAuth();
  const { overview } = useClubAdminCache();
  return <DashboardEvents scopeType="club" scopeId={selectedClubId ?? overview?.club?.clubId ?? null} />;
}
