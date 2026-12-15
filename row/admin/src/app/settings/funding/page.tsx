"use client";
import HeroTabs from "@/components/ag/HeroTabs";
import { SETUP_TABS } from "@/components/superadmin/superAdminNav";
import { AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader, SaMobileList } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiDeleteBinLine, RiDownload2Line, RiHandCoinLine, RiPencilLine, RiSearchLine } from "@remixicon/react";

import { useState, useCallback, useEffect } from "react";
import { Funding } from "@/types/project";
import { getFunding, createFunding, updateFunding, deleteFunding } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";

import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import { exportToCSV } from "@/utils/csvExport";

import ProtectedRoute from "@/components/ProtectedRoute";

export default function FundingPage() {
  const { isSuperAdmin } = useAuth();

  const [items, setItems] = useState<Funding[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Funding | null>(null);
  const [formName, setFormName] = useState("");
  const [formSortOrder, setFormSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Funding | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await getFunding());
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load funding sources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openAddDialog = () => {
    setEditingItem(null);
    setFormName("");
    setFormSortOrder(items.length > 0 ? Math.max(...items.map(i => i.sortOrder)) + 1 : 1);
    setDialogOpen(true);
  };

  const openEditDialog = (item: Funding) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormSortOrder(item.sortOrder);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) { setErrorMessage("Please enter a name."); return; }
    setSaving(true);
    try {
      if (editingItem) {
        await updateFunding(editingItem.id, { name: formName.trim(), sortOrder: formSortOrder, isActive: editingItem.isActive });
        setSuccessMessage("Funding source updated.");
      } else {
        await createFunding({ name: formName.trim(), sortOrder: formSortOrder, isActive: true });
        setSuccessMessage("Funding source added.");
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
      await deleteFunding(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Funding source deleted.");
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
      String(item.sortOrder).includes(q) ||
      (item.isActive ? "active" : "inactive").includes(q)
    );
  });

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage funding sources.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SaHeader tabs={<HeroTabs tabs={SETUP_TABS} label="Setup" />} swapKey="funding" title="Funding" lead="Funding sources clubs pick when they add a project."
          actions={<>
            <BButton variant="secondary" leadingIcon={RiDownload2Line} onClick={() => exportToCSV(items, "funding", [
              { key: "name", label: "Funding Name" }, { key: "sortOrder", label: "Sort Order", numeric: true }, { key: "isActive", label: "Active" },
            ])} disabled={items.length === 0}>Export Excel</BButton>
            <BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add Funding</BButton>
          </>} />

        <div className="grid gap-6 lg:grid-cols-3">
          <AgCard className="lg:col-span-2" ariaLabel="Funding sources">
            <AgSectionHead title="Funding sources" hint={loading ? "Loading" : `${fmtInt(items.length)} sources, in the order clubs see them.`}
              action={!loading && items.length > 0 ? <SearchField aria-label="Search funding sources" placeholder="Search funding sources" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" /> : undefined} />
            {loading ? <SkeletonText lines={8} /> : items.length === 0 ? (
              <SaEmpty icon={RiHandCoinLine} title="No funding sources" text="Clubs choose a funding source on each project. Add the first one."
                action={<BButton size="small" leadingIcon={RiAddLine} onClick={openAddDialog}>Add Funding</BButton>} />
            ) : filteredItems.length === 0 ? (
              <SaEmpty icon={RiSearchLine} title="No results" text={<>Nothing matches &quot;{searchQuery}&quot;.</>} />
            ) : (
              <>
              <SaMobileList label="Funding sources" rows={filteredItems.map((item) => ({
                key: item.id, title: item.name, meta: `Order ${item.sortOrder}`,
                status: <Chip variant="caption" color={item.isActive ? "lime" : "gray"}>{item.isActive ? "Active" : "Inactive"}</Chip>,
                actions: <>
                  <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${item.name}`} title="Edit" onClick={() => openEditDialog(item)} />
                  <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${item.name}`} title="Delete" onClick={() => setDeleteTarget(item)} />
                </>,
              }))} />
              <div className="hidden sm:block">
              <AgTable label="Funding sources">
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "hidden w-12 text-end! sm:table-cell")}>#</th>
                    <th scope="col" className={agTh}>Name</th>
                    <th scope="col" className={cx(agTh, "w-20 text-end!")}>Order</th>
                    <th scope="col" className={cx(agTh, "w-24")}>Status</th>
                    <th scope="col" className={cx(agTh, "w-24")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item, i) => (
                    <tr key={item.id}>
                      <td className={cx(agTd, "hidden text-end tabular-nums text-text-tertiary sm:table-cell")}>{i + 1}</td>
                      <td className={agTd}>{item.name}</td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{item.sortOrder}</td>
                      <td className={agTd}><Chip variant="caption" color={item.isActive ? "lime" : "gray"}>{item.isActive ? "Active" : "Inactive"}</Chip></td>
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

          <AgCard ariaLabel="Summary">
            <AgSectionHead title="In use" hint="Only active sources show on the project form." />
            {loading ? <SkeletonText lines={4} /> : (
              <div className="flex flex-col gap-5">
                <div className="flex items-baseline gap-2">
                  <span className="text-display-3-medium tabular-nums text-text-primary">{fmtInt(items.filter((x) => x.isActive).length)}</span>
                  <span className="text-body-regular text-text-secondary">of {fmtInt(items.length)} active</span>
                </div>
                <AgProgress value={items.length ? Math.round((items.filter((x) => x.isActive).length / items.length) * 100) : 0} label="Active share" />
                <p className="m-0 text-body-regular text-text-secondary">Inactive sources stay on old projects but cannot be picked for new ones.</p>
              </div>
            )}
          </AgCard>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingItem ? "Edit Funding" : "Add Funding"}</DialogTitle>
              <DialogDescription>
                {editingItem ? "Update the funding source." : "Enter the new funding source."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label>Name<span className="text-destructive ml-1">*</span></Label>
                <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g. Club Funds" autoFocus />
              </div>
              <div className="space-y-2">
                <Label>Sort Order</Label>
                <Input type="number" value={formSortOrder} onChange={(e) => setFormSortOrder(Number(e.target.value))} />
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
          title="Delete Funding"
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
