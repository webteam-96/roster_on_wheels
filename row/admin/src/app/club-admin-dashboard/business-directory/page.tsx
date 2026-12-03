"use client";

/** Club Admin Dashboard › Business directory: approve the club's members' listings, search the district's. */

import BusinessDirectoryAdmin from "@/components/business-directory/BusinessDirectoryAdmin";
import { useAuth } from "@/contexts/AuthContext";

export default function ClubBusinessDirectoryPage() {
  const { selectedClubId: clubId } = useAuth();
  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="m-0 text-title-2-semibold text-text-primary">Business directory</h2>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">
          Your members&apos; businesses, listed for everyone in the district and on the club websites once you approve them.
        </p>
      </div>
      <BusinessDirectoryAdmin scope="club" id={clubId} />
    </div>
  );
}
