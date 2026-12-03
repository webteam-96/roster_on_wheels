"use client";

/** District Admin Dashboard › Member map: members of every club who opted in (approximate area only) and the clubs' meeting places. */

import MemberMapView from "@/components/member-map/MemberMapView";
import { useAuth } from "@/contexts/AuthContext";

export default function DistrictMemberMapPage() {
  const { selectedDistrictId: districtId } = useAuth();
  if (!districtId) return <p className="p-6 text-sm text-muted-foreground">Choose a district first.</p>;
  return <MemberMapView scope="district" id={districtId} />;
}
