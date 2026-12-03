"use client";

// SuperAdmin Goal Overview: the read-only goal matrix for every zone and district.
// Other members see a no-access notice; the API enforces the same.

import { useEffect, useState, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Select as AgSelect, SelectItem as AgSelectItem } from "@/components/base/select/select";
import GoalOversightMatrix from "@/components/GoalOversightMatrix";
import { getGoalCategories, getScopedDistrictsGoalList, getCurrentRotaryYear, getRotaryYears } from "@/services/api";
import type { GoalCategoryDto, GoalDistrictSummaryDto } from "@/types/goalSetting";
import type { RotaryYear } from "@/types/rotaryYear";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

export default function GoalOversightPage() {
  const { isSuperAdmin } = useAuth();

  const [loading, setLoading] = useState(true);
  const [allCategories, setAllCategories] = useState<GoalCategoryDto[]>([]);
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [yearId, setYearId] = useState<number | null>(null);
  const [districts, setDistricts] = useState<GoalDistrictSummaryDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Best-effort load: a failed list (categories/years) leaves its part empty.
    (async () => {
      const [cR, yR, ysR] = await Promise.allSettled([
        getGoalCategories(), getCurrentRotaryYear(), getRotaryYears(),
      ]);
      if (cancelled) return;
      if (cR.status === "fulfilled") setAllCategories(cR.value);
      if (yR.status === "fulfilled") setYearId(yR.value.id);
      if (ysR.status === "fulfilled") setYears(ysR.value);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  // Fetch the districts once (any category) to derive the zones for the picker.
  useEffect(() => {
    const catId = allCategories[0]?.id;
    if (catId == null || yearId == null) { setDistricts([]); return; }
    let cancelled = false;
    getScopedDistrictsGoalList(catId, yearId)
      .then((rows) => { if (!cancelled) setDistricts(rows); })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || "Failed to load districts."); });
    return () => { cancelled = true; };
  }, [allCategories, yearId]);

  // Zones, from the district list.
  const zonesInScope = useMemo(() => {
    const map = new Map<number, string>();
    districts.forEach((d) => {
      if (d.zoneId) map.set(d.zoneId, d.zoneName || `Zone ${d.zoneId}`);
    });
    return Array.from(map.entries())
      .map(([id, zoneName]) => ({ id, zoneName }))
      .sort((a, b) => a.zoneName.localeCompare(b.zoneName));
  }, [districts]);

  if (loading) {
    return (
      <ProtectedRoute>
        <AgPage><ListSkeleton /></AgPage>
      </ProtectedRoute>
    );
  }

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <AgPage><EmptyCard title="You have no Goal Overview access" text="Contact SuperAdmin if you believe this is incorrect." /></AgPage>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
        <AgPage>
          <AgHero
            chips={<><HeroChip>Super Admin</HeroChip><HeroChip>Read only</HeroChip>{years.find((y) => y.id === yearId) && <HeroChip>RY {years.find((y) => y.id === yearId)?.yearLabel}</HeroChip>}</>}
            title="Goal overview"
            lead="Membership, Foundation, Youth Service and Public Image goals for every zone and district. Pick a zone, then open a district for its month-wise progress."
            action={years.length > 0 ? (
              <AgSelect aria-label="Rotary year" size="sm" className="w-44" selectedKey={yearId != null ? String(yearId) : null} onSelectionChange={(k) => setYearId(k != null ? Number(k) : null)}>
                {years.map((y) => <AgSelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (current)" : ""}`}</AgSelectItem>)}
              </AgSelect>
            ) : undefined}
          >
            <HeroTile label="Zones" value={String(zonesInScope.length)} sub="with districts this year" />
            <HeroTile label="Districts" value={districts.length.toLocaleString()} sub="in the goal list" />
            <HeroTile label="Goal categories" value={String(allCategories.length)} sub="tracked per district" />
          </AgHero>

          {error && <EmptyCard title="The district list could not load" text={error} />}

          <GoalOversightMatrix
            zones={zonesInScope}
            yearId={yearId ?? 0}
            canFilterDistrict={true}
            showMessages={true}
            title="Goal Overview"
          />
        </AgPage>
    </ProtectedRoute>
  );
}
