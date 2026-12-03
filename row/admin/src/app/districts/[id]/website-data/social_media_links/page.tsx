"use client";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import RequiredNote from "@/components/form/RequiredNote";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { SOCIAL_PLATFORMS } from "@/types/socialLink";
import { getDistrictSocialLinks, createDistrictSocialLink, updateDistrictSocialLink, deleteDistrictSocialLink, reorderDistrictSocialLinksAll, getDistrict } from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { Pencil, Trash2, MoreHorizontal, AlertTriangle, Eye, EyeOff, ExternalLink, GripVertical } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import SearchBox from "@/components/SearchBox";
import { AgPage } from "@/components/ag/AgUi";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

function getPlatformLabel(value: string): string {
  return SOCIAL_PLATFORMS.find((p) => p.value === value)?.label || value;
}

function getPlatformIcon(platform: string) {
  const colors: Record<string, string> = {
    facebook: "bg-button-primary", instagram: "bg-[#A9C6EA]",
    twitter: "bg-black", linkedin: "bg-blue-700", youtube: "bg-button-danger",
    threads: "bg-black", googleplus: "bg-status-rose-background0", website: "bg-gray-600",
  };
  const bg = colors[platform] || "bg-primary";
  const initial = getPlatformLabel(platform).charAt(0).toUpperCase();
  return (<div className={`h-8 w-8 rounded-full ${bg} flex items-center justify-center text-white text-xs font-bold shrink-0`}>{initial}</div>);
}

interface SocialLinkItem {
  id: number;
  platform: string;
  linkUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export default function DistrictSocialLinksPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [districtNumber, setDistrictNumber] = useState("");
  const [links, setLinks] = useState<SocialLinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<SocialLinkItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [formPlatform, setFormPlatform] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formIsActive, setFormIsActive] = useState("1");

  const [deleteTarget, setDeleteTarget] = useState<SocialLinkItem | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  const filteredLinks = links.filter((link) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return getPlatformLabel(link.platform).toLowerCase().includes(q) || link.linkUrl.toLowerCase().includes(q) || (link.isActive ? "active" : "inactive").includes(q);
  });
  const isSearching = searchQuery.trim() !== "";

  const fetchLinks = useCallback(async () => {
    setLoadingLinks(true);
    try { const data = await getDistrictSocialLinks(districtId); setLinks(data); }
    catch { setErrorMessage("Failed to load social links."); }
    finally { setLoadingLinks(false); }
  }, [districtId]);

  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const districtData = await getDistrict(districtId);
        setDistrictNumber(districtData.districtNumber);
        await fetchLinks();
      } catch { setErrorMessage("Failed to load data."); } finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId, fetchLinks]);

  const { dragProps } = useDragSort(links, setLinks, async (ids) => {
    try { await reorderDistrictSocialLinksAll(districtId, ids); }
    catch { setErrorMessage("Failed to save order."); fetchLinks(); }
  });

  const openAddDialog = () => {
    setEditingLink(null); setFormPlatform(""); setFormLinkUrl(""); setFormIsActive("1"); setDialogOpen(true);
  };

  const openEditDialog = (link: SocialLinkItem) => {
    setEditingLink(link); setFormPlatform(link.platform); setFormLinkUrl(link.linkUrl); setFormIsActive(link.isActive ? "1" : "0"); setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formPlatform) { setErrorMessage("Please select a social media platform."); return; }
    if (!formLinkUrl.trim()) { setErrorMessage("Please enter the link URL."); return; }
    setSaving(true);
    try {
      if (editingLink) {
        await updateDistrictSocialLink(districtId, editingLink.id, { platform: formPlatform, linkUrl: formLinkUrl.trim(), sortOrder: editingLink.sortOrder, isActive: formIsActive === "1" });
        setSuccessMessage("Social link updated successfully.");
      } else {
        const nextSort = links.length > 0 ? Math.max(...links.map((l) => l.sortOrder)) + 1 : 1;
        await createDistrictSocialLink(districtId, { platform: formPlatform, linkUrl: formLinkUrl.trim(), sortOrder: nextSort, isActive: formIsActive === "1" });
        setSuccessMessage("Social link added successfully.");
      }
      setDialogOpen(false); fetchLinks();
    } catch { setErrorMessage("Failed to save social link."); } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteDistrictSocialLink(districtId, deleteTarget.id); setDeleteTarget(null); setSuccessMessage("Social link deleted successfully."); fetchLinks(); }
    catch { setDeleteTarget(null); setErrorMessage("Failed to delete social link."); }
  };

  const handleToggleActive = async (link: SocialLinkItem) => {
    try {
      await updateDistrictSocialLink(districtId, link.id, { platform: link.platform, linkUrl: link.linkUrl, sortOrder: link.sortOrder, isActive: !link.isActive });
      setSuccessMessage(link.isActive ? "Social link deactivated." : "Social link activated."); fetchLinks();
    } catch { setErrorMessage("Failed to update social link status."); }
  };

  const handleOpenLink = (url: string) => { let finalUrl = url; if (!/^https?:\/\//i.test(finalUrl)) finalUrl = "https://" + finalUrl; window.open(finalUrl, "_blank"); };

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtNumber ? `District ${districtNumber}` : "District"}</HeroChip><HeroChip>District website</HeroChip></>}
          title="Social media links"
          lead="The social network links shown in the website header and footer. Drag to set the order."
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href={`/districts/${districtId}/website-data`} variant="secondary" size="small">Back</AgButtonLink>{canManage && <AgButton size="small" onClick={openAddDialog}>Add link</AgButton>}</div>}
        >
          <HeroTile label="Links" value={loading || loadingLinks ? "..." : links.length} sub="on the website" />
          <HeroTile label="Active" value={loading || loadingLinks ? "..." : links.filter((l) => l.isActive).length} sub="shown to visitors" />
          <HeroTile label="Platforms" value={loading || loadingLinks ? "..." : new Set(links.map((l) => l.platform)).size} sub="different networks" />
        </AgHero>

        {loading && (<ListSkeleton />)}

        {!loading && !loadingLinks && links.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Badge variant="secondary">{links.length} Link{links.length !== 1 ? "s" : ""}</Badge>
            {!loadingLinks && links.length > 0 && <SearchBox value={searchQuery} onChange={setSearchQuery} className="w-full sm:ml-auto sm:w-64" placeholder="Search social links..." />}
          </div>
        )}

        {loadingLinks && (<ListSkeleton />)}

        {!loading && !loadingLinks && links.length === 0 && (
          <EmptyCard title="No social media links yet" text={<>{canManage ? 'Click "Add Link" to add your first social media link.' : "No social media links have been added yet."}</>} />
        )}

        {!loading && !loadingLinks && links.length > 0 && (
          <>
            {filteredLinks.length === 0 && searchQuery.trim() !== "" ? (
              <p className="text-muted-foreground text-sm py-8 text-center">No results found for &quot;{searchQuery}&quot;</p>
            ) : (
            <>
            <div className="block sm:hidden space-y-3">
              {filteredLinks.map((link, idx) => (
                <Card key={link.id} className="border-primary/20">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      {canManage && !isSearching && (
                        <div {...dragProps(idx)} className="text-muted-foreground shrink-0" title="Drag to reorder">
                          <GripVertical className="h-4 w-4 cursor-grab" />
                        </div>
                      )}
                      {getPlatformIcon(link.platform)}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">{getPlatformLabel(link.platform)}</p>
                        <p className="text-xs text-muted-foreground truncate">{link.linkUrl}</p>
                        <Badge variant={link.isActive ? "default" : "secondary"} className="mt-1">{link.isActive ? "Active" : "Inactive"}</Badge>
                      </div>
                      {canManage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditDialog(link)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleOpenLink(link.linkUrl)}><ExternalLink className="mr-2 h-4 w-4" />Open Link</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleToggleActive(link)}>{link.isActive ? (<><EyeOff className="mr-2 h-4 w-4" />Deactivate</>) : (<><Eye className="mr-2 h-4 w-4" />Activate</>)}</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(link)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="hidden sm:block rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-background-secondary-default hover:bg-background-secondary-default">
                    <TableHead className="w-12"></TableHead>
                    <TableHead className="text-body-medium font-normal text-text-tertiary">Platform</TableHead>
                    <TableHead className="text-body-medium font-normal text-text-tertiary">Link URL</TableHead>
                    <TableHead className="w-24 text-body-medium font-normal text-text-tertiary">Status</TableHead>
                    {canManage && <TableHead className="w-12"></TableHead>}
                    {canManage && <TableHead className="w-20 text-body-medium font-normal text-text-tertiary text-center">Sorting</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLinks.map((link, idx) => (
                    <TableRow key={link.id} className="hover:bg-primary/5 transition-colors">
                      <TableCell>{getPlatformIcon(link.platform)}</TableCell>
                      <TableCell className="font-medium">{getPlatformLabel(link.platform)}</TableCell>
                      <TableCell><button onClick={() => handleOpenLink(link.linkUrl)} className="text-primary hover:underline text-sm truncate block max-w-xs text-left">{link.linkUrl}</button></TableCell>
                      <TableCell><Badge variant={link.isActive ? "default" : "secondary"}>{link.isActive ? "Active" : "Inactive"}</Badge></TableCell>
                      {canManage && (
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditDialog(link)}><Pencil className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleOpenLink(link.linkUrl)}><ExternalLink className="mr-2 h-4 w-4" />Open Link</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleToggleActive(link)}>{link.isActive ? (<><EyeOff className="mr-2 h-4 w-4" />Deactivate</>) : (<><Eye className="mr-2 h-4 w-4" />Activate</>)}</DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(link)}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                      {canManage && (
                        <TableCell className="w-20">
                          {!isSearching ? (
                            <div {...dragProps(idx)} className="flex items-center justify-center text-muted-foreground" title="Drag to reorder">
                              <GripVertical className="h-4 w-4 cursor-grab" />
                            </div>
                          ) : null}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            </>
            )}
          </>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingLink ? "Edit Social Link" : "Add Social Link"}</DialogTitle>
              <DialogDescription>{editingLink ? "Update the social media link details." : "Select a platform and enter the link URL."}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Social Media Platform *</Label>
                <Select value={formPlatform} onValueChange={setFormPlatform}><SelectTrigger><SelectValue placeholder="Select a platform" /></SelectTrigger><SelectContent>{SOCIAL_PLATFORMS.map((p) => (<SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>))}</SelectContent></Select>
              </div>
              <div className="space-y-2"><Label>Link URL *</Label><Input placeholder="https://..." value={formLinkUrl} onChange={(e) => setFormLinkUrl(e.target.value)} /></div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={formIsActive} onValueChange={setFormIsActive}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1">Active</SelectItem><SelectItem value="0">Inactive</SelectItem></SelectContent></Select>
              </div>
            </div>
            <RequiredNote missing={[!formPlatform && "Social Media Platform", !formLinkUrl.trim() && "Link URL"]} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !formPlatform || !formLinkUrl.trim()}>{saving ? "Saving..." : editingLink ? "Update" : "Add"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-destructive" title="Delete Social Link" description={<>Are you sure you want to delete the <span className="font-semibold text-foreground">{deleteTarget ? getPlatformLabel(deleteTarget.platform) : ""}</span> link? This action cannot be undone.</>} confirmLabel="Delete" confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
