"use client";

import { useAuth } from "@/contexts/AuthContext";
import ClubEmailLog from "./ClubEmailLog";

export default function ClubEmailLogPage() {
  const { selectedClubId } = useAuth();
  if (!selectedClubId) return null;
  return <ClubEmailLog base={`club/${selectedClubId}`} backHref="/club-admin-dashboard/e-governance?tab=reports" />;
}
