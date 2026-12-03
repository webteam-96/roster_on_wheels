"use client";

// District Admin · Friends of the district: non-members who get district emails and event invites (feature contacts_growth).

import { useAuth } from "@/contexts/AuthContext";
import DistrictContacts from "../DistrictContacts";

export default function DistrictFriendsPage() {
  const { selectedDistrictId } = useAuth();
  if (!selectedDistrictId) return null;
  return <DistrictContacts ownerId={selectedDistrictId} friendsOnly />;
}
