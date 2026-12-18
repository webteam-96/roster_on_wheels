"use client";

// AG-design club tile for the district / zone club lists (3 Dec). Same click routing and actions as
// components/ClubCard (kept for /clubs, owned by another group): only the look is forked.
import { useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { ClubListItem } from "@/types/club";
import { getPhotoUrl } from "@/services/api";
import { AgPill } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Pencil, Trash2 } from "@/components/icons";
import { formatMeetingTime12Hour } from "@/lib/dateUtils";
import { cx } from "@/utils/cx";

interface Props {
  club: ClubListItem;
  onDelete: (club: ClubListItem) => void;
  isSuperAdmin?: boolean;
  districtId?: number;
  viewOnly?: boolean;
  parentInactive?: boolean;
}

export default function DistrictClubCard({ club, onDelete, isSuperAdmin, districtId, viewOnly, parentInactive }: Props) {
  const logoUrl = getPhotoUrl(club.clubLogoPath);
  const router = useRouter();
  const [navigating, setNavigating] = useState(false);
  const live = club.isActive && !parentInactive;

  const handleCardClick = () => {
    if (navigating) return;
    if (!club.isActive || parentInactive) {
      // upstream 2026-10-21: inactive = hidden everywhere; SuperAdmin may still look inside (read-only).
      if (isSuperAdmin) router.push(`/clubs/${club.id}/members`);
      return;
    }
    setNavigating(true);
    if (viewOnly && districtId) router.push(`/districts/${districtId}/clubs/${club.id}`);
    else router.push(`/clubs/${club.id}/dashboard${districtId ? `?districtId=${districtId}` : ""}`);
  };

  const meeting = club.meetingDay
    ? `${club.meetingDay}${club.meetingFromTime ? `, ${formatMeetingTime12Hour(club.meetingFromTime)}` : ""}${club.meetingToTime ? ` to ${formatMeetingTime12Hour(club.meetingToTime)}` : ""}`
    : "No meeting day set";

  return (
    <article
      onClick={handleCardClick}
      aria-busy={navigating}
      className={cx(
        "flex min-w-0 flex-col gap-4 rounded-2lg border border-border-button-default bg-background-primary-default p-5",
        live || isSuperAdmin ? "cursor-pointer hover:border-border-button-hover" : "cursor-not-allowed",
        !live && "opacity-70",
        navigating && "pointer-events-none opacity-60",
      )}
    >
      <div className="flex items-start gap-3">
        {logoUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logoUrl} alt="" className="size-11 shrink-0 rounded-full border border-separator-border object-cover" />
          : <AgClubMark name={club.clubName} size={44} />}
        <div className="min-w-0 flex-1">
          <h3 className="m-0 truncate text-headline-semibold text-text-primary" title={club.clubName}>{club.clubName}</h3>
          <p className="m-0 mt-0.5 truncate text-body-regular text-text-secondary">ID {club.clubRotaryId}{club.city || club.state ? `, ${[club.city, club.state].filter(Boolean).join(", ")}` : ""}</p>
        </div>
        <AgPill tone={live ? "good" : "bad"}>{navigating ? "Opening" : live ? "Active" : "Inactive"}</AgPill>
      </div>
      <p className="m-0 text-body-regular text-text-secondary">{meeting}</p>
      <div className="flex items-end justify-between gap-3 border-t border-separator-border pt-4">
        <div>
          <div className="text-caption-1-medium text-text-secondary">Members</div>
          <div className="text-title-2-medium tabular-nums text-text-primary">{club.totalMembers.toLocaleString()}</div>
        </div>
        {isSuperAdmin && (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {/* Inactive clubs expose ONLY Edit: kill-switch rule. */}
            <ButtonLink href={`/clubs/edit/${club.id}${districtId ? `?districtId=${districtId}` : ""}`} variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit ${club.clubName}`} title="Edit" />
            {club.isActive && <Button variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Delete ${club.clubName}`} title="Delete" onClick={() => onDelete(club)} />}
          </div>
        )}
      </div>
    </article>
  );
}
