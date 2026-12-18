"use client";

import { useState } from "react";
import { DistrictListItem } from "@/types/district";
import { getPhotoUrl } from "@/services/api";
import { AgPill } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { useRouter } from "@/lib/curtainRouter";
import { cx } from "@/utils/cx";
import DistrictRowActions from "@/components/DistrictRowActions";

interface DistrictCardProps {
  district: DistrictListItem;
  onDelete: (district: DistrictListItem) => void;
  isSuperAdmin?: boolean;
  zoneId?: number;
  // upstream 2026-10-21: parent zone / district inactive, so this row is hidden too (SuperAdmin sees it marked).
  parentInactive?: boolean;
}

/** District tile: mark, number, status, zone, then clubs and members as two figures. */
export default function DistrictCard({ district, onDelete, isSuperAdmin, zoneId, parentInactive }: DistrictCardProps) {
  const logoUrl = getPhotoUrl(district.districtLogoPath);
  const router = useRouter();
  const [navigating, setNavigating] = useState(false);
  const live = district.isActive && !parentInactive;

  const handleCardClick = () => {
    if (navigating) return;
    if (!district.isActive || parentInactive) {
      // upstream 2026-10-21: inactive = hidden everywhere; SuperAdmin may still look inside (read-only).
      if (isSuperAdmin) router.push(`/districts/${district.id}/clubs`);
      return;
    }
    setNavigating(true);
    router.push(`/districts/${district.id}/dashboard`);
  };

  return (
    <article
      className={cx(
        "flex min-w-0 flex-col gap-5 rounded-2lg border border-border-button-default bg-background-primary-default p-5",
        live || isSuperAdmin ? "cursor-pointer hover:border-border-button-hover" : "cursor-not-allowed",
        !live && "opacity-70",
        navigating && "pointer-events-none opacity-60",
      )}
      onClick={handleCardClick}
      aria-busy={navigating}
      title={parentInactive && district.isActive ? "Its parent is inactive, so it is hidden everywhere. SuperAdmin view only." : !district.isActive ? "District is inactive. Use Edit to activate." : undefined}
    >
      <div className="flex items-start gap-3">
        {logoUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logoUrl} alt="" className="size-11 shrink-0 rounded-full border border-separator-border object-cover" />
          : <AgClubMark name={`District ${district.districtNumber}`} size={44} />}
        <div className="min-w-0 flex-1">
          <h3 className="m-0 truncate text-headline-semibold text-text-primary">District {district.districtNumber}</h3>
          <p className="m-0 mt-0.5 truncate text-body-regular text-text-secondary">{district.zoneName ?? "No zone"}{district.country ? `, ${district.country}` : ""}</p>
        </div>
        <AgPill tone={live ? "good" : "bad"}>{navigating ? "Opening" : live ? "Active" : "Inactive"}</AgPill>
      </div>
      <div className="flex items-end justify-between gap-3 border-t border-separator-border pt-4">
        <dl className="m-0 flex gap-8">
          <div><dt className="text-caption-1-medium text-text-secondary">Clubs</dt><dd className="m-0 text-title-2-medium tabular-nums text-text-primary">{district.totalClubs.toLocaleString()}</dd></div>
          <div><dt className="text-caption-1-medium text-text-secondary">Members</dt><dd className="m-0 text-title-2-medium tabular-nums text-text-primary">{district.totalMembers.toLocaleString()}</dd></div>
        </dl>
        {isSuperAdmin && <DistrictRowActions district={district} onDelete={onDelete} zoneId={zoneId} />}
      </div>
    </article>
  );
}
