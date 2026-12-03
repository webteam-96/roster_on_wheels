"use client";

/** Club Admin Dashboard › Youth Programs (flagged module "youth_programs"): ./ClubYouthPrograms.tsx (club view of components/youth/YouthPrograms.tsx). */

import { useAuth } from "@/contexts/AuthContext";
import ClubYouthPrograms from "./ClubYouthPrograms";

export default function ClubYouthProgramsPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <ClubYouthPrograms key={clubId} clubId={clubId} />;
}
