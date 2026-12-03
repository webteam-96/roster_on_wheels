"use client";

/**
 * Club Admin · Communication → Subgroups (V2, inside the club-admin shell).
 * A faithful port of the V1 module (src/app/clubs/[id]/sub-groups/page.tsx) rendered
 * inline as a Communication tab: year filter, list, add/edit dialog with the two-panel
 * member picker, view-members dialog, and delete. clubId comes from the tab prop.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { SubGroup, SubGroupDetail, SubGroupMember } from "@/types/subGroup";
import { RotaryYear } from "@/types/rotaryYear";
import {
  getSubGroups, getSubGroupDetail, createSubGroup, updateSubGroup, deleteSubGroup,
  getSubGroupClubMembers, getRotaryYears, getClubSubGroupAvailableYears, getPhotoUrl,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, User } from "@/components/icons";
import { SkeletonRows } from "@/components/row/AppKit";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { RiAddLine, RiCloseLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { RowMenu } from "./commsUi";
import Image from "next/image";

export default function SubGroupsSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [groups, setGroups] = useState<SubGroup[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);           // listing filter (years with data + current)
  const [allRotaryYears, setAllRotaryYears] = useState<RotaryYear[]>([]); // full list — Add dialog dropdown
  const [dialogYearId, setDialogYearId] = useState<string>("");
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<SubGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [groupName, setGroupName] = useState("");

  const [allMembers, setAllMembers] = useState<SubGroupMember[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [viewGroup, setViewGroup] = useState<SubGroupDetail | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [loadingView, setLoadingView] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SubGroup | null>(null);

  // A sub group belongs to the Rotary year it was created under, and this
  // section has its own year selector — so the selected year decides.
  const { years } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canManage = isClubAdmin && canEditYear(yearRights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const fetchInitialData = useCallback(async () => {
    if (!clubId) { setLoading(false); return; }
    setLoading(true);
    try {
      const [availableYears, allYearsData] = await Promise.all([
        getClubSubGroupAvailableYears(clubId),
        getRotaryYears(),
      ]);
      setAllRotaryYears(allYearsData);
      const availableIds = new Set<number>(availableYears.map((y: { id: number }) => y.id));
      const currentYear = allYearsData.find((y) => y.isCurrent);
      if (currentYear) availableIds.add(currentYear.id);
      const filtered = allYearsData.filter((y) => availableIds.has(y.id));
      setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
      const defaultYear = filtered.find((y) => y.isCurrent) || filtered[0];
      if (defaultYear) setSelectedYearId(String(defaultYear.id));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => { fetchInitialData(); }, [fetchInitialData]);

  const fetchGroups = useCallback(async (yearId: number) => {
    setLoadingGroups(true);
    try {
      setGroups(await getSubGroups(clubId, yearId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load sub groups.");
    } finally {
      setLoadingGroups(false);
    }
  }, [clubId]);

  useEffect(() => {
    if (selectedYearId) fetchGroups(Number(selectedYearId));
    else setGroups([]);
  }, [selectedYearId, fetchGroups]);

  const loadAllMembers = async () => {
    setLoadingMembers(true);
    try {
      setAllMembers(await getSubGroupClubMembers(clubId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load club members.");
    } finally {
      setLoadingMembers(false);
    }
  };

  const openAddDialog = async () => {
    setEditingGroup(null);
    setGroupName("");
    setSelectedMemberIds(new Set());
    setMemberSearchQuery("");
    setDialogYearId(selectedYearId);
    setDialogOpen(true);
    await loadAllMembers();
  };

  const openEditDialog = async (group: SubGroup) => {
    setEditingGroup(group);
    setGroupName(group.groupName);
    setMemberSearchQuery("");
    setDialogOpen(true);
    setLoadingMembers(true);
    try {
      const [members, detail] = await Promise.all([
        getSubGroupClubMembers(clubId),
        getSubGroupDetail(clubId, group.id),
      ]);
      setAllMembers(members);
      setSelectedMemberIds(new Set(detail.members.map((m) => m.memberId)));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load members.");
    } finally {
      setLoadingMembers(false);
    }
  };

  const openViewDialog = async (group: SubGroup) => {
    setLoadingView(true);
    setViewDialogOpen(true);
    try {
      setViewGroup(await getSubGroupDetail(clubId, group.id));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load group details.");
      setViewDialogOpen(false);
    } finally {
      setLoadingView(false);
    }
  };

  const selectedMembers = useMemo(
    () => allMembers.filter((m) => selectedMemberIds.has(m.memberId)),
    [allMembers, selectedMemberIds]
  );

  const availableMembers = useMemo(() => {
    const available = allMembers.filter((m) => !selectedMemberIds.has(m.memberId));
    if (!memberSearchQuery.trim()) return available;
    const q = memberSearchQuery.toLowerCase();
    return available.filter((m) =>
      (m.memberName || "").toLowerCase().includes(q) ||
      (m.mobileNumber || "").toLowerCase().includes(q) ||
      (m.email || "").toLowerCase().includes(q)
    );
  }, [allMembers, selectedMemberIds, memberSearchQuery]);

  const toggleMember = (memberId: number) => setSelectedMemberIds((prev) => {
    const next = new Set(prev);
    if (next.has(memberId)) next.delete(memberId); else next.add(memberId);
    return next;
  });
  const removeMember = (memberId: number) => setSelectedMemberIds((prev) => {
    const next = new Set(prev); next.delete(memberId); return next;
  });
  const selectAllAvailable = (checked: boolean) => setSelectedMemberIds((prev) => {
    const next = new Set(prev);
    availableMembers.forEach((m) => checked ? next.add(m.memberId) : next.delete(m.memberId));
    return next;
  });

  const handleSave = async () => {
    if (!groupName.trim()) { setErrorMessage("Please enter a group name."); return; }
    setSaving(true);
    try {
      const memberIds = Array.from(selectedMemberIds);
      if (editingGroup) {
        // The API's year guard needs the group's year (PUT without it is a 403); the group is listed under selectedYearId.
        const body = { yearId: Number(selectedYearId), groupName: groupName.trim(), memberIds };
        await updateSubGroup(clubId, editingGroup.id, body);
        setSuccessMessage("Sub group updated successfully.");
      } else {
        if (!dialogYearId) { setErrorMessage("Please select a Rotary Year."); setSaving(false); return; }
        await createSubGroup(clubId, { yearId: Number(dialogYearId), groupName: groupName.trim(), memberIds });
        setSuccessMessage("Sub group created successfully.");
        if (dialogYearId !== selectedYearId) {
          setSelectedYearId(dialogYearId);
          setAllYears((prev) => {
            if (prev.some((y) => String(y.id) === dialogYearId)) return prev;
            const yr = allRotaryYears.find((y) => String(y.id) === dialogYearId);
            return yr ? [...prev, yr].sort((a, b) => b.yearLabel.localeCompare(a.yearLabel)) : prev;
          });
        }
      }
      setDialogOpen(false);
      fetchGroups(Number(editingGroup ? selectedYearId : dialogYearId));
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save sub group.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSubGroup(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Sub group deleted successfully.");
      fetchGroups(Number(selectedYearId));
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete sub group.");
    }
  };

  const filteredGroups = groups.filter((g) =>
    !searchQuery || (g.groupName || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-separator-border px-6 pb-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 text-headline-semibold text-text-primary">Subgroups</h2>
              {!loading && <Chip variant="bold" color="neutral" className="tabular-nums">{groups.length}</Chip>}
            </div>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Groups of members for the year, used as mass email recipient lists.</p>
          </div>
          {canManage && !loading && selectedYearId && (
            <Button size="small" onClick={openAddDialog} leadingIcon={RiAddLine}>Add subgroup</Button>
          )}
        </div>
        {!loading && allYears.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {groups.length > 0 && (
              <SearchField aria-label="Search by group name" size="small" value={searchQuery} onChange={setSearchQuery} placeholder="Search by group name" className="min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-auto" />
            )}
            <Select
              aria-label="Select year"
              size="sm"
              className="w-44"
              selectedKey={selectedYearId || null}
              onSelectionChange={(k) => { if (k != null) setSelectedYearId(String(k)); }}
            >
              {allYears.map((y) => (
                <SelectItem key={y.id} id={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
              ))}
            </Select>
          </div>
        )}
      </div>
      {!canManage && selectedYearId && (
        <ViewOnlyBadge editableYears={editableYears} className="mx-6 mt-4" />
      )}

      <div className="flex flex-col gap-4 p-6">
      {loading && <SkeletonRows />}

      {loadingGroups && <SkeletonRows />}

      {!loading && !loadingGroups && selectedYearId && groups.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <h3 className="m-0 text-headline-semibold text-text-primary">No sub groups found</h3>
          <p className="m-0 mt-2 text-body-regular text-text-secondary">{canManage ? "Group members (committees, avenues, teams) to email them in one go. Use Add subgroup to create the first one." : "No subgroups have been created for this year."}</p>
        </div>
      )}


      {!loading && !loadingGroups && filteredGroups.length === 0 && groups.length > 0 && searchQuery && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <h3 className="m-0 text-headline-semibold text-text-primary">No results found</h3>
          <p className="m-0 mt-2 text-body-regular text-text-secondary">No sub groups match your search &quot;{searchQuery}&quot;.</p>
        </div>
      )}

      {!loading && !loadingGroups && filteredGroups.length > 0 && (
        <>
          {/* Mobile cards */}
          <div className="flex flex-col gap-3 sm:hidden">
            {filteredGroups.map((group) => (
              <AgCard key={group.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <button type="button" className="truncate text-start text-body-medium text-accent-500 hover:underline" onClick={() => openViewDialog(group)}>
                      {group.groupName}
                    </button>
                    <div className="mt-1 flex items-center gap-2">
                      <Chip variant="bold" color="neutral">{group.memberCount} {group.memberCount === 1 ? "member" : "members"}</Chip>
                    </div>
                  </div>
                  <RowMenu items={[
                    { label: "View Members", onSelect: () => openViewDialog(group) },
                    canManage && { label: "Edit", onSelect: () => openEditDialog(group) },
                    canManage && { label: "Delete", onSelect: () => setDeleteTarget(group), danger: true },
                  ]} />
                </div>
              </AgCard>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block">
            <AgTable label="Sub groups">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Group Name</th>
                  <th scope="col" className={cx(agTh, "text-center")}>Members</th>
                  <th scope="col" className={cx(agTh, "w-12")}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredGroups.map((group) => (
                  <tr key={group.id}>
                    <td className={agTd}>
                      <button type="button" className="text-start text-body-medium text-accent-500 hover:underline" onClick={() => openViewDialog(group)}>{group.groupName}</button>
                    </td>
                    <td className={cx(agTd, "text-center")}><Chip variant="bold" color="neutral" className="tabular-nums">{group.memberCount}</Chip></td>
                    <td className={agTd}>
                      <RowMenu items={[
                        { label: "View Members", onSelect: () => openViewDialog(group) },
                        canManage && { label: "Edit", onSelect: () => openEditDialog(group) },
                        canManage && { label: "Delete", onSelect: () => setDeleteTarget(group), danger: true },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </div>
        </>
      )}

      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{editingGroup ? "Edit Sub Group" : "Add Sub Group"}</DialogTitle>
            <DialogDescription>{editingGroup ? "Update the group name and manage members." : "Create a new sub group and add members."}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-1 flex-col gap-4 overflow-hidden py-2">
            <Input label="Group Name" placeholder="Enter group name" value={groupName} onChange={setGroupName} />

            <div className="flex flex-col gap-1">
              {editingGroup ? (
                <>
                  <Label>Rotary Year</Label>
                  <div className="rounded-2lg border border-border-button-default bg-background-primary-disabled px-3 py-2 text-body-medium text-text-secondary">
                    {allRotaryYears.find((y) => y.id === editingGroup.yearId)?.yearLabel ||
                      allYears.find((y) => String(y.id) === selectedYearId)?.yearLabel || "–"}
                  </div>
                </>
              ) : (
                <Select
                  label="Rotary Year"
                  placeholder="Select Rotary Year"
                  className="w-full"
                  selectedKey={dialogYearId || null}
                  onSelectionChange={(k) => { if (k != null) setDialogYearId(String(k)); }}
                >
                  {allRotaryYears.map((y) => (
                    <SelectItem key={y.id} id={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                  ))}
                </Select>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-1 overflow-hidden">
              <Label>Members</Label>
              {loadingMembers ? (
                <SkeletonRows />
              ) : (
                <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden sm:grid-cols-2">
                  {/* Available */}
                  <div className="flex flex-col overflow-hidden rounded-2lg border border-separator-border">
                    <div className="border-b border-separator-border bg-background-secondary-default px-3 py-2">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-body-medium text-text-primary">Available Members</span>
                        <span className="text-caption-1-medium text-text-secondary">{availableMembers.length} available</span>
                      </div>
                      <SearchField aria-label="Search members" size="small" placeholder="Search by name, mobile, email..." value={memberSearchQuery} onChange={setMemberSearchQuery} />
                    </div>
                    {availableMembers.length > 0 && (
                      <div className="border-b border-separator-border px-3 py-1.5">
                        <Checkbox size="sm" isSelected={availableMembers.length > 0 && availableMembers.every((m) => selectedMemberIds.has(m.memberId))} onChange={(checked) => selectAllAvailable(checked)}>
                          Select All ({availableMembers.length})
                        </Checkbox>
                      </div>
                    )}
                    <div className="max-h-[280px] flex-1 overflow-y-auto">
                      {availableMembers.length === 0 ? (
                        <div className="flex items-center justify-center py-8 text-body-medium text-text-secondary">{memberSearchQuery ? "No members match search" : "No available members"}</div>
                      ) : (
                        availableMembers.map((member) => {
                          const photoUrl = getPhotoUrl(member.profilePhotoPath);
                          return (
                            <Checkbox
                              key={member.memberId}
                              className="flex w-full border-b border-separator-border px-3 py-2 last:border-b-0 hover:bg-background-secondary-default"
                              isSelected={selectedMemberIds.has(member.memberId)}
                              onChange={() => toggleMember(member.memberId)}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                              <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                                {photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center text-text-secondary"><User className="h-3.5 w-3.5" /></div>}
                              </div>
                              <span className="block min-w-0">
                                <span className="block truncate text-body-medium">{member.memberName}</span>
                                <span className="block truncate text-caption-1-medium text-text-secondary">{[member.mobileNumber, member.email].filter(Boolean).join(" | ") || "–"}</span>
                              </span>
                              </span>
                            </Checkbox>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Selected */}
                  <div className="flex flex-col overflow-hidden rounded-2lg border border-separator-border">
                    <div className="flex items-center justify-between border-b border-separator-border bg-background-secondary-default px-3 py-2">
                      <span className="text-body-medium text-text-primary">Selected Members</span>
                      <Chip variant="bold" color="neutral">{selectedMemberIds.size} selected</Chip>
                    </div>
                    <div className="max-h-[324px] flex-1 overflow-y-auto">
                      {selectedMembers.length === 0 ? (
                        <div className="flex items-center justify-center py-8 text-body-medium text-text-secondary">No members selected</div>
                      ) : (
                        selectedMembers.map((member) => {
                          const photoUrl = getPhotoUrl(member.profilePhotoPath);
                          return (
                            <div key={member.memberId} className="flex items-center gap-2 border-b border-separator-border px-3 py-2 last:border-b-0">
                              <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                                {photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center text-text-secondary"><User className="h-3.5 w-3.5" /></div>}
                              </div>
                              <span className="flex-1 truncate text-body-medium text-text-primary">{member.memberName}</span>
                              <Button variant="ghost" size="xs" iconOnly leadingIcon={RiCloseLine} aria-label={`Remove ${member.memberName}`} onClick={() => removeMember(member.memberId)} />
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !groupName.trim()}>
              {saving ? "Saving..." : editingGroup ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Members Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{viewGroup?.groupName || "Sub Group Members"}</DialogTitle>
            <DialogDescription>
              {viewGroup ? `${viewGroup.members.length} ${viewGroup.members.length === 1 ? "member" : "members"} in this group` : "Loading..."}
            </DialogDescription>
          </DialogHeader>
          {loadingView ? (
            <SkeletonRows />
          ) : viewGroup && viewGroup.members.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center"><p className="m-0 text-body-medium text-text-secondary">No members in this group.</p></div>
          ) : viewGroup ? (
            <div className="flex-1 overflow-y-auto space-y-1">
              {viewGroup.members.map((member) => {
                const photoUrl = getPhotoUrl(member.profilePhotoPath);
                return (
                  <div key={member.memberId} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-background-secondary-default">
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                      {photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center text-text-secondary"><User className="h-4 w-4" /></div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 truncate text-body-medium text-text-primary">{member.memberName}</p>
                      <p className="m-0 truncate text-caption-1-medium text-text-secondary">{[member.mobileNumber, member.email].filter(Boolean).join(" | ") || "–"}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Sub Group"
        description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.groupName}</span>? This will remove the group and its member associations.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </AgCard>
  );
}
