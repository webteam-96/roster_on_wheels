"use client";

// Club Admin · Contacts, groups, imports, event invites and guest invite prompts (feature contacts_growth).

import { useAuth } from "@/contexts/AuthContext";
import ClubContacts from "./ClubContacts";

export default function ClubContactsPage() {
  const { selectedClubId } = useAuth();
  if (!selectedClubId) return null;
  return <ClubContacts ownerId={selectedClubId} />;
}
