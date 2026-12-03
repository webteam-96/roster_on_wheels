"use client";

// Rotary.org goals (owner 2026-11-09): the district's Rotary.org figures, the Excel reports and the
// DG "Sync from Rotary.org" panel. Part of the "goal_setting_rotary" module, off until a SuperAdmin
// switches it on in Settings > Features (the page and its menu link hide while it is off).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import RotaryOrgSync from "@/components/goal-rotary/RotaryOrgSync";
import { AgCard, AgError, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { appLocale } from "@/lib/appFormat";
import {
  downloadGoalRotaryClubsReport,
  downloadGoalRotaryDistrictReport,
  getGoalRotaryOrgValues,
  getGoalRotaryYears,
  type GoalRotaryOrgValue,
  type GoalRotaryYear,
} from "@/services/api";


type Row = { item: string; byKind: Record<string, number | null> };

function toRows(values: GoalRotaryOrgValue[]): { rows: Row[]; kinds: string[] } {
  const kinds = Array.from(new Set(values.map((v) => v.kind)));
  const map = new Map<string, Row>();
  for (const v of values) {
    const row = map.get(v.itemName) ?? { item: v.itemName, byKind: {} };
    row.byKind[v.kind] = v.value;
    map.set(v.itemName, row);
  }
  return { rows: Array.from(map.values()).sort((a, b) => a.item.localeCompare(b.item)), kinds };
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function GoalSettingRotaryPage() {
  const { selectedDistrictId } = useAuth();
  const [years, setYears] = useState<GoalRotaryYear[] | null>(null);
  const [yearId, setYearId] = useState<number | null>(null);
  const [values, setValues] = useState<GoalRotaryOrgValue[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"district" | "clubs" | null>(null);

  useEffect(() => {
    getGoalRotaryYears()
      .then((y) => {
        setYears(y);
        const current = y.find((x) => x.isCurrent === true || x.isCurrent === 1) ?? y[0];
        setYearId(current?.id ?? null);
      })
      .catch(() => setError("Could not load the Rotary years."));
  }, []);

  const loadValues = useCallback(() => {
    if (!selectedDistrictId || !yearId) return;
    setValues(null);
    setError(null);
    getGoalRotaryOrgValues(yearId, selectedDistrictId)
      .then((r) => { setValues(r.values); setUpdatedAt(r.updatedAt); })
      .catch(() => setError("Could not load the Rotary.org figures for this district."));
  }, [selectedDistrictId, yearId]);

  useEffect(() => { loadValues(); }, [loadValues]);

  const table = useMemo(() => (values ? toRows(values) : null), [values]);

  const download = async (kind: "district" | "clubs") => {
    if (!selectedDistrictId || !yearId) return;
    setBusy(kind);
    try {
      const blob = kind === "district"
        ? await downloadGoalRotaryDistrictReport(selectedDistrictId, yearId)
        : await downloadGoalRotaryClubsReport(selectedDistrictId, yearId);
      saveBlob(blob, kind === "district" ? "District_Goals_RotaryOrg.xlsx" : "Club_Goals_RotaryOrg.xlsx");
    } catch {
      setError("The report could not be built. There may be no goal data for this year yet.");
    } finally {
      setBusy(null);
    }
  };

  if (!selectedDistrictId) return <AgCard><p className="m-0 text-body-regular text-text-secondary">Select a district first.</p></AgCard>;

  const btn = "inline-flex h-9 items-center rounded-2lg border border-white/20 px-3 text-body-medium text-white hover:bg-white/10 disabled:opacity-60";
  const yearLabel = years?.find((y) => y.id === yearId)?.yearLabel;
  return (
    <div className="flex w-full flex-col gap-6">
      <AgHero
        chips={<>
          <HeroChip dot="#F7A81B">Rotary.org</HeroChip>
          {yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}
        </>}
        title="Rotary.org goals"
        lead={<>Figures read from Rotary.org for this district. {updatedAt ? `Last updated ${new Date(updatedAt).toLocaleString(appLocale())}.` : "Not synced yet."}</>}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {years ? (
              <FilterSelect label="Rotary year" value={yearId != null ? String(yearId) : ""} onChange={(v) => setYearId(Number(v) || null)}
                options={years.map((y) => ({ value: String(y.id), label: y.yearLabel }))} />
            ) : (
              <Skeleton className="h-9 w-28" />
            )}
            <button type="button" onClick={() => download("district")} disabled={busy !== null || !yearId} className={btn}>
              {busy === "district" ? "Preparing..." : "District report (Excel)"}
            </button>
            <button type="button" onClick={() => download("clubs")} disabled={busy !== null || !yearId} className={btn}>
              {busy === "clubs" ? "Preparing..." : "All clubs report (Excel)"}
            </button>
          </div>
        }
      >
        <HeroTile label="Goals" value={table ? table.rows.length : "..."} sub="Rows read from Rotary.org" />
        <HeroTile label="Measures" value={table ? table.kinds.length : "..."} sub={table?.kinds.slice(0, 3).join(", ") || "Per goal"} />
        <HeroTile label="Last sync" value={updatedAt ? new Date(updatedAt).toLocaleDateString(appLocale(), { day: "2-digit", month: "short" }) : "Never"} sub={updatedAt ? "Rotary.org figures as of then" : "Run a sync to load figures"} />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Sync from Rotary.org" hint="Pull the district's latest goals and achievements" />
          <RotaryOrgSync districtId={selectedDistrictId} tone="light" onSynced={loadValues} />
        </AgCard>

        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Figures by goal" hint={yearLabel ? `RY ${yearLabel}` : "Selected year"} />
          {error && <div className="mb-3"><AgError message={error} /></div>}
          {!table && !error && (
            <div className="flex flex-col gap-2">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
          )}
          {table && table.rows.length === 0 && (
            <div className="rounded-2lg border border-dashed border-border-button-default px-5 py-10 text-center">
              <p className="m-0 text-body-semibold text-text-primary">No Rotary.org figures yet</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">No figures for this district and year yet. Run a sync to load them.</p>
            </div>
          )}
          {table && table.rows.length > 0 && (
            <AgTable label="Rotary.org figures by goal">
              <thead>
                <tr>
                  <th className={agTh}>Goal</th>
                  {table.kinds.map((k) => <th key={k} className={`${agTh} text-end`}>{k}</th>)}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r) => (
                  <tr key={r.item}>
                    <td className={agTd}>{r.item}</td>
                    {table.kinds.map((k) => (
                      <td key={k} className={`${agTd} text-end tabular-nums`}>
                        {r.byKind[k] == null ? <span className="text-text-tertiary">-</span> : Number(r.byKind[k]).toLocaleString(appLocale())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      </div>
    </div>
  );
}
