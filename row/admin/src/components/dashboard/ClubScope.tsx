"use client";

// The club shown in the club admin header, by DashboardShell's rules: a District Admin viewing a district-access club
// sees that club's name; a club admin with several clubs gets the picker; otherwise the selected club's name.
import { useEffect, useState } from "react";
import ScopePicker from "./ScopePicker";
import { useAuth, useClubAdminClubs, useSelectedClub } from "@/contexts/AuthContext";
import { getClub } from "@/services/api";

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
  // A club the user does not hold (a Super Admin opening ROW Test Club pages, which set selectedClubId from the URL):
  // useSelectedClub and the picker fall back to the user's own first club, so the header named the wrong club
  // (live 5 Dec: "Thane City View" on ROW Test Club pages). Name the selected club itself instead.
  const otherClubId =
    selectedClubId != null && !viewingDaClub && selectedClub?.id !== selectedClubId &&
    !clubAdminClubs.some((c) => c.id === selectedClubId) ? selectedClubId : null;
  const [otherClub, setOtherClub] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    if (otherClubId == null) return;
    let cancelled = false;
    getClub(otherClubId).then((c) => { if (!cancelled) setOtherClub({ id: otherClubId, name: c.clubName }); }).catch(() => {});
    return () => { cancelled = true; };
  }, [otherClubId]);
  const quiet = "hidden max-w-[260px] truncate text-body-medium text-text-secondary sm:block";
  if (viewingDaClub) return <span className={quiet}>{daActiveClub!.name}</span>;
  if (otherClubId != null) return otherClub?.id === otherClubId ? <span className={quiet}>{otherClub.name}</span> : null;
  if (clubAdminClubs.length > 0) {
    return <ScopePicker label="Club" items={clubAdminClubs} selectedId={selectedClub?.id ?? null} onSelect={(id) => selectScope({ clubId: id })} />;
  }
  return selectedClub ? <span className={quiet}>{selectedClub.name}</span> : null;
}
