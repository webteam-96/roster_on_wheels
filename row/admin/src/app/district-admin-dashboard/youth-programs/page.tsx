"use client";

/** District Admin Dashboard › Youth Programs (flagged module "youth_programs"): AG fork in DistrictYouthPrograms.tsx. */

import { useAuth } from "@/contexts/AuthContext";
import DistrictYouthPrograms from "./DistrictYouthPrograms";

export default function DistrictYouthProgramsPage() {
  const { selectedDistrictId: districtId } = useAuth();
  if (!districtId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a district first.</p>;
  return <DistrictYouthPrograms key={districtId} districtId={districtId} />;
}
