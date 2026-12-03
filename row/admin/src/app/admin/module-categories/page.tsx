"use client";
import { AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiDeleteBinLine, RiErrorWarningLine, RiFolderOpenLine, RiPencilLine, RiSearchLine } from "@remixicon/react";

import { useState, useCallback, useEffect, useRef } from "react";
import { ModuleCategory, CreateModuleCategoryRequest, UpdateModuleCategoryRequest } from "@/types/module";
import { getModuleCategories, createModuleCategory, updateModuleCategory, deleteModuleCategory } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";

import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";

export default function ModuleCategoriesPage() {
  const { isSuperAdmin } = useAuth();
  const [categories, setCategories] = useState<ModuleCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  // The dialog is opened from plain buttons (no DialogTrigger), so Radix has no trigger to send focus back to on close.
  const openerRef = useRef<HTMLElement | null>(null);
  const [editingCategory, setEditingCategory] = useState<ModuleCategory | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<ModuleCategory | null>(null);

  const [searchQuery, setSearchQuery] = useState("");

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getModuleCategories();
      setCategories(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch categories";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const openAddDialog = () => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setEditingCategory(null);
    setCategoryName("");
    setSortOrder(categories.length > 0 ? Math.max(...categories.map(c => c.sortOrder)) + 1 : 1);
    setDialogOpen(true);
  };

  const openEditDialog = (category: ModuleCategory) => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setEditingCategory(category);
    setCategoryName(category.categoryName);
    setSortOrder(category.sortOrder);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!categoryName.trim()) {
      setErrorMessage("Category name is required.");
      return;
    }
    setSaving(true);
    try {
      if (editingCategory) {
        const data: UpdateModuleCategoryRequest = {
          categoryName: categoryName.trim(),
          sortOrder,
          isActive: editingCategory.isActive,
        };
        await updateModuleCategory(editingCategory.id, data);
        setSuccessMessage("Category updated successfully.");
      } else {
        const data: CreateModuleCategoryRequest = {
          categoryName: categoryName.trim(),
          sortOrder,
        };
        await createModuleCategory(data);
        setSuccessMessage("Category created successfully.");
      }
      setDialogOpen(false);
      fetchCategories();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save category.";
      setErrorMessage(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const name = deleteTarget.categoryName;
    try {
      await deleteModuleCategory(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage(`${name} has been deleted successfully.`);
      fetchCategories();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete category.");
    }
  };

  const filteredCategories = categories.filter((cat) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      cat.categoryName.toLowerCase().includes(q) ||
      String(cat.sortOrder).includes(q) ||
      (cat.isActive ? "active" : "inactive").includes(q)
    );
  });

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage module categories.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <SaHeader title="Module Categories" back="/settings/module-master" lead="Categories that group modules on the module lists and switch grids."
          actions={<BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add Category</BButton>} />

        <div className="grid gap-6 lg:grid-cols-3">
          <AgCard className="lg:col-span-2" ariaLabel="Categories">
            <AgSectionHead title="Categories" hint={loading ? "Loading" : `${fmtInt(categories.length)} categories, by sort order.`}
              action={!loading && !error && categories.length > 0 ? <SearchField aria-label="Search categories" placeholder="Search categories" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" /> : undefined} />
            {loading ? <SkeletonText lines={8} /> : error ? (
              <SaEmpty icon={RiErrorWarningLine} title="Could not load categories" text={error}
                action={<BButton size="small" variant="secondary" onClick={() => fetchCategories()}>Try Again</BButton>} />
            ) : categories.length === 0 ? (
              <SaEmpty icon={RiFolderOpenLine} title="No categories found" text="Create the first module category. Modules are grouped by it on the module lists."
                action={<BButton size="small" leadingIcon={RiAddLine} onClick={openAddDialog}>Add Category</BButton>} />
            ) : filteredCategories.length === 0 ? (
              <SaEmpty icon={RiSearchLine} title="No results" text={<>Nothing matches &quot;{searchQuery}&quot;.</>} />
            ) : (
              <AgTable label="Module categories">
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "hidden w-12 text-end! sm:table-cell")}>#</th>
                    <th scope="col" className={agTh}>Category</th>
                    <th scope="col" className={cx(agTh, "w-24 text-end!")}>Sort order</th>
                    <th scope="col" className={cx(agTh, "w-24")}>Status</th>
                    <th scope="col" className={cx(agTh, "w-24")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCategories.map((category, index) => (
                    <tr key={category.id}>
                      <td className={cx(agTd, "hidden text-end tabular-nums text-text-tertiary sm:table-cell")}>{index + 1}</td>
                      <td className={agTd}>{category.categoryName}</td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{category.sortOrder}</td>
                      <td className={agTd}><Chip variant="caption" color={category.isActive ? "lime" : "gray"}>{category.isActive ? "Active" : "Inactive"}</Chip></td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${category.categoryName}`} title="Edit" onClick={() => openEditDialog(category)} />
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${category.categoryName}`} title="Delete" onClick={() => setDeleteTarget(category)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
            )}
          </AgCard>

          <AgCard ariaLabel="Where categories show">
            <AgSectionHead title="Where they show" hint="Categories order the module lists." />
            {loading ? <SkeletonText lines={4} /> : (
              <div className="flex flex-col gap-5">
                <div className="flex items-baseline gap-2">
                  <span className="text-display-3-medium tabular-nums text-text-primary">{fmtInt(categories.filter((c) => c.isActive).length)}</span>
                  <span className="text-body-regular text-text-secondary">of {fmtInt(categories.length)} active</span>
                </div>
                <AgProgress value={categories.length ? Math.round((categories.filter((c) => c.isActive).length / categories.length) * 100) : 0} label="Active share" />
                <div className="flex flex-col gap-2 border-t border-separator-border pt-4">
                  <ButtonLink href="/admin/club-modules" variant="secondary" size="small">Club modules</ButtonLink>
                  <ButtonLink href="/admin/district-modules" variant="secondary" size="small">District modules</ButtonLink>
                </div>
              </div>
            )}
          </AgCard>
        </div>

        {/* Add/Edit Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg" onCloseAutoFocus={(e) => { if (openerRef.current?.isConnected) { e.preventDefault(); openerRef.current.focus(); } }}>
            <DialogHeader>
              <DialogTitle>{editingCategory ? "Edit Category" : "Add Category"}</DialogTitle>
              <DialogDescription>
                {editingCategory ? "Update the category details below." : "Fill in the details to create a new category."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="categoryName">Category Name<span className="text-destructive ml-1">*</span></Label>
                <Input
                  id="categoryName"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="e.g., Communication"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sortOrder">Sort Order</Label>
                <Input
                  id="sortOrder"
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(parseInt(e.target.value) || 0)}
                  min={0}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving && <RotaryLoader size="sm" />}
                {editingCategory ? "Update" : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <DeleteDialog
          open={!!deleteTarget}
          memberName={deleteTarget ? deleteTarget.categoryName : ""}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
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
