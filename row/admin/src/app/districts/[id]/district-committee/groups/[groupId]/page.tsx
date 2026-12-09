"use client";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useRef, startTransition } from "react";
import { useParams } from "next/navigation";
import { getGroupMembers, createGroupMember, updateGroupMember, deleteGroupMember, getCommitteeSubGroups, createCommitteeSubGroup, updateCommitteeSubGroup, deleteCommitteeSubGroup, searchDistrictCommitteeMembers, uploadCommitteePhoto, getDistrict, getPhotoUrl, getCommitteeGroupById, reorderGroupMembers, reorderSubGroups } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { GripVertical } from "@/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, Pencil, Trash2, AlertTriangle, Users, Layers, Search, X, Upload, Lock, ChevronRight } from "@/components/icons";
import Link from "next/link";
import Pagination from "@/components/Pagination";
import NonSyncRemovedCommitteeMembers from "@/components/dashboard/NonSyncRemovedCommitteeMembers";
import CommitteeDocumentsCard from "@/components/membership/CommitteeDocumentsCard";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";

import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage, AgCard, AgSectionHead, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { EmptyCard, ListSkeleton, PageHead } from "@/app/districts/agAdminParts";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button as BUIButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { CommitteeMembersTable, agThEnd } from "../committeeParts";

const PAGE_SIZE = 20;

// Committee photos render as small circular thumbnails in the list and on the
// public site — square crop, 500×500 stored for retina.
const PHOTO_ASPECT = 1;
const PHOTO_MAX_OUTPUT = 500;

// Auto-managed CP/CS groups — populated only via BOD; member add/edit/delete blocked in UI.
// Pattern matches backend DcAutoGroupService.AutoGroupPattern (singular: "Club President" / "Club Secretary").
const isAutoManagedGroup = (groupName?: string): boolean => {
  if (!groupName) return false;
  return /^(Club Presidents?|Club Secretar(y|ies))( \d{4}-\d{2})?$/.test(groupName.trim());
};

export default function GroupDetailPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const groupId = Number(params.groupId);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [districtName, setDistrictName] = useState("");
  const [groupName, setGroupName] = useState("");
  const isAutoManaged = isAutoManagedGroup(groupName);
  const canManageMembers = canManage && !isAutoManaged;
  const [members, setMembers] = useState<any[]>([]);
  const [memberPage, setMemberPage] = useState(1);
  const [memberTotalCount, setMemberTotalCount] = useState(0);
  const [memberTotalPages, setMemberTotalPages] = useState(0);
  const [memberSearchTerm, setMemberSearchTerm] = useState("");
  const [memberSearchDraft, setMemberSearchDraft] = useState("");
  const [subGroups, setSubGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("members");

  // Drag & drop sort
  const { dragProps: memberDragProps } = useDragSort(members, setMembers, async (ids) => {
    try { await reorderGroupMembers(districtId, groupId, ids); } catch { setErrorMessage("Failed to save order."); }
  });
  const { dragProps: subGroupDragProps } = useDragSort(subGroups, setSubGroups, async (ids) => {
    try { await reorderSubGroups(districtId, groupId, ids); } catch { setErrorMessage("Failed to save order."); }
  });

  // Member dialog
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<any>(null);

  // Member form
  const [formIsMember, setFormIsMember] = useState(true);
  const [formMemberId, setFormMemberId] = useState<number | null>(null);
  const [formName, setFormName] = useState("");
  const [formMobile, setFormMobile] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formDesignation, setFormDesignation] = useState("");
  const [formClubId, setFormClubId] = useState<number | null>(null);
  const [formClubName, setFormClubName] = useState("");
  const [formRemark, setFormRemark] = useState("");
  const [formPhoto, setFormPhoto] = useState("");

  // Smart search
  const [memberSearch, setMemberSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchTimeout = useRef<any>(null);
  // Latest search text: a slower answer to an older search must not overwrite the newer one ("kal" showing for "kalpesh").
  const searchQuery = useRef("");
  const [showSearchResults, setShowSearchResults] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Crop step between file-select and upload.
  const photoCrop = useImageCropUpload();
  const [photoUploading, setPhotoUploading] = useState(false);

  // Sub group dialog
  const [subGroupDialogOpen, setSubGroupDialogOpen] = useState(false);
  const [editingSubGroup, setEditingSubGroup] = useState<any>(null);
  const [savingSubGroup, setSavingSubGroup] = useState(false);
  const [deleteSubGroupTarget, setDeleteSubGroupTarget] = useState<any>(null);
  const [formSubGroupName, setFormSubGroupName] = useState("");

  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const d = await getDistrict(districtId);
        setDistrictName(`District ${d.districtNumber}`);
        // Single-row indexed lookup — replaces the old 200-group COUNT-subquery fetch
        // that was the dominant cost on this page's first paint.
        const thisGroup = await getCommitteeGroupById(districtId, groupId);
        if (thisGroup?.groupName) setGroupName(thisGroup.groupName);
        await Promise.all([fetchMembers(1, ""), fetchSubGroups()]);
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId, groupId]);

  const fetchMembers = async (pageNum: number = memberPage, search: string = memberSearchTerm) => {
    try {
      const data = await getGroupMembers(districtId, groupId, pageNum, PAGE_SIZE, search || undefined);
      if (Array.isArray(data)) {
        setMembers(data); setMemberTotalCount(data.length); setMemberTotalPages(1);
      } else {
        setMembers(Array.isArray(data?.items) ? data.items : []);
        setMemberTotalCount(Number(data?.totalCount || 0));
        setMemberTotalPages(Number(data?.totalPages || 0));
      }
    } catch {}
  };

  // Reload members whenever page/search changes after initial mount.
  useEffect(() => {
    if (!loading) fetchMembers(memberPage, memberSearchTerm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberPage, memberSearchTerm]);

  const handleMemberPageChange = (newPage: number) => setMemberPage(newPage);
  const runMemberSearch = () => { setMemberPage(1); setMemberSearchTerm(memberSearchDraft.trim()); };
  const clearMemberSearch = () => { setMemberSearchDraft(""); setMemberSearchTerm(""); setMemberPage(1); };

  const fetchSubGroups = async () => {
    try {
      const data = await getCommitteeSubGroups(districtId, groupId);
      setSubGroups(Array.isArray(data) ? data : []);
    } catch {}
  };

  // Smart search
  const handleMemberSearch = (val: string) => {
    setMemberSearch(val);
    searchQuery.current = val;
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (val.length < 2) { setSearchResults([]); setShowSearchResults(false); return; }
    setSearchLoading(true);
    setSearchResults([]);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchDistrictCommitteeMembers(districtId, val);
        if (searchQuery.current !== val) return;
        setSearchResults(results);
        setShowSearchResults(true);
      } catch { setSearchResults([]); }
      finally { if (searchQuery.current === val) setSearchLoading(false); }
    }, 400);
  };

  const selectMember = (m: any) => {
    setFormIsMember(true);
    setFormMemberId(m.memberId);
    setFormName(m.name || "");
    setFormMobile(m.mobile || "");
    setFormEmail(m.email || "");
    setFormClubId(m.clubId || null);
    setFormClubName(m.clubName || "");
    setFormPhoto(m.profilePhoto || "");
    setShowSearchResults(false);
    setMemberSearch("");
  };

  const clearMember = () => {
    setFormIsMember(false); setFormMemberId(null); setFormName(""); setFormMobile("");
    setFormEmail(""); setFormClubId(null); setFormClubName(""); setFormPhoto("");
  };

  const openAddMemberDialog = () => {
    setEditingMember(null); clearMember(); setFormDesignation(""); setFormRemark("");
    setMemberSearch(""); setSearchResults([]); setShowSearchResults(false); setMemberDialogOpen(true);
  };

  const openEditMemberDialog = (m: any) => {
    setEditingMember(m); setFormIsMember(!!m.isMember); setFormMemberId(m.memberId || null);
    setFormName(m.name || ""); setFormMobile(m.mobile || ""); setFormEmail(m.email || "");
    setFormDesignation(m.districtDesignation || ""); setFormClubId(m.clubId || null);
    setFormClubName(m.clubName || ""); setFormRemark(m.districtRemark || ""); setFormPhoto(m.profilePhoto || "");
    setMemberSearch(""); setSearchResults([]); setShowSearchResults(false); setMemberDialogOpen(true);
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) photoCrop.startCrop(file);
    e.target.value = "";
  };

  const handlePhotoCropSave = async (blob: Blob) => {
    setPhotoUploading(true);
    try {
      const cropped = new File([blob], `committee-photo-${Date.now()}.png`, { type: "image/png" });
      // Route the upload to the correct legacy folder:
      //   rotarian → /Documents/directory/, non-member → /Documents/DistrictCommittee/Group<clubId|districtId>/
      const r = await uploadCommitteePhoto(districtId, cropped, formIsMember && !!formMemberId, formClubId);
      setFormPhoto(r.path);
    } catch { setErrorMessage("Failed to upload photo."); }
    finally { setPhotoUploading(false); photoCrop.cancel(); }
  };

  const handleSaveMember = async () => {
    if (!formName.trim()) { setErrorMessage("Name is required."); return; }
    setSavingMember(true);
    try {
      const payload = {
        memberId: formMemberId, isMember: formIsMember, name: formName.trim(), mobile: formMobile.trim(),
        email: formEmail.trim(), districtDesignation: formDesignation.trim(), clubId: formClubId,
        clubName: formClubName.trim(),
        districtRemark: formRemark.trim(), profilePhoto: formPhoto,
      };
      if (editingMember) { await updateGroupMember(districtId, groupId, editingMember.id, payload); setSuccessMessage("Member updated."); }
      else { await createGroupMember(districtId, groupId, payload); setSuccessMessage("Member added."); }
      setMemberDialogOpen(false);
      fetchMembers(memberPage, memberSearchTerm);
    } catch { setErrorMessage("Failed to save."); }
    finally { setSavingMember(false); }
  };

  const handleDeleteMember = async () => {
    if (!deleteMemberTarget) return;
    try { await deleteGroupMember(districtId, groupId, deleteMemberTarget.id); setDeleteMemberTarget(null); setSuccessMessage("Member deleted."); fetchMembers(memberPage, memberSearchTerm); }
    catch { setDeleteMemberTarget(null); setErrorMessage("Failed to delete."); }
  };

  // Sub group handlers
  const openAddSubGroupDialog = () => { setEditingSubGroup(null); setFormSubGroupName(""); setSubGroupDialogOpen(true); };
  const openEditSubGroupDialog = (sg: any) => { setEditingSubGroup(sg); setFormSubGroupName(sg.subGroupName); setSubGroupDialogOpen(true); };

  const handleSaveSubGroup = async () => {
    if (!formSubGroupName.trim()) { setErrorMessage("Sub group name is required."); return; }
    setSavingSubGroup(true);
    try {
      if (editingSubGroup) { await updateCommitteeSubGroup(districtId, groupId, editingSubGroup.id, { subGroupName: formSubGroupName.trim() }); setSuccessMessage("Sub group updated."); }
      else { await createCommitteeSubGroup(districtId, groupId, { subGroupName: formSubGroupName.trim() }); setSuccessMessage("Sub group created."); }
      setSubGroupDialogOpen(false);
      fetchSubGroups();
    } catch { setErrorMessage("Failed to save."); }
    finally { setSavingSubGroup(false); }
  };

  const handleDeleteSubGroup = async () => {
    if (!deleteSubGroupTarget) return;
    try { await deleteCommitteeSubGroup(districtId, groupId, deleteSubGroupTarget.id); setDeleteSubGroupTarget(null); setSuccessMessage("Sub group deleted."); fetchSubGroups(); }
    catch { setDeleteSubGroupTarget(null); setErrorMessage("Failed to delete."); }
  };

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          back={`/districts/${districtId}/district-committee/groups`}
          title={groupName || "Group"}
          lead={<>{districtName ? `${districtName}, group committee` : "Group committee"}{isAutoManaged && <span className="text-status-yellow-text">. Members are managed through the Board of Directors</span>}</>}
          action={isAutoManaged ? <Chip color="yellow" title="Auto-managed by BOD: members are added/removed via Board of Directors"><Lock className="me-1 inline size-3" />Auto</Chip> : undefined}
        />

        {loading && <ListSkeleton />}

        {!loading && (
          <Tabs selectedKey={activeTab} onSelectionChange={(k) => startTransition(() => setActiveTab(String(k)))}>
            <div className="overflow-x-auto">
              <TabList aria-label="Group sections" className="w-max min-w-full">
                <Tab id="members" icon={Users} count={memberTotalCount}>Members</Tab>
                <Tab id="subgroups" icon={Layers} count={subGroups.length}>Sub Groups</Tab>
              </TabList>
            </div>

            {/* AgTabSwap sits inside each panel: React Aria Tabs ignores panels wrapped in another component. */}
            <TabPanel id="members" className="pt-4">
              <AgTabSwap id="members" className="flex flex-col gap-4">
                <AgCard>
                  <div className="flex flex-wrap items-center gap-2">
                    <SearchField aria-label="Search group members" placeholder="Search by name, mobile, email, club" value={memberSearchDraft} onChange={setMemberSearchDraft} onSubmit={runMemberSearch} onClear={clearMemberSearch} className="min-w-[200px] flex-1 sm:max-w-[420px]" />
                    <BUIButton variant="secondary" leadingIcon={Search} onClick={runMemberSearch}>Search</BUIButton>
                    {canManageMembers && <BUIButton className="ms-auto" leadingIcon={Plus} onClick={openAddMemberDialog}>Add Member</BUIButton>}
                  </div>
                </AgCard>
                {members.length === 0 ? (
                  <EmptyCard
                    title={memberSearchTerm ? "No matches found" : "No members yet"}
                    text={memberSearchTerm
                      ? `No members match "${memberSearchTerm}". Try a different search.`
                      : (isAutoManaged
                        ? "Members appear automatically when a Club President or Secretary is assigned in Board of Directors."
                        : canManageMembers ? "Group members show here with their designation and club. Add the first one to start the list." : "No members in this group.")}
                    action={memberSearchTerm
                      ? <BUIButton variant="secondary" onClick={clearMemberSearch}>Clear search</BUIButton>
                      : canManageMembers ? <BUIButton leadingIcon={Plus} onClick={openAddMemberDialog}>Add Member</BUIButton> : undefined}
                  />
                ) : (
                  <>
                    <CommitteeMembersTable members={members} start={(memberPage - 1) * PAGE_SIZE} canManage={canManageMembers} onEdit={openEditMemberDialog} onDelete={setDeleteMemberTarget} dragProps={memberDragProps} />
                    <Pagination page={memberPage} totalPages={memberTotalPages} totalCount={memberTotalCount} pageSize={PAGE_SIZE} onPageChange={handleMemberPageChange} />
                    {canManageMembers && (
                      <NonSyncRemovedCommitteeMembers districtId={districtId} level="group" groupId={groupId} onAdded={() => fetchMembers()} />
                    )}
                  </>
                )}
              </AgTabSwap>
            </TabPanel>

            <TabPanel id="subgroups" className="pt-4">
              <AgTabSwap id="subgroups" className="flex flex-col gap-4">
                {subGroups.length === 0 ? (
                  <EmptyCard
                    title="No sub groups yet"
                    text={canManage ? "Sub groups split this group into smaller teams, each with its own members. Add one to start." : "No sub groups in this group."}
                    action={canManage ? <BUIButton leadingIcon={Plus} onClick={openAddSubGroupDialog}>Add Sub Group</BUIButton> : undefined}
                  />
                ) : (
                  <AgCard>
                    <AgSectionHead
                      title="Sub groups"
                      hint={`${subGroups.length} sub ${subGroups.length === 1 ? "group" : "groups"}, ${subGroups.reduce((t, sg) => t + Number(sg.memberCount || 0), 0)} members in all`}
                      action={canManage ? <BUIButton size="small" leadingIcon={Plus} onClick={openAddSubGroupDialog}>Add Sub Group</BUIButton> : undefined}
                    />
                    <AgTable label="Sub groups">
                      <thead>
                        <tr>
                          {canManage && <th className={`${agTh} w-10`}><span className="sr-only">Sort</span></th>}
                          <th className={agTh}>Sub group</th>
                          <th className={`${agThEnd}`}>Members</th>
                          <th className={`${agThEnd}`}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subGroups.map((sg: any, idx: number) => {
                          const href = `/districts/${districtId}/district-committee/groups/${groupId}/sub-groups/${sg.id}`;
                          return (
                            <tr key={sg.id}>
                              {canManage && (
                                <td className={`${agTd} text-center`} {...subGroupDragProps(idx)} title="Drag to reorder">
                                  <GripVertical className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" />
                                </td>
                              )}
                              <td className={agTd}>
                                <Link href={href} className="text-body-semibold text-text-primary hover:underline">{sg.subGroupName}</Link>
                              </td>
                              <td className={`${agTd} text-right tabular-nums`}>{sg.memberCount || 0}</td>
                              <td className={`${agTd} text-right`}>
                                <div className="flex items-center justify-end gap-1">
                                  <ButtonLink href={href} variant="ghost" size="small" iconOnly leadingIcon={ChevronRight} aria-label={`Open ${sg.subGroupName}`} title="Open" />
                                  {canManage && <BUIButton variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit ${sg.subGroupName}`} title="Edit" onClick={() => openEditSubGroupDialog(sg)} />}
                                  {canManage && <BUIButton variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Delete ${sg.subGroupName}`} title="Delete" className="text-status-rose-text" onClick={() => setDeleteSubGroupTarget(sg)} />}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </AgTable>
                  </AgCard>
                )}
              </AgTabSwap>
            </TabPanel>
          </Tabs>
        )}

        {/* Member Dialog */}
        <Dialog open={memberDialogOpen} onOpenChange={setMemberDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingMember ? "Edit Member" : "Add Member"}</DialogTitle>
              <DialogDescription>{editingMember ? "Update the member details." : "Search for a member or add a non-member."}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {!editingMember && (
                <div className="space-y-2 sm:col-span-2">
                  <Label>Search Member</Label>
                  <div className="relative">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input className="pl-9" placeholder="Search by name, mobile, email..." value={memberSearch}
                          onChange={(e) => handleMemberSearch(e.target.value)}
                          onFocus={() => searchResults.length > 0 && setShowSearchResults(true)} />
                      </div>
                      {formIsMember && formMemberId && (
                        <Button variant="outline" size="sm" onClick={clearMember} type="button"><X className="h-4 w-4 mr-1" />Clear</Button>
                      )}
                    </div>
                    {showSearchResults && searchResults.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-background border rounded-md max-h-48 overflow-y-auto">
                        {searchResults.map((r: any) => (
                          <div key={r.memberId} className="px-3 py-2 hover:bg-muted cursor-pointer flex items-center gap-2" onClick={() => selectMember(r)}>
                            {r.profilePhoto ? (
                              <img src={getPhotoUrl(r.profilePhoto)} alt="" className="rounded-full object-cover w-7 h-7" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs">{r.name?.charAt(0)}</div>
                            )}
                            <div><p className="text-sm font-medium">{r.name}</p><p className="text-xs text-muted-foreground">{r.mobile} | {r.clubName}</p></div>
                          </div>
                        ))}
                      </div>
                    )}
                    {showSearchResults && memberSearch.length >= 2 && searchResults.length === 0 && !searchLoading && (
                      <p className="text-sm text-status-yellow-text mt-1">No members found. Fill details below to add as non-member.</p>
                    )}
                  </div>
                  {formIsMember && formMemberId && <Badge className="bg-status-lime-background text-status-lime-text border-status-lime-background">Member Selected: {formName}</Badge>}
                </div>
              )}
              <div className="space-y-2"><Label>Name *</Label><Input value={formName} onChange={(e) => setFormName(e.target.value)} disabled={formIsMember && !!formMemberId} placeholder="Enter full name" /></div>
              <div className="space-y-2"><Label>Mobile Number</Label><Input value={formMobile} onChange={(e) => setFormMobile(e.target.value)} disabled={formIsMember && !!formMemberId} placeholder="Enter mobile number" /></div>
              <div className="space-y-2"><Label>Email</Label><Input type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} disabled={formIsMember && !!formMemberId} placeholder="Enter email address" /></div>
              <div className="space-y-2"><Label>District Designation</Label><Input value={formDesignation} onChange={(e) => setFormDesignation(e.target.value)} placeholder="Enter district designation" /></div>
              {(formIsMember && formMemberId)
                ? (formClubName && <div className="space-y-2"><Label>Club</Label><Input value={formClubName} disabled /></div>)
                : <div className="space-y-2"><Label>Club Name</Label><Input value={formClubName} onChange={(e) => setFormClubName(e.target.value)} placeholder="Enter club name" /></div>}
              <div className="space-y-2"><Label>District Remark</Label><Input value={formRemark} onChange={(e) => setFormRemark(e.target.value)} placeholder="Enter remark" /></div>
              {(!formIsMember || !formMemberId) && (
                <div className="space-y-2 sm:col-span-2">
                  <Label>Profile Photo</Label>
                  <div className="flex items-center gap-3">
                    {formPhoto && <img src={getPhotoUrl(formPhoto)} alt="Photo" className="rounded-full object-cover w-12 h-12" />}
                    <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp" ref={fileInputRef} className="hidden" onChange={handlePhotoSelected} />
                    <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Upload className="h-4 w-4 mr-1" />Upload Photo</Button>
                  </div>
                  {photoCrop.error && <p className="text-xs text-destructive mt-1">{photoCrop.error}</p>}
                  <p className="text-xs text-muted-foreground mt-1.5">Allowed: JPG, JPEG, PNG, GIF, WEBP</p>
                </div>
              )}
            </div>
            <RequiredNote missing={[!formName.trim() && "Name"]} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setMemberDialogOpen(false)} disabled={savingMember}>Cancel</Button>
              <Button onClick={handleSaveMember} disabled={savingMember || !formName.trim()}>
                {savingMember ? "Saving..." : editingMember ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Sub Group Dialog */}
        <Dialog open={subGroupDialogOpen} onOpenChange={setSubGroupDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingSubGroup ? "Edit Sub Group" : "Add Sub Group"}</DialogTitle>
              <DialogDescription>{editingSubGroup ? "Update sub group name." : "Enter sub group name."}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Sub Group Name *</Label>
                <Input value={formSubGroupName} onChange={(e) => setFormSubGroupName(e.target.value)} placeholder="Enter sub group name" />
              </div>
            </div>
            <RequiredNote missing={[!formSubGroupName.trim() && "Sub Group Name"]} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setSubGroupDialogOpen(false)} disabled={savingSubGroup}>Cancel</Button>
              <Button onClick={handleSaveSubGroup} disabled={savingSubGroup || !formSubGroupName.trim()}>
                {savingSubGroup ? "Saving..." : editingSubGroup ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ImageCropDialog
          open={photoCrop.open}
          imageSrc={photoCrop.imageSrc}
          aspect={PHOTO_ASPECT}
          maxOutputWidth={PHOTO_MAX_OUTPUT}
          title="Crop Profile Photo"
          saving={photoUploading}
          onCancel={photoCrop.cancel}
          onSave={handlePhotoCropSave}
        />

        <CommitteeDocumentsCard districtId={districtId} groupId={groupId} />

        <AlertModal open={!!deleteMemberTarget} onOpenChange={(o) => !o && setDeleteMemberTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Member" description="Are you sure? This action cannot be undone." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteMember} cancelLabel="Cancel" onCancel={() => setDeleteMemberTarget(null)} />
        <AlertModal open={!!deleteSubGroupTarget} onOpenChange={(o) => !o && setDeleteSubGroupTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Sub Group" description="Are you sure? This will delete the sub group and all its members." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteSubGroup} cancelLabel="Cancel" onCancel={() => setDeleteSubGroupTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
