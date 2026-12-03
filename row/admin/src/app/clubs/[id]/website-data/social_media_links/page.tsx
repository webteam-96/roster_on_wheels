"use client";
import { SaBack, SaEmpty, SaRowActions, SaSearch, SaTableCard, SaToolbar } from "@/components/sa/SaModuleKit";
import { AgCard, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiExternalLinkLine, RiEyeLine, RiEyeOffLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { ClubSocialLink } from "@/types/socialLink";
import { SOCIAL_PLATFORMS } from "@/types/socialLink";
import { getClubSocialLinks, createClubSocialLink, updateClubSocialLink, deleteClubSocialLink, reorderClubSocialLinksAll, getClub } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Input, Label, Badge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Plus, AlertTriangle, Share2, GripVertical } from "@/components/icons";

import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton } from "@/components/row/AppKit";

function getPlatformLabel(value: string): string {
  return SOCIAL_PLATFORMS.find((p) => p.value === value)?.label || value;
}

function getPlatformIcon(platform: string) {
  // Neutral initial mark; brand colours are not used (one brand colour plus neutrals).
  const initial = getPlatformLabel(platform).charAt(0).toUpperCase();
  return (
    <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-background-tertiary-default text-caption-1-semibold text-text-secondary">
      {initial}
    </span>
  );
}

export default function SocialLinksPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [links, setLinks] = useState<ClubSocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ClubSocialLink | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [formPlatform, setFormPlatform] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<ClubSocialLink | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  const filteredLinks = links.filter((link) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      getPlatformLabel(link.platform).toLowerCase().includes(q) ||
      link.linkUrl.toLowerCase().includes(q) ||
      (link.isActive ? "active" : "inactive").includes(q)
    );
  });
  const isSearching = searchQuery.trim() !== "";

  // Fetch links
  const fetchLinks = useCallback(async () => {
    setLoadingLinks(true);
    try {
      const data = await getClubSocialLinks(clubId);
      setLinks(data);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load social links.");
    } finally {
      setLoadingLinks(false);
    }
  }, [clubId]);

  // Initial load
  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const clubData = await getClub(clubId);
        setClubName(clubData.clubName);
        await fetchLinks();
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load data.");
      } finally {
        setLoading(false);
      }
    }
    fetchInitial();
  }, [clubId, fetchLinks]);

  const { dragProps } = useDragSort(links, setLinks, async (ids) => {
    try { await reorderClubSocialLinksAll(clubId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchLinks(); }
  });

  const openAddDialog = () => {
    setEditingLink(null);
    setFormPlatform("");
    setFormLinkUrl("");
    setFormIsActive("1");
    setDialogOpen(true);
  };

  const openEditDialog = (link: ClubSocialLink) => {
    setEditingLink(link);
    setFormPlatform(link.platform);
    setFormLinkUrl(link.linkUrl);
    setFormIsActive(link.isActive ? "1" : "0");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formPlatform) { setErrorMessage("Please select a social media platform."); return; }
    if (!formLinkUrl.trim()) { setErrorMessage("Please enter the link URL."); return; }

    setSaving(true);
    try {
      if (editingLink) {
        await updateClubSocialLink(clubId, editingLink.id, {
          platform: formPlatform,
          linkUrl: formLinkUrl.trim(),
          sortOrder: editingLink.sortOrder,
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Social link updated successfully.");
      } else {
        const nextSort = links.length > 0 ? Math.max(...links.map((l) => l.sortOrder)) + 1 : 1;
        await createClubSocialLink(clubId, {
          platform: formPlatform,
          linkUrl: formLinkUrl.trim(),
          sortOrder: nextSort,
          isActive: formIsActive === "1",
        });
        setSuccessMessage("Social link added successfully.");
      }
      setDialogOpen(false);
      fetchLinks();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save social link.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteClubSocialLink(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Social link deleted successfully.");
      fetchLinks();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete social link.");
    }
  };

  const handleToggleActive = async (link: ClubSocialLink) => {
    try {
      await updateClubSocialLink(clubId, link.id, {
        platform: link.platform,
        linkUrl: link.linkUrl,
        sortOrder: link.sortOrder,
        isActive: !link.isActive,
      });
      setSuccessMessage(link.isActive ? "Social link deactivated." : "Social link activated.");
      fetchLinks();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update social link status.");
    }
  };

  const handleOpenLink = (url: string) => {
    let finalUrl = url;
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = "https://" + finalUrl;
    }
    window.open(finalUrl, "_blank");
  };

  const activeCount = links.filter((l) => l.isActive).length;
  const rowActions = (link: ClubSocialLink) => (
    <SaRowActions name={getPlatformLabel(link.platform)} onEdit={canManage ? () => openEditDialog(link) : undefined} onDelete={canManage ? () => setDeleteTarget(link) : undefined}>
      <IconButton size="small" icon={RiExternalLinkLine} aria-label={`Open ${getPlatformLabel(link.platform)} link`} onClick={() => handleOpenLink(link.linkUrl)} />
      {canManage && <IconButton size="small" icon={link.isActive ? RiEyeOffLine : RiEyeLine} aria-label={link.isActive ? "Deactivate link" : "Activate link"} onClick={() => handleToggleActive(link)} />}
    </SaRowActions>
  );

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/website-data`} label="Back to website data" />
        {loading ? <ListPageSkeleton /> : (
          <AgHero
            chips={clubName ? <HeroChip>{clubName}</HeroChip> : null}
            title="Social media links"
            lead="The club's social profiles, linked from the website footer. Drag rows to set the order."
            action={canManage ? <Button variant="onDark" onClick={openAddDialog}><Plus className="h-4 w-4" />Add link</Button> : undefined}
          >
            <HeroTile label="Links" value={links.length} />
            <HeroTile label="Active" value={activeCount} sub="Shown on the website" />
            <HeroTile label="Inactive" value={links.length - activeCount} sub="Kept, not shown" />
          </AgHero>
        )}

        {!loading && !loadingLinks && links.length > 0 && (
          <SaToolbar>
            <SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Search social links" />
          </SaToolbar>
        )}

        {loadingLinks && <ListPageSkeleton />}

        {!loading && !loadingLinks && links.length === 0 && (
          <SaEmpty icon={Share2} title="No social media links yet"
            body={canManage ? "Links to the club's Facebook, Instagram, LinkedIn and other profiles show in the website footer. Add the first one." : "No social media links have been added yet."}
            action={canManage ? <Button onClick={openAddDialog}><Plus className="h-4 w-4" />Add link</Button> : undefined} />
        )}

        {!loading && !loadingLinks && links.length > 0 && (
          filteredLinks.length === 0 && isSearching ? (
            <SaEmpty title="No matching links" body={<>Nothing matches &quot;{searchQuery}&quot;. Clear the search to see every link.</>} />
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:hidden">
                {filteredLinks.map((link, idx) => (
                  <AgCard key={link.id} className="p-4!">
                    <div className="flex items-center gap-3">
                      {canManage && !isSearching && (
                        <span {...dragProps(idx)} className="text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span>
                      )}
                      {getPlatformIcon(link.platform)}
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-body-medium text-text-primary">{getPlatformLabel(link.platform)}</p>
                        <p className="m-0 truncate text-caption-1-regular text-text-tertiary">{link.linkUrl}</p>
                      </div>
                      <Badge variant={link.isActive ? "default" : "secondary"}>{link.isActive ? "Active" : "Inactive"}</Badge>
                    </div>
                    <div className="mt-3 border-t border-separator-border pt-3">{rowActions(link)}</div>
                  </AgCard>
                ))}
              </div>

              <div className="hidden sm:block">
                <SaTableCard title="Profiles" hint="In footer order" label="Social media links">
                  <thead><tr>
                    {canManage && !isSearching && <th className={cx(agTh, "w-10")}><span className="sr-only">Order</span></th>}
                    <th className={agTh}>Platform</th>
                    <th className={agTh}>Link</th>
                    <th className={cx(agTh, "w-28")}>Status</th>
                    <th className={cx(agTh, "w-44 text-end")}>Actions</th>
                  </tr></thead>
                  <tbody>
                    {filteredLinks.map((link, idx) => (
                      <tr key={link.id} className="hover:bg-background-secondary-default">
                        {canManage && !isSearching && (
                          <td className={agTd}><span {...dragProps(idx)} className="flex text-foreground-icon-tertiary" title="Drag to reorder"><GripVertical className="h-4 w-4 cursor-grab" /></span></td>
                        )}
                        <td className={agTd}><span className="flex items-center gap-3">{getPlatformIcon(link.platform)}{getPlatformLabel(link.platform)}</span></td>
                        <td className={cx(agTd, "max-w-[420px]")}><span className="block truncate text-text-secondary">{link.linkUrl}</span></td>
                        <td className={agTd}><Badge variant={link.isActive ? "default" : "secondary"}>{link.isActive ? "Active" : "Inactive"}</Badge></td>
                        <td className={agTd}>{rowActions(link)}</td>
                      </tr>
                    ))}
                  </tbody>
                </SaTableCard>
              </div>
            </>
          )
        )}

        {/* Add/Edit Social Link Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingLink ? "Edit Social Link" : "Add Social Link"}</DialogTitle>
              <DialogDescription>
                {editingLink ? "Update the social media link details." : "Select a platform and enter the link URL."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Platform */}
              <div className="flex flex-col gap-1.5">
                <Label>Social Media Platform *</Label>
                <Select value={formPlatform} onValueChange={setFormPlatform}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a platform" />
                  </SelectTrigger>
                  <SelectContent>
                    {SOCIAL_PLATFORMS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Link URL */}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label>Link URL *</Label>
                <Input
                  placeholder="https://..."
                  value={formLinkUrl}
                  onChange={(e) => setFormLinkUrl(e.target.value)}
                />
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

            </div>
            <RequiredNote missing={[!formPlatform && "Social Media Platform", !formLinkUrl.trim() && "Link URL"]} />
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || !formPlatform || !formLinkUrl.trim()}>
                {saving ? "Saving..." : editingLink ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Social Link"
          description={
            <>
              Are you sure you want to delete the <span className="font-semibold text-text-primary">{deleteTarget ? getPlatformLabel(deleteTarget.platform) : ""}</span> link? This action cannot be undone.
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
