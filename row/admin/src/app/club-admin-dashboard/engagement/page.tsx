"use client";

/** Club Admin Dashboard › Engagement: spotlight cards for the club's milestones and new Paul Harris Fellows (build list #26-#28). */

import { useSelectedClub } from "@/contexts/AuthContext";
import ClubEngagement from "./ClubEngagement";

export default function ClubEngagementPage() {
  const club = useSelectedClub();
  if (!club) return <p className="m-0 text-body-regular text-text-secondary">No club selected.</p>;
  return <ClubEngagement scopeId={club.id} />;
}
