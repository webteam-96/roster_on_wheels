"use client";

/** District Admin Dashboard › Year-end Rollover: carry the district team and committees into the next Rotary year. */

import RolloverPanel from "@/components/rollover/RolloverPanel";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictRolloverPage() {
  const { selectedDistrictId: districtId } = useAuth();
  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-title-1-medium text-text-primary">Year-end rollover</h1>
        <p className="m-0 max-w-[720px] text-body-regular text-text-secondary">
          Carry the district team, committees, sub-groups and the members you choose into the next Rotary year. Review
          every change first; each run can be undone.
        </p>
      </div>
      <RolloverPanel key={districtId} scope="district" scopeId={districtId} />
    </div>
  );
}
