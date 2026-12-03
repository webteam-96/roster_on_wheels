"use client";

/** Club Admin Dashboard › Member map: members who opted in (approximate area only) and the club's meeting place. */

import MemberMapView from "@/components/member-map/MemberMapView";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubMemberMapPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="m-0 text-title-2-semibold text-text-primary">Member map</h2>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">
          Where your members are, by area. Members choose in the app whether to appear, and only their approximate area
          is kept.
        </p>
      </div>
      <MemberMapView scope="club" id={clubId} />
    </div>
  );
}
