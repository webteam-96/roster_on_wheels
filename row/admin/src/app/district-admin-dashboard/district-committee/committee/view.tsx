"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * District Committee — Members (DA-dashboard palette).
 *
 * Mirrors `/districts/[id]/district-committee/v2/committee/page.tsx` 1:1 in
 * behaviour, but rendered inside the DistrictAdminDashboardLayoutClient shell.
 * Reads districtId from AuthContext (selectedDistrictId) instead of the URL,
 * and defaults returnTo/back to the DA-dashboard landing page.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RotaryYear } from "@/types/rotaryYear";
import {
  getCommitteeMembers, getCommitteeMemberAvailableYears, createCommitteeMember,
  updateCommitteeMember, deleteCommitteeMember, searchDistrictCommitteeMembers,
  uploadCommitteePhoto, getRotaryYears, getDistrict, getPhotoUrl, reorderCommitteeMembers,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { RiAddLine, RiDeleteBinLine, RiDraggable, RiPencilLine } from "@remixicon/react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import PersonAvatar from "../PersonAvatar";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button as UiButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, AlertTriangle, Search, X, Upload } from "@/components/icons";
import NonSyncRemovedCommitteeMembers from "@/components/dashboard/NonSyncRemovedCommitteeMembers";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";
import ImageCropDialog from "@/components/ImageCropDialog";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";

// All committee members load on one page (no pagination) so drag-reorder works across
// the whole list — you can drag any member to any position, top to bottom.
const PAGE_SIZE = 10000;

// Committee photos render as small circular thumbnails in the list and on the
// public site — square crop, 500×500 stored for retina.
const PHOTO_ASPECT = 1;
const PHOTO_MAX_OUTPUT = 500;


export function CommitteeMembersView({ embedded = false }: { embedded?: boolean } = {}) {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const currentYearId = searchParams.get("yearId");
  // ALWAYS route back to the district-committee landing (not straight to
  // returnTo). The landing has its OWN goBack that honours returnTo, so
  // the full chain is: sub-page → landing → returnTo. We carry both
  // returnTo and yearId forward so the landing keeps them in URL.
  const backParams = new URLSearchParams();
  if (returnTo) backParams.set("returnTo", returnTo);
  if (currentYearId) backParams.set("yearId", currentYearId);
  const backQs = backParams.toString();
  const goBack = () => router.push(
    `/district-admin-dashboard/district-committee${backQs ? `?${backQs}` : ""}`,
  );


  const [districtName, setDistrictName] = useState("");
  const [members, setMembers] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  const [allRotaryYears, setAllRotaryYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");

  // A committee group and its members belong to a Rotary year. Sub-groups hang
  // off a group, so the group's year governs those too.
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));
  const [searchTerm, setSearchTerm] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Drag & drop sort — only meaningful when the full set fits on one page.
  // Server still accepts the reorder against ids in the current page.
  const memberCount = members.filter((m: any) => m.isMember).length;
  const { dragProps } = useDragSort(members, setMembers, async (ids) => {
    try { await reorderCommitteeMembers(districtId, ids); } catch { setErrorMessage("Failed to save order."); }
  });

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  // Form fields
  const [formYearId, setFormYearId] = useState("");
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
  const [showSearchResults, setShowSearchResults] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Crop step between file-select and upload.
  const photoCrop = useImageCropUpload();
  const [photoUploading, setPhotoUploading] = useState(false);

  // Global year filter — the top-bar (?yearId=) is the ONLY year source
  // for this page. Trust it verbatim so empty years show empty state.
  const urlYearId = searchParams.get("yearId");

  useEffect(() => {
    if (!districtId) return;
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, allYrs, available] = await Promise.all([
          getDistrict(districtId), getRotaryYears(), getCommitteeMemberAvailableYears(districtId),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setAllRotaryYears(allYrs);
        const availableIds = new Set(available.map((y: any) => Number(y.id)));
        const currentYear = allYrs.find((y: any) => y.isCurrent);
        if (currentYear) availableIds.add(currentYear.id);
        const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
        setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
        if (urlYearId) {
          setSelectedYearId(urlYearId);
        } else {
          const cy = currentYear || filtered.find((y: any) => y.isCurrent) || filtered[0];
          if (cy) setSelectedYearId(String(cy.id));
        }
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

  // React to top-bar year changes verbatim.
  useEffect(() => {
    if (!urlYearId) return;
    if (urlYearId !== selectedYearId) setSelectedYearId(urlYearId);
  }, [urlYearId, selectedYearId]);

  const fetchMembers = useCallback(async (yearId: number, pageNum: number = 1, search?: string) => {
    setLoadingMembers(true);
    try {
      const data = await getCommitteeMembers(districtId, yearId, pageNum, PAGE_SIZE, search || undefined);
      // Backwards-compat in case any callsite still returns a bare array.
      if (Array.isArray(data)) {
        setMembers(data);
        setTotalCount(data.length);
        setTotalPages(1);
      } else {
        setMembers(Array.isArray(data?.items) ? data.items : []);
        setTotalCount(Number(data?.totalCount || 0));
        setTotalPages(Number(data?.totalPages || 0));
      }
    } catch { setErrorMessage("Failed to load members."); }
    finally { setLoadingMembers(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchMembers(Number(selectedYearId), page, searchTerm);
    else { setMembers([]); setTotalCount(0); setTotalPages(0); }
  }, [selectedYearId, page, searchTerm, fetchMembers]);

  // Reset to page 1 whenever the year changes (avoid stuck "page 4 of 1").
  useEffect(() => { setPage(1); }, [selectedYearId]);

  if (!districtId) return null; // wait for auth

  const handlePageChange = (newPage: number) => setPage(newPage);
  const handleSearch = () => { setPage(1); setSearchTerm(searchDraft.trim()); };
  const clearSearch = () => { setSearchDraft(""); setSearchTerm(""); setPage(1); };

  const refreshYears = async () => {
    try {
      const [av, allYrs] = await Promise.all([getCommitteeMemberAvailableYears(districtId), getRotaryYears()]);
      setAllRotaryYears(allYrs);
      const availableIds = new Set(av.map((y: any) => Number(y.id)));
      const currentYear = allYrs.find((y: any) => y.isCurrent);
      if (currentYear) availableIds.add(currentYear.id);
      const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
      setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
    } catch {}
  };

  // Smart search
  const handleMemberSearch = (val: string) => {
    setMemberSearch(val);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (val.length < 2) { setSearchResults([]); setShowSearchResults(false); return; }
    setSearchLoading(true);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchDistrictCommitteeMembers(districtId, val);
        setSearchResults(results);
        setShowSearchResults(true);
      } catch { setSearchResults([]); }
      finally { setSearchLoading(false); }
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
    setFormIsMember(false);
    setFormMemberId(null);
    setFormName("");
    setFormMobile("");
    setFormEmail("");
    setFormClubId(null);
    setFormClubName("");
    setFormPhoto("");
  };

  const openAddDialog = () => {
    setEditing(null);
    setFormYearId(selectedYearId);
    clearMember();
    setFormDesignation("");
    setFormRemark("");
    setMemberSearch("");
    setSearchResults([]);
    setShowSearchResults(false);
    setDialogOpen(true);
  };

  const openEditDialog = (m: any) => {
    setEditing(m);
    setFormYearId(String(m.yearId));
    setFormIsMember(!!m.isMember);
    setFormMemberId(m.memberId || null);
    setFormName(m.name || "");
    setFormMobile(m.mobile || "");
    setFormEmail(m.email || "");
    setFormDesignation(m.districtDesignation || "");
    setFormClubId(m.clubId || null);
    setFormClubName(m.clubName || "");
    setFormRemark(m.districtRemark || "");
    setFormPhoto(m.profilePhoto || "");
    setMemberSearch("");
    setSearchResults([]);
    setShowSearchResults(false);
    setDialogOpen(true);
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
      const result = await uploadCommitteePhoto(districtId, cropped, formIsMember && !!formMemberId, formClubId);
      setFormPhoto(result.path);
    } catch { setErrorMessage("Failed to upload photo."); }
    finally { setPhotoUploading(false); photoCrop.cancel(); }
  };

  const handleSave = async () => {
    if (!formName.trim()) { setErrorMessage("Name is required."); return; }
    setSaving(true);
    try {
      const payload = {
        yearId: Number(formYearId),
        memberId: formMemberId,
        isMember: formIsMember,
        name: formName.trim(),
        mobile: formMobile.trim(),
        email: formEmail.trim(),
        districtDesignation: formDesignation.trim(),
        clubId: formClubId,
        clubName: formClubName.trim(),
        districtRemark: formRemark.trim(),
        profilePhoto: formPhoto,
      };
      if (editing) {
        await updateCommitteeMember(districtId, editing.id, payload);
        setSuccessMessage("Member updated.");
      } else {
        await createCommitteeMember(districtId, payload);
        setSuccessMessage("Member added.");
      }
      setDialogOpen(false);
      fetchMembers(Number(selectedYearId), page, searchTerm);
      refreshYears();
    } catch { setErrorMessage("Failed to save."); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCommitteeMember(districtId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Member deleted.");
      fetchMembers(Number(selectedYearId), page, searchTerm);
      refreshYears();
    } catch { setDeleteTarget(null); setErrorMessage("Failed to delete."); }
  };

  const body = (
      <div className="space-y-6">
        {!canManage && (
          <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
        )}

        {!embedded && <DistrictMembershipTabBar />}
        {!embedded && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <UiButton
                variant="outline"
                size="icon"
                onClick={goBack}
                className="border-slate-200 bg-card hover:bg-slate-50 text-slate-700"
              >
                <ArrowLeft className="h-4 w-4" />
              </UiButton>
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-ink">
                  {districtName ? `${districtName} - District Committee` : "District Committee"}
                </h2>
                <p className="text-slate-600 text-sm">Manage committee members</p>
              </div>
            </div>
          </div>
        )}

        <AgCard padded={false} className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
            <AgSectionHead
              title="District committee"
              hint={loading || loadingMembers ? "Loading" : `${totalCount} ${totalCount === 1 ? "person" : "people"}${memberCount ? `, ${memberCount} Rotarian${memberCount === 1 ? "" : "s"}` : ""}${searchTerm ? ` match "${searchTerm}"` : ""}${canManage && members.length > 1 ? ". Drag the handle to reorder" : ""}`}
            />
            {!loading && allYears.length > 0 && (
              <form className="mb-4 flex w-full flex-wrap items-center gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); handleSearch(); }}>
                {/* Year comes from the top bar (?yearId=); this box only searches. */}
                <SearchField className="w-full sm:w-72" aria-label="Search the district committee" placeholder="Name, mobile, email, club"
                  value={searchDraft} onChange={setSearchDraft} onSubmit={handleSearch} onClear={clearSearch} />
                <Button type="submit" variant="secondary">Search</Button>
                {canManage && selectedYearId && <Button type="button" leadingIcon={RiAddLine} onClick={openAddDialog}>Add member</Button>}
              </form>
            )}
          </div>

          {(loading || loadingMembers) && (
            <div className="flex flex-col gap-3 p-6 pt-0" aria-busy="true">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
          )}

          {!loading && !loadingMembers && selectedYearId && members.length === 0 && (
            <div className="m-6 mt-0 rounded-lg border border-dashed border-separator-border p-8">
              <h3 className="m-0 text-headline-semibold text-text-primary">{searchTerm ? `Nobody matches "${searchTerm}"` : "No committee members for this year yet"}</h3>
              <p className="m-0 mt-2 max-w-xl text-body-regular text-text-secondary">
                {searchTerm ? "Try a name, mobile number, email or club, or clear the search."
                  : canManage ? "The district committee lists the officers who run the district this Rotary year: Rotarians found by search, or outside members added by hand. They also appear on the district website."
                    : "Nobody has been added to the district committee for this Rotary year."}
              </p>
              {!searchTerm && canManage && <div className="mt-5"><Button leadingIcon={RiAddLine} onClick={openAddDialog}>Add the first member</Button></div>}
            </div>
          )}

          {!loading && !loadingMembers && members.length > 0 && (
            <AgTable label="District committee members">
              <thead>
                <tr>
                  <th className={`${agTh} w-12 text-end`}>#</th>
                  <th className={agTh}>Name</th>
                  <th className={agTh}>Designation and remark</th>
                  <th className={agTh}>Club</th>
                  <th className={agTh}>Contact</th>
                  {canManage && <th className={agTh}><span className="sr-only">Actions</span></th>}
                  {canManage && <th className={`${agTh} w-12`}><span className="sr-only">Sort</span></th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m: any, idx: number) => (
                  <tr key={m.id}>
                    <td className={`${agTd} text-end tabular-nums text-text-tertiary`}>{(page - 1) * PAGE_SIZE + idx + 1}</td>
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
                    {canManage && (
                      <td className={agTd}>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${m.name}`} onClick={() => openEditDialog(m)} />
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${m.name}`} onClick={() => setDeleteTarget(m)} />
                        </div>
                      </td>
                    )}
                    {canManage && (
                      <td className={`${agTd} text-center`} {...dragProps(idx)}>
                        <RiDraggable className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" aria-label="Drag to reorder" />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>

        {/* Pagination removed: all members show on one page so drag-reorder spans the full list. */}
        {!loading && !loadingMembers && members.length > 0 && canManage && (
          <NonSyncRemovedCommitteeMembers districtId={districtId} level="committee" yearId={selectedYearId ? Number(selectedYearId) : undefined} onAdded={() => fetchMembers(Number(selectedYearId), page)} />
        )}

        {/* Add/Edit Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-ink">{editing ? "Edit Committee Member" : "Add Committee Member"}</DialogTitle>
              <DialogDescription>{editing ? "Update the member details." : "Search for a member or add a non-member."}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {/* Year */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Rotary Year *</Label>
                <Select value={formYearId} onValueChange={setFormYearId}>
                  <SelectTrigger className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {allRotaryYears.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Smart Search */}
              {!editing && (
                <div className="space-y-2">
                  <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Search Member</Label>
                  <div className="relative">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          className="pl-9 border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                          placeholder="Search by name, mobile, email..."
                          value={memberSearch}
                          onChange={(e) => handleMemberSearch(e.target.value)}
                          onFocus={() => searchResults.length > 0 && setShowSearchResults(true)}
                        />
                      </div>
                      {formIsMember && formMemberId && (
                        <UiButton variant="outline" size="sm" onClick={clearMember} type="button" className="border-slate-200 text-slate-700 hover:bg-slate-50">
                          <X className="h-4 w-4 mr-1" />Clear
                        </UiButton>
                      )}
                    </div>
                    {showSearchResults && searchResults.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-card border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto">
                        {searchResults.map((r: any) => (
                          <div key={r.memberId} className="px-3 py-2 hover:bg-slate-50 cursor-pointer flex items-center gap-2" onClick={() => selectMember(r)}>
                            {r.profilePhoto ? (
                              <img src={getPhotoUrl(r.profilePhoto)} alt="" className="rounded-full object-cover w-7 h-7 ring-1 ring-slate-200" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs text-slate-500 ring-1 ring-slate-200">{r.name?.charAt(0)}</div>
                            )}
                            <div>
                              <p className="text-sm font-medium text-slate-800">{r.name}</p>
                              <p className="text-xs text-slate-500">{r.mobile} | {r.clubName}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {showSearchResults && memberSearch.length >= 2 && searchResults.length === 0 && !searchLoading && (
                      <p className="text-sm text-amber-600 mt-1">No members found. Fill details below to add as non-member.</p>
                    )}
                  </div>
                  {formIsMember && formMemberId && (
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-300">Member Selected: {formName}</Badge>
                  )}
                </div>
              )}

              {/* Name */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Name *</Label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  disabled={formIsMember && !!formMemberId}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>

              {/* Mobile */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Mobile Number</Label>
                <Input
                  value={formMobile}
                  onChange={(e) => setFormMobile(e.target.value)}
                  disabled={formIsMember && !!formMemberId}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Email</Label>
                <Input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  disabled={formIsMember && !!formMemberId}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>

              {/* District Designation */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">District Designation</Label>
                <Input
                  value={formDesignation}
                  onChange={(e) => setFormDesignation(e.target.value)}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>

              {/* Club: auto (read-only) for member, editable text for non-member */}
              {(formIsMember && formMemberId) ? (
                formClubName ? (
                  <div className="space-y-2">
                    <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Club</Label>
                    <Input
                      value={formClubName}
                      disabled
                      className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                    />
                  </div>
                ) : null
              ) : (
                <div className="space-y-2">
                  <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Club Name</Label>
                  <Input
                    value={formClubName}
                    onChange={(e) => setFormClubName(e.target.value)}
                    placeholder="Enter club name"
                    className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                  />
                </div>
              )}

              {/* District Remark */}
              <div className="space-y-2">
                <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">District Remark</Label>
                <Input
                  value={formRemark}
                  onChange={(e) => setFormRemark(e.target.value)}
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                />
              </div>

              {/* Photo - only for non-member */}
              {(!formIsMember || !formMemberId) && (
                <div className="space-y-2">
                  <Label className="text-slate-500 text-xs font-semibold uppercase tracking-wide">Profile Photo</Label>
                  <div className="flex items-center gap-3">
                    {formPhoto && (
                      <img src={getPhotoUrl(formPhoto)} alt="Photo" className="rounded-full object-cover w-12 h-12 ring-1 ring-slate-200" />
                    )}
                    <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp" ref={fileInputRef} className="hidden" onChange={handlePhotoSelected} />
                    <UiButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      <Upload className="h-4 w-4 mr-1" />Upload Photo
                    </UiButton>
                  </div>
                  {photoCrop.error && <p className="text-xs text-red-600 mt-1">{photoCrop.error}</p>}
                  <p className="text-xs text-slate-500 mt-1.5">Allowed: JPG, JPEG, PNG, GIF, WEBP</p>
                </div>
              )}
            </div>
            <RequiredNote missing={[!formName.trim() && "Name", !formYearId && "Rotary Year"]} />
            <DialogFooter>
              <UiButton
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
                className="border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </UiButton>
              <UiButton
                onClick={handleSave}
                disabled={saving || !formName.trim() || !formYearId}
                className="bg-azure hover:bg-mint-ink text-white"
              >
                {saving ? "Saving..." : editing ? "Update" : "Add"}
              </UiButton>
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

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-red-600" title="Delete Committee Member" description="Are you sure? This action cannot be undone." confirmLabel="Delete" confirmClassName="bg-red-600 text-white hover:bg-red-700" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
  );
  return embedded ? body : <ProtectedRoute>{body}</ProtectedRoute>;
}
