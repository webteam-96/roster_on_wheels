"use client";

/** Club Admin Dashboard › Business directory: approve the club's members' listings, search the district's. */

import BusinessDirectoryAdmin from "@/components/business-directory/BusinessDirectoryAdmin";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubBusinessDirectoryPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <BusinessDirectoryAdmin scope="club" id={clubId} lead="Your members' businesses, listed for everyone in the district and on the club websites once you approve them." />;
}
