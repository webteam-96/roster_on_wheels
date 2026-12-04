"use client";

// Meetings & Events > Attendance (side menu change, 4 Dec): formerly the E-Governance Attendance tab, same view.
import { AttendanceV2View } from "@/app/clubs/[id]/attendance/v2/view";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { AgPageSkeleton } from "@/components/ag/AgUi";

export default function ClubAttendancePage() {
  const { eGovernance, overview } = useClubAdminCache();
  const clubId = eGovernance?.club.clubId ?? overview?.club.clubId ?? null;
  return clubId == null ? <AgPageSkeleton /> : <AttendanceV2View clubId={clubId} embedded />;
}
