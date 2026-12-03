"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * District Committee — Groups V2 (dashboard palette).
 *
 * Mirrors `/districts/[id]/district-committee/groups/page.tsx` (V1) 1:1
 * in behaviour; only the visual chrome changes to the navy/gold palette from
 * `district-admin-dashboard/membership/page.tsx`. Every V1 state hook,
 * dialog, dropdown menu, search, pagination, add/edit/delete flow, drag
 * sort and auto-managed CP/CS lock behaviour is preserved verbatim; the
 * imports and service calls are identical to V1.
 *
 * ?returnTo=<url> — Back button honours it if present, otherwise falls
 * back to the V2 landing. Drilling into a specific group still goes to the
 * V1 `groups/[groupId]` page (not part of this task).
 */

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { RotaryYear } from "@/types/rotaryYear";
import { getCommitteeGroups, getCommitteeGroupAvailableYears, createCommitteeGroup, updateCommitteeGroup, deleteCommitteeGroup, getRotaryYears, getDistrict, reorderCommitteeGroups } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { GripVertical } from "@/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, Plus, Pencil, Trash2, AlertTriangle, Users, MoreHorizontal, Layers, Lock, Search, X } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import Pagination from "@/components/Pagination";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AgPage } from "@/components/ag/AgUi";
import { ListSkeleton } from "@/app/districts/agAdminParts";

const PAGE_SIZE = 20;

// Auto-managed CP/CS groups — populated only via BOD; no manual edit/delete in UI.
// Pattern matches backend DcAutoGroupService.AutoGroupPattern (singular: "Club President" / "Club Secretary").
const isAutoManagedGroup = (groupName?: string): boolean => {
  if (!groupName) return false;
  return /^(Club Presidents?|Club Secretar(y|ies))( \d{4}-\d{2})?$/.test(groupName.trim());
};

export default function GroupCommitteeV2Page() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/districts/${districtId}/district-committee/v2${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`;
  const goBack = () => router.push(returnTo || fallbackBack);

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
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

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
  const handleSearchKey = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); handleSearch(); } };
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
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={goBack}
              className="border-border-button-default bg-card hover:bg-background-primary-hover text-text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h2 className="m-0 text-title-1-medium text-text-primary">
                {districtName ? `${districtName} - Group Committee` : "Group Committee"}
              </h2>
              <p className="text-text-secondary text-base">Manage groups with members and sub-groups</p>
            </div>
          </div>
          {canManage && !loading && selectedYearId && (
            <Button
              onClick={openAddDialog}
             
            >
              <Plus className="mr-2 h-4 w-4" />Add Group
            </Button>
          )}
        </div>

        {loading && <ListSkeleton />}

        {!loading && allYears.length > 0 && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center bg-background-primary-default p-3 rounded-2lg border border-border-button-default">
            <div className="w-full sm:w-48">
              <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                <SelectTrigger aria-label="Rotary year" className="border-border-button-default bg-card focus:border-azure focus:ring-azure/20">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {allYears.map((y) => (
                    <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
              <Input aria-label="Search groups"
                className="pl-9 pr-8 border-border-button-default bg-card focus:border-azure focus:ring-azure/20"
                placeholder="Search by group name..."
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onKeyDown={handleSearchKey}
              />
              {searchTerm && (
                <Button aria-label="Clear search" variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 text-text-secondary hover:text-text-primary" onClick={clearSearch} type="button">
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={handleSearch}
                type="button"
               
              >
                <Search className="mr-2 h-4 w-4" />Search
              </Button>
              {searchTerm && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSearch}
                  className="text-text-secondary hover:text-text-primary"
                >
                  <X className="mr-1 h-4 w-4" />Clear
                </Button>
              )}
            </div>
          </div>
        )}

        {loadingGroups && <div className="flex items-center justify-center py-12"><ListPageSkeleton /></div>}

        {!loading && !loadingGroups && selectedYearId && groups.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center rounded-2lg border border-border-button-default bg-card">

            <h3 className="text-lg font-semibold text-text-primary">{searchTerm ? "No matches found" : "No groups yet"}</h3>
            <p className="text-text-secondary mt-2">
              {searchTerm ? `No groups match "${searchTerm}".` : (canManage ? 'Click "Add Group" to create a group.' : "No groups created yet.")}
            </p>
          </div>
        )}

        {!loading && !loadingGroups && groups.length > 0 && (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((g: any, idx: number) => (
              <div
                key={g.id}
                className={`cursor-pointer rounded-2lg border border-border-button-default  bg-card transition-all hover: hover:border-azure/30 ${navigatingId === g.id ? "opacity-70 pointer-events-none" : ""}`}
                onClick={() => {
                  setNavigatingId(g.id);
                  router.push(`/districts/${districtId}/district-committee/groups/${g.id}`);
                }}
              >
                <div className="p-5">
                  <div className="flex items-start justify-between">
                    {canManage && (
                      <div {...dragProps(idx)} onClick={(e) => e.stopPropagation()} className="shrink-0 mr-2 mt-1">
                        <GripVertical className="h-4 w-4 text-text-tertiary cursor-grab" />
                      </div>
                    )}
                    <div className="flex items-center gap-3 flex-1">
                      {navigatingId === g.id ? <RotaryLoader size="sm" /> : null}
                      <div>
                        <p className="font-semibold text-text-primary">{g.groupName}</p>
                        <p className="text-xs text-text-secondary">{g.yearLabel}</p>
                      </div>
                    </div>
                    {canManage && !isAutoManagedGroup(g.groupName) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button aria-label="More actions"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-text-secondary hover:text-text-primary hover:bg-background-primary-hover"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); openEditDialog(g); }}>
                            <Pencil className="mr-2 h-4 w-4" />Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-status-rose-text" onClick={(e) => { e.stopPropagation(); setDeleteTarget(g); }}>
                            <Trash2 className="mr-2 h-4 w-4" />Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    {isAutoManagedGroup(g.groupName) && (
                      <Badge
                        variant="secondary"
                        className="flex items-center gap-1 bg-background-secondary-default text-text-secondary border border-border-button-default"
                        title="Auto-managed by BOD: edit via Board of Directors"
                      >
                        <Lock className="h-3 w-3" />Auto
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-4 mt-3">
                    <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                      <Users className="h-4 w-4 text-text-tertiary" />
                      <span>{g.memberCount || 0} Members</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                      <Layers className="h-4 w-4 text-text-tertiary" />
                      <span>{g.subGroupCount || 0} Sub-Groups</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={PAGE_SIZE} onPageChange={handlePageChange} />
          </>
        )}

        {/* Add/Edit Group Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-ink">{editingGroup ? "Edit Group" : "Add Group"}</DialogTitle>
              <DialogDescription>{editingGroup ? "Update group name." : "Enter group name."}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label className="text-text-secondary text-body-medium font-normal text-text-tertiary">Group Name *</Label>
                <Input aria-label="Group name"
                  value={formGroupName}
                  onChange={(e) => setFormGroupName(e.target.value)}
                  placeholder="Enter group name"
                  className="border-border-button-default bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-text-secondary text-body-medium font-normal text-text-tertiary">Rotary Year *</Label>
                <Select value={formYearId} onValueChange={setFormYearId}>
                  <SelectTrigger aria-label="Rotary year" className="border-border-button-default bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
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
              <Button
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
                className="border-border-button-default text-text-primary hover:bg-background-primary-hover"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || !formGroupName.trim() || !formYearId}
               
              >
                {saving ? "Saving..." : editingGroup ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-status-rose-text" title="Delete Group" description="Are you sure? This will delete the group, all its members, sub-groups, and sub-group members." confirmLabel="Delete" confirmClassName="bg-button-danger text-white hover:bg-button-danger" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
