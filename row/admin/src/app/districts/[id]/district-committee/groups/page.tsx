"use client";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { RotaryYear } from "@/types/rotaryYear";
import { getCommitteeGroups, getCommitteeGroupAvailableYears, createCommitteeGroup, updateCommitteeGroup, deleteCommitteeGroup, getRotaryYears, getDistrict, reorderCommitteeGroups } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { GripVertical } from "@/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, Pencil, Trash2, AlertTriangle, Lock, Search, ChevronRight } from "@/components/icons";
import Link from "next/link";
import Pagination from "@/components/Pagination";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { EmptyCard, ListSkeleton, PageHead } from "@/app/districts/agAdminParts";
import { Button as BUIButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { Chip } from "@/components/base/badges/chip";
import { agThEnd } from "./committeeParts";

const PAGE_SIZE = 20;

// Auto-managed CP/CS groups — populated only via BOD; no manual edit/delete in UI.
// Pattern matches backend DcAutoGroupService.AutoGroupPattern (singular: "Club President" / "Club Secretary").
const isAutoManagedGroup = (groupName?: string): boolean => {
  if (!groupName) return false;
  return /^(Club Presidents?|Club Secretar(y|ies))( \d{4}-\d{2})?$/.test(groupName.trim());
};

export default function GroupCommitteePage() {
  const params = useParams();
  const districtId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [districtName, setDistrictName] = useState("");
  const [groups, setGroups] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  const [allRotaryYears, setAllRotaryYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { dragProps } = useDragSort(groups, setGroups, async (ids) => {
    try { await reorderCommitteeGroups(districtId, ids); } catch { setErrorMessage("Failed to save order."); }
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [formGroupName, setFormGroupName] = useState("");
  const [formYearId, setFormYearId] = useState("");

  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, allYrs, available] = await Promise.all([
          getDistrict(districtId), getRotaryYears(), getCommitteeGroupAvailableYears(districtId),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setAllRotaryYears(allYrs);
        const availableIds = new Set(available.map((y: any) => Number(y.id)));
        const currentYear = allYrs.find((y: any) => y.isCurrent);
        if (currentYear) availableIds.add(currentYear.id);
        const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
        setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
        const cy = filtered.find((y: any) => y.isCurrent) || filtered[0];
        if (cy) setSelectedYearId(String(cy.id));
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

  const fetchGroups = useCallback(async (yearId: number, pageNum: number = 1, search?: string) => {
    setLoadingGroups(true);
    try {
      const data = await getCommitteeGroups(districtId, yearId, pageNum, PAGE_SIZE, search || undefined);
      if (Array.isArray(data)) {
        setGroups(data); setTotalCount(data.length); setTotalPages(1);
      } else {
        setGroups(Array.isArray(data?.items) ? data.items : []);
        setTotalCount(Number(data?.totalCount || 0));
        setTotalPages(Number(data?.totalPages || 0));
      }
    } catch { setErrorMessage("Failed to load groups."); }
    finally { setLoadingGroups(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchGroups(Number(selectedYearId), page, searchTerm);
    else { setGroups([]); setTotalCount(0); setTotalPages(0); }
  }, [selectedYearId, page, searchTerm, fetchGroups]);

  useEffect(() => { setPage(1); }, [selectedYearId]);

  const handlePageChange = (newPage: number) => setPage(newPage);
  const handleSearch = () => { setPage(1); setSearchTerm(searchDraft.trim()); };
  const clearSearch = () => { setSearchDraft(""); setSearchTerm(""); setPage(1); };

  const refreshYears = async () => {
    try {
      const [av, allYrs] = await Promise.all([getCommitteeGroupAvailableYears(districtId), getRotaryYears()]);
      setAllRotaryYears(allYrs);
      const availableIds = new Set(av.map((y: any) => Number(y.id)));
      const currentYear = allYrs.find((y: any) => y.isCurrent);
      if (currentYear) availableIds.add(currentYear.id);
      const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
      setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
    } catch {}
  };

  const openAddDialog = () => {
    setEditingGroup(null);
    setFormGroupName("");
    setFormYearId(selectedYearId);
    setDialogOpen(true);
  };

  const openEditDialog = (g: any) => {
    setEditingGroup(g);
    setFormGroupName(g.groupName);
    setFormYearId(String(g.yearId));
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formGroupName.trim()) { setErrorMessage("Group name is required."); return; }
    setSaving(true);
    try {
      const payload = { groupName: formGroupName.trim(), yearId: Number(formYearId) };
      if (editingGroup) {
        await updateCommitteeGroup(districtId, editingGroup.id, payload);
        setSuccessMessage("Group updated.");
      } else {
        await createCommitteeGroup(districtId, payload);
        setSuccessMessage("Group created.");
      }
      setDialogOpen(false);
      fetchGroups(Number(selectedYearId), page, searchTerm);
      refreshYears();
    } catch { setErrorMessage("Failed to save."); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCommitteeGroup(districtId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Group deleted.");
      fetchGroups(Number(selectedYearId), page, searchTerm);
      refreshYears();
    } catch { setDeleteTarget(null); setErrorMessage("Failed to delete."); }
  };

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/district-committee`}
          title="Group Committee"
          lead={districtName ? `${districtName}, groups with their members and sub groups` : "Groups with their members and sub groups"}
          action={canManage && !loading && selectedYearId ? <BUIButton leadingIcon={Plus} onClick={openAddDialog}>Add Group</BUIButton> : undefined}
        />

        {loading && <ListSkeleton />}

        {/* Owner 9 Dec: one card: title and search on one line, then the table (as on the District Admin page). */}
        {!loading && allYears.length > 0 && (
          <div className="overflow-hidden rounded-2lg border border-border-button-default bg-background-primary-default">
            <div className="flex flex-wrap items-center gap-2 border-b border-separator-border p-3">
              <h2 className="m-0 me-2 whitespace-nowrap text-title-3-semibold text-accent-950">Groups</h2>
              <BSelect aria-label="Rotary year" className="w-full sm:w-48" selectedKey={selectedYearId || null} onSelectionChange={(k) => { if (k != null) setSelectedYearId(String(k)); }}>
                {allYears.map((y) => <BSelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (Current)" : ""}`}</BSelectItem>)}
              </BSelect>
              <SearchField aria-label="Search groups" placeholder="Search by group name" value={searchDraft} onChange={setSearchDraft} onSubmit={handleSearch} onClear={clearSearch} className="min-w-[200px] flex-1 sm:max-w-[420px]" />
              <BUIButton variant="secondary" leadingIcon={Search} onClick={handleSearch}>Search</BUIButton>
            </div>

        {loadingGroups && <div className="p-3"><ListSkeleton /></div>}

        {!loading && !loadingGroups && selectedYearId && groups.length === 0 && (
          <EmptyCard
            title={searchTerm ? "No matches found" : "No groups yet"}
            text={searchTerm ? `No groups match "${searchTerm}".` : (canManage ? "Groups hold district committee members for a Rotary year, with optional sub groups. Add the first group to start." : "No groups created yet.")}
            action={searchTerm ? <BUIButton variant="secondary" onClick={clearSearch}>Clear search</BUIButton> : canManage ? <BUIButton leadingIcon={Plus} onClick={openAddDialog}>Add Group</BUIButton> : undefined}
          />
        )}

        {!loading && !loadingGroups && groups.length > 0 && (
              <AgTable label="Groups" flush>
                <thead>
                  <tr>
                    {canManage && <th className={`${agTh} w-10`}><span className="sr-only">Sort</span></th>}
                    <th className={agTh}>Group</th>
                    <th className={agThEnd}>Members</th>
                    <th className={agThEnd}>Sub groups</th>
                    <th className={agThEnd}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g: any, idx: number) => {
                    const href = `/districts/${districtId}/district-committee/groups/${g.id}`;
                    const auto = isAutoManagedGroup(g.groupName);
                    return (
                      <tr key={g.id}>
                        {canManage && (
                          <td className={`${agTd} text-center`} {...dragProps(idx)} title="Drag to reorder">
                            <GripVertical className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" />
                          </td>
                        )}
                        <td className={`${agTd} min-w-[200px]`}>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={href} className="text-body-semibold text-text-primary hover:underline">{g.groupName}</Link>
                            {auto && <Chip color="yellow" title="Auto-managed by BOD: edit via Board of Directors"><Lock className="me-1 inline size-3" />Auto</Chip>}
                          </div>
                          <div className="text-text-tertiary">{g.yearLabel}</div>
                        </td>
                        <td className={`${agTd} text-right tabular-nums`}>{g.memberCount || 0}</td>
                        <td className={`${agTd} text-right tabular-nums`}>{g.subGroupCount || 0}</td>
                        <td className={`${agTd} text-right`}>
                          <div className="flex items-center justify-end gap-1">
                            <ButtonLink href={href} variant="ghost" size="small" iconOnly leadingIcon={ChevronRight} aria-label={`Open ${g.groupName}`} title="Open" />
                            {canManage && !auto && <BUIButton variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit ${g.groupName}`} title="Edit" onClick={() => openEditDialog(g)} />}
                            {canManage && !auto && <BUIButton variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Delete ${g.groupName}`} title="Delete" className="text-status-rose-text" onClick={() => setDeleteTarget(g)} />}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable>
        )}
          </div>
        )}

        {!loading && !loadingGroups && groups.length > 0 && (
          <>
            <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={handlePageChange} />
          </>
        )}

        {/* Add/Edit Group Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingGroup ? "Edit Group" : "Add Group"}</DialogTitle>
              <DialogDescription>{editingGroup ? "Update group name." : "Enter group name."}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Group Name *</Label>
                <Input value={formGroupName} onChange={(e) => setFormGroupName(e.target.value)} placeholder="Enter group name" />
              </div>
              <div className="space-y-2">
                <Label>Rotary Year *</Label>
                <Select value={formYearId} onValueChange={setFormYearId}>
                  <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                  <SelectContent>
                    {allRotaryYears.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <RequiredNote missing={[!formGroupName.trim() && "Group Name", !formYearId && "Rotary Year"]} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !formGroupName.trim() || !formYearId}>
                {saving ? "Saving..." : editingGroup ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Group" description="Are you sure? This will delete the group, all its members, sub-groups, and sub-group members." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
