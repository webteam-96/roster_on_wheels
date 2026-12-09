"use client";

// AG "My Clubs" (owner 9 Dec): one page for the AG's club data. Membership, E-Governance and Service Projects & Public
// Image live in it (their old addresses redirect here); member and project figures are left out while their module is off.
import { useAuth } from "@/contexts/AuthContext";
import { useComingSoonModules } from "@/hooks/useComingSoonModules";
import AgMyClubs from "./AgMyClubs";

export default function AgClubsPage() {
  const { isSuperAdmin } = useAuth();
  const { byKey } = useComingSoonModules();
  const on = (key: string) => isSuperAdmin || !byKey[key]?.isComingSoon;
  return <AgMyClubs showMembers={on("directory")} showProjects={on("community_service")} />;
}
