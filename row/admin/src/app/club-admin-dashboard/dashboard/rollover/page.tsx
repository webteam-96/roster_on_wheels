"use client";

/** Club Admin Dashboard › Year-end Rollover: carry committees and officers into the next Rotary year. */

import RolloverPanel from "@/components/rollover/RolloverPanel";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubRolloverPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a club first.</p>;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="m-0 text-title-2-semibold text-text-primary">Year-end rollover</h2>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">
          Carry committees and their members into the next Rotary year, and put the outgoing president in as Immediate
          Past President. Review every change first; each run can be undone.
        </p>
      </div>
      <RolloverPanel key={clubId} scope="club" scopeId={clubId} />
    </div>
  );
}
