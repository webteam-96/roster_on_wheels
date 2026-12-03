"use client";

import { DistrictListItem } from "@/types/district";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Pencil, Trash2, Building2 } from "@/components/icons";

/** Row actions for a district (SuperAdmin). Inactive districts expose ONLY Edit: kill-switch rule. */
export default function DistrictRowActions({ district, onDelete, zoneId }: { district: DistrictListItem; onDelete: (d: DistrictListItem) => void; zoneId?: number }) {
  const editHref = `/districts/edit/${district.id}${zoneId ? `?zoneId=${zoneId}` : ""}`;
  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {district.isActive && (
        <ButtonLink href={`/districts/${district.id}/clubs`} variant="ghost" size="small" iconOnly leadingIcon={Building2} aria-label={`Clubs of district ${district.districtNumber}`} title="Clubs" />
      )}
      <ButtonLink href={editHref} variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit district ${district.districtNumber}`} title="Edit" />
      {district.isActive && (
        <Button variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Delete district ${district.districtNumber}`} onClick={() => onDelete(district)} title="Delete" />
      )}
    </div>
  );
}
