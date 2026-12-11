"use client";
import { SaBack, SaEmpty, SaRowActions, SaSearch, SaTableCard, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { AG, AgCard, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiEyeLine, RiEyeOffLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import { ClubAdvertisement } from "@/types/advertisement";
import { RotaryYear } from "@/types/rotaryYear";
import { getClubAdvertisements, createClubAdvertisement, updateClubAdvertisement, deleteClubAdvertisement, uploadAdvertisementImage, uploadAdvertisementDocument, reorderClubAdvertisementsAll, getRotaryYears, getClubAdvertisementAvailableYears, getClub, getPhotoUrl } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { fileNameOnly } from "@/lib/pathUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Label, Textarea, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, ImageIcon, AlertTriangle, Upload, X, GripVertical, FileText } from "@/components/icons";

import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import ImageCropDialog from "@/components/ImageCropDialog";
import DocumentOrLinkField from "@/components/website-data/DocumentOrLinkField";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { ListPageSkeleton } from "@/components/row/AppKit";

// Ads are sponsor posters/flyers in many shapes, so the crop stays FREE-FORM
// (no locked aspect). Matches the upload validator's own 2560 px compression
// ceiling, so this never shrinks a realistic source.
const AD_MAX_WIDTH = 2560;

export default function AdvertisementsPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [advertisements, setAdvertisements] = useState<ClubAdvertisement[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  // Listing year filter is data-only (years that actually have advertisements); popup uses allYears.
  const [dataYears, setDataYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingAds, setLoadingAds] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<ClubAdvertisement | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [formImagePath, setFormImagePath] = useState("");
  const [formDocumentPath, setFormDocumentPath] = useState<string | undefined>(undefined);
  const [formDocumentName, setFormDocumentName] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");
  const [formYearId, setFormYearId] = useState<string>("");

  // Image crop state
  const adCrop = useImageCropUpload();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ClubAdvertisement | null>(null);

  const canManage = isSuperAdmin || isAdmin;
  const activeCount = advertisements.filter((a) => a.isActive).length;

  const filteredAdvertisements = advertisements.filter((ad) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (ad.description || "").toLowerCase().includes(q) ||
      (ad.isActive ? "active" : "inactive").includes(q)
    );
  });
  const isSearching = searchQuery.trim() !== "";
  const maxActive = 10;

  // Initial load
  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [clubData, years, dyears] = await Promise.all([
          getClub(clubId),
          getRotaryYears(),
          getClubAdvertisementAvailableYears(clubId),
        ]);
        setClubName(clubData.clubName);
        setAllYears(years);
        setDataYears(dyears);
        // Default to the current year if it has data, else the newest year that has data.
        const cy = dyears.find((y) => y.isCurrent) || dyears[0];
        if (cy) setSelectedYearId(String(cy.id));
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load data.");
      } finally {
        setLoading(false);
      }
    }
    fetchInitial();
  }, [clubId]);

  // Fetch advertisements when year changes
  const fetchAdvertisements = useCallback(async (yearId: number) => {
    setLoadingAds(true);
    try {
      const data = await getClubAdvertisements(clubId, yearId);
      setAdvertisements(data);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load advertisements.");
    } finally {
      setLoadingAds(false);
    }
  }, [clubId]);

  useEffect(() => {
    if (selectedYearId) {
      fetchAdvertisements(Number(selectedYearId));
    } else {
      setAdvertisements([]);
    }
  }, [selectedYearId, fetchAdvertisements]);

  // After add/delete, refresh the data-only year list and keep a sensible selection.
  const reconcileDataYears = useCallback(async (preferYearId?: number) => {
    let dy: { id: number; yearLabel: string; isCurrent: boolean }[] = [];
    try { dy = await getClubAdvertisementAvailableYears(clubId); } catch { return; }
    setDataYears(dy);
    if (preferYearId && dy.find((y) => y.id === preferYearId)) { setSelectedYearId(String(preferYearId)); fetchAdvertisements(preferYearId); return; }
    if (dy.find((y) => String(y.id) === selectedYearId)) { fetchAdvertisements(Number(selectedYearId)); return; }
    const cy = dy.find((y) => y.isCurrent) || dy[0];
    if (cy) setSelectedYearId(String(cy.id)); else { setSelectedYearId(""); setAdvertisements([]); }
  }, [clubId, selectedYearId, fetchAdvertisements]);

  const { dragProps } = useDragSort(advertisements, setAdvertisements, async (ids) => {
    try { await reorderClubAdvertisementsAll(clubId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchAdvertisements(Number(selectedYearId)); }
  });

  const currentYearId = allYears.find((y) => y.isCurrent)?.id;

  const openAddDialog = () => {
    setEditingAd(null);
    setFormImagePath("");
    setFormDocumentPath(undefined);
    setFormDocumentName("");
    setFormLinkUrl("");
    setFormDescription("");
    setFormIsActive("1");
    // Default the popup year to the selected (data) year, else the current rotary year.
    setFormYearId(selectedYearId || (currentYearId ? String(currentYearId) : (allYears[0] ? String(allYears[0].id) : "")));
    setDialogOpen(true);
  };

  const openEditDialog = (ad: ClubAdvertisement) => {
    setEditingAd(ad);
    setFormImagePath(ad.advertisementImagePath);
    setFormDocumentPath(ad.documentPath || undefined);
    setFormDocumentName(ad.documentPath ? ad.documentPath.split("/").pop() || "Document" : "");
    setFormLinkUrl(ad.linkUrl || "");
    setFormDescription(ad.description || "");
    setFormIsActive(ad.isActive ? "1" : "0");
    setFormYearId(String(ad.yearId));
    setDialogOpen(true);
  };

  const handleCropSave = async (blob: Blob) => {
    setUploading(true);
    try {
      const file = new File([blob], "advertisement.png", { type: "image/png" });
      const { path, url } = await uploadAdvertisementImage(clubId, file);
      setFormImagePath(url || path);
      adCrop.cancel();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };

  const handleDocumentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploadingDoc(true);
    try {
      const { path } = await uploadAdvertisementDocument(clubId, file);
      setFormDocumentPath(path);
      setFormDocumentName(file.name);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to upload document.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSave = async () => {
    if (!formImagePath) { setErrorMessage("Please upload an advertisement image."); return; }
    if (!editingAd && !formYearId) { setErrorMessage("Please select a rotary year."); return; }

    const isActivating = formIsActive === "1";
    if (isActivating) {
      const currentActiveCount = editingAd
        ? advertisements.filter((a) => a.isActive && a.id !== editingAd.id).length
        : activeCount;
      if (currentActiveCount >= maxActive) {
        setErrorMessage(`Maximum ${maxActive} active advertisements allowed per year.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (editingAd) {
        await updateClubAdvertisement(clubId, editingAd.id, {
          advertisementImagePath: fileNameOnly(formImagePath),
          documentPath: formDocumentPath || undefined,
          linkUrl: formLinkUrl.trim() || undefined,
          description: formDescription || undefined,
          sortOrder: editingAd.sortOrder,
          isActive: isActivating,
        });
        setSuccessMessage("Advertisement updated successfully.");
      } else {
        const nextSort = advertisements.length > 0 ? Math.max(...advertisements.map((a) => a.sortOrder)) + 1 : 1;
        await createClubAdvertisement(clubId, {
          yearId: Number(formYearId),
          advertisementImagePath: fileNameOnly(formImagePath),
          documentPath: formDocumentPath || undefined,
          linkUrl: formLinkUrl.trim() || undefined,
          description: formDescription || undefined,
          sortOrder: nextSort,
          isActive: isActivating,
        });
        setSuccessMessage("Advertisement added successfully.");
      }
      setDialogOpen(false);
      if (editingAd) {
        fetchAdvertisements(Number(selectedYearId));
      } else {
        // A new advertisement may have created the first data for its year — refresh + jump to it.
        await reconcileDataYears(Number(formYearId));
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save advertisement.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubAdvertisement(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Advertisement deleted successfully.");
      // Deleting the last advertisement of a year removes it from the data-only filter.
      await reconcileDataYears();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete advertisement.");
    }
  };

  const handleToggleActive = async (ad: ClubAdvertisement) => {
    if (!ad.isActive && activeCount >= maxActive) {
      setErrorMessage(`Maximum ${maxActive} active advertisements allowed per year.`);
      return;
    }
    try {
      await updateClubAdvertisement(clubId, ad.id, {
        advertisementImagePath: ad.advertisementImagePath,
        documentPath: ad.documentPath || undefined,
        // The link too: the API stores what it is sent, so leaving it out cleared it.
        linkUrl: ad.linkUrl || undefined,
        description: ad.description,
        sortOrder: ad.sortOrder,
        isActive: !ad.isActive,
      });
      setSuccessMessage(ad.isActive ? "Advertisement deactivated." : "Advertisement activated.");
      fetchAdvertisements(Number(selectedYearId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update advertisement status.");
    }
  };

  const handleViewDocument = (docPath: string) => {
    const url = getPhotoUrl(docPath);
    if (url) window.open(url, "_blank");
  };

  const yearLabel = dataYears.find((y) => String(y.id) === selectedYearId)?.yearLabel;
  const rowActions = (ad: ClubAdvertisement) => canManage ? (
    <SaRowActions name={ad.description || "advertisement"} onEdit={() => openEditDialog(ad)} onDelete={() => setDeleteTarget(ad)}>
      <IconButton size="small" icon={ad.isActive ? RiEyeOffLine : RiEyeLine} aria-label={ad.isActive ? "Deactivate advertisement" : "Activate advertisement"} onClick={() => handleToggleActive(ad)} />
    </SaRowActions>
  ) : null;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/website-data`} label="Back to website data" />
        {loading ? <ListPageSkeleton /> : (
          <AgHero
            chips={<>{yearLabel && <HeroChip dot={AG.gold}>RY {yearLabel}</HeroChip>}{clubName && <HeroChip>{clubName}</HeroChip>}</>}
            title="Advertisements"
            lead="Sponsor and partner adverts shown on the club website, per Rotary year. Drag rows to set the order."
            action={canManage ? <Button variant="onDark" onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add advertisement</Button> : undefined}
          >
            <HeroTile label="Adverts" value={advertisements.length} sub={yearLabel ? `In ${yearLabel}` : "No year selected"} />
            <HeroTile label="Active" value={`${activeCount} of ${maxActive}`} sub="Shown on the website" />
            <HeroTile label="Inactive" value={advertisements.length - activeCount} sub="Kept, not shown" />
          </AgHero>
        )}

        {!loading && dataYears.length > 0 && (
          <SaToolbar>
            <SaYearSelect years={dataYears} value={selectedYearId ? Number(selectedYearId) : null} onChange={(id) => setSelectedYearId(String(id))} />
            {advertisements.length > 0 && <SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Search advertisements" />}
          </SaToolbar>
        )}

        {loadingAds && <ListPageSkeleton />}

        {!loading && !loadingAds && (dataYears.length === 0 || (selectedYearId && advertisements.length === 0)) && (
          <SaEmpty icon={ImageIcon} title="No advertisements yet"
            body={canManage ? "Sponsor and partner adverts appear on the club website. Add the first one, pick its Rotary year, and it appears here." : "No advertisements have been added yet."}
            action={canManage ? <Button onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add advertisement</Button> : undefined} />
        )}

        {!loading && !loadingAds && advertisements.length > 0 && (
          filteredAdvertisements.length === 0 && isSearching ? (
            <SaEmpty title="No matching advertisements" body={<>Nothing matches &quot;{searchQuery}&quot;. Clear the search to see every ad.</>} />
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:hidden">
                {filteredAdvertisements.map((ad, idx) => {
                  const photoUrl = getPhotoUrl(ad.advertisementImagePath);
                  return (
                    <AgCard key={ad.id} className="p-3!">
                      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-background-tertiary-default">
                        {photoUrl ? <Image src={photoUrl} alt={ad.description || "Advertisement"} fill className="object-cover" unoptimized />
                          : <div className="flex h-full w-full items-center justify-center text-foreground-icon-tertiary"><ImageIcon className="h-6 w-6" /></div>}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        {canManage && !isSearching && (
                          <span {...dragProps(idx)} className="text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="m-0 truncate text-body-medium text-text-primary">{ad.description || "No description"}</p>
                          <Badge variant={ad.isActive ? "default" : "secondary"} className="mt-1">{ad.isActive ? "Active" : "Inactive"}</Badge>
                        </div>
                        {rowActions(ad)}
                      </div>
                    </AgCard>
                  );
                })}
              </div>

              <div className="hidden sm:block">
                <SaTableCard title="Advertisements" hint={yearLabel ? `Rotary year ${yearLabel}, in website order` : undefined} label="Advertisements">
                  <thead><tr>
                    {canManage && !isSearching && <th className={cx(agTh, "w-10")}><span className="sr-only">Order</span></th>}
                    <th className={cx(agTh, "w-32")}>Photo</th>
                    <th className={agTh}>Description</th>
                    <th className={cx(agTh, "w-28")}>Document</th>
                    <th className={cx(agTh, "w-28")}>Status</th>
                    {canManage && <th className={cx(agTh, "w-36 text-end")}>Actions</th>}
                  </tr></thead>
                  <tbody>
                    {filteredAdvertisements.map((ad, idx) => {
                      const photoUrl = getPhotoUrl(ad.advertisementImagePath);
                      return (
                        <tr key={ad.id} className="hover:bg-background-secondary-default">
                          {canManage && !isSearching && (
                            <td className={agTd}><span {...dragProps(idx)} className="flex text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span></td>
                          )}
                          <td className={agTd}>
                            <div className="relative h-[45px] w-[80px] overflow-hidden rounded-md bg-background-tertiary-default">
                              {photoUrl ? <Image src={photoUrl} alt={ad.description || "Advertisement"} fill className="object-cover" unoptimized />
                                : <div className="flex h-full w-full items-center justify-center text-foreground-icon-tertiary"><ImageIcon className="h-4 w-4" /></div>}
                            </div>
                          </td>
                          <td className={cx(agTd, "text-text-secondary")}>{ad.description || "No description"}</td>
                          <td className={agTd}>{ad.documentPath ? (
                            <Button variant="link" size="sm" onClick={() => handleViewDocument(ad.documentPath!)}><FileText className="h-3.5 w-3.5" />View</Button>
                          ) : <span className="text-text-tertiary">None</span>}</td>
                          <td className={agTd}><Badge variant={ad.isActive ? "default" : "secondary"}>{ad.isActive ? "Active" : "Inactive"}</Badge></td>
                          {canManage && <td className={agTd}>{rowActions(ad)}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </SaTableCard>
              </div>
            </>
          )
        )}

        {/* Add/Edit Advertisement Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingAd ? "Edit Advertisement" : "Add Advertisement"}</DialogTitle>
              <DialogDescription>
                {editingAd ? "Update the advertisement details." : "Upload an image and fill in the details."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Advertisement Image */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Advertisement Image *</Label>
                {formImagePath ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-md border bg-background-tertiary-default">
                    <Image src={getPhotoUrl(formImagePath)} alt="Advertisement preview" fill className="object-cover" unoptimized />
                    <Button aria-label="Remove image"
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 h-7 w-7"
                      onClick={() => setFormImagePath("")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.gif,.webp"
                      className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) adCrop.startCrop(f); e.target.value = ""; }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-24 border-dashed"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <div className="flex flex-col items-center gap-1">
                        <Upload className="h-6 w-6 text-text-tertiary" />
                        <span className="text-sm text-text-tertiary">Click to upload image</span>
                      </div>
                    </Button>
                    <p className="text-xs text-text-tertiary mt-1.5">Allowed: JPG, JPEG, PNG, GIF, WEBP</p>
                    {adCrop.error && <p className="text-xs text-text-error-primary mt-1.5">{adCrop.error}</p>}
                  </div>
                )}
              </div>

              {/* Document Upload */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Document or Link (optional)</Label>
                <DocumentOrLinkField
                  value={{ documentPath: formDocumentPath, documentName: formDocumentName, linkUrl: formLinkUrl }}
                  onChange={(v) => { setFormDocumentPath(v.documentPath); setFormDocumentName(v.documentName); setFormLinkUrl(v.linkUrl); }}
                  uploadDocument={async (f) => (await uploadAdvertisementDocument(clubId, f)).path}
                  onError={setErrorMessage}
                />
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Description <span className="text-text-tertiary text-xs">(max 500 chars)</span></Label>
                <Textarea
                  placeholder="Optional description for this advertisement"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value.slice(0, 500))}
                  rows={2}
                  maxLength={500}
                />
                <p className="m-0 text-end text-caption-1-regular tabular-nums text-text-tertiary">{formDescription.length}/500</p>
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1.5">
                <Label>Status</Label>
                <Select value={formIsActive} onValueChange={setFormIsActive}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Active</SelectItem>
                    <SelectItem value="0">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Rotary Year — only in Add mode */}
              {!editingAd && (
                <div className="flex flex-col gap-1.5">
                  <Label>Rotary Year</Label>
                  <Select value={formYearId} onValueChange={setFormYearId}>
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
              )}
            </div>
            <RequiredNote missing={[!formImagePath && "Advertisement Image"]} />
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !formImagePath}>
                {saving ? "Saving..." : editingAd ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Image Crop Dialog */}
        <ImageCropDialog
          open={adCrop.open}
          imageSrc={adCrop.imageSrc}
          maxOutputWidth={AD_MAX_WIDTH}
          allowOrientation
          title="Crop Advertisement Image"
          saving={uploading}
          onCancel={adCrop.cancel}
          onSave={handleCropSave}
        />

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Advertisement"
          description={
            <>
              Are you sure you want to delete this advertisement
              {deleteTarget?.description ? (
                <> &mdash; <span className="font-semibold text-text-primary">{deleteTarget.description}</span></>
              ) : null}
              ? This action cannot be undone.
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
