"use client";

import { useState } from "react";
import { DistrictListItem } from "@/types/district";
import { getPhotoUrl } from "@/services/api";
import { AgTable, AgPill, agTh, agTd } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { useRouter } from "@/lib/curtainRouter";
import { cx } from "@/utils/cx";
import DistrictRowActions from "@/components/DistrictRowActions";

interface DistrictTableProps {
  districts: DistrictListItem[];
  onDelete: (district: DistrictListItem) => void;
  isSuperAdmin?: boolean;
  zoneId?: number;
  // upstream 2026-10-21: parent zone / district inactive, so this row is hidden too (SuperAdmin sees it marked).
  parentInactive?: boolean;
}

export default function DistrictTable({ districts, onDelete, isSuperAdmin, zoneId, parentInactive }: DistrictTableProps) {
  const router = useRouter();
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

  const handleRowClick = (district: DistrictListItem) => {
    if (navigatingId) return;
    if (!district.isActive || parentInactive) {
      // upstream 2026-10-21: inactive = hidden everywhere; SuperAdmin may still look inside (read-only).
      if (isSuperAdmin) router.push(`/districts/${district.id}/clubs`);
      return;
    }
    setNavigatingId(district.id);
    router.push(`/districts/${district.id}/dashboard`);
  };

  return (
    <AgTable label="Districts">
      <thead>
        <tr>
          <th scope="col" className={agTh}>District</th>
          <th scope="col" className={agTh}>Zone</th>
          <th scope="col" className={cx(agTh, "text-end")}>Clubs</th>
          <th scope="col" className={cx(agTh, "text-end")}>Members</th>
          <th scope="col" className={agTh}>Status</th>
          {isSuperAdmin && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
        </tr>
      </thead>
      <tbody>
        {districts.map((district) => {
          const logoUrl = getPhotoUrl(district.districtLogoPath);
          const live = district.isActive && !parentInactive;
          const clickable = live || isSuperAdmin;
          return (
            <tr
              key={district.id}
              className={cx(clickable ? "cursor-pointer hover:bg-background-primary-hover" : "cursor-not-allowed", !live && "opacity-70", navigatingId === district.id && "pointer-events-none opacity-60")}
              onClick={() => handleRowClick(district)}
              title={parentInactive && district.isActive ? "Its parent is inactive, so it is hidden everywhere. SuperAdmin view only." : !district.isActive ? "District is inactive. Use Edit to activate." : undefined}
            >
              <td className={agTd}>
                <div className="flex items-center gap-3">
                  {logoUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={logoUrl} alt="" className="size-8 shrink-0 rounded-full border border-separator-border object-cover" />
                    : <AgClubMark name={`District ${district.districtNumber}`} size={32} />}
                  <span className="text-body-semibold">District {district.districtNumber}</span>
                  {navigatingId === district.id && <span className="text-caption-1-medium text-text-secondary">Opening</span>}
                </div>
              </td>
              <td className={cx(agTd, "text-text-secondary")}>{district.zoneName ?? "None"}</td>
              <td className={cx(agTd, "text-end tabular-nums")}>{district.totalClubs.toLocaleString()}</td>
              <td className={cx(agTd, "text-end tabular-nums")}>{district.totalMembers.toLocaleString()}</td>
              <td className={agTd}><AgPill tone={live ? "good" : "bad"}>{live ? "Active" : "Inactive"}</AgPill></td>
              {isSuperAdmin && <td className={cx(agTd, "w-0 py-1.5")}><DistrictRowActions district={district} onDelete={onDelete} zoneId={zoneId} /></td>}
            </tr>
          );
        })}
      </tbody>
    </AgTable>
  );
}
