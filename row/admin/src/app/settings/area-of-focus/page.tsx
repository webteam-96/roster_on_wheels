"use client";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader, SaMobileList } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiDeleteBinLine, RiDownload2Line, RiFocus3Line, RiPencilLine, RiSearchLine } from "@remixicon/react";

import { useState, useCallback, useEffect } from "react";
import { AreaOfFocus } from "@/types/project";
import { Module } from "@/types/module";
import { getAreasOfFocus, createAreaOfFocus, updateAreaOfFocus, deleteAreaOfFocus, getModules, reorderAreasOfFocus } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";

import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, GripVertical } from "@/components/icons";
import { exportToCSV } from "@/utils/csvExport";

import ProtectedRoute from "@/components/ProtectedRoute";

// Only these modules have Area of Focus (not club_service)
const SERVICE_MODULE_KEYS = [
  "community_service",
  "vocational_service",
  "international_service",
  "new_generation_service",
  "public_image_initiative",
];

export default function AreaOfFocusPage() {
  const { isSuperAdmin } = useAuth();

  const [modules, setModules] = useState<Module[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const [items, setItems] = useState<AreaOfFocus[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AreaOfFocus | null>(null);
  const [formName, setFormName] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AreaOfFocus | null>(null);

  const { dragProps } = useDragSort(items, setItems, async (ids) => {
    if (!selectedModuleId) return;
    try { await reorderAreasOfFocus(selectedModuleId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchItems(); }
  });

  // Load modules on init
  useEffect(() => {
    async function init() {
      try {
        const allModules = await getModules();
        const serviceModules = allModules.filter(m => SERVICE_MODULE_KEYS.includes(m.moduleKey));
        setModules(serviceModules);
        if (serviceModules.length > 0) {
          setSelectedModuleId(serviceModules[0].id);
        }
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load modules.");
        setLoading(false);
      }
    }
    init();
  }, []);

  const fetchItems = useCallback(async () => {
    if (!selectedModuleId) return;
    setLoading(true);
    try {
      setItems(await getAreasOfFocus(selectedModuleId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load areas of focus.");
    } finally {
      setLoading(false);
    }
  }, [selectedModuleId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openAddDialog = () => {
    if (!selectedModuleId) { setErrorMessage("Please select a module first."); return; }
    setEditingItem(null);
    setFormName("");
    setDialogOpen(true);
  };

  const openEditDialog = (item: AreaOfFocus) => {
    setEditingItem(item);
    setFormName(item.name);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) { setErrorMessage("Please enter a name."); return; }
    if (!selectedModuleId) { setErrorMessage("Please select a module."); return; }
    setSaving(true);
    try {
      if (editingItem) {
        await updateAreaOfFocus(editingItem.id, { moduleId: selectedModuleId, name: formName.trim(), sortOrder: editingItem.sortOrder, isActive: editingItem.isActive });
        setSuccessMessage("Area of focus updated.");
      } else {
        const nextSort = items.length > 0 ? Math.max(...items.map(i => i.sortOrder)) + 1 : 1;
        await createAreaOfFocus({ moduleId: selectedModuleId, name: formName.trim(), sortOrder: nextSort, isActive: true });
        setSuccessMessage("Area of focus added.");
      }
      setDialogOpen(false);
      fetchItems();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAreaOfFocus(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Area of focus deleted.");
      fetchItems();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete.");
    }
  };

  const filteredItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      (item.isActive ? "active" : "inactive").includes(q)
    );
  });
  const isSearching = searchQuery.trim() !== "";

  const selectedModuleName = modules.find(m => m.id === selectedModuleId)?.moduleName || "";

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage areas of focus.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <SaHeader title="Area of Focus" back="/settings/project-categorization" lead="Areas of focus for each service module, in the order clubs see them on a project."
          actions={<>
            <BButton variant="secondary" leadingIcon={RiDownload2Line} onClick={() => exportToCSV(items, "area_of_focus", [
              { key: "name", label: "Name" }, { key: "moduleName", label: "Module" },
              { key: "isActive", label: "Active" },
            ])} disabled={items.length === 0}>Export CSV</BButton>
            <BButton leadingIcon={RiAddLine} onClick={openAddDialog} disabled={!selectedModuleId}>Add Area of Focus</BButton>
          </>} />

        <div className="grid gap-6 lg:grid-cols-3">
          <AgCard ariaLabel="Service modules">
            <AgSectionHead title="Service modules" hint="Pick a module to see its areas of focus." />
            {modules.length === 0 ? <SkeletonText lines={6} /> : (
              <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Service modules">
                {modules.map((m) => {
                  const on = m.id === selectedModuleId;
                  return (
                    <li key={m.id}>
                      <button type="button" aria-pressed={on} onClick={() => setSelectedModuleId(m.id)}
                        className={cx("flex w-full cursor-pointer items-center justify-between gap-3 rounded-2lg px-3 py-2.5 text-start text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                          on ? "bg-background-secondary-default text-text-primary" : "text-text-secondary hover:bg-background-primary-hover hover:text-text-primary")}>
                        <span className="min-w-0 truncate">{m.moduleName}</span>
                        {on && <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent-600" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </AgCard>

          <AgCard className="lg:col-span-2" ariaLabel="Areas of focus">
            <AgSectionHead title={selectedModuleName ? `Areas of focus: ${selectedModuleName}` : "Areas of focus"}
              hint={loading ? "Loading" : `${fmtInt(items.length)} areas, ${fmtInt(items.filter((x) => x.isActive).length)} active. Drag the handle to reorder.`}
              action={!loading && items.length > 0 ? <SearchField aria-label="Search areas of focus" placeholder="Search areas of focus" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" /> : undefined} />
            {loading ? <SkeletonText lines={8} /> : items.length === 0 ? (
              <SaEmpty icon={RiFocus3Line} title="No areas of focus" text={selectedModuleName ? `${selectedModuleName} has no areas of focus yet.` : "Select a module to get started."}
                action={selectedModuleId ? <BButton size="small" leadingIcon={RiAddLine} onClick={openAddDialog}>Add Area of Focus</BButton> : undefined} />
            ) : filteredItems.length === 0 ? (
              <SaEmpty icon={RiSearchLine} title="No results" text={<>Nothing matches &quot;{searchQuery}&quot;.</>} />
            ) : (
              <>
              <SaMobileList label="Areas of focus" rows={filteredItems.map((item) => ({
                key: item.id, title: item.name,
                status: <Chip variant="caption" color={item.isActive ? "lime" : "gray"}>{item.isActive ? "Active" : "Inactive"}</Chip>,
                actions: <>
                  <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${item.name}`} title="Edit" onClick={() => openEditDialog(item)} />
                  <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${item.name}`} title="Delete" onClick={() => setDeleteTarget(item)} />
                </>,
              }))} />
              <div className="hidden sm:block">
              <AgTable label="Areas of focus">
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "hidden w-12 text-end! sm:table-cell")}>#</th>
                    <th scope="col" className={agTh}>Name</th>
                    <th scope="col" className={cx(agTh, "w-24")}>Status</th>
                    <th scope="col" className={cx(agTh, "w-16 text-center!")}>Order</th>
                    <th scope="col" className={cx(agTh, "w-24")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item, i) => (
                    <tr key={item.id}>
                      <td className={cx(agTd, "hidden text-end tabular-nums text-text-tertiary sm:table-cell")}>{i + 1}</td>
                      <td className={agTd}>{item.name}</td>
                      <td className={agTd}><Chip variant="caption" color={item.isActive ? "lime" : "gray"}>{item.isActive ? "Active" : "Inactive"}</Chip></td>
                      <td className={cx(agTd, "text-center")}>
                        {!isSearching ? (
                          <span {...dragProps(i)} className="inline-flex items-center justify-center text-text-secondary" title="Drag to reorder">
                            <GripVertical className="h-4 w-4 cursor-grab" />
                          </span>
                        ) : <span className="text-text-tertiary">–</span>}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${item.name}`} title="Edit" onClick={() => openEditDialog(item)} />
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${item.name}`} title="Delete" onClick={() => setDeleteTarget(item)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              </div>
              </>
            )}
          </AgCard>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingItem ? "Edit Area of Focus" : "Add Area of Focus"}</DialogTitle>
              <DialogDescription>
                {editingItem ? `Update area of focus for ${selectedModuleName}.` : `Add new area of focus for ${selectedModuleName}.`}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Name<span className="text-destructive ml-1">*</span></Label>
                <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g. Disease Prevention" autoFocus />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !formName.trim()}>
                {saving ? "Saving..." : editingItem ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Area of Focus"
          description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.name}</span>?</>}
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
