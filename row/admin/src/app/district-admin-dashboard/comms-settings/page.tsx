"use client";

/** District Admin Dashboard: email settings and the Governor's note (N5 Communication). Off until "communication" is on.
 *  District view is a fork in this folder (DistrictCommsSettings.tsx) of the shared components/comms/CommsSettings. */

import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictCommsSettings from "./DistrictCommsSettings";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictCommsSettingsPage() {
  const { selectedDistrictId } = useAuth();
  if (!selectedDistrictId) return null;
  return (
    <ProtectedRoute>
      <DistrictCommsSettings id={selectedDistrictId} />
    </ProtectedRoute>
  );
}
