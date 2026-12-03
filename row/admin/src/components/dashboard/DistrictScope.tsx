"use client";

// The district shown in the district admin header, by DistrictAdminShell's rules: a district opened from outside the
// user's own District Admin districts (SuperAdmin search) shows its number; several own districts get the picker.
import ScopePicker from "./ScopePicker";
import { useAuth, useDistrictAdminDistricts, useSelectedDistrict } from "@/contexts/AuthContext";

export default function DistrictScope() {
  const { selectScope } = useAuth();
  const selected = useSelectedDistrict();
  const own = useDistrictAdminDistricts();
  const quiet = "hidden max-w-[260px] truncate text-body-medium text-text-secondary sm:block";
  if (selected && own.length > 0 && !own.some((d) => d.id === selected.id)) {
    return <span className={quiet}>District {selected.number}</span>;
  }
  if (own.length > 0) {
    return (
      <ScopePicker
        label="District"
        items={own.map((d) => ({ id: d.id, name: d.number }))}
        selectedId={selected?.id ?? null}
        onSelect={(id) => selectScope({ districtId: id })}
      />
    );
  }
  return selected ? <span className={quiet}>District {selected.number}</span> : null;
}
