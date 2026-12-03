"use client";

// District Admin · Contacts, groups, imports and event invites (feature contacts_growth).

import { useAuth } from "@/contexts/AuthContext";
import DistrictContacts from "./DistrictContacts";

export default function DistrictContactsPage() {
  const { selectedDistrictId } = useAuth();
  if (!selectedDistrictId) return null;
  return <DistrictContacts ownerId={selectedDistrictId} />;
}
