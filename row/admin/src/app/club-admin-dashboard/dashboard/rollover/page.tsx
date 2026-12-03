"use client";

/** Club Admin Dashboard › Year-end Rollover: carry committees and officers into the next Rotary year. */

import RolloverPanel from "@/components/rollover/RolloverPanel";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubRolloverPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <RolloverPanel key={clubId} scope="club" scopeId={clubId} lead="Carry committees and their members into the next Rotary year, and put the outgoing president in as Immediate Past President. Review every change first; each run can be undone." />;
}
