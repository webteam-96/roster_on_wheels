"use client";

import { useState, useCallback, useEffect } from "react";
import { Module, ModuleUsageCount, ModuleComingSoonInfo } from "@/types/module";
import { getModules, deleteModule, updateModule, getModuleUsageCount, getModulesComingSoon, updateModuleComingSoon } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Switch as AgCompatSwitch } from "@/app/settings/_ag/agUiCompat";
import { Switch } from "@/components/base/switch/switch";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { AlertCircle, Loader2 } from "@/components/icons";
import { exportToCSV } from "@/utils/csvExport";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard } from "@/components/ag/AgUi";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { MODULES_FEATURES_TABS } from "@/components/superadmin/superAdminNav";
import { Chip } from "@/components/base/badges/chip";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { RiAddLine, RiDeleteBinLine, RiDownload2Line, RiPencilLine, RiTimeLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import ScopeModules, { type ModuleScope } from "./ScopeModules";

export default function ModulesPage() {
  const { isSuperAdmin } = useAuth();
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  // Owner 6 Dec: Club Modules and District Modules are this page, for one district or club (?for=district|club).
  const [scope, setScope] = useState<"all" | ModuleScope>("all");
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("for");
    if (f === "club" || f === "district") setScope(f);
  }, []);
  const changeScope = (next: "all" | ModuleScope) => {
    setScope(next);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("for"); else url.searchParams.set("for", next);
    window.history.replaceState(null, "", url);
  };

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Module | null>(null);
  const [usageCount, setUsageCount] = useState<ModuleUsageCount | null>(null);
  const [usageDialogOpen, setUsageDialogOpen] = useState(false);
  const [loadingUsage, setLoadingUsage] = useState(false);

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const reportError = useCallback((m: string) => setErrorMessage(m), []);

  // Coming Soon state
  const [comingSoonMap, setComingSoonMap] = useState<Record<number, ModuleComingSoonInfo>>({});
  const [csTarget, setCsTarget] = useState<Module | null>(null);
  const [csIsComingSoon, setCsIsComingSoon] = useState(false);
  const [csDate, setCsDate] = useState<string>(""); // datetime-local value (YYYY-MM-DDTHH:mm)
  const [csSaving, setCsSaving] = useState(false);

  const fetchModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mods, csList] = await Promise.all([getModules(), getModulesComingSoon()]);
      setModules(mods);
      const m: Record<number, ModuleComingSoonInfo> = {};
      csList.forEach((c) => { m[c.moduleId] = c; });
      setComingSoonMap(m);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch modules";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const openCsDialog = (mod: Module) => {
    const cs = comingSoonMap[mod.id];
    setCsTarget(mod);
    setCsIsComingSoon(cs?.isComingSoon ?? false);
    if (cs?.comingSoonDate) {
      // Convert "2026-05-15T10:00:00" → "2026-05-15T10:00" for datetime-local input
      const d = new Date(cs.comingSoonDate);
      const pad = (n: number) => n.toString().padStart(2, "0");
      setCsDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    } else {
      setCsDate("");
    }
  };

  const closeCsDialog = () => {
    if (csSaving) return;
    setCsTarget(null);
    setCsIsComingSoon(false);
    setCsDate("");
  };

  const saveComingSoon = async () => {
    if (!csTarget) return;
    if (csIsComingSoon && !csDate) {
      setErrorMessage("Please pick the available date and time when Coming Soon is enabled.");
      return;
    }
    setCsSaving(true);
    try {
      await updateModuleComingSoon(csTarget.id, {
        isComingSoon: csIsComingSoon,
        comingSoonDate: csIsComingSoon ? new Date(csDate).toISOString() : null,
      });
      setSuccessMessage(`${csTarget.moduleName}: Coming Soon ${csIsComingSoon ? "enabled" : "disabled"}.`);
      closeCsDialog();
      await fetchModules();
    } catch {
      setErrorMessage("Failed to update Coming Soon.");
    } finally {
      setCsSaving(false);
    }
  };

  const formatCsDate = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  // The card switch sends the module back unchanged except IsActive; AssignToAll stays off, so no district or club
  // assignment changes (api ModuleService.UpdateModuleAsync).
  const toggleActive = async (mod: Module, isActive: boolean) => {
    setBusyId(mod.id);
    try {
      await updateModule(mod.id, {
        moduleName: mod.moduleName, moduleKey: mod.moduleKey, categoryId: mod.categoryId, moduleLevel: mod.moduleLevel,
        iconClass: mod.iconClass ?? undefined, iconPath: mod.iconPath ?? undefined, description: mod.description ?? undefined,
        routeUrl: mod.routeUrl ?? undefined, isDefaultForDistrict: mod.isDefaultForDistrict, isDefaultForClub: mod.isDefaultForClub,
        isDefaultForMember: mod.isDefaultForMember, sortOrder: mod.sortOrder, isActive, assignToAll: false,
      });
      setModules((list) => list.map((m) => (m.id === mod.id ? { ...m, isActive } : m)));
    } catch {
      setErrorMessage(`Could not ${isActive ? "activate" : "deactivate"} ${mod.moduleName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteClick = async (mod: Module) => {
    setDeleteTarget(mod);
    setLoadingUsage(true);
    setUsageDialogOpen(true);
    try {
      const usage = await getModuleUsageCount(mod.id);
      setUsageCount(usage);
    } catch {
      setUsageCount(null);
    } finally {
      setLoadingUsage(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const name = deleteTarget.moduleName;
    setUsageDialogOpen(false);
    try {
      await deleteModule(deleteTarget.id);
      setDeleteTarget(null);
      setUsageCount(null);
      setSuccessMessage(`${name} has been deleted successfully.`);
      fetchModules();
    } catch {
      setDeleteTarget(null);
      setUsageCount(null);
      setErrorMessage("Failed to delete module.");
    }
  };

  const handleDeleteCancel = () => {
    setUsageDialogOpen(false);
    setDeleteTarget(null);
    setUsageCount(null);
  };

  const filteredModules = modules.filter((mod) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      mod.moduleName.toLowerCase().includes(q) ||
      mod.moduleKey.toLowerCase().includes(q) ||
      (mod.categoryName || "").toLowerCase().includes(q) ||
      mod.moduleLevel.toLowerCase().includes(q) ||
      (mod.isActive ? "active" : "inactive").includes(q)
    );
  });

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-muted-foreground mt-2">Only SuperAdmin can manage modules.</p>
        </div>
      </ProtectedRoute>
    );
  }

  const activeCount = modules.filter((m) => m.isActive).length;
  const comingSoonCount = modules.filter((m) => comingSoonMap[m.id]?.isComingSoon).length;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={MODULES_FEATURES_TABS} label="Modules and features" />}
          swapKey="modules"
          title="Modules"
          lead={scope === "all"
            ? "Every module, its level, defaults and Coming Soon state. Switch a module off to hide it everywhere."
            : `Pick a ${scope}, then switch its modules on or off. Each switch saves at once.`}
          action={<>
            <BButton variant="secondary" leadingIcon={RiDownload2Line} onClick={() => exportToCSV(modules, "modules", [
              { key: "moduleName", label: "Module Name" }, { key: "moduleKey", label: "Key" },
              { key: "categoryName", label: "Category" }, { key: "moduleLevel", label: "Level" },
              { key: "sortOrder", label: "Sort Order", numeric: true }, { key: "isActive", label: "Active" },
            ])}>Export CSV</BButton>
            <ButtonLink href="/admin/modules/new" variant="secondary" leadingIcon={RiAddLine}>Add Module</ButtonLink>
          </>}
        >
          {scope === "all" && <>
          <HeroTile label="Active" value={loading ? "-" : fmtInt(activeCount)} sub="open to districts and clubs" />
          <HeroTile label="Inactive" value={loading ? "-" : fmtInt(modules.length - activeCount)} sub="hidden everywhere" />
          <HeroTile label="Modules" value={loading ? "-" : fmtInt(modules.length)} sub={`${fmtInt(comingSoonCount)} marked Coming Soon`} />
          </>}
        </AgHero>

        {/* Owner 6 Dec: the same cards as Features (switch on the right), without the green / red tint. */}
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl aria-label="Show modules for" selectedKeys={[scope]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) changeScope(k as "all" | ModuleScope); }}>
            <SegmentedControlItem id="all">All modules</SegmentedControlItem>
            <SegmentedControlItem id="district">One district</SegmentedControlItem>
            <SegmentedControlItem id="club">One club</SegmentedControlItem>
          </SegmentedControl>
          <SearchField aria-label="Search modules" placeholder="Search modules" value={searchQuery} onChange={setSearchQuery} className="w-full sm:ms-auto sm:w-[320px]" />
        </div>

        {scope !== "all" ? (
          <ScopeModules scope={scope} query={searchQuery} onError={reportError} />
        ) : loading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading modules">
            {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-[132px] rounded-2lg" />)}
          </div>
        ) : error ? (
          <AgCard>
            <div className="flex flex-col items-center py-12 text-center">
              <AlertCircle className="mb-3 size-8 text-status-rose-text" />
              <p className="m-0 text-headline-semibold text-text-primary">Could not load modules</p>
              <p className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">{error}</p>
              <BButton variant="secondary" className="mt-4" onClick={() => fetchModules()}>Try again</BButton>
            </div>
          </AgCard>
        ) : modules.length === 0 ? (
          <AgCard>
            <div className="flex flex-col items-center py-12 text-center">
              <p className="m-0 text-headline-semibold text-text-primary">No modules found</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Create your first module.</p>
            </div>
          </AgCard>
        ) : filteredModules.length === 0 ? (
          <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No results found for &quot;{searchQuery}&quot;</p>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {filteredModules.map((mod) => {
              const cs = comingSoonMap[mod.id];
              const busy = busyId === mod.id;
              return (
                <li key={mod.id} className={cx("flex flex-col gap-3 rounded-2lg border border-border-secondary-default bg-background-primary-default p-4", busy && "opacity-60")}>
                  <div className="flex items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-headline-semibold text-text-primary">{mod.moduleName}</p>
                      <p className="m-0 mt-1 text-body-regular text-text-secondary">
                        {mod.categoryName || "No category"} <span className="font-mono text-caption-1-medium text-text-tertiary">{mod.moduleKey}</span>
                      </p>
                      <p className="m-0 mt-2 text-caption-1-medium text-text-secondary">{busy ? "Saving" : mod.isActive ? "Active" : "Inactive"}</p>
                    </div>
                    <Switch
                      aria-label={`${mod.moduleName}: ${mod.isActive ? "active" : "inactive"}`}
                      isSelected={mod.isActive}
                      isDisabled={busy}
                      onChange={(v) => toggleActive(mod, v)}
                      className="mt-0.5 shrink-0"
                    />
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5">
                    <Chip variant="caption" color="neutral">{mod.moduleLevel}</Chip>
                    {mod.isDefaultForDistrict && <Chip variant="caption" color="neutral">District default</Chip>}
                    {mod.isDefaultForClub && <Chip variant="caption" color="neutral">Club default</Chip>}
                    {cs?.isComingSoon && <Chip variant="caption" color="neutral">Coming Soon{cs.comingSoonDate ? `: ${formatCsDate(cs.comingSoonDate)}` : ""}</Chip>}
                    <span className="ms-auto inline-flex gap-1">
                      <BButton variant="ghost" size="small" iconOnly leadingIcon={RiTimeLine} onClick={() => openCsDialog(mod)} title="Edit Coming Soon" aria-label={`Edit Coming Soon for ${mod.moduleName}`} />
                      <ButtonLink href={`/admin/modules/edit/${mod.id}`} variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} title="Edit" aria-label={`Edit ${mod.moduleName}`} />
                      <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} onClick={() => handleDeleteClick(mod)} title="Delete" aria-label={`Delete ${mod.moduleName}`} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Usage Count + Delete Confirmation Dialog */}
        <Dialog open={usageDialogOpen} onOpenChange={(open) => { if (!open) handleDeleteCancel(); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Module</DialogTitle>
              <DialogDescription>
                {deleteTarget ? `Are you sure you want to delete "${deleteTarget.moduleName}"?` : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              {loadingUsage ? (
                <div className="flex items-center justify-center py-4">
                  <RotaryLoader size="md" />
                </div>
              ) : usageCount ? (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">This module is currently assigned to:</p>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    <li><span className="font-semibold">{usageCount.districtCount}</span> district(s)</li>
                    <li><span className="font-semibold">{usageCount.clubCount}</span> club(s)</li>
                  </ul>
                  {(usageCount.districtCount > 0 || usageCount.clubCount > 0) && (
                    <p className="text-sm text-destructive mt-2">
                      Deleting this module will remove it from all assigned districts and clubs.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={handleDeleteCancel}>Cancel</Button>
              <Button variant="destructive" onClick={handleDeleteConfirm} disabled={loadingUsage}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Coming Soon edit dialog */}
        <Dialog open={!!csTarget} onOpenChange={(o) => { if (!o) closeCsDialog(); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Coming Soon: {csTarget?.moduleName}</DialogTitle>
              <DialogDescription>
                When enabled, non-SuperAdmin users will see this module&apos;s card greyed out with the date below; SuperAdmin sees the module as normal.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between rounded border p-3">
                <div>
                  <Label className="font-semibold">Coming Soon enabled</Label>
                  <p className="text-xs text-muted-foreground">If OFF, this module is fully accessible to all roles.</p>
                </div>
                <AgCompatSwitch checked={csIsComingSoon} onCheckedChange={setCsIsComingSoon} />
              </div>
              <div>
                <Label>Available on (date &amp; time) {csIsComingSoon && <span className="text-destructive">*</span>}</Label>
                <Input
                  type="datetime-local"
                  value={csDate}
                  onChange={(e) => setCsDate(e.target.value)}
                  disabled={!csIsComingSoon}
                />
                <p className="text-xs text-muted-foreground mt-1">Shown on the dashboard card alongside &quot;Coming Soon&quot;.</p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={closeCsDialog} disabled={csSaving}>Cancel</Button>
              <Button onClick={saveComingSoon} disabled={csSaving}>
                {csSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {csSaving ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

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
