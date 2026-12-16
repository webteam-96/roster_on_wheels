"use client";

import DashboardEvents from "@/components/events/DashboardEvents";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictEventsPage() {
  const { selectedDistrictId } = useAuth();
  return <DashboardEvents scopeType="district" scopeId={selectedDistrictId} />;
}
