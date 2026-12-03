"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { BoardDirector, Designation } from "@/types/boardDirector";
import { ClubMemberSearchResult } from "@/types/pastPresident";
import { RotaryYear } from "@/types/rotaryYear";
import {
  getBoardOfDirectors,
  getBoardYearsByClub,
  createBoardDirector,
  updateBoardDirector,
  deleteBoardDirector,
  searchBoardMembers,
  getDesignations,
  getRotaryYears,
  getClub,
  getPhotoUrl,
  reorderBoardOfDirectors,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { User, Search, AlertTriangle, GripVertical } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button as BaseButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { RiAddLine, RiTeamLine } from "@remixicon/react";
import { AG, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaRowActions, SaSearch, SaTableCard, SaThumb, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import { ListPageSkeleton } from "@/components/row/AppKit";

export default function BoardOfDirectorsPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin, isAG } = useAuth();

  const [clubName, setClubName] = useState("");
  const [records, setRecords] = useState<BoardDirector[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  const [filterYears, setFilterYears] = useState<RotaryYear[]>([]);
  const [selectedFilterYearId, setSelectedFilterYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Board dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<BoardDirector | null>(null);
  const [saving, setSaving] = useState(false);

  // Board form fields
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [selectedMemberName, setSelectedMemberName] = useState("");
  const [selectedMemberPhoto, setSelectedMemberPhoto] = useState<string | null>(null);
  const [selectedDesignationId, setSelectedDesignationId] = useState<string>("");
  const [customDesignation, setCustomDesignation] = useState("");
  const [selectedYearId, setSelectedYearId] = useState<string>("");

  // Member search
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<ClubMemberSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<BoardDirector | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Drag & drop reorder — disabled while a search filter is active (would reorder filtered subset only)
  const { dragProps } = useDragSort(records, setRecords, async (ids) => {
    if (!selectedFilterYearId) return;
    try { await reorderBoardOfDirectors(clubId, Number(selectedFilterYearId), ids); }
    catch { setErrorMessage("Failed to save order."); }
  });

  useEffect(() => {
    async function fetchClub() {
      try {
        const c = await getClub(clubId);
        setClubName(c.clubName);
      } catch { /* ignore */ }
    }
    fetchClub();
  }, [clubId]);

  // Initial load: designations, all years, filter years
  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [des, yrs, boardYrs] = await Promise.all([
        getDesignations(),
        getRotaryYears(),
        getBoardYearsByClub(clubId),
      ]);
      setDesignations(des);
      setAllYears(yrs);
      setFilterYears(boardYrs);

      // Default to current year if it has data, else latest year with data
      const currentYear = boardYrs.find(y => y.isCurrent);
      const defaultYear = currentYear || boardYrs[0];
      if (defaultYear) {
        setSelectedFilterYearId(String(defaultYear.id));
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => { fetchInitialData(); }, [fetchInitialData]);

  // Fetch records when filter year changes
  const fetchRecords = useCallback(async (yearId: number) => {
    setLoadingRecords(true);
    try {
      const bd = await getBoardOfDirectors(clubId, yearId);
      setRecords(bd);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load board of directors.");
    } finally {
      setLoadingRecords(false);
    }
  }, [clubId]);

  useEffect(() => {
    if (selectedFilterYearId) {
      fetchRecords(Number(selectedFilterYearId));
    } else {
      setRecords([]);
    }
  }, [selectedFilterYearId, fetchRecords]);

  // Member search with debounce
  useEffect(() => {
    if (!memberSearch.trim()) {
      setMemberResults([]);
      setShowResults(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await searchBoardMembers(clubId, memberSearch);
        setMemberResults(results);
        setShowResults(true);
      } catch { /* ignore */ }
      finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [memberSearch, clubId]);

  const handleFilterYearChange = (value: string) => {
    setSelectedFilterYearId(value);
  };

  const openAddDialog = () => {
    setEditingRecord(null);
    setSelectedMemberId(null);
    setSelectedMemberName("");
    setSelectedMemberPhoto(null);
    setSelectedDesignationId("");
    setCustomDesignation("");
    setSelectedYearId("");
    setMemberSearch("");
    setMemberResults([]);
    setShowResults(false);
    setDialogOpen(true);
  };

  const openEditDialog = (record: BoardDirector) => {
    setEditingRecord(record);
    setSelectedMemberId(record.memberId);
    setSelectedMemberName(record.memberName);
    setSelectedMemberPhoto(record.profilePhotoPath);
    setSelectedDesignationId(String(record.designationId));
    setCustomDesignation(record.customDesignation || "");
    setSelectedYearId(String(record.yearId));
    setMemberSearch("");
    setMemberResults([]);
    setShowResults(false);
    setDialogOpen(true);
  };

  const handleSelectMember = (member: ClubMemberSearchResult) => {
    setSelectedMemberId(member.id);
    setSelectedMemberName(member.memberName);
    setSelectedMemberPhoto(member.profilePhotoPath);
    setMemberSearch("");
    setShowResults(false);
    setMemberResults([]);
  };

  const refreshAfterSave = async () => {
    // Refresh filter years (new year may have been added)
    const boardYrs = await getBoardYearsByClub(clubId);
    setFilterYears(boardYrs);
    // If current filter year still valid, refresh records; else select latest
    if (selectedFilterYearId && boardYrs.some(y => String(y.id) === selectedFilterYearId)) {
      fetchRecords(Number(selectedFilterYearId));
    } else if (boardYrs.length > 0) {
      const currentYear = boardYrs.find(y => y.isCurrent);
      const defaultYear = currentYear || boardYrs[0];
      setSelectedFilterYearId(String(defaultYear.id));
    }
  };

  // "Other" designation => a free-text designation name is required.
  const isOtherDesignation =
    designations.find((d) => String(d.id) === selectedDesignationId)?.designationName === "Other";

  const handleSave = async () => {
    if (!selectedMemberId) { setErrorMessage("Please select a member."); return; }
    if (!selectedDesignationId) { setErrorMessage("Please select a designation."); return; }
    if (isOtherDesignation && !customDesignation.trim()) { setErrorMessage("Please enter the designation name for \"Other\"."); return; }
    if (!selectedYearId) { setErrorMessage("Please select a rotary year."); return; }
    setSaving(true);
    try {
      // v1 dialog only handles existing members; non-member fields are always null here.
      const data = { memberId: selectedMemberId, nonMemberName: null, nonMemberMobile: null, nonMemberEmail: null, designationId: Number(selectedDesignationId), customDesignation: isOtherDesignation ? customDesignation.trim() : null, yearId: Number(selectedYearId) };
      if (editingRecord) {
        await updateBoardDirector(clubId, editingRecord.id, data);
        setSuccessMessage("Board director updated successfully.");
      } else {
        await createBoardDirector(clubId, data);
        setSuccessMessage("Board director added successfully.");
      }
      setDialogOpen(false);
      await refreshAfterSave();
    } catch (err: unknown) {
      // API now returns 400 with { message } for CP/CS uniqueness rule (and other business errors).
      // Surface that message verbatim instead of the old generic 500-fallback string.
      const anyErr = err as { response?: { data?: { message?: string } | string }; message?: string };
      const apiMsg =
        (typeof anyErr.response?.data === "object" && anyErr.response?.data?.message) ||
        (typeof anyErr.response?.data === "string" ? anyErr.response.data : undefined) ||
        anyErr.message ||
        "Failed to save.";
      setErrorMessage(apiMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteBoardDirector(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Board director record deleted.");
      await refreshAfterSave();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete record.");
    }
  };

  const canManage = isSuperAdmin || isAdmin || isAG;

  const filteredRecords = records.filter((rec) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (rec.memberName || "").toLowerCase().includes(q) ||
      (rec.designationName || "").toLowerCase().includes(q)
    );
  });

  const viewingYearLabel = filterYears.find((y) => String(y.id) === selectedFilterYearId)?.yearLabel;
  const designationCount = new Set(records.map((r) => r.designationName).filter(Boolean)).size;
  const withPhoto = records.filter((r) => r.profilePhotoPath).length;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{viewingYearLabel && <HeroChip dot={AG.gold}>RY {viewingYearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip></>}
          title="Board of Directors"
          lead="The club board for each Rotary year, in the order members see it. Drag rows to change the order."
          action={canManage ? <BaseButton variant="secondary" leadingIcon={RiAddLine} onClick={openAddDialog}>Add board director</BaseButton> : undefined}
        >
          <HeroTile label="Directors" value={loading || loadingRecords ? "-" : records.length} sub={viewingYearLabel ? `Rotary year ${viewingYearLabel}` : "No year selected"} />
          <HeroTile label="Designations filled" value={loading || loadingRecords ? "-" : designationCount} sub={`Of ${designations.length} designations`} />
          <HeroTile label="With a photo" value={loading || loadingRecords ? "-" : withPhoto} sub={records.length ? `${records.length - withPhoto} without` : "Photos come from the member profile"} />
        </AgHero>

        {!loading && filterYears.length > 0 && (
          <SaToolbar>
            <SaYearSelect years={filterYears} value={selectedFilterYearId ? Number(selectedFilterYearId) : null} onChange={(id) => handleFilterYearChange(String(id))} />
            {records.length > 0 && (
              <SaSearch label="Filter" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Member name or designation" />
            )}
          </SaToolbar>
        )}

        {(loading || loadingRecords) && <ListPageSkeleton />}

        {!loading && !loadingRecords && filterYears.length === 0 && (
          <SaEmpty
            icon={RiTeamLine}
            title="No board of directors recorded"
            body="The club board for each Rotary year will be listed here with photos and designations, in the order members see it."
            action={canManage ? <BaseButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add the first director</BaseButton> : undefined}
          />
        )}

        {!loading && !loadingRecords && filteredRecords.length === 0 && records.length > 0 && searchQuery && (
          <SaEmpty
            title="No results found"
            body={`No board directors match "${searchQuery}".`}
            action={<BaseButton variant="secondary" onClick={() => setSearchQuery("")}>Clear filter</BaseButton>}
          />
        )}

        {!loading && !loadingRecords && selectedFilterYearId && records.length === 0 && filterYears.length > 0 && (
          <SaEmpty icon={RiTeamLine} title="No directors for this year" body={`No board directors are recorded for ${viewingYearLabel ?? "the selected year"}. Pick another year above.`} action={canManage ? <BaseButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add board director</BaseButton> : undefined} />
        )}

        {!loading && !loadingRecords && filteredRecords.length > 0 && (
          <SaTableCard title="Board members" hint={`${records.length} in ${viewingYearLabel ?? "the selected year"}`} label="Board of directors">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Member</th>
                <th scope="col" className={agTh}>Designation</th>
                {canManage && <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>}
                {canManage && <th scope="col" className={cx(agTh, "w-16 text-center")}>Order</th>}
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((rec) => {
                // Drag uses the row's index in the FULL records array, disabled while the filter is active.
                const recordsIdx = records.findIndex((r) => r.id === rec.id);
                const dragEnabled = canManage && !searchQuery;
                return (
                  <tr key={rec.id}>
                    <td className={agTd}>
                      <div className="flex min-w-[180px] items-center gap-3">
                        <SaThumb src={getPhotoUrl(rec.profilePhotoPath) || null} name={rec.memberName} />
                        <span className="text-body-semibold text-text-primary">{rec.memberName}</span>
                      </div>
                    </td>
                    <td className={agTd}><Chip variant="subtle" color="neutral">{rec.designationName}</Chip></td>
                    {canManage && (
                      <td className={agTd}>
                        <SaRowActions name={rec.memberName} onEdit={() => openEditDialog(rec)} onDelete={() => setDeleteTarget(rec)} />
                      </td>
                    )}
                    {canManage && (
                      <td
                        className={cx(agTd, "text-center")}
                        title={dragEnabled ? "Drag to reorder" : "Clear the filter to reorder"}
                        {...(dragEnabled ? dragProps(recordsIdx) : {})}
                      >
                        <GripVertical className={cx("inline-block h-4 w-4", dragEnabled ? "cursor-grab text-foreground-icon-secondary" : "cursor-not-allowed text-foreground-icon-tertiary")} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </SaTableCard>
        )}

        {/* Add/Edit Board Director Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingRecord ? "Edit Board Director" : "Add Board Director"}</DialogTitle>
              <DialogDescription>
                {editingRecord ? "Update the member, designation, or year." : "Select a member, designation, and rotary year."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Selected member display */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Member</Label>
                {selectedMemberId ? (
                  <div className="flex items-center gap-3 rounded-2lg border border-border-button-default bg-background-secondary-default p-3">
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                      {selectedMemberPhoto ? (
                        <Image src={getPhotoUrl(selectedMemberPhoto)} alt={selectedMemberName} fill className="object-cover" unoptimized />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-background-secondary-default text-primary">
                          <User className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <span className="flex-1 text-body-medium text-text-primary">{selectedMemberName}</span>
                    <Button variant="ghost" size="sm" onClick={() => { setSelectedMemberId(null); setSelectedMemberName(""); setSelectedMemberPhoto(null); }}>
                      Change
                    </Button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary" />
                    <Input
                      placeholder="Search club members..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      className="pl-9"
                      autoFocus
                    />
                    {searchLoading && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <RotaryLoader size="sm" />
                      </div>
                    )}
                    {showResults && memberResults.length > 0 && (
                      <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto rounded-2lg border border-border-button-default bg-background-primary-default">
                        {memberResults.map((m) => {
                          const photoUrl = getPhotoUrl(m.profilePhotoPath);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              className="flex items-center gap-3 w-full px-3 py-2 hover:bg-background-secondary-hover text-start"
                              onClick={() => handleSelectMember(m)}
                            >
                              <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                                {photoUrl ? (
                                  <Image src={photoUrl} alt={m.memberName} fill className="object-cover" unoptimized />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center bg-background-secondary-default text-primary">
                                    <User className="h-4 w-4" />
                                  </div>
                                )}
                              </div>
                              <span className="text-body-medium text-text-primary">{m.memberName}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {showResults && memberResults.length === 0 && memberSearch.trim() && !searchLoading && (
                      <div className="absolute z-10 mt-1 w-full rounded-2lg border border-border-button-default bg-background-primary-default p-3 text-sm text-text-tertiary">
                        No members found
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Designation dropdown */}
              <div className="flex flex-col gap-1.5">
                <Label>Designation</Label>
                <Select value={selectedDesignationId} onValueChange={setSelectedDesignationId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a designation" />
                  </SelectTrigger>
                  <SelectContent>
                    {designations.map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.designationName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isOtherDesignation && (
                  <div className="pt-2">
                    <Label>Designation name</Label>
                    <Input
                      placeholder="Enter the designation name"
                      value={customDesignation}
                      maxLength={150}
                      onChange={(e) => setCustomDesignation(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {/* Year dropdown — ALL years */}
              <div className="flex flex-col gap-1.5">
                <Label>Rotary Year</Label>
                <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a year" />
                  </SelectTrigger>
                  <SelectContent>
                    {allYears.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>
                        {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !selectedMemberId || !selectedDesignationId || !selectedYearId || (isOtherDesignation && !customDesignation.trim())}>
                {saving ? "Saving..." : editingRecord ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Board Director confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Board Director"
          description={
            <>
              Are you sure you want to delete the record for{" "}
              <span className="font-semibold text-text-primary">{deleteTarget?.memberName}</span> ({deleteTarget?.designationName}, {deleteTarget?.yearLabel})?
            </>
          }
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
