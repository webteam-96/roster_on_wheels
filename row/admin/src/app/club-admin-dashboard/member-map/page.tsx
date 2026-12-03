"use client";

/** Club Admin Dashboard › Member map: members who opted in (approximate area only) and the club's meeting place. */

import MemberMapView from "@/components/member-map/MemberMapView";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubMemberMapPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <MemberMapView scope="club" id={clubId} />;
}
