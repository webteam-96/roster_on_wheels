"use client";

/** Club Admin Dashboard › Committees: subcommittee tree, private documents and committee email (flag "committees"). */

import { useSelectedClub } from "@/contexts/AuthContext";
import ClubCommittees from "./ClubCommittees";

export default function ClubCommitteesPage() {
  const club = useSelectedClub();
  if (!club) return <p className="m-0 text-body-regular text-text-secondary">No club selected.</p>;
  return <ClubCommittees scopeId={club.id} />;
}
