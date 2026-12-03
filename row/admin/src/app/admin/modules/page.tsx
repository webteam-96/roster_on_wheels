"use client";

import { useState, useCallback, useEffect } from "react";
import { Module, ModuleUsageCount, ModuleComingSoonInfo } from "@/types/module";
import { getModules, deleteModule, getModuleUsageCount, getModulesComingSoon, updateModuleComingSoon } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Switch } from "@/app/settings/_ag/agUiCompat";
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
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiDownload2Line, RiPencilLine, RiTimeLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

const MODULES_PAGE_SIZE = 25;

export default function ModulesPage() {
  const { isSuperAdmin } = useAuth();
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [listPage, setListPage] = useState(1);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Module | null>(null);
  const [usageCount, setUsageCount] = useState<ModuleUsageCount | null>(null);
  const [usageDialogOpen, setUsageDialogOpen] = useState(false);
  const [loadingUsage, setLoadingUsage] = useState(false);

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const modPages = Math.max(1, Math.ceil(filteredModules.length / MODULES_PAGE_SIZE));
  const modPage = Math.min(listPage, modPages);
  const pagedModules = filteredModules.slice((modPage - 1) * MODULES_PAGE_SIZE, modPage * MODULES_PAGE_SIZE);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <ButtonLink href="/settings/module-master" variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back to Module Master" title="Back to Module Master" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-1-medium text-text-primary">Modules</h1>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Every module, its level, defaults and Coming Soon state.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <BButton variant="secondary" leadingIcon={RiDownload2Line} onClick={() => exportToCSV(modules, "modules", [
              { key: "moduleName", label: "Module Name" }, { key: "moduleKey", label: "Key" },
              { key: "categoryName", label: "Category" }, { key: "moduleLevel", label: "Level" },
              { key: "sortOrder", label: "Sort Order", numeric: true }, { key: "isActive", label: "Active" },
            ])}>Export CSV</BButton>
            <ButtonLink href="/admin/modules/new" leadingIcon={RiAddLine}>Add Module</ButtonLink>
          </div>
        </header>

        <AgCard>
          <AgSectionHead
            title="All modules"
            hint={loading ? "Loading" : `${fmtInt(filteredModules.length)} of ${fmtInt(modules.length)}`}
            action={!loading && !error && modules.length > 0
              ? <SearchField aria-label="Search modules" placeholder="Search modules" value={searchQuery} onChange={(v) => { setSearchQuery(v); setListPage(1); }} className="w-full sm:w-[300px]" />
              : undefined}
          />

          {loading ? (
            <SkeletonText lines={8} />
          ) : error ? (
            <div className="flex flex-col items-center py-12 text-center">
              <AlertCircle className="mb-3 size-8 text-status-rose-text" />
              <p className="m-0 text-headline-semibold text-text-primary">Could not load modules</p>
              <p className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">{error}</p>
              <BButton variant="secondary" className="mt-4" onClick={() => fetchModules()}>Try again</BButton>
            </div>
          ) : modules.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <p className="m-0 text-headline-semibold text-text-primary">No modules found</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Create your first module.</p>
            </div>
          ) : filteredModules.length === 0 ? (
            <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No results found for &quot;{searchQuery}&quot;</p>
          ) : (
            <>
              <AgTable label="Modules">
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "text-end")}>#</th>
                    <th scope="col" className={agTh}>Module</th>
                    <th scope="col" className={agTh}>Category</th>
                    <th scope="col" className={agTh}>Level</th>
                    <th scope="col" className={agTh}>Default district</th>
                    <th scope="col" className={agTh}>Default club</th>
                    <th scope="col" className={agTh}>Status</th>
                    <th scope="col" className={agTh}>Coming Soon</th>
                    <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pagedModules.map((mod, i) => {
                    const cs = comingSoonMap[mod.id];
                    return (
                      <tr key={mod.id}>
                        <td className={cx(agTd, "w-px text-end tabular-nums text-text-tertiary")}>{(modPage - 1) * MODULES_PAGE_SIZE + i + 1}</td>
                        <td className={agTd}>
                          <div className="whitespace-nowrap">{mod.moduleName}</div>
                          <div className="font-mono text-caption-1-medium text-text-secondary">{mod.moduleKey}</div>
                        </td>
                        <td className={cx(agTd, "whitespace-nowrap")}>{mod.categoryName || "–"}</td>
                        <td className={agTd}><Chip variant="caption" color="neutral">{mod.moduleLevel}</Chip></td>
                        <td className={agTd}>{mod.isDefaultForDistrict ? <Chip variant="caption" color="blue">Yes</Chip> : <span className="text-text-tertiary">No</span>}</td>
                        <td className={agTd}>{mod.isDefaultForClub ? <Chip variant="caption" color="blue">Yes</Chip> : <span className="text-text-tertiary">No</span>}</td>
                        <td className={agTd}>{mod.isActive ? <Chip variant="caption" color="lime">Active</Chip> : <Chip variant="caption" color="neutral">Inactive</Chip>}</td>
                        <td className={cx(agTd, "whitespace-nowrap")}>
                          <span className="inline-flex items-center gap-2">
                            {cs?.isComingSoon
                              ? <Chip variant="caption" color="yellow">{formatCsDate(cs.comingSoonDate) || "Coming Soon"}</Chip>
                              : <span className="text-text-tertiary">Off</span>}
                            <BButton variant="ghost" size="small" iconOnly leadingIcon={RiTimeLine} onClick={() => openCsDialog(mod)} title="Edit Coming Soon" aria-label={`Edit Coming Soon for ${mod.moduleName}`} />
                          </span>
                        </td>
                        <td className={cx(agTd, "w-px whitespace-nowrap text-end")}>
                          <span className="inline-flex gap-1">
                            <ButtonLink href={`/admin/modules/edit/${mod.id}`} variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} title="Edit" aria-label={`Edit ${mod.moduleName}`} />
                            <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} onClick={() => handleDeleteClick(mod)} title="Delete" aria-label={`Delete ${mod.moduleName}`} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable>
              {modPages > 1 && <div className="mt-4"><Pagination page={modPage} totalPages={modPages} onChange={setListPage} /></div>}
            </>
          )}
        </AgCard>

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
                <Switch checked={csIsComingSoon} onCheckedChange={setCsIsComingSoon} />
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
