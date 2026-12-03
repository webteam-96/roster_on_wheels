"use client";

import { useState, useCallback, useEffect } from "react";
import { Designation, RI_OFFICER_TITLES } from "@/types/boardDirector";
import {
  getDesignations,
  createDesignation,
  updateDesignation,
  deleteDesignation,
  reorderDesignationsAll,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Pencil, Trash2, MoreHorizontal, AlertTriangle, GripVertical } from "@/components/icons";
import { exportToCSV } from "@/utils/csvExport";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { Chip } from "@/components/base/badges/chip";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RiAddLine, RiArrowLeftLine, RiDownload2Line } from "@remixicon/react";
import { cx } from "@/utils/cx";

export default function DesignationsPage() {
  const { isSuperAdmin } = useAuth();

  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDesignation, setEditingDesignation] = useState<Designation | null>(null);
  const [desName, setDesName] = useState("");
  const [desRiTitle, setDesRiTitle] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);

  const fetchDesignations = useCallback(async () => {
    setLoading(true);
    try {
      const des = await getDesignations();
      setDesignations(des);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load designations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDesignations(); }, [fetchDesignations]);

  const openAddDialog = () => {
    setEditingDesignation(null);
    setDesName("");
    setDialogOpen(true);
  };

  const openEditDialog = (des: Designation) => {
    setEditingDesignation(des);
    setDesName(des.designationName);
    setDesRiTitle(des.riTitle ?? "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!desName.trim()) { setErrorMessage("Please enter a designation name."); return; }
    setSaving(true);
    try {
      if (editingDesignation) {
        await updateDesignation(editingDesignation.id, { designationName: desName.trim(), sortOrder: editingDesignation.sortOrder, riTitle: desRiTitle });
        setSuccessMessage("Designation updated successfully.");
      } else {
        const maxSort = designations.length > 0 ? Math.max(...designations.map(d => d.sortOrder)) : 0;
        await createDesignation({ designationName: desName.trim(), sortOrder: maxSort + 1 });
        setSuccessMessage("Designation added successfully.");
      }
      setDialogOpen(false);
      fetchDesignations();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save designation.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDesignation(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Designation deleted.");
      fetchDesignations();
    } catch (err: any) {
      setDeleteTarget(null);
      setErrorMessage(err?.response?.data?.message || "Failed to delete designation.");
    }
  };

  // Drag-and-drop sort (same pattern as District Committee). Disabled while searching
  // (a filtered subset would reorder incorrectly).
  const { dragProps } = useDragSort(designations, setDesignations, async (ids) => {
    try {
      await reorderDesignationsAll(ids);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to reorder.");
      fetchDesignations();
    }
  });

  const filteredDesignations = designations.filter((des) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return des.designationName.toLowerCase().includes(q);
  });

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage designations.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <ButtonLink href="/settings" variant="ghost" size="small" iconOnly leadingIcon={RiArrowLeftLine} aria-label="Back to settings" title="Back to settings" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-1-medium text-text-primary">Designations</h1>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Board of directors designations, in the order clubs see them.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <BButton variant="secondary" leadingIcon={RiDownload2Line} onClick={() => exportToCSV(
              designations.map((d, i) => ({ ...d, srNo: i + 1 })),
              "designations",
              [
                { key: "srNo", label: "Sr No" },
                { key: "designationName", label: "Designation Name" },
              ]
            )}>Export CSV</BButton>
            <BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add Designation</BButton>
          </div>
        </header>

        <AgCard>
          <AgSectionHead
            title="All designations"
            hint={loading ? "Loading" : `${fmtInt(designations.length)} designations. Drag the handle to reorder.`}
            action={!loading && designations.length > 0
              ? <SearchField aria-label="Search designations" placeholder="Search designations" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[300px]" />
              : undefined}
          />

        {loading && <SkeletonText lines={8} />}

        {!loading && designations.length === 0 && (
          <div className="flex flex-col items-center py-12 text-center">
            <p className="m-0 text-headline-semibold text-text-primary">No designations found</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Click &quot;Add Designation&quot; to create your first one.</p>
          </div>
        )}

        {!loading && designations.length > 0 && (
          <>
            {filteredDesignations.length === 0 && searchQuery.trim() !== "" ? (
              <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No results found for &quot;{searchQuery}&quot;</p>
            ) : (
            <>
            {/* Mobile card view */}
            <div className="block sm:hidden space-y-2">
              {filteredDesignations.map((des, i) => (
                <div key={des.id} className="flex items-center gap-2 rounded-lg border border-separator-border p-3">
                  <span
                    {...(!searchQuery.trim() ? dragProps(i) : {})}
                    className="flex items-center text-text-secondary"
                    title={searchQuery.trim() ? "Clear search to reorder" : "Drag to reorder"}
                  >
                    <GripVertical className={`h-5 w-5 ${searchQuery.trim() ? "opacity-40" : "cursor-grab"}`} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-body-medium text-text-primary">{des.designationName}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => openEditDialog(des)}>
                        <Pencil className="mr-2 h-4 w-4" />Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(des)}>
                        <Trash2 className="mr-2 h-4 w-4" />Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>

            {/* Desktop table view */}
            <div className="hidden sm:block">
              <AgTable label="Designations">
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                    <th scope="col" className={agTh}>Designation</th>
                    <th scope="col" className={cx(agTh, "text-end")}>BOD members</th>
                    <th scope="col" className={cx(agTh, "text-center")}>Order</th>
                    <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDesignations.map((des, i) => {
                    const bodCount = des.bodCount ?? 0;
                    const inUse = bodCount > 0;
                    return (
                      <tr key={des.id}>
                        <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{i + 1}</td>
                        <td className={agTd}>
                          {des.designationName}
                          {des.riTitle && <span className="ms-2 text-caption-1-medium text-text-secondary">RI: {des.riTitle}</span>}
                        </td>
                        <td className={cx(agTd, "text-end tabular-nums")}>
                          {inUse ? <Chip variant="caption" color="blue">{fmtInt(bodCount)}</Chip> : <span className="text-text-tertiary">0</span>}
                        </td>
                        <td
                          className={cx(agTd, "w-20 text-center")}
                          {...(!searchQuery.trim() ? dragProps(i) : {})}
                          title={searchQuery.trim() ? "Clear search to reorder" : "Drag to reorder"}
                        >
                          <GripVertical className={`inline-block h-4 w-4 ${searchQuery.trim() ? "text-text-tertiary opacity-40" : "cursor-grab text-text-secondary"}`} />
                        </td>
                        <td className={cx(agTd, "w-px text-end")}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditDialog(des)}>
                                <Pencil className="mr-2 h-4 w-4" />Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive"
                                disabled={inUse}
                                onClick={() => { if (!inUse) setDeleteTarget(des); }}
                                title={inUse ? `Cannot delete: ${bodCount} BOD member${bodCount === 1 ? "" : "s"} assigned` : undefined}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable>
            </div>
            </>
            )}
          </>
        )}
        </AgCard>

        {/* Add/Edit Dialog — only designation name, no sort order */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{editingDesignation ? "Edit Designation" : "Add Designation"}</DialogTitle>
              <DialogDescription>
                {editingDesignation ? "Update the designation name." : "Enter the new designation name."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Designation Name<span className="text-destructive ml-1">*</span></Label>
                <Input value={desName} onChange={(e) => setDesName(e.target.value)} placeholder="e.g. Club President" autoFocus />
              </div>
              {editingDesignation && (
                <div className="space-y-2">
                  <Label htmlFor="ri-title">RI officer title</Label>
                  <Select value={desRiTitle || "none"} onValueChange={(v) => setDesRiTitle(v === "none" ? "" : v)}>
                    <SelectTrigger id="ri-title" aria-label="RI officer title"><SelectValue placeholder="Not sent to RI" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not sent to RI</SelectItem>
                      {RI_OFFICER_TITLES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-text-secondary">The title this designation is reported as in the Rotary.org sync.</p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !desName.trim()}>
                {saving ? "Saving..." : editingDesignation ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Designation"
          description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.designationName}</span>?</>}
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
