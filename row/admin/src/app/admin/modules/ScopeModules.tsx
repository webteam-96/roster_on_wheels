"use client";

import { useEffect, useRef, useState } from "react";
import type { AvailableModule } from "@/types/module";
import type { ClubListItem } from "@/types/club";
import {
  getClubs, getDistricts, getClubAvailableModules, getDistrictAvailableModules,
  assignClubModules, unassignClubModules, assignDistrictModules, unassignDistrictModules,
} from "@/services/api";
import { AgCard } from "@/components/ag/AgUi";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiApps2Line } from "@remixicon/react";
import { cx } from "@/utils/cx";

export type ModuleScope = "district" | "club";
type Target = { id: number; name: string; sub?: string };

/**
 * The Modules page for one district or one club (owner 6 Dec: Modules, Club Modules and District Modules are one
 * page). Pick the district or club, then the same cards as the master list switch each module on or off for it.
 * Each switch saves at once (assign / unassign one module), like Features and the master list.
 */
export default function ScopeModules({ scope, query, onError }: { scope: ModuleScope; query: string; onError: (m: string) => void }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [modules, setModules] = useState<AvailableModule[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // District list (all districts, for the select).
  const [districts, setDistricts] = useState<{ id: number; districtNumber: string }[] | null>(null);
  // Club search.
  const [clubSearch, setClubSearch] = useState("");
  const [clubs, setClubs] = useState<ClubListItem[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setTarget(null); setModules(null); }, [scope]);

  useEffect(() => {
    if (scope !== "district" || districts) return;
    getDistricts(1, 9999)
      .then((r) => setDistricts([...r.items].sort((a, b) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true }))))
      .catch(() => onError("Could not load the districts."));
  }, [scope, districts, onError]);

  useEffect(() => {
    if (scope !== "club" || clubSearch.trim().length < 2) { setClubs([]); setOpen(false); return; }
    const t = setTimeout(() => {
      getClubs(1, 20, clubSearch.trim()).then((r) => { setClubs(r.items); setOpen(r.items.length > 0); }).catch(() => setClubs([]));
    }, 300);
    return () => clearTimeout(t);
  }, [scope, clubSearch]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function pick(t: Target) {
    setTarget(t);
    setModules(null);
    setOpen(false);
    setClubSearch("");
    try {
      const list = scope === "club" ? await getClubAvailableModules(t.id) : await getDistrictAvailableModules(t.id);
      setModules([...list].sort((a, b) => a.categorySortOrder - b.categorySortOrder || a.moduleSortOrder - b.moduleSortOrder));
    } catch {
      setModules([]);
      onError(`Could not load the modules for this ${scope}.`);
    }
  }

  async function toggle(m: AvailableModule, on: boolean) {
    if (!target) return;
    setBusyId(m.moduleId);
    try {
      if (scope === "club") await (on ? assignClubModules : unassignClubModules)(target.id, [m.moduleId]);
      else await (on ? assignDistrictModules : unassignDistrictModules)(target.id, [m.moduleId]);
      setModules((list) => (list ?? []).map((x) => (x.moduleId === m.moduleId ? { ...x, isAssigned: on } : x)));
    } catch {
      onError(`Could not switch ${m.moduleName} ${on ? "on" : "off"}.`);
    } finally {
      setBusyId(null);
    }
  }

  const q = query.trim().toLowerCase();
  const shown = (modules ?? []).filter((m) => !q || m.moduleName.toLowerCase().includes(q) || m.moduleKey.toLowerCase().includes(q) || (m.categoryName || "").toLowerCase().includes(q));
  const onCount = (modules ?? []).filter((m) => m.isAssigned).length;

  return (
    <div className="flex flex-col gap-4">
      <AgCard>
        <div className="flex flex-wrap items-end gap-4">
          {scope === "district" ? (
            <div className="w-full sm:w-[280px]">
              <p className="m-0 mb-1.5 text-body-medium text-text-primary">District</p>
              {districts == null ? <Skeleton className="h-11 rounded-lg" /> : (
                <Select value={target ? String(target.id) : ""} onValueChange={(v) => { const d = districts.find((x) => String(x.id) === v); if (d) pick({ id: d.id, name: `District ${d.districtNumber}` }); }}>
                  <SelectTrigger aria-label="District"><SelectValue placeholder="Select a district" /></SelectTrigger>
                  <SelectContent>
                    {districts.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.districtNumber}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </div>
          ) : (
            <div className="relative w-full sm:w-[360px]" ref={boxRef}>
              <p className="m-0 mb-1.5 text-body-medium text-text-primary">Club</p>
              <SearchField aria-label="Find a club" placeholder="Type at least 2 letters of the club name" value={clubSearch} onChange={setClubSearch} />
              {open && clubs.length > 0 && (
                <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-2lg border border-border-button-default bg-background-primary-default">
                  {clubs.map((c) => (
                    <button key={c.id} type="button" onClick={() => pick({ id: c.id, name: c.clubName, sub: `District ${c.districtNumber}` })}
                      className="w-full cursor-pointer border-b border-separator-border px-3 py-2 text-start last:border-b-0 hover:bg-background-primary-hover">
                      <p className="m-0 text-body-medium text-text-primary">{c.clubName}</p>
                      <p className="m-0 text-caption-regular text-text-secondary">District {c.districtNumber}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {target && modules && (
            <p className="m-0 text-body-regular text-text-secondary">
              <span className="text-headline-semibold text-text-primary">{target.name}</span>
              {target.sub ? ` · ${target.sub}` : ""} · {fmtInt(onCount)} of {fmtInt(modules.length)} modules on
            </p>
          )}
        </div>
      </AgCard>

      {!target ? (
        <AgCard>
          <SaEmpty icon={RiApps2Line} title={scope === "club" ? "Pick a club" : "Pick a district"}
            text={`Its modules appear here; each switch saves at once for that ${scope} only.`} />
        </AgCard>
      ) : modules == null ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading modules">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[92px] rounded-2lg" />)}
        </div>
      ) : shown.length === 0 ? (
        <p className="m-0 py-10 text-center text-body-regular text-text-secondary">{modules.length === 0 ? `No modules can be assigned to this ${scope}.` : `No results found for "${query}"`}</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((m) => {
            const busy = busyId === m.moduleId;
            return (
              <li key={m.moduleId} className={cx("flex items-start gap-4 rounded-2lg border border-border-secondary-default bg-background-primary-default p-4", busy && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-headline-semibold text-text-primary">{m.moduleName}</p>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">
                    {m.categoryName || "No category"} <span className="font-mono text-caption-1-medium text-text-tertiary">{m.moduleKey}</span>
                  </p>
                  <p className="m-0 mt-2 text-caption-1-medium text-text-secondary">{busy ? "Saving" : m.isAssigned ? `On for this ${scope}` : "Off"}</p>
                </div>
                <Switch aria-label={`${m.moduleName} for ${target.name}: ${m.isAssigned ? "on" : "off"}`} isSelected={m.isAssigned} isDisabled={busy}
                  onChange={(v) => toggle(m, v)} className="mt-0.5 shrink-0" />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
