"use client";

// The club shown in the club admin header, by DashboardShell's rules: a District Admin viewing a district-access club
// sees that club's name; a club admin with several clubs gets the picker; otherwise the selected club's name.
import { useEffect, useState } from "react";
import ScopePicker from "./ScopePicker";
import { useAuth, useClubAdminClubs, useSelectedClub } from "@/contexts/AuthContext";

export default function ClubScope() {
  const { selectScope, selectedClubId } = useAuth();
  const selectedClub = useSelectedClub();
  const clubAdminClubs = useClubAdminClubs();
  const [daActiveClub, setDaActiveClub] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("da_active_club");
      setDaActiveClub(raw ? JSON.parse(raw) : null);
    } catch { setDaActiveClub(null); }
  }, []);
  const viewingDaClub = !!daActiveClub && daActiveClub.id === selectedClubId && !clubAdminClubs.some((c) => c.id === selectedClubId);
  const quiet = "hidden max-w-[260px] truncate text-body-medium text-text-secondary sm:block";
  if (viewingDaClub) return <span className={quiet}>{daActiveClub!.name}</span>;
  if (clubAdminClubs.length > 0) {
    return <ScopePicker label="Club" items={clubAdminClubs} selectedId={selectedClub?.id ?? null} onSelect={(id) => selectScope({ clubId: id })} />;
  }
  return selectedClub ? <span className={quiet}>{selectedClub.name}</span> : null;
}
