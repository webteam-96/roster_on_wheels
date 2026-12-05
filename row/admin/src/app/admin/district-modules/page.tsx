"use client";

import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaSaveBar } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Checkbox as BCheckbox } from "@/components/base/checkbox/checkbox";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiApps2Line, RiErrorWarningLine, RiSave3Line } from "@remixicon/react";
import { AgCard } from "@/components/ag/AgUi";
import { useState, useEffect, useCallback } from "react";
import { AvailableModule } from "@/types/module";
import { DistrictListItem } from "@/types/district";
import { getDistricts, getDistrictAvailableModules, assignDistrictModules, unassignDistrictModules } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";

import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";

interface CategoryGroup {
  categoryId: number;
  categoryName: string;
  categorySortOrder: number;
  modules: AvailableModule[];
}

export default function DistrictModulesPage() {
  const { isSuperAdmin } = useAuth();
  const [districts, setDistricts] = useState<DistrictListItem[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(true);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>("");
  const [modules, setModules] = useState<AvailableModule[]>([]);
  const [loadingModules, setLoadingModules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Track initial assignment state for comparison
  const [initialAssigned, setInitialAssigned] = useState<Set<number>>(new Set());
  const [currentAssigned, setCurrentAssigned] = useState<Set<number>>(new Set());

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function fetchDistricts() {
      try {
        const result = await getDistricts(1, 9999);
        setDistricts([...result.items].sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load districts.");
      } finally {
        setLoadingDistricts(false);
      }
    }
    fetchDistricts();
  }, []);

  const fetchModules = useCallback(async (districtId: number) => {
    setLoadingModules(true);
    setError(null);
    try {
      const result = await getDistrictAvailableModules(districtId);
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
  }, []);

  const handleDistrictChange = (value: string) => {
    setSelectedDistrictId(value);
    if (value) {
      fetchModules(parseInt(value));
    } else {
      setModules([]);
      setInitialAssigned(new Set());
      setCurrentAssigned(new Set());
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
    if (!selectedDistrictId) return;
    const districtId = parseInt(selectedDistrictId);

    // Determine newly assigned and unassigned
    const toAssign = Array.from(currentAssigned).filter(id => !initialAssigned.has(id));
    const toUnassign = Array.from(initialAssigned).filter(id => !currentAssigned.has(id));

    if (toAssign.length === 0 && toUnassign.length === 0) {
      setSuccessMessage("No changes to save.");
      return;
    }

    setSaving(true);
    try {
      if (toAssign.length > 0) {
        await assignDistrictModules(districtId, toAssign);
      }
      if (toUnassign.length > 0) {
        await unassignDistrictModules(districtId, toUnassign);
      }
      setSuccessMessage("Module assignments updated successfully.");
      // Refresh
      fetchModules(districtId);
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
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage district modules.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />} swapKey="district-modules" title="District Module Assignment" lead="Pick a district, then switch its modules on or off. Changes apply when you save." />

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <AgCard ariaLabel="District" className="lg:sticky lg:top-4">
            <AgSectionHead title="District" hint="Choose the district to edit." />
            {loadingDistricts ? <SkeletonText lines={2} /> : (
                  <Select value={selectedDistrictId} onValueChange={handleDistrictChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a district" />
                    </SelectTrigger>
                    <SelectContent>
                      {districts.map((d) => (
                        <SelectItem key={d.id} value={String(d.id)}>
                          {d.districtNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
            )}
            {selectedDistrictId && modules.length > 0 && (
              <div className="mt-5 flex flex-col gap-4 border-t border-separator-border pt-5">
                <div className="flex items-baseline gap-2">
                  <span className="text-display-3-medium tabular-nums text-text-primary">{fmtInt(currentAssigned.size)}</span>
                  <span className="text-body-regular text-text-secondary">of {fmtInt(modules.length)} modules on</span>
                </div>
                <AgProgress value={Math.round((currentAssigned.size / modules.length) * 100)} label="Modules switched on" />
              </div>
            )}
          </AgCard>

          <div className="flex flex-col gap-4 lg:col-span-2">
            {!selectedDistrictId ? (
              <AgCard><SaEmpty icon={RiApps2Line} title="Pick a district" text="Choose a district on the left. Its modules appear here, grouped by category." /></AgCard>
            ) : loadingModules ? (
              <AgCard><SkeletonText lines={10} /></AgCard>
            ) : error ? (
              <AgCard><SaEmpty icon={RiErrorWarningLine} title="Could not load modules" text={error} /></AgCard>
            ) : modules.length === 0 ? (
              <AgCard><SaEmpty icon={RiApps2Line} title="No modules" text="No modules are available for this district." /></AgCard>
            ) : (
              <>
                {groupedModules.map((group) => {
                  const on = group.modules.filter((m) => currentAssigned.has(m.moduleId)).length;
                  return (
                    <AgCard key={group.categoryId} ariaLabel={group.categoryName}>
                      <AgSectionHead title={group.categoryName} hint={`${on} of ${group.modules.length} on`} />
                      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        {group.modules.map((mod) => (
                          <BCheckbox key={mod.moduleId} isSelected={currentAssigned.has(mod.moduleId)} onChange={() => toggleModule(mod.moduleId)}
                            className="rounded-2lg px-2 py-2 hover:bg-background-primary-hover">
                            <span className="flex min-w-0 flex-col">
                              <span className="text-body-medium text-text-primary">{mod.moduleName}</span>
                              <span className="truncate font-mono text-caption-regular text-text-tertiary">{mod.moduleKey}</span>
                            </span>
                          </BCheckbox>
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
