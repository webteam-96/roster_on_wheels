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
import { ClubBanner } from "@/types/banner";
import { RotaryYear } from "@/types/rotaryYear";
import { getClubBanners, createClubBanner, updateClubBanner, deleteClubBanner, uploadBannerImage, uploadBannerDocument, reorderClubBannersAll, getRotaryYears, getClubBannerAvailableYears, getClub, getPhotoUrl } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { fileNameOnly } from "@/lib/pathUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Label, Textarea, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, ImageIcon, AlertTriangle, Upload, X, GripVertical } from "@/components/icons";

import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import ImageCropDialog from "@/components/ImageCropDialog";
import DocumentOrLinkField from "@/components/website-data/DocumentOrLinkField";
import { useImageCropUpload } from "@/hooks/useImageCropUpload";
import { ListPageSkeleton } from "@/components/row/AppKit";

const BANNER_ASPECT = 16 / 5;
const BANNER_MAX_WIDTH = 1920;
// Banners render full-bleed (~1920 px) on the public site, so a narrower crop
// would be upscaled by the browser and look blurry. Rejected rather than stored.
const BANNER_MIN_WIDTH = 1200;

export default function BannerPhotosPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [banners, setBanners] = useState<ClubBanner[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  // Listing year filter is data-only (years that actually have banners); popup uses allYears.
  const [dataYears, setDataYears] = useState<{ id: number; yearLabel: string; isCurrent: boolean }[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingBanners, setLoadingBanners] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<ClubBanner | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [formImagePath, setFormImagePath] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formDocumentPath, setFormDocumentPath] = useState<string | undefined>(undefined);
  const [formDocumentName, setFormDocumentName] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");
  const [formYearId, setFormYearId] = useState<string>("");

  // Image crop state
  const bannerCrop = useImageCropUpload();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ClubBanner | null>(null);

  const canManage = isSuperAdmin || isAdmin;
  const activeCount = banners.filter((b) => b.isActive).length;

  const filteredBanners = banners.filter((banner) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (banner.description || "").toLowerCase().includes(q) ||
      (banner.isActive ? "active" : "inactive").includes(q)
    );
  });
  const isSearching = searchQuery.trim() !== "";
  const maxActive = 6;

  // Initial load
  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [clubData, years, dyears] = await Promise.all([
          getClub(clubId),
          getRotaryYears(),
          getClubBannerAvailableYears(clubId),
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

  // Fetch banners when year changes
  const fetchBanners = useCallback(async (yearId: number) => {
    setLoadingBanners(true);
    try {
      const data = await getClubBanners(clubId, yearId);
      setBanners(data);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load banners.");
    } finally {
      setLoadingBanners(false);
    }
  }, [clubId]);

  useEffect(() => {
    if (selectedYearId) {
      fetchBanners(Number(selectedYearId));
    } else {
      setBanners([]);
    }
  }, [selectedYearId, fetchBanners]);

  // After add/delete, refresh the data-only year list and keep a sensible selection.
  const reconcileDataYears = useCallback(async (preferYearId?: number) => {
    let dy: { id: number; yearLabel: string; isCurrent: boolean }[] = [];
    try { dy = await getClubBannerAvailableYears(clubId); } catch { return; }
    setDataYears(dy);
    if (preferYearId && dy.find((y) => y.id === preferYearId)) { setSelectedYearId(String(preferYearId)); fetchBanners(preferYearId); return; }
    if (dy.find((y) => String(y.id) === selectedYearId)) { fetchBanners(Number(selectedYearId)); return; }
    const cy = dy.find((y) => y.isCurrent) || dy[0];
    if (cy) setSelectedYearId(String(cy.id)); else { setSelectedYearId(""); setBanners([]); }
  }, [clubId, selectedYearId, fetchBanners]);

  const { dragProps } = useDragSort(banners, setBanners, async (ids) => {
    try { await reorderClubBannersAll(clubId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchBanners(Number(selectedYearId)); }
  });

  const currentYearId = allYears.find((y) => y.isCurrent)?.id;

  const openAddDialog = () => {
    setEditingBanner(null);
    setFormImagePath("");
    setFormDescription("");
    setFormDocumentPath(undefined);
    setFormDocumentName("");
    setFormLinkUrl("");
    setFormIsActive("1");
    // Default the popup year to the selected (data) year, else the current rotary year.
    setFormYearId(selectedYearId || (currentYearId ? String(currentYearId) : (allYears[0] ? String(allYears[0].id) : "")));
    setDialogOpen(true);
  };

  const openEditDialog = (banner: ClubBanner) => {
    setEditingBanner(banner);
    setFormImagePath(banner.bannerImagePath);
    setFormDescription(banner.description || "");
    setFormDocumentPath(banner.documentPath || undefined);
    setFormDocumentName(banner.documentPath ? banner.documentPath.split("/").pop() || "Document" : "");
    setFormLinkUrl(banner.linkUrl || "");
    setFormIsActive(banner.isActive ? "1" : "0");
    setFormYearId(String(banner.yearId));
    setDialogOpen(true);
  };

  const handleCropSave = async (blob: Blob) => {
    const cropped = await createImageBitmap(blob);
    if (cropped.width < BANNER_MIN_WIDTH) {
      setErrorMessage(
        `Cropped area is only ${cropped.width}×${cropped.height} pixels. ` +
        `Banners need at least ${BANNER_MIN_WIDTH} pixels wide for a clean (non-blurry) display. ` +
        "Please upload a larger source image (recommended: 1920×600 or larger) or zoom out before cropping."
      );
      return;
    }
    setUploading(true);
    try {
      const file = new File([blob], "banner.png", { type: "image/png" });
      const { path, url } = await uploadBannerImage(clubId, file);
      setFormImagePath(url || path);
      bannerCrop.cancel();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!formImagePath) { setErrorMessage("Please upload a banner image."); return; }
    if (!editingBanner && !formYearId) { setErrorMessage("Please select a rotary year."); return; }

    // Check active limit when creating or activating
    const isActivating = formIsActive === "1";
    if (isActivating) {
      const currentActiveCount = editingBanner
        ? banners.filter((b) => b.isActive && b.id !== editingBanner.id).length
        : activeCount;
      if (currentActiveCount >= maxActive) {
        setErrorMessage(`Maximum ${maxActive} active banners allowed per year.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (editingBanner) {
        await updateClubBanner(clubId, editingBanner.id, {
          bannerImagePath: fileNameOnly(formImagePath),
          documentPath: formDocumentPath || undefined,
          linkUrl: formLinkUrl.trim() || undefined,
          description: formDescription || undefined,
          sortOrder: editingBanner.sortOrder,
          isActive: isActivating,
        });
        setSuccessMessage("Banner updated successfully.");
      } else {
        const nextSort = banners.length > 0 ? Math.max(...banners.map(b => b.sortOrder)) + 1 : 1;
        await createClubBanner(clubId, {
          yearId: Number(formYearId),
          bannerImagePath: fileNameOnly(formImagePath),
          documentPath: formDocumentPath || undefined,
          linkUrl: formLinkUrl.trim() || undefined,
          description: formDescription || undefined,
          sortOrder: nextSort,
          isActive: isActivating,
        });
        setSuccessMessage("Banner added successfully.");
      }
      setDialogOpen(false);
      if (editingBanner) {
        fetchBanners(Number(selectedYearId));
      } else {
        // A new banner may have created the first data for its year — refresh + jump to it.
        await reconcileDataYears(Number(formYearId));
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save banner.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubBanner(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Banner deleted successfully.");
      // Deleting the last banner of a year removes it from the data-only filter.
      await reconcileDataYears();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete banner.");
    }
  };

  const handleToggleActive = async (banner: ClubBanner) => {
    if (!banner.isActive && activeCount >= maxActive) {
      setErrorMessage(`Maximum ${maxActive} active banners allowed per year.`);
      return;
    }
    try {
      await updateClubBanner(clubId, banner.id, {
        bannerImagePath: banner.bannerImagePath,
        // Send the link and document back too: the API stores what it is sent, so leaving them out cleared them.
        documentPath: banner.documentPath || undefined,
        linkUrl: banner.linkUrl || undefined,
        description: banner.description,
        sortOrder: banner.sortOrder,
        isActive: !banner.isActive,
      });
      setSuccessMessage(banner.isActive ? "Banner deactivated." : "Banner activated.");
      fetchBanners(Number(selectedYearId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update banner status.");
    }
  };

  const yearLabel = dataYears.find((y) => String(y.id) === selectedYearId)?.yearLabel;
  const rowActions = (banner: ClubBanner) => canManage ? (
    <SaRowActions name={banner.description || "banner"} onEdit={() => openEditDialog(banner)} onDelete={() => setDeleteTarget(banner)}>
      <IconButton size="small" icon={banner.isActive ? RiEyeOffLine : RiEyeLine} aria-label={banner.isActive ? "Deactivate banner" : "Activate banner"} onClick={() => handleToggleActive(banner)} />
    </SaRowActions>
  ) : null;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/website-data`} label="Back to website data" />
        {loading ? <ListPageSkeleton /> : (
          <AgHero
            chips={<>{yearLabel && <HeroChip dot={AG.gold}>RY {yearLabel}</HeroChip>}{clubName && <HeroChip>{clubName}</HeroChip>}</>}
            title="Banner photos"
            lead="The large photos at the top of the club website, per Rotary year. Drag rows to set the order."
            action={canManage ? <Button variant="onDark" onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add banner</Button> : undefined}
          >
            <HeroTile label="Banners" value={banners.length} sub={yearLabel ? `In ${yearLabel}` : "No year selected"} />
            <HeroTile label="Active" value={`${activeCount} of ${maxActive}`} sub="Shown on the website" />
            <HeroTile label="Inactive" value={banners.length - activeCount} sub="Kept, not shown" />
          </AgHero>
        )}

        {!loading && dataYears.length > 0 && (
          <SaToolbar>
            <SaYearSelect years={dataYears} value={selectedYearId ? Number(selectedYearId) : null} onChange={(id) => setSelectedYearId(String(id))} />
            {banners.length > 0 && <SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Search banners" />}
          </SaToolbar>
        )}

        {loadingBanners && <ListPageSkeleton />}

        {!loading && !loadingBanners && (dataYears.length === 0 || (selectedYearId && banners.length === 0)) && (
          <SaEmpty icon={ImageIcon} title="No banners yet"
            body={canManage ? "Banner photos run across the top of the club website. Add the first one, pick its Rotary year, and it appears here." : "No banners have been added yet."}
            action={canManage ? <Button onClick={openAddDialog} disabled={allYears.length === 0}><Plus className="h-4 w-4" />Add banner</Button> : undefined} />
        )}

        {!loading && !loadingBanners && banners.length > 0 && (
          filteredBanners.length === 0 && isSearching ? (
            <SaEmpty title="No matching banners" body={<>Nothing matches &quot;{searchQuery}&quot;. Clear the search to see every banner.</>} />
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:hidden">
                {filteredBanners.map((banner, idx) => {
                  const photoUrl = getPhotoUrl(banner.bannerImagePath);
                  return (
                    <AgCard key={banner.id} className="p-3!">
                      <div className="relative aspect-[16/5] w-full overflow-hidden rounded-lg bg-background-tertiary-default">
                        {photoUrl ? <Image src={photoUrl} alt={banner.description || "Banner"} fill className="object-cover" unoptimized />
                          : <div className="flex h-full w-full items-center justify-center text-foreground-icon-tertiary"><ImageIcon className="h-6 w-6" /></div>}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        {canManage && !isSearching && (
                          <span {...dragProps(idx)} className="text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="m-0 truncate text-body-medium text-text-primary">{banner.description || "No description"}</p>
                          <Badge variant={banner.isActive ? "default" : "secondary"} className="mt-1">{banner.isActive ? "Active" : "Inactive"}</Badge>
                        </div>
                        {rowActions(banner)}
                      </div>
                    </AgCard>
                  );
                })}
              </div>

              <div className="hidden sm:block">
                <SaTableCard title="Banners" hint={yearLabel ? `Rotary year ${yearLabel}, in website order` : undefined} label="Banners">
                  <thead><tr>
                    {canManage && !isSearching && <th className={cx(agTh, "w-10")}><span className="sr-only">Order</span></th>}
                    <th className={cx(agTh, "w-32")}>Photo</th>
                    <th className={agTh}>Description</th>
                    <th className={cx(agTh, "w-28")}>Status</th>
                    {canManage && <th className={cx(agTh, "w-36 text-end")}>Actions</th>}
                  </tr></thead>
                  <tbody>
                    {filteredBanners.map((banner, idx) => {
                      const photoUrl = getPhotoUrl(banner.bannerImagePath);
                      return (
                        <tr key={banner.id} className="hover:bg-background-secondary-default">
                          {canManage && !isSearching && (
                            <td className={agTd}><span {...dragProps(idx)} className="flex text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span></td>
                          )}
                          <td className={agTd}>
                            <div className="relative h-[36px] w-[112px] overflow-hidden rounded-md bg-background-tertiary-default">
                              {photoUrl ? <Image src={photoUrl} alt={banner.description || "Banner"} fill className="object-cover" unoptimized />
                                : <div className="flex h-full w-full items-center justify-center text-foreground-icon-tertiary"><ImageIcon className="h-4 w-4" /></div>}
                            </div>
                          </td>
                          <td className={cx(agTd, "text-text-secondary")}>{banner.description || "No description"}</td>
                          <td className={agTd}><Badge variant={banner.isActive ? "default" : "secondary"}>{banner.isActive ? "Active" : "Inactive"}</Badge></td>
                          {canManage && <td className={agTd}>{rowActions(banner)}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </SaTableCard>
              </div>
            </>
          )
        )}

        {/* Add/Edit Banner Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingBanner ? "Edit Banner" : "Add Banner"}</DialogTitle>
              <DialogDescription>
                {editingBanner ? "Update the banner details." : "Upload an image and fill in the details."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Banner Image */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Banner Image *</Label>
                {formImagePath ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-md border bg-background-tertiary-default">
                    <Image src={getPhotoUrl(formImagePath)} alt="Banner preview" fill className="object-cover" unoptimized />
                    <Button aria-label="Remove banner image"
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
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) bannerCrop.startCrop(f); e.target.value = ""; }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-24 w-full border-dashed"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <div className="flex flex-col items-center gap-1">
                        <Upload className="h-6 w-6 text-text-tertiary" />
                        <span className="text-sm text-text-tertiary">Click to upload image</span>
                      </div>
                    </Button>
                    <p className="text-xs text-text-tertiary mt-1.5">Allowed: JPG, JPEG, PNG, GIF, WEBP</p>
                    {bannerCrop.error && <p className="text-xs text-text-error-primary mt-1.5">{bannerCrop.error}</p>}
                  </div>
                )}
              </div>

              {/* Document or Link (optional) */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Document or Link (optional)</Label>
                <DocumentOrLinkField
                  value={{ documentPath: formDocumentPath, documentName: formDocumentName, linkUrl: formLinkUrl }}
                  onChange={(v) => { setFormDocumentPath(v.documentPath); setFormDocumentName(v.documentName); setFormLinkUrl(v.linkUrl); }}
                  uploadDocument={async (f) => (await uploadBannerDocument(clubId, f)).path}
                  onError={setErrorMessage}
                />
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Description <span className="text-text-tertiary text-xs">(max 500 chars)</span></Label>
                <Textarea
                  placeholder="Optional description for this banner"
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
              {!editingBanner && (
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
            <RequiredNote missing={[!formImagePath && "Banner Image"]} />
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !formImagePath}>
                {saving ? "Saving..." : editingBanner ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ImageCropDialog
          open={bannerCrop.open}
          imageSrc={bannerCrop.imageSrc}
          aspect={BANNER_ASPECT}
          maxOutputWidth={BANNER_MAX_WIDTH}
          minOutputWidth={BANNER_MIN_WIDTH}
          title="Crop Banner Image"
          saving={uploading}
          onCancel={bannerCrop.cancel}
          onSave={handleCropSave}
        />

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Banner"
          description={
            <>
              Are you sure you want to delete this banner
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
