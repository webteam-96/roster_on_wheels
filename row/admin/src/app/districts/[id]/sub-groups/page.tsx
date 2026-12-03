"use client";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { SubGroup, SubGroupDetail, SubGroupMember } from "@/types/subGroup";
import { RotaryYear } from "@/types/rotaryYear";
import { getDistrictSubGroups, getDistrictSubGroupDetail, createDistrictSubGroup, updateDistrictSubGroup, deleteDistrictSubGroup, getDistrictSubGroupMembers, getDistrictSubGroupAvailableYears, getRotaryYears, getDistrict, getPhotoUrl } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SearchBox from "@/components/SearchBox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, Pencil, Trash2, MoreHorizontal, User, Search, AlertTriangle, X, Eye } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { ListSkeleton, EmptyCard } from "@/app/districts/agAdminParts";

export default function DistrictSubGroupsPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [districtName, setDistrictName] = useState("");
  const [groups, setGroups] = useState<SubGroup[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);  // filtered for listing
  const [allRotaryYears, setAllRotaryYears] = useState<RotaryYear[]>([]);  // all years for add/edit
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
  const [dialogYearId, setDialogYearId] = useState("");
  const [allMembers, setAllMembers] = useState<SubGroupMember[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [viewGroup, setViewGroup] = useState<SubGroupDetail | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [loadingView, setLoadingView] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SubGroup | null>(null);
  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => { async function f() { try { const d = await getDistrict(districtId); setDistrictName(`District ${d.districtNumber}`); } catch {} } f(); }, [districtId]);

  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [availableYears, allYearsData] = await Promise.all([
        getDistrictSubGroupAvailableYears(districtId),
        getRotaryYears(),
      ]);
      setAllRotaryYears(allYearsData);
      // Listing: only years with data + current year
      const availableIds = new Set(availableYears.map((y: any) => y.id));
      const currentYear = allYearsData.find((y) => y.isCurrent);
      if (currentYear) availableIds.add(currentYear.id);
      const filtered = allYearsData.filter((y) => availableIds.has(y.id));
      setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
      const cy = filtered.find((y) => y.isCurrent) || filtered[0];
      if (cy) setSelectedYearId(String(cy.id));
    }
    catch { setErrorMessage("Failed to load data."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchInitialData(); }, [fetchInitialData]);

  const fetchGroups = useCallback(async (yearId: number) => {
    setLoadingGroups(true);
    try { const data = await getDistrictSubGroups(districtId, yearId); setGroups(data); }
    catch { setErrorMessage("Failed to load sub groups."); } finally { setLoadingGroups(false); }
  }, [districtId]);
  useEffect(() => { if (selectedYearId) fetchGroups(Number(selectedYearId)); else setGroups([]); }, [selectedYearId, fetchGroups]);

  const loadAllMembers = async () => { setLoadingMembers(true); try { const m = await getDistrictSubGroupMembers(districtId); setAllMembers(m); } catch { setErrorMessage("Failed to load members."); } finally { setLoadingMembers(false); } };
  const openAddDialog = async () => { setEditingGroup(null); setGroupName(""); setDialogYearId(selectedYearId); setSelectedMemberIds(new Set()); setMemberSearchQuery(""); setDialogOpen(true); await loadAllMembers(); };
  const openEditDialog = async (group: SubGroup) => {
    setEditingGroup(group); setGroupName(group.groupName); setDialogYearId(selectedYearId); setMemberSearchQuery(""); setDialogOpen(true); setLoadingMembers(true);
    try { const [members, detail] = await Promise.all([getDistrictSubGroupMembers(districtId), getDistrictSubGroupDetail(districtId, group.id)]); setAllMembers(members); setSelectedMemberIds(new Set(detail.members.map((m: any) => m.memberId))); }
    catch { setErrorMessage("Failed to load members."); } finally { setLoadingMembers(false); }
  };
  const openViewDialog = async (group: SubGroup) => {
    setLoadingView(true); setViewDialogOpen(true);
    try { const detail = await getDistrictSubGroupDetail(districtId, group.id); setViewGroup(detail); }
    catch { setErrorMessage("Failed to load group details."); setViewDialogOpen(false); } finally { setLoadingView(false); }
  };

  const selectedMembers = useMemo(() => allMembers.filter((m) => selectedMemberIds.has(m.memberId)), [allMembers, selectedMemberIds]);
  const availableMembers = useMemo(() => {
    const available = allMembers.filter((m) => !selectedMemberIds.has(m.memberId));
    if (!memberSearchQuery.trim()) return available;
    const q = memberSearchQuery.toLowerCase();
    return available.filter((m) => (m.memberName || "").toLowerCase().includes(q) || (m.mobileNumber || "").toLowerCase().includes(q) || (m.email || "").toLowerCase().includes(q));
  }, [allMembers, selectedMemberIds, memberSearchQuery]);

  const toggleMember = (memberId: number) => { setSelectedMemberIds((prev) => { const next = new Set(prev); if (next.has(memberId)) next.delete(memberId); else next.add(memberId); return next; }); };
  const removeMember = (memberId: number) => { setSelectedMemberIds((prev) => { const next = new Set(prev); next.delete(memberId); return next; }); };
  const selectAllAvailable = (checked: boolean) => { if (checked) setSelectedMemberIds((prev) => { const next = new Set(prev); availableMembers.forEach((m) => next.add(m.memberId)); return next; }); else setSelectedMemberIds((prev) => { const next = new Set(prev); availableMembers.forEach((m) => next.delete(m.memberId)); return next; }); };

  const handleSave = async () => {
    if (!groupName.trim()) { setErrorMessage("Please enter a group name."); return; }
    setSaving(true);
    try {
      const memberIds = Array.from(selectedMemberIds);
      if (editingGroup) { await updateDistrictSubGroup(districtId, editingGroup.id, { yearId: Number(dialogYearId), groupName: groupName.trim(), memberIds }); setSuccessMessage("Sub group updated successfully."); }
      else { await createDistrictSubGroup(districtId, { yearId: Number(dialogYearId), groupName: groupName.trim(), memberIds }); setSuccessMessage("Sub group created successfully."); }
      setDialogOpen(false);
      // Switch listing to the year we just saved to, and refresh
      if (dialogYearId !== selectedYearId) { setSelectedYearId(dialogYearId); }
      fetchGroups(Number(dialogYearId));
      // Refresh available years for listing filter
      try { const av = await getDistrictSubGroupAvailableYears(districtId); const avIds = new Set(av.map((y: any) => y.id)); const cy = allRotaryYears.find((y) => y.isCurrent); if (cy) avIds.add(cy.id); setAllYears(allRotaryYears.filter((y) => avIds.has(y.id))); } catch {}
    } catch (err: unknown) { setErrorMessage(err instanceof Error ? err.message : "Failed to save sub group."); } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteDistrictSubGroup(districtId, deleteTarget.id); setDeleteTarget(null); setSuccessMessage("Sub group deleted successfully."); fetchGroups(Number(selectedYearId)); }
    catch { setDeleteTarget(null); setErrorMessage("Failed to delete sub group."); }
  };

  const filteredGroups = groups.filter((g) => { if (!searchQuery) return true; return (g.groupName || "").toLowerCase().includes(searchQuery.toLowerCase()); });

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip>{selectedYearId && <HeroChip>{allYears.find((y) => String(y.id) === selectedYearId)?.yearLabel ?? "Year"}</HeroChip>}</>}
          title="Sub groups"
          lead="Named groups of district members, set up per Rotary year, for messages and committees."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</AgButtonLink>{canManage && !loading && selectedYearId && <Button size="sm" onClick={openAddDialog}><Plus className="mr-2 h-4 w-4" />Add sub group</Button>}</div>}
        >
          <HeroTile label="Sub groups" value={loading || loadingGroups ? "..." : groups.length.toLocaleString()} sub="in the selected year" />
          <HeroTile label="Members placed" value={loading || loadingGroups ? "..." : groups.reduce((t, g) => t + (g.memberCount || 0), 0).toLocaleString()} sub="across all groups" />
          <HeroTile label="Empty groups" value={loading || loadingGroups ? "..." : groups.filter((g) => !g.memberCount).length.toLocaleString()} sub="with no members yet" />
        </AgHero>

        {!loading && allYears.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="w-full sm:w-56">
              <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                <SelectTrigger aria-label="Rotary year"><SelectValue placeholder="Select year" /></SelectTrigger>
                <SelectContent>{allYears.map((y) => <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {groups.length > 0 && <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Filter by group name..." className="w-full sm:max-w-sm" />}
          </div>
        )}

        {(loading || loadingGroups) && <ListSkeleton />}
        {!loading && !loadingGroups && allYears.length === 0 && (
          <EmptyCard title="No Rotary years yet" text="Sub groups are set up per Rotary year. Once a year exists for this district, its groups appear here." />
        )}
        {!loading && !loadingGroups && selectedYearId && groups.length === 0 && (
          <EmptyCard title="No sub groups in this year" text="Create a group, give it a name and pick members from across the district's clubs." action={canManage ? <Button size="sm" onClick={openAddDialog}><Plus className="mr-2 h-4 w-4" />Add sub group</Button> : undefined} />
        )}
        {!loading && !loadingGroups && groups.length > 0 && filteredGroups.length === 0 && (
          <EmptyCard title="No group matches the filter" text="Clear the filter to see every group in this year." />
        )}

        {!loading && !loadingGroups && filteredGroups.length > 0 && (
          <AgTable label="Sub groups">
            <thead><tr><th className={agTh}>Group name</th><th className={`${agTh} text-end`}>Members</th><th className={`${agTh} w-12`}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {filteredGroups.map((group) => (
                <tr key={group.id}>
                  <td className={agTd}><button className="text-start text-body-medium text-text-primary hover:underline" onClick={() => openViewDialog(group)}>{group.groupName}</button></td>
                  <td className={`${agTd} text-end tabular-nums`}>{group.memberCount ? group.memberCount : <span className="text-text-tertiary">0</span>}</td>
                  <td className={agTd}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openViewDialog(group)}><Eye className="mr-2 h-4 w-4" />View Members</DropdownMenuItem>
                        {canManage && <>
                          <DropdownMenuItem onClick={() => openEditDialog(group)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(group)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                        </>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}

        {/* Add/Edit Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader><DialogTitle>{editingGroup ? "Edit Sub Group" : "Add Sub Group"}</DialogTitle><DialogDescription>{editingGroup ? "Update the group name and manage members." : "Create a new sub group and add members."}</DialogDescription></DialogHeader>
            <div className="space-y-4 py-2 flex-1 overflow-hidden flex flex-col">
              <div className="space-y-2"><Label htmlFor="groupName">Group Name</Label><Input id="groupName" placeholder="Enter group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} /></div>
              <div className="space-y-2">
                <Label>Rotary Year</Label>
                <Select value={dialogYearId} onValueChange={setDialogYearId}>
                  <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                  <SelectContent>{allRotaryYears.map((y) => <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2 flex-1 overflow-hidden flex flex-col">
                <Label>Members</Label>
                {loadingMembers ? <div className="flex items-center justify-center py-8"><RotaryLoader size="md" /></div> : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 overflow-hidden">
                    <div className="border rounded-md flex flex-col overflow-hidden">
                      <div className="px-3 py-2 border-b bg-muted/50">
                        <div className="flex items-center justify-between mb-2"><span className="text-sm font-semibold">Available Members</span><span className="text-xs text-muted-foreground">{availableMembers.length} available</span></div>
                        <div className="relative"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input placeholder="Search..." value={memberSearchQuery} onChange={(e) => setMemberSearchQuery(e.target.value)} className="pl-8 h-8 text-sm" />{memberSearchQuery && <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-5 w-5" onClick={() => setMemberSearchQuery("")}><X className="h-3 w-3" /></Button>}</div>
                      </div>
                      {availableMembers.length > 0 && <div className="px-3 py-1.5 border-b flex items-center gap-2"><Checkbox id="selectAll" checked={availableMembers.length > 0 && availableMembers.every((m) => selectedMemberIds.has(m.memberId))} onCheckedChange={(checked) => selectAllAvailable(!!checked)} /><label htmlFor="selectAll" className="text-xs font-medium cursor-pointer">Select All ({availableMembers.length})</label></div>}
                      <div className="flex-1 overflow-y-auto max-h-[280px]">
                        {availableMembers.length === 0 ? <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">{memberSearchQuery ? "No members match search" : "No available members"}</div> :
                          availableMembers.map((member) => {
                            const photoUrl = getPhotoUrl(member.profilePhotoPath);
                            return (
                              <div key={member.memberId} className="flex items-center gap-2 px-3 py-2 hover:bg-accent transition-colors cursor-pointer border-b last:border-b-0" onClick={() => toggleMember(member.memberId)}>
                                <Checkbox checked={selectedMemberIds.has(member.memberId)} onCheckedChange={() => toggleMember(member.memberId)} onClick={(e) => e.stopPropagation()} />
                                <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted">{photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center bg-primary/10 text-primary"><User className="h-3.5 w-3.5" /></div>}</div>
                                <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{member.memberName}</p><p className="text-xs text-muted-foreground truncate">{[member.clubName, member.mobileNumber, member.email].filter(Boolean).join(" | ") || "–"}</p></div>
                              </div>
                            );
                          })
                        }
                      </div>
                    </div>
                    <div className="border rounded-md flex flex-col overflow-hidden">
                      <div className="px-3 py-2 border-b bg-muted/50 flex items-center justify-between"><span className="text-sm font-semibold">Selected Members</span><Badge variant="secondary" className="text-xs">{selectedMemberIds.size} selected</Badge></div>
                      <div className="flex-1 overflow-y-auto max-h-[324px]">
                        {selectedMembers.length === 0 ? <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">No members selected</div> :
                          selectedMembers.map((member) => {
                            const photoUrl = getPhotoUrl(member.profilePhotoPath);
                            return (
                              <div key={member.memberId} className="flex items-center gap-2 px-3 py-2 border-b last:border-b-0">
                                <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-muted">{photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center bg-primary/10 text-primary"><User className="h-3.5 w-3.5" /></div>}</div>
                                <span className="text-sm font-medium flex-1 truncate">{member.memberName}</span>
                                <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive" onClick={() => removeMember(member.memberId)}><X className="h-3.5 w-3.5" /></Button>
                              </div>
                            );
                          })
                        }
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <RequiredNote missing={[!groupName.trim() && "Group Name"]} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !groupName.trim()}>{saving ? "Saving..." : editingGroup ? "Update" : "Create"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* View Members Dialog */}
        <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
          <DialogContent className="sm:max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader><DialogTitle>{viewGroup?.groupName || "Sub Group Members"}</DialogTitle><DialogDescription>{viewGroup ? `${viewGroup.members.length} ${viewGroup.members.length === 1 ? "member" : "members"} in this group` : "Loading..."}</DialogDescription></DialogHeader>
            {loadingView ? <div className="flex items-center justify-center py-12"><RotaryLoader size="md" /></div> :
              viewGroup && viewGroup.members.length === 0 ? <div className="flex flex-col items-center justify-center py-12 text-center"><p className="text-muted-foreground">No members in this group.</p></div> :
              viewGroup ? <div className="flex-1 overflow-y-auto space-y-1">{viewGroup.members.map((member: any) => { const photoUrl = getPhotoUrl(member.profilePhotoPath); return (
                <div key={member.memberId} className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-accent transition-colors">
                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-muted">{photoUrl ? <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized /> : <div className="flex h-full w-full items-center justify-center bg-primary/10 text-primary"><User className="h-4 w-4" /></div>}</div>
                  <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-primary truncate">{member.memberName}</p><p className="text-xs text-muted-foreground truncate">{[member.clubName, member.mobileNumber, member.email].filter(Boolean).join(" | ") || "–"}</p></div>
                </div>); })}</div> : null}
          </DialogContent>
        </Dialog>

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Sub Group"
          description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.groupName}</span>?</>}
          confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
