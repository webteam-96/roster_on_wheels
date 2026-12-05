"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaSaveBar } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiApps2Line, RiErrorWarningLine, RiSave3Line } from "@remixicon/react";
import { AgCard } from "@/components/ag/AgUi";
import { useState, useEffect, useRef } from "react";
import { AvailableModule } from "@/types/module";
import { ClubListItem } from "@/types/club";
import { getClubs, getClubAvailableModules, assignClubModules, unassignClubModules } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";

import { Input } from "@/app/settings/_ag/agUiCompat";

import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Search } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";

interface CategoryGroup {
  categoryId: number;
  categoryName: string;
  categorySortOrder: number;
  modules: AvailableModule[];
}

export default function ClubModulesPage() {
  const { isSuperAdmin } = useAuth();

  // Club search
  const [clubSearch, setClubSearch] = useState("");
  const [clubs, setClubs] = useState<ClubListItem[]>([]);
  const [searchingClubs, setSearchingClubs] = useState(false);
  const [selectedClub, setSelectedClub] = useState<ClubListItem | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Module state
  const [modules, setModules] = useState<AvailableModule[]>([]);
  const [loadingModules, setLoadingModules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Track initial assignment state
  const [initialAssigned, setInitialAssigned] = useState<Set<number>>(new Set());
  const [currentAssigned, setCurrentAssigned] = useState<Set<number>>(new Set());

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Smart search - auto-search as user types (debounced)
  useEffect(() => {
    if (clubSearch.trim().length < 2) {
      setClubs([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingClubs(true);
      try {
        const result = await getClubs(1, 20, clubSearch.trim());
        setClubs(result.items);
        setShowDropdown(result.items.length > 0);
      } catch {
        setClubs([]);
        setShowDropdown(false);
      } finally {
        setSearchingClubs(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [clubSearch]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectClub = async (club: ClubListItem) => {
    setSelectedClub(club);
    setClubs([]);
    setClubSearch("");
    setShowDropdown(false);
    setLoadingModules(true);
    setError(null);
    try {
      const result = await getClubAvailableModules(club.id);
      setModules(result);
      const assignedIds = result.filter(m => m.isAssigned).map(m => m.moduleId);
      setInitialAssigned(new Set(assignedIds));
      setCurrentAssigned(new Set(assignedIds));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch modules";
      setError(message);
    } finally {
      setLoadingModules(false);
    }
  };

  const toggleModule = (moduleId: number) => {
    setCurrentAssigned(prev => {
      const next = new Set(Array.from(prev));
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedClub) return;

    const toAssign = Array.from(currentAssigned).filter(id => !initialAssigned.has(id));
    const toUnassign = Array.from(initialAssigned).filter(id => !currentAssigned.has(id));

    if (toAssign.length === 0 && toUnassign.length === 0) {
      setSuccessMessage("No changes to save.");
      return;
    }

    setSaving(true);
    try {
      if (toAssign.length > 0) {
        await assignClubModules(selectedClub.id, toAssign);
      }
      if (toUnassign.length > 0) {
        await unassignClubModules(selectedClub.id, toUnassign);
      }
      setSuccessMessage("Module assignments updated successfully.");
      // Refresh
      const result = await getClubAvailableModules(selectedClub.id);
      setModules(result);
      const refreshedIds = result.filter(m => m.isAssigned).map(m => m.moduleId);
      setInitialAssigned(new Set(refreshedIds));
      setCurrentAssigned(new Set(refreshedIds));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update module assignments.");
    } finally {
      setSaving(false);
    }
  };

  // Group modules by category
  const groupedModules: CategoryGroup[] = [];
  const categoryMap = new Map<number, CategoryGroup>();
  for (const mod of modules) {
    const catId = mod.categoryId;
    if (!categoryMap.has(catId)) {
      const group: CategoryGroup = {
        categoryId: catId,
        categoryName: mod.categoryName,
        categorySortOrder: mod.categorySortOrder,
        modules: [],
      };
      categoryMap.set(catId, group);
      groupedModules.push(group);
    }
    categoryMap.get(catId)!.modules.push(mod);
  }
  groupedModules.sort((a, b) => a.categorySortOrder - b.categorySortOrder);
  for (const group of groupedModules) {
    group.modules.sort((a, b) => a.moduleSortOrder - b.moduleSortOrder);
  }

  const hasChanges = (() => {
    if (currentAssigned.size !== initialAssigned.size) return true;
    const currentArr = Array.from(currentAssigned);
    for (let i = 0; i < currentArr.length; i++) {
      if (!initialAssigned.has(currentArr[i])) return true;
    }
    return false;
  })();

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage club modules.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />} swapKey="club-modules" title="Club Module Assignment" lead="Pick a club, then switch its modules on or off. Changes apply when you save." />

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <AgCard ariaLabel="Club" className="lg:sticky lg:top-4">
            <AgSectionHead title="Club" hint="Type at least 2 characters of the club name." />
            <div className="relative" ref={dropdownRef}>
              <div className="relative">
                <Input
                  id="clubSearch"
                  aria-label="Search club"
                  value={clubSearch}
                  onChange={(e) => setClubSearch(e.target.value)}
                  onFocus={() => { if (clubs.length > 0) setShowDropdown(true); }}
                  placeholder="Start typing club name"
                  className="pr-10"
                />
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                  {searchingClubs ? <RotaryLoader size="sm" /> : <Search className="h-4 w-4 text-text-secondary" />}
                </div>
              </div>
              {showDropdown && clubs.length > 0 && (
                <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-2lg border border-border-button-default bg-background-primary-default">
                  {clubs.map((club) => (
                    <button key={club.id} type="button" onClick={() => selectClub(club)}
                      className="w-full cursor-pointer border-b border-separator-border px-3 py-2 text-start last:border-b-0 hover:bg-background-primary-hover">
                      <p className="m-0 text-body-medium text-text-primary">{club.clubName}</p>
                      <p className="m-0 text-caption-regular text-text-secondary">District {club.districtNumber}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {clubSearch.trim().length > 0 && clubSearch.trim().length < 2 && (
              <p className="m-0 mt-2 text-caption-regular text-text-secondary">Type at least 2 characters to search.</p>
            )}
            {selectedClub && (
              <div className="mt-5 flex flex-col gap-4 border-t border-separator-border pt-5">
                <div>
                  <p className="m-0 text-caption-regular text-text-tertiary">Selected club</p>
                  <p className="m-0 mt-0.5 text-headline-medium text-text-primary">{selectedClub.clubName}</p>
                  <p className="m-0 text-body-regular text-text-secondary">District {selectedClub.districtNumber}</p>
                </div>
                {modules.length > 0 && (
                  <>
                    <div className="flex items-baseline gap-2">
                      <span className="text-display-3-medium tabular-nums text-text-primary">{fmtInt(currentAssigned.size)}</span>
                      <span className="text-body-regular text-text-secondary">of {fmtInt(modules.length)} modules on</span>
                    </div>
                    <AgProgress value={Math.round((currentAssigned.size / modules.length) * 100)} label="Modules switched on" />
                  </>
                )}
              </div>
            )}
          </AgCard>

          <div className="flex flex-col gap-4 lg:col-span-2">
            {!selectedClub ? (
              <AgCard><SaEmpty icon={RiApps2Line} title="Pick a club" text="Search for a club on the left. Its modules appear here, grouped by category." /></AgCard>
            ) : loadingModules ? (
              <AgCard><SkeletonText lines={10} /></AgCard>
            ) : error ? (
              <AgCard><SaEmpty icon={RiErrorWarningLine} title="Could not load modules" text={error} /></AgCard>
            ) : modules.length === 0 ? (
              <AgCard><SaEmpty icon={RiApps2Line} title="No modules" text="No modules are available for this club." /></AgCard>
            ) : (
              <>
                {groupedModules.map((group) => {
                  const on = group.modules.filter((m) => currentAssigned.has(m.moduleId)).length;
                  return (
                    <AgCard key={group.categoryId} ariaLabel={group.categoryName}>
                      <AgSectionHead title={group.categoryName} hint={`${on} of ${group.modules.length} on`} />
                      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        {group.modules.map((mod) => (
                          <Checkbox key={mod.moduleId} isSelected={currentAssigned.has(mod.moduleId)} onChange={() => toggleModule(mod.moduleId)}
                            className="rounded-2lg px-2 py-2 hover:bg-background-primary-hover">
                            <span className="flex min-w-0 flex-col">
                              <span className="text-body-medium text-text-primary">{mod.moduleName}</span>
                              <span className="truncate font-mono text-caption-regular text-text-tertiary">{mod.moduleKey}</span>
                            </span>
                          </Checkbox>
                        ))}
                      </div>
                    </AgCard>
                  );
                })}
                <SaSaveBar note={hasChanges ? "You have unsaved changes." : "No changes."}>
                  <BButton onClick={handleSave} disabled={saving || !hasChanges} leadingIcon={saving ? undefined : RiSave3Line}>
                    {saving && <RotaryLoader size="sm" />}Save Changes
                  </BButton>
                </SaSaveBar>
              </>
            )}
          </div>
        </div>

        <SuccessAlert
          open={!!successMessage}
          title="Success"
          description={successMessage || ""}
          onOk={() => setSuccessMessage(null)}
        />
        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => setErrorMessage(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
