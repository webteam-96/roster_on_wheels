"use client";

import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgError, AgPageSkeleton } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { MemberDirectory } from "./MemberDirectory";

// Club membership: lead card, then the directory (Recent Joiners card removed, owner 10 Dec). Owner 9 Dec: the
// monthly growth chart and the gender donut are on Dashboard > Overview only (they were shown twice).

export default function ClubAdminMembershipPage() {
  const { membership, status } = useClubAdminCache();

  if (status === "loading" && !membership) return <AgPageSkeleton />;
  if (status === "error" && !membership) return <AgError message="Failed to load membership." />;
  if (!membership) return null;
  const data = membership;
  const net = data.newMembersThisYear - data.terminatedThisYear;

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {data.club.yearLabel || "–"}</HeroChip>
          <HeroChip>{fmtInt(data.members.length)} in the directory</HeroChip>
        </>}
        title="Membership"
        lead={<>Who is in {data.club.clubName}, and who joined this Rotary year.</>}
      >
        <HeroTile label="Active Members" value={fmtInt(data.totalMembers)} sub="Honorary not counted" />
        <HeroTile label="Joined this RY" value={fmtInt(data.newMembersThisYear)} sub="New members" />
        <HeroTile label="Left this RY" value={fmtInt(data.terminatedThisYear)} sub="Terminated or resigned" />
        <HeroTile label="Net Change" value={`${net > 0 ? "+" : ""}${fmtInt(net)}`} sub="Joined minus left" />
      </AgHero>

      {/* One member list (side menu change, 4 Dec): the directory with its admin actions, formerly Dashboard > Directory. */}
      <MemberDirectory embedded />
    </div>
  );
}
