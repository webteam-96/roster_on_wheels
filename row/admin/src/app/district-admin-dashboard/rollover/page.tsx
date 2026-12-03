"use client";

/** District Admin Dashboard › Year-end Rollover: carry the district team and committees into the next Rotary year. */

import RolloverPanel from "@/components/rollover/RolloverPanel";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictRolloverPage() {
  const { selectedDistrictId: districtId } = useAuth();
  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;
  return <RolloverPanel key={districtId} scope="district" scopeId={districtId} lead="Carry the district team, committees, sub-groups and the members you choose into the next Rotary year. Review every change first; each run can be undone." />;
}
