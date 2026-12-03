"use client";

/** Club Admin Dashboard: email settings (N5 Communication). Off until Settings > Features turns on "communication".
 *  Club view is a fork of components/comms/CommsSettings (see ClubCommsSettings.tsx). */

import ProtectedRoute from "@/components/ProtectedRoute";
import ClubCommsSettings from "./ClubCommsSettings";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubCommsSettingsPage() {
  const { selectedClubId } = useAuth();
  if (!selectedClubId) return null;
  return (
    <ProtectedRoute>
      <ClubCommsSettings id={selectedClubId} />
    </ProtectedRoute>
  );
}
