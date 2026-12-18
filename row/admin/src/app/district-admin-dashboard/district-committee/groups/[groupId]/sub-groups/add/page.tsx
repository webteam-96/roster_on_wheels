"use client";
import RequiredNote from "@/components/form/RequiredNote";

// Sub-Group District Committee — ADD (all-in-one create page).
//
// Mirrors the Group DC add page. Replaces the old name-only popup: a sub-group
// is created together with its members in a single Save. You type the sub-group
// name, stage one or more members (smart-search a Rotarian or add a non-member),
// and only on Save is the sub-group persisted followed by each staged member.
// Validation enforces at least ONE member. On success we return to the parent
// group page (where the sub-group list lives).

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import {
  createCommitteeSubGroup, createSubGroupCommitteeMember, getCommitteeGroupById,
  searchDistrictCommitteeMembers, uploadCommitteePhoto, getPhotoUrl,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input as BInput } from "@/components/base/input/input";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { initials } from "@/app/district-admin-dashboard/district-committee/PersonAvatar";
import { Button as BButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";

import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Upload } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { MemberSearch } from "../../../../MemberSearch";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";

const PHOTO_ASPECT = 1;
const PHOTO_MAX_OUTPUT = 500;

function MemberChip() {
  return <Chip variant="subtle" color="lime">Member</Chip>;
}
function NonMemberChip() {
  return <Chip variant="subtle" color="neutral">Non-member</Chip>;
}

type StagedMember = {
  key: number;
  isMember: boolean;
  memberId: number | null;
  name: string;
  mobile: string;
  email: string;
  districtDesignation: string;
  clubId: number | null;
  clubName: string;
  districtRemark: string;
  profilePhoto: string;
};

export default function DistrictAdminDashboardSubGroupAddPage() {
  const params = useParams();
  const groupId = Number(params.groupId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;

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
  // Exit (back / cancel / after save) returns to the parent GROUP page, where
  // the sub-group list lives.
  const groupPage = `/district-admin-dashboard/district-committee/groups/${groupId}${backQs ? `?${backQs}` : ""}`;
  const goBack = () => router.push(groupPage);

  const [groupName, setGroupName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [subGroupName, setSubGroupName] = useState("");

  const [staged, setStaged] = useState<StagedMember[]>([]);
  const keyCounter = useRef(1);

  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<number | null>(null);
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
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchTimeout = useRef<any>(null);
  // Latest search text: a slower answer to an older search must not overwrite the newer one ("kal" showing for "kalpesh").
  const searchQuery = useRef("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const photoCrop = useImageCropUpload();
  const [photoUploading, setPhotoUploading] = useState(false);

  useEffect(() => {
    if (!districtId) return;
    async function fetchInitial() {
      setLoading(true);
      try {
        const g = await getCommitteeGroupById(districtId, groupId).catch(() => null);
        if (g?.groupName) setGroupName(g.groupName);
      } finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId, groupId]);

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
        setSearchResults(results); setShowSearchResults(true);
      } catch { setSearchResults([]); }
      finally { if (searchQuery.current === val) setSearchLoading(false); }
    }, 400);
  };

  const selectMember = (m: any) => {
    setFormIsMember(true); setFormMemberId(m.memberId); setFormName(m.name || "");
    setFormMobile(m.mobile || ""); setFormEmail(m.email || ""); setFormClubId(m.clubId || null);
    setFormClubName(m.clubName || ""); setFormPhoto(m.profilePhoto || "");
    setShowSearchResults(false); setMemberSearch("");
  };

  const clearMember = () => {
    setFormIsMember(false); setFormMemberId(null); setFormName(""); setFormMobile("");
    setFormEmail(""); setFormClubId(null); setFormClubName(""); setFormPhoto("");
  };

  const resetMemberForm = () => {
    setEditingKey(null); clearMember(); setFormDesignation(""); setFormRemark("");
    setMemberSearch(""); setSearchResults([]); setShowSearchResults(false);
  };

  const openAddMemberDialog = () => { resetMemberForm(); setMemberDialogOpen(true); };

  const openEditMemberDialog = (m: StagedMember) => {
    setEditingKey(m.key); setFormIsMember(m.isMember); setFormMemberId(m.memberId);
    setFormName(m.name); setFormMobile(m.mobile); setFormEmail(m.email);
    setFormDesignation(m.districtDesignation); setFormClubId(m.clubId); setFormClubName(m.clubName);
    setFormRemark(m.districtRemark); setFormPhoto(m.profilePhoto);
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
      const cropped = new File([blob], "committee-photo.png", { type: "image/png" });
      const r = await uploadCommitteePhoto(districtId, cropped, formIsMember && !!formMemberId, formClubId);
      setFormPhoto(r.path);
    } catch { setErrorMessage("Failed to upload photo."); }
    finally { setPhotoUploading(false); photoCrop.cancel(); }
  };

  const commitMember = () => {
    if (!formName.trim()) { setErrorMessage("Name is required."); return; }
    const entry: StagedMember = {
      key: editingKey ?? keyCounter.current++,
      isMember: formIsMember, memberId: formMemberId, name: formName.trim(),
      mobile: formMobile.trim(), email: formEmail.trim(), districtDesignation: formDesignation.trim(),
      clubId: formClubId, clubName: formClubName.trim(), districtRemark: formRemark.trim(),
      profilePhoto: formPhoto,
    };
    setStaged((prev) => editingKey != null ? prev.map((m) => m.key === editingKey ? entry : m) : [...prev, entry]);
    setMemberDialogOpen(false);
  };

  const removeStaged = (key: number) => setStaged((prev) => prev.filter((m) => m.key !== key));

  const handleSave = async () => {
    if (!subGroupName.trim()) { setErrorMessage("Sub-group name is required."); return; }
    if (staged.length === 0) { setErrorMessage("Add at least one member before saving the sub-group."); return; }
    setSaving(true);
    try {
      const res = await createCommitteeSubGroup(districtId, groupId, { subGroupName: subGroupName.trim() });
      const newSubGroupId = Number(res?.id);
      if (!newSubGroupId) throw new Error("no id");
      for (const m of staged) {
        await createSubGroupCommitteeMember(districtId, newSubGroupId, {
          memberId: m.memberId, isMember: m.isMember, name: m.name, mobile: m.mobile,
          email: m.email, districtDesignation: m.districtDesignation, clubId: m.clubId,
          clubName: m.clubName, districtRemark: m.districtRemark, profilePhoto: m.profilePhoto,
        });
      }
      router.push(groupPage);
    } catch {
      setErrorMessage("Failed to create the sub-group. Please try again.");
      setSaving(false);
    }
  };

  if (!districtId) return null; // wait for auth
  if (!canManage) { goBack(); return null; }

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <AgPage>
        <DistrictMembershipTabBar />
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 text-title-1-medium text-text-primary">Add sub group</h1>
            <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">{groupName ? `Under ${groupName}: ` : ""}Name the sub group and add at least one member.</p>
          </div>
          <BButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</BButton>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
            <Skeleton className="h-[240px] rounded-2lg lg:col-span-4" />
            <Skeleton className="h-[320px] rounded-2lg lg:col-span-8" />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="Sub group details" />
              <BInput label="Sub group name" isRequired value={subGroupName} onChange={setSubGroupName} placeholder="For example Youth Exchange" />
              <div className="mt-5 border-t border-separator-border pt-4">
                <RequiredNote missing={[!subGroupName.trim() && "Sub-Group Name", staged.length === 0 && "Members"]} />
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <BButton variant="secondary" onClick={goBack} disabled={saving}>Cancel</BButton>
                  <BButton onClick={handleSave} disabled={saving || !subGroupName.trim() || staged.length === 0}>{saving ? "Saving..." : "Save sub group"}</BButton>
                </div>
              </div>
            </AgCard>
            <AgCard className="min-w-0 lg:col-span-8">
              <AgSectionHead title={`Members (${staged.length})`} hint="Search a member of the district, or add a non-member by name."
                action={<BButton leadingIcon={RiAddLine} onClick={openAddMemberDialog}>Add member</BButton>} />
              {staged.length === 0 ? (
                <div className="rounded-2lg border border-dashed border-border-primary p-8">
                  <p className="m-0 text-body-semibold text-text-primary">At least one member is required</p>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">Press Add member to add the first member of this sub group.</p>
                </div>
              ) : (
                <AgTable label="Members">
                  <thead><tr>
                    <th className={agTh}>Name</th><th className={agTh}>Designation</th><th className={agTh}>Club</th>
                    <th className={agTh}>Contact</th><th className={agTh}><span className="sr-only">Actions</span></th>
                  </tr></thead>
                  <tbody>
                    {staged.map((m) => (
                      <tr key={m.key}>
                        <td className={agTd}>
                          <span className="flex items-center gap-2.5">
                            <Avatar size="sm" src={m.profilePhoto ? getPhotoUrl(m.profilePhoto) : undefined} initials={initials(m.name)} alt="" />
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
                        <td className={cx(agTd, "whitespace-nowrap text-end")}>
                          <span className="inline-flex gap-1">
                            <BButton size="small" variant="secondary" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${m.name}`} onClick={() => openEditMemberDialog(m)} />
                            <BButton size="small" variant="secondary" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Remove ${m.name}`} onClick={() => removeStaged(m.key)} />
                          </span>
                        </td>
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
              <DialogTitle>{editingKey != null ? "Edit Member" : "Add Member"}</DialogTitle>
              <DialogDescription>{editingKey != null ? "Update the member details." : "Search for a member or add a non-member."}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
              {editingKey == null && (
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
              <Button variant="outline" onClick={() => setMemberDialogOpen(false)}>Cancel</Button>
              <Button onClick={commitMember} disabled={!formName.trim()}>{editingKey != null ? "Update" : "Add"}</Button>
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

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
