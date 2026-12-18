"use client";
import RequiredNote from "@/components/form/RequiredNote";

// V2 — under DA-dashboard shell. Additive port of V1 at
// rotary-frontend/src/app/districts/[id]/district-committee/groups/[groupId]/sub-groups/[subGroupId]/page.tsx.
// districtId from useAuth(); routes/returnTo use /district-admin-dashboard/... V2 paths.

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  getSubGroupCommitteeMembers, createSubGroupCommitteeMember, updateSubGroupCommitteeMember,
  deleteSubGroupCommitteeMember, searchDistrictCommitteeMembers, uploadCommitteePhoto,
  getPhotoUrl, getCommitteeSubGroups, reorderSubGroupMembers, updateCommitteeSubGroup,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input as BInput } from "@/components/base/input/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, Upload } from "@/components/icons";
import NonSyncRemovedCommitteeMembers from "@/components/dashboard/NonSyncRemovedCommitteeMembers";
import CommitteeDocumentsCard from "@/components/membership/CommitteeDocumentsCard";
import CommitteeFilesAndEmail from "@/components/committees/CommitteeFilesAndEmail";
import { useFeatureLoadedOn } from "@/components/FeatureGate";

import ProtectedRoute from "@/components/ProtectedRoute";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiDraggable, RiPencilLine } from "@remixicon/react";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button as BButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import { MemberSearch } from "../../../../MemberSearch";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";

// Committee photos render as small circular thumbnails in the list and on the
// public site — square crop, 500×500 stored for retina.
const PHOTO_ASPECT = 1;
const PHOTO_MAX_OUTPUT = 500;

// Member / Non-Member chips — mirrors the visual treatment used on the Past Presidents page
// so the two modules stay consistent (green for member, slate for non-member).
function MemberChip() {
  return <Chip variant="subtle" color="lime">Member</Chip>;
}
function NonMemberChip() {
  return <Chip variant="subtle" color="neutral">Non-member</Chip>;
}

export default function DistrictAdminDashboardSubGroupDetailPage() {
  const params = useParams();
  const groupId = Number(params.groupId);
  const subGroupId = Number(params.subGroupId);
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
  const goBack = () => router.push(
    `/district-admin-dashboard/district-committee/groups/${groupId}${backQs ? `?${backQs}` : ""}`,
  );

  const [subGroupName, setSubGroupName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { dragProps } = useDragSort(members, setMembers, async (ids) => {
    try { await reorderSubGroupMembers(districtId, subGroupId, ids); } catch { setErrorMessage("Failed to save order."); }
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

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

  useEffect(() => {
    if (!districtId) return;
    // Parallel fan-out: the sub-groups list (for this sub-group's name) and this
    // sub-group's members. Both run at once; slowest wins.
    async function fetchInitial() {
      setLoading(true);
      try {
        const [subGroups, memberList] = await Promise.all([
          getCommitteeSubGroups(districtId, groupId),
          getSubGroupCommitteeMembers(districtId, subGroupId).catch(() => []),
        ]);
        const sg = subGroups.find((x: any) => x.id === subGroupId);
        if (sg) setSubGroupName(sg.subGroupName);
        setMembers(Array.isArray(memberList) ? memberList : []);
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId, groupId, subGroupId]);

  const fetchMembers = async () => {
    try {
      const data = await getSubGroupCommitteeMembers(districtId, subGroupId);
      setMembers(Array.isArray(data) ? data : []);
    } catch {}
  };

  const handleMemberSearch = (val: string) => {
    setMemberSearch(val);
    searchQuery.current = val;
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (val.length < 2) { setSearchResults([]); setShowSearchResults(false); return; }
    setSearchLoading(true);
    setSearchResults([]);
    searchTimeout.current = setTimeout(async () => {
      try { const r = await searchDistrictCommitteeMembers(districtId, val); if (searchQuery.current !== val) return; setSearchResults(r); setShowSearchResults(true); }
      catch { setSearchResults([]); } finally { if (searchQuery.current === val) setSearchLoading(false); }
    }, 400);
  };

  const selectMember = (m: any) => {
    setFormIsMember(true); setFormMemberId(m.memberId); setFormName(m.name || ""); setFormMobile(m.mobile || "");
    setFormEmail(m.email || ""); setFormClubId(m.clubId || null); setFormClubName(m.clubName || "");
    setFormPhoto(m.profilePhoto || ""); setShowSearchResults(false); setMemberSearch("");
  };

  const clearMember = () => {
    setFormIsMember(false); setFormMemberId(null); setFormName(""); setFormMobile("");
    setFormEmail(""); setFormClubId(null); setFormClubName(""); setFormPhoto("");
  };

  const openAddDialog = () => {
    setEditingMember(null); clearMember(); setFormDesignation(""); setFormRemark("");
    setMemberSearch(""); setSearchResults([]); setShowSearchResults(false); setDialogOpen(true);
  };

  const openEditDialog = (m: any) => {
    setEditingMember(m); setFormIsMember(!!m.isMember); setFormMemberId(m.memberId || null);
    setFormName(m.name || ""); setFormMobile(m.mobile || ""); setFormEmail(m.email || "");
    setFormDesignation(m.districtDesignation || ""); setFormClubId(m.clubId || null);
    setFormClubName(m.clubName || ""); setFormRemark(m.districtRemark || ""); setFormPhoto(m.profilePhoto || "");
    setMemberSearch(""); setSearchResults([]); setShowSearchResults(false); setDialogOpen(true);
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
      const r = await uploadCommitteePhoto(districtId, cropped);
      setFormPhoto(r.path);
    } catch { setErrorMessage("Failed to upload photo."); }
    finally { setPhotoUploading(false); photoCrop.cancel(); }
  };

  const handleSave = async () => {
    if (!formName.trim()) { setErrorMessage("Name is required."); return; }
    setSaving(true);
    try {
      const payload = {
        memberId: formMemberId, isMember: formIsMember, name: formName.trim(), mobile: formMobile.trim(),
        email: formEmail.trim(), districtDesignation: formDesignation.trim(), clubId: formClubId,
        clubName: formClubName.trim(),
        districtRemark: formRemark.trim(), profilePhoto: formPhoto,
      };
      if (editingMember) { await updateSubGroupCommitteeMember(districtId, subGroupId, editingMember.id, payload); setSuccessMessage("Member updated."); }
      else { await createSubGroupCommitteeMember(districtId, subGroupId, payload); setSuccessMessage("Member added."); }
      setDialogOpen(false); fetchMembers();
    } catch { setErrorMessage("Failed to save."); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteSubGroupCommitteeMember(districtId, subGroupId, deleteTarget.id); setDeleteTarget(null); setSuccessMessage("Member deleted."); fetchMembers(); }
    catch { setDeleteTarget(null); setErrorMessage("Failed to delete."); }
  };

  // Inline rename of the sub-group (replaces the old list popup).
  const startRename = () => { setNameDraft(subGroupName); setEditingName(true); };
  const saveRename = async () => {
    const next = nameDraft.trim();
    if (!next) { setErrorMessage("Sub-group name is required."); return; }
    if (next === subGroupName) { setEditingName(false); return; }
    setSavingName(true);
    try {
      await updateCommitteeSubGroup(districtId, groupId, subGroupId, { subGroupName: next });
      setSubGroupName(next);
      setEditingName(false);
      setSuccessMessage("Sub-group name updated.");
    } catch { setErrorMessage("Failed to rename sub-group."); }
    finally { setSavingName(false); }
  };

  if (!districtId) return null; // wait for auth

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <AgPage>
        <DistrictMembershipTabBar />
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex flex-wrap items-end gap-2">
                <BInput aria-label="Sub group name" className="w-full sm:w-80" value={nameDraft} onChange={setNameDraft} placeholder="Sub group name" autoFocus
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveRename(); } if (e.key === "Escape") setEditingName(false); }} />
                <BButton onClick={saveRename} disabled={savingName || !nameDraft.trim()}>{savingName ? "Saving..." : "Save"}</BButton>
                <BButton variant="secondary" onClick={() => setEditingName(false)} disabled={savingName}>Cancel</BButton>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="m-0 min-w-0 wrap-break-word text-title-1-medium text-text-primary">{subGroupName || "Sub group"}</h1>
                {canManage && <BButton size="small" variant="secondary" iconOnly leadingIcon={RiPencilLine} aria-label="Rename sub group" onClick={startRename} />}
              </div>
            )}
            <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">District committee sub group. {loading ? "" : `${members.length} member${members.length === 1 ? "" : "s"}.`}</p>
          </div>
          <BButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</BButton>
        </header>

        {loading ? <Skeleton className="h-[320px] rounded-2lg" /> : (
          <>
            <AgCard className="min-w-0">
              <AgSectionHead title={`Members (${members.length})`} hint={canManage && members.length > 1 ? "Drag a row by its handle to change the order." : undefined}
                action={canManage ? <BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add member</BButton> : undefined} />
              {members.length === 0 ? (
                <div className="rounded-2lg border border-dashed border-border-primary p-8">
                  <p className="m-0 text-body-semibold text-text-primary">No members yet</p>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">{canManage ? "Press Add member to add a district member or a non-member to this sub group." : "Nobody has been added to this sub group."}</p>
                </div>
              ) : (
                <AgTable label="Sub group members">
                  <thead><tr>
                    <th className={cx(agTh, "w-10 text-end")}>#</th>
                    <th className={agTh}>Name</th><th className={agTh}>Designation</th><th className={agTh}>Club</th>
                    <th className={agTh}>Contact</th><th className={agTh}>Remark</th>
                    {canManage && <th className={agTh}><span className="sr-only">Actions</span></th>}
                    {canManage && <th className={cx(agTh, "w-12 text-center")}><span className="sr-only">Order</span></th>}
                  </tr></thead>
                  <tbody>
                    {members.map((m: any, idx: number) => (
                      <tr key={m.id}>
                        <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{idx + 1}</td>
                        <td className={agTd}>
                          <span className="flex items-center gap-2.5">
                            <Avatar size="sm" src={m.profilePhoto ? getPhotoUrl(m.profilePhoto) : undefined}
                              initials={(m.name || "?").trim().split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase() ?? "").join("")} alt="" />
                            <span className="min-w-0">
                              <span className="block text-body-semibold">{m.name}</span>
                              <span className="mt-0.5 block">{m.isMember ? <MemberChip /> : <NonMemberChip />}</span>
                            </span>
                          </span>
                        </td>
                        <td className={agTd}>{m.districtDesignation || "-"}</td>
                        <td className={cx(agTd, "text-text-secondary")}>{m.clubName || "-"}</td>
                        <td className={cx(agTd, "text-text-secondary")}>
                          <span className="block tabular-nums">{m.mobile || "-"}</span>
                          {m.email && <span className="block max-w-[200px] truncate" title={m.email}>{m.email}</span>}
                        </td>
                        <td className={cx(agTd, "max-w-[200px] truncate text-text-secondary")} title={m.districtRemark || undefined}>{m.districtRemark || "-"}</td>
                        {canManage && (
                          <td className={cx(agTd, "whitespace-nowrap text-end")}>
                            <span className="inline-flex gap-1">
                              <BButton size="small" variant="secondary" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${m.name}`} onClick={() => openEditDialog(m)} />
                              <BButton size="small" variant="secondary" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${m.name}`} onClick={() => setDeleteTarget(m)} />
                            </span>
                          </td>
                        )}
                        {canManage && (
                          <td className={cx(agTd, "text-center")} {...dragProps(idx)}>
                            <RiDraggable className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" aria-label="Drag to reorder" />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
            {canManage && (
              <NonSyncRemovedCommitteeMembers districtId={districtId} level="subgroup" subGroupId={subGroupId} onAdded={() => fetchMembers()} />
            )}
          </>
        )}

        {/* Member Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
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
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !formName.trim()}>
                {saving ? "Saving..." : editingMember ? "Update" : "Add"}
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

        {filesAndEmailOn && <CommitteeFilesAndEmail kind="subgroup" id={subGroupId} readOnly={!canManage} />}
        <CommitteeDocumentsCard districtId={districtId} subGroupId={subGroupId} />

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Member" description="Are you sure? This action cannot be undone." confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
