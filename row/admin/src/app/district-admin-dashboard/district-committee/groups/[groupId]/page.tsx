"use client";
import RequiredNote from "@/components/form/RequiredNote";

// V2 — under DA-dashboard shell. Additive port of V1 at
// rotary-frontend/src/app/districts/[id]/district-committee/groups/[groupId]/page.tsx.
// districtId from useAuth(); routes/returnTo use /district-admin-dashboard/... V2 paths.

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  getGroupMembers, createGroupMember, updateGroupMember, deleteGroupMember,
  getCommitteeSubGroups, deleteCommitteeSubGroup,
  searchDistrictCommitteeMembers, uploadCommitteePhoto, getPhotoUrl,
  getCommitteeGroupById, reorderGroupMembers, reorderSubGroups, updateCommitteeGroup,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { RiAddLine, RiDeleteBinLine, RiDraggable, RiPencilLine } from "@remixicon/react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button as BoardButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import PersonAvatar from "../../PersonAvatar";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Input as BInput } from "@/components/base/input/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, Pencil, AlertTriangle, Upload, Lock } from "@/components/icons";
import Pagination from "@/components/Pagination";
import NonSyncRemovedCommitteeMembers from "@/components/dashboard/NonSyncRemovedCommitteeMembers";
import CommitteeDocumentsCard from "@/components/membership/CommitteeDocumentsCard";
import CommitteeFilesAndEmail from "@/components/committees/CommitteeFilesAndEmail";
import { useFeatureLoadedOn } from "@/components/FeatureGate";

import ProtectedRoute from "@/components/ProtectedRoute";
import { MemberSearch } from "../../MemberSearch";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { ListPageSkeleton } from "@/components/row/AppKit";

const PAGE_SIZE = 20;

// Committee photos render as small circular thumbnails in the list and on the
// public site — square crop, 500×500 stored for retina.
const PHOTO_ASPECT = 1;
const PHOTO_MAX_OUTPUT = 500;

// Member / Non-Member chips — mirrors the visual treatment used on the Past Presidents page
// so the two modules stay consistent (green for member, slate for non-member).

// Auto-managed CP/CS groups — populated only via BOD; member add/edit/delete blocked in UI.
// Pattern matches backend DcAutoGroupService.AutoGroupPattern (singular: "Club President" / "Club Secretary").
const isAutoManagedGroup = (groupName?: string): boolean => {
  if (!groupName) return false;
  return /^(Club Presidents?|Club Secretar(y|ies))( \d{4}-\d{2})?$/.test(groupName.trim());
};

export default function DistrictAdminDashboardGroupDetailPage() {
  const params = useParams();
  const groupId = Number(params.groupId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const filesAndEmailOn = useFeatureLoadedOn("committees");

  const returnTo = searchParams.get("returnTo");
  const currentYearId = searchParams.get("yearId");

  // A committee group and its members belong to a Rotary year. Sub-groups hang
  // off a group, so the group's year governs those too.
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(currentYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));
  const backParams = new URLSearchParams();
  if (returnTo) backParams.set("returnTo", returnTo);
  if (currentYearId) backParams.set("yearId", currentYearId);
  const backQs = backParams.toString();
  // Back returns to the district-committee LANDING (GDC list embedded there),
  // not the intermediate /groups route.
  const goBack = () => router.push(
    `/district-admin-dashboard/district-committee${backQs ? `?${backQs}` : ""}`,
  );

  const [groupName, setGroupName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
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

  // Sub group delete + navigation state
  const [deleteSubGroupTarget, setDeleteSubGroupTarget] = useState<any>(null);
  const [navigatingSubGroupId, setNavigatingSubGroupId] = useState<number | null>(null);

  useEffect(() => {
    if (!districtId) return;
    // All four initial fetches fan out in parallel — none of them depend on
    // each other's data. Previous version chained getDistrict →
    // getCommitteeGroupById → (members + sub-groups) which was 3 sequential
    // round-trips. Now the slowest single call is the total wait.
    async function fetchInitial() {
      setLoading(true);
      try {
        await Promise.all([
          getCommitteeGroupById(districtId, groupId).then((g) => { if (g?.groupName) setGroupName(g.groupName); }).catch(() => {}),
          fetchMembers(1, ""),
          fetchSubGroups(),
        ]);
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

  // Sub group delete (add/edit now happen on dedicated pages, not a popup)
  const handleDeleteSubGroup = async () => {
    if (!deleteSubGroupTarget) return;
    try { await deleteCommitteeSubGroup(districtId, groupId, deleteSubGroupTarget.id); setDeleteSubGroupTarget(null); setSuccessMessage("Sub group deleted."); fetchSubGroups(); }
    catch { setDeleteSubGroupTarget(null); setErrorMessage("Failed to delete."); }
  };

  // Inline rename of the group (replaces the old list popup). Auto-managed
  // CP/CS groups are renamed via BOD, never here.
  const startRename = () => { setNameDraft(groupName); setEditingName(true); };
  const saveRename = async () => {
    const next = nameDraft.trim();
    if (!next) { setErrorMessage("Group name is required."); return; }
    if (next === groupName) { setEditingName(false); return; }
    setSavingName(true);
    try {
      await updateCommitteeGroup(districtId, groupId, { groupName: next });
      setGroupName(next);
      setEditingName(false);
      setSuccessMessage("Group name updated.");
    } catch { setErrorMessage("Failed to rename group."); }
    finally { setSavingName(false); }
  };

  if (!districtId) return null; // wait for auth

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <div className="space-y-6">
        <DistrictMembershipTabBar />
        <div className="flex items-center gap-3">
          <Button aria-label="Back"
            variant="outline"
            size="icon"
            onClick={goBack}
            className="border-slate-200 bg-card hover:bg-slate-50 text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {editingName ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveRename(); } if (e.key === "Escape") setEditingName(false); }}
                    autoFocus
                    className="h-9 w-72 text-lg font-bold text-ink"
                    placeholder="Group name"
                  />
                  <Button size="sm" onClick={saveRename} disabled={savingName || !nameDraft.trim()} className="bg-azure hover:bg-mint-ink text-white">
                    {savingName ? "Saving..." : "Save"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingName(false)} disabled={savingName} className="border-slate-200 text-slate-700 hover:bg-slate-50">Cancel</Button>
                </div>
              ) : (
                <>
                  <h2 className="text-2xl font-bold tracking-tight text-ink">
                    District Committee: {groupName || "Group"}
                  </h2>
                  {canManage && !isAutoManaged && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500 hover:text-ink hover:bg-slate-100" onClick={startRename} title="Rename group">
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                </>
              )}
              {isAutoManaged && (
                <Badge variant="secondary" className="flex items-center gap-1" title="Auto-managed by BOD: members are added/removed via Board of Directors">
                  <Lock className="h-3 w-3" />Auto
                </Badge>
              )}
            </div>
            {isAutoManaged && (
              <p className="text-slate-600 text-base">
                <span className="text-amber-600">(Members managed via BOD)</span>
              </p>
            )}
          </div>
        </div>

        {loading && <div className="flex items-center justify-center py-20"><ListPageSkeleton /></div>}

        {!loading && (
          <div className="space-y-8">
            {/* ---- Members ---- */}
            <div className="space-y-4">
            <AgCard padded={false} className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
                <AgSectionHead title="Members" hint={`${memberTotalCount} in this group${memberSearchTerm ? ` match "${memberSearchTerm}"` : ""}${canManageMembers && members.length > 1 ? ". Drag the handle to reorder" : ""}`} />
                <form className="mb-4 flex w-full flex-wrap items-center gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); runMemberSearch(); }}>
                  <SearchField className="w-full sm:w-72" aria-label="Search group members" placeholder="Name, mobile, email, club"
                    value={memberSearchDraft} onChange={setMemberSearchDraft} onSubmit={runMemberSearch} onClear={clearMemberSearch} />
                  <BoardButton type="submit" variant="secondary">Search</BoardButton>
                  {canManageMembers && <BoardButton type="button" leadingIcon={RiAddLine} onClick={openAddMemberDialog}>Add member</BoardButton>}
                </form>
              </div>
              {members.length === 0 && (
                <div className="m-6 mt-0 rounded-lg border border-dashed border-separator-border p-8">
                  <h3 className="m-0 text-headline-semibold text-text-primary">{memberSearchTerm ? `Nobody matches "${memberSearchTerm}"` : "No members in this group yet"}</h3>
                  <p className="m-0 mt-2 max-w-xl text-body-regular text-text-secondary">
                    {memberSearchTerm
                      ? "Try a name, mobile number, email or club, or clear the search."
                      : (isAutoManaged
                        ? "Members appear automatically when a Club President or Secretary is assigned in a club's Board of Directors."
                        : canManage ? "Add Rotarians by search, or outside members by hand." : "No members in this group.")}
                  </p>
                  {!memberSearchTerm && canManageMembers && <div className="mt-5"><BoardButton leadingIcon={RiAddLine} onClick={openAddMemberDialog}>Add the first member</BoardButton></div>}
                </div>
              )}
              {members.length > 0 && (
                <AgTable label="Group members">
                  <thead>
                    <tr>
                      <th className={`${agTh} w-12 text-end`}>#</th>
                      <th className={agTh}>Name</th>
                      <th className={agTh}>Designation and remark</th>
                      <th className={agTh}>Club</th>
                      <th className={agTh}>Contact</th>
                      {canManageMembers && <th className={agTh}><span className="sr-only">Actions</span></th>}
                      {canManageMembers && <th className={`${agTh} w-12`}><span className="sr-only">Sort</span></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m: any, idx: number) => (
                      <tr key={m.id}>
                        <td className={`${agTd} text-end tabular-nums text-text-tertiary`}>{(memberPage - 1) * PAGE_SIZE + idx + 1}</td>
                        <td className={agTd}>
                          <div className="flex min-w-48 items-center gap-3">
                            <PersonAvatar key={m.profilePhoto || "none"} name={m.name} photo={m.profilePhoto} />
                            <div className="min-w-0">
                              <div className="text-body-medium text-text-primary">{m.name}</div>
                              <Chip variant="caption" color={m.isMember ? "lime" : "neutral"} className="mt-1">{m.isMember ? "Member" : "Non-member"}</Chip>
                            </div>
                          </div>
                        </td>
                        <td className={`${agTd} min-w-40`}>
                          {m.districtDesignation || <span className="text-text-tertiary">-</span>}
                          {m.districtRemark && <div className="max-w-52 truncate text-caption-1-regular text-text-tertiary" title={m.districtRemark}>{m.districtRemark}</div>}
                        </td>
                        <td className={`${agTd} min-w-40 text-text-secondary`}>{m.clubName || <span className="text-text-tertiary">-</span>}</td>
                        <td className={`${agTd} text-text-secondary`}>
                          <div className="whitespace-nowrap tabular-nums">{m.mobile || "-"}</div>
                          {m.email && <div className="max-w-56 truncate text-caption-1-regular text-text-tertiary" title={m.email}>{m.email}</div>}
                        </td>
                        {canManageMembers && (
                          <td className={agTd}>
                            <div className="flex justify-end gap-1">
                              <BoardButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${m.name}`} onClick={() => openEditMemberDialog(m)} />
                              <BoardButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${m.name}`} onClick={() => setDeleteMemberTarget(m)} />
                            </div>
                          </td>
                        )}
                        {canManageMembers && (
                          <td className={`${agTd} text-center`} {...memberDragProps(idx)}>
                            <RiDraggable className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" aria-label="Drag to reorder" />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
            {members.length > 0 && (
              <>
                <Pagination page={memberPage} totalPages={memberTotalPages} totalCount={memberTotalCount} pageSize={PAGE_SIZE} onPageChange={handleMemberPageChange} />
                {canManageMembers && (
                  <NonSyncRemovedCommitteeMembers districtId={districtId} level="group" groupId={groupId} onAdded={() => fetchMembers()} />
                )}
              </>
            )}
            </div>

            {/* ---- Sub Groups (stacked below members; add on top, table with edit/delete/sort) ---- */}
            <AgCard padded={false} className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
                <AgSectionHead title="Sub-groups" hint={`${subGroups.length} sub-group${subGroups.length === 1 ? "" : "s"} under this group`} />
                {canManage && (
                  <div className="mb-4">
                    <BoardButton leadingIcon={RiAddLine} onClick={() => router.push(`/district-admin-dashboard/district-committee/groups/${groupId}/sub-groups/add${backQs ? `?${backQs}` : ""}`)}>Add sub-group</BoardButton>
                  </div>
                )}
              </div>
              {subGroups.length === 0 ? (
                <div className="m-6 mt-0 rounded-lg border border-dashed border-separator-border p-8">
                  <h3 className="m-0 text-headline-semibold text-text-primary">No sub-groups yet</h3>
                  <p className="m-0 mt-2 max-w-xl text-body-regular text-text-secondary">
                    {canManage ? "Split this group into smaller teams, each with its own members." : "No sub-groups in this group."}
                  </p>
                </div>
              ) : (
                <AgTable label="Sub-groups">
                  <thead>
                    <tr>
                      <th className={`${agTh} w-12 text-end`}>#</th>
                      <th className={agTh}>Sub-group</th>
                      <th className={`${agTh} text-end`}>Members</th>
                      <th className={agTh}><span className="sr-only">Actions</span></th>
                      {canManage && <th className={`${agTh} w-12`}><span className="sr-only">Sort</span></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {subGroups.map((sg: any, idx: number) => (
                      <tr key={sg.id} className={navigatingSubGroupId === sg.id ? "pointer-events-none opacity-70" : ""}>
                        <td className={`${agTd} text-end tabular-nums text-text-tertiary`}>{idx + 1}</td>
                        <td className={`${agTd} min-w-52`}>{sg.subGroupName}</td>
                        <td className={`${agTd} text-end tabular-nums`}>{sg.memberCount || 0}</td>
                        <td className={agTd}>
                          <div className="flex justify-end gap-1">
                            {canManage && (
                              <>
                                <BoardButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Open ${sg.subGroupName}`}
                                  onClick={() => { setNavigatingSubGroupId(sg.id); router.push(`/district-admin-dashboard/district-committee/groups/${groupId}/sub-groups/${sg.id}${backQs ? `?${backQs}` : ""}`); }} />
                                <BoardButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${sg.subGroupName}`} onClick={() => setDeleteSubGroupTarget(sg)} />
                              </>
                            )}
                          </div>
                        </td>
                        {canManage && (
                          <td className={`${agTd} text-center`} {...subGroupDragProps(idx)}>
                            <RiDraggable className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" aria-label="Drag to reorder" />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
          </div>
        )}

        {/* Member Dialog */}
        <Dialog open={memberDialogOpen} onOpenChange={setMemberDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingMember ? "Edit Member" : "Add Member"}</DialogTitle>
              <DialogDescription>{editingMember ? "Update the member details." : "Search for a member or add a non-member."}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
              {!editingMember && (
                <MemberSearch value={memberSearch} onChange={handleMemberSearch} results={searchResults} loading={searchLoading}
                  show={showSearchResults} onFocus={() => searchResults.length > 0 && setShowSearchResults(true)} onSelect={selectMember}
                  selectedName={formIsMember && formMemberId ? formName : null} selectedPhoto={formPhoto} onClear={clearMember} />
              )}
              <BInput label="Name" isRequired value={formName} onChange={setFormName} isDisabled={formIsMember && !!formMemberId} placeholder="Full name" />
              <BInput label="Mobile number" value={formMobile} onChange={setFormMobile} isDisabled={formIsMember && !!formMemberId} placeholder="Mobile number" />
              <BInput label="Email" type="email" value={formEmail} onChange={setFormEmail} isDisabled={formIsMember && !!formMemberId} placeholder="Email address" />
              <BInput label="District designation" value={formDesignation} onChange={setFormDesignation} placeholder="For example Chair" />
              {(formIsMember && formMemberId)
                ? (formClubName && <BInput label="Club" value={formClubName} isDisabled />)
                : <BInput label="Club name" value={formClubName} onChange={setFormClubName} placeholder="Club name" />}
              <BInput className="sm:col-span-2" label="District remark" value={formRemark} onChange={setFormRemark} placeholder="Remark" />
              {(!formIsMember || !formMemberId) && (
                <div className="flex flex-col gap-2 rounded-2lg bg-background-secondary-default p-3 sm:col-span-2">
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

        {filesAndEmailOn && <CommitteeFilesAndEmail kind="district" id={groupId} readOnly={!canManage} />}
        <CommitteeDocumentsCard districtId={districtId} groupId={groupId} />

        <AlertModal open={!!deleteMemberTarget} onOpenChange={(o) => !o && setDeleteMemberTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Member" description="Are you sure? This action cannot be undone." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteMember} cancelLabel="Cancel" onCancel={() => setDeleteMemberTarget(null)} />
        <AlertModal open={!!deleteSubGroupTarget} onOpenChange={(o) => !o && setDeleteSubGroupTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Sub Group" description="Are you sure? This will delete the sub group and all its members." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDeleteSubGroup} cancelLabel="Cancel" onCancel={() => setDeleteSubGroupTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
