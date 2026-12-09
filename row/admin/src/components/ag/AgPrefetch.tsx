"use client";

// Loads the main AG pages' data in the background once the dashboard is open, so the first click on each page shows
// it at once instead of a full-page skeleton (owner 2 Dec). Keys and fetchers must match the pages' useAgData calls.
import { useEffect } from "react";
import { getAgDashboardClubs, getAgDashboardDistrict, getAgDashboardMembership, getAgDashboardProjects } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useAgYearId } from "@/hooks/useAgYearId";
import { prefetchAgData } from "./useAgData";

export default function AgPrefetch() {
  const { selectedDistrictId } = useAuth();
  const { yearId, ready } = useAgYearId();
  useEffect(() => {
    if (!ready) return;
    prefetchAgData(`ag-clubs:${yearId}:${selectedDistrictId}`, () => getAgDashboardClubs(yearId, null, selectedDistrictId));
    prefetchAgData(`ag-district:${yearId}:${selectedDistrictId}`, () => getAgDashboardDistrict(yearId, null, selectedDistrictId));
    prefetchAgData(`ag-membership:${yearId}:${selectedDistrictId}`, () => getAgDashboardMembership(yearId, null, selectedDistrictId));
    prefetchAgData(`ag-projects:${yearId}:${selectedDistrictId}`, () => getAgDashboardProjects(yearId, null, selectedDistrictId));
  }, [yearId, selectedDistrictId, ready]);
  return null;
}
