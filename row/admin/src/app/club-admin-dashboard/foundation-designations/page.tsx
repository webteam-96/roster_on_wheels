"use client";

/** Club Admin Dashboard › Foundation designations: members of the club with designation X (build spec 3.12). */

import { useSelectedClub } from "@/contexts/AuthContext";
import ClubDesignations from "./ClubDesignations";

export default function ClubFoundationDesignationsPage() {
  const club = useSelectedClub();
  if (!club) return <p className="m-0 text-body-regular text-text-secondary">No club selected.</p>;
  return <ClubDesignations key={club.id} clubId={club.id} />;
}
