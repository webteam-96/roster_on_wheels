"use client";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { CLUBS_TABS } from "@/components/superadmin/superAdminNav";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiAddLine, RiDeleteBinLine, RiImageLine, RiPaletteLine, RiPencilLine, RiSearchLine } from "@remixicon/react";

import { useState, useCallback, useEffect, useRef } from "react";
import { Theme } from "@/types/theme";
import { getThemes, createTheme, updateTheme, deleteTheme, uploadThemeImage } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Textarea } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";

import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, Upload, X } from "@/components/icons";

import ProtectedRoute from "@/components/ProtectedRoute";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function ThemesPage() {
  const { isSuperAdmin } = useAuth();

  const [themes, setThemes] = useState<Theme[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState<Theme | null>(null);
  const [themeName, setThemeName] = useState("");
  const [themeDescription, setThemeDescription] = useState("");
  const [themeImagePath, setThemeImagePath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<Theme | null>(null);

  const fetchThemes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getThemes();
      setThemes(data);
    } catch (err: unknown) {
      console.error("Themes fetch error:", err);
      setErrorMessage("Failed to load themes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchThemes(); }, [fetchThemes]);

  const openAddDialog = () => {
    setEditingTheme(null);
    setThemeName("");
    setThemeDescription("");
    setThemeImagePath(null);
    setDialogOpen(true);
  };

  const openEditDialog = (theme: Theme) => {
    setEditingTheme(theme);
    setThemeName(theme.themeName);
    setThemeDescription(theme.description ?? "");
    setThemeImagePath(theme.themeImagePath || null);
    setDialogOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadThemeImage(file);
      setThemeImagePath(result.path);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to upload image.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (!themeName.trim()) { setErrorMessage("Please enter a theme name."); return; }
    setSaving(true);
    try {
      const description = themeDescription.trim() || null;
      if (editingTheme) {
        await updateTheme(editingTheme.id, { themeName: themeName.trim(), themeImagePath: themeImagePath || undefined, description });
        setSuccessMessage("Theme updated successfully.");
      } else {
        await createTheme({ themeName: themeName.trim(), themeImagePath: themeImagePath || undefined, description });
        setSuccessMessage("Theme added successfully.");
      }
      setDialogOpen(false);
      fetchThemes();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to save theme.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTheme(deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Theme deleted.");
      fetchThemes();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete theme.");
    }
  };

  const filteredThemes = themes.filter((theme) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      theme.themeName.toLowerCase().includes(q) ||
      (theme.description ?? "").toLowerCase().includes(q)
    );
  });

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can manage themes.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SaHeader tabs={<HeroTabs tabs={CLUBS_TABS} label="Clubs" />} swapKey="club-themes" title="Club themes" lead="Club website themes clubs can pick, with their preview image. District website themes are built in and picked by each district."
          actions={<BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add Theme</BButton>} />

        <AgCard ariaLabel="Themes">
          <AgSectionHead title="All themes" hint={loading ? "Loading" : `${fmtInt(themes.length)} themes, ${fmtInt(themes.filter((t) => !t.themeImagePath).length)} without a preview image.`}
            action={!loading && themes.length > 0 ? <SearchField aria-label="Search themes" placeholder="Search themes" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" /> : undefined} />
          {loading ? <SkeletonText lines={8} /> : themes.length === 0 ? (
            <SaEmpty icon={RiPaletteLine} title="No themes yet" text="Themes give club websites their look. Add the first one."
              action={<BButton size="small" leadingIcon={RiAddLine} onClick={openAddDialog}>Add Theme</BButton>} />
          ) : filteredThemes.length === 0 ? (
            <SaEmpty icon={RiSearchLine} title="No results" text={<>Nothing matches &quot;{searchQuery}&quot;.</>} />
          ) : (
            <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredThemes.map((theme, i) => (
                <li key={theme.id} className="flex min-w-0 flex-col overflow-hidden rounded-2lg border border-separator-border">
                  <div className="flex aspect-[16/10] items-center justify-center bg-background-secondary-default">
                    {theme.themeImagePath ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`${API_BASE_URL}${theme.themeImagePath}`} alt={theme.themeName} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex flex-col items-center gap-1 text-caption-regular text-text-tertiary">
                        <RiImageLine className="size-6 text-foreground-icon-tertiary" aria-hidden />No preview image
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 items-start gap-2 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-body-medium text-text-primary"><span className="me-1.5 tabular-nums text-text-tertiary">{i + 1}.</span>{theme.themeName}</p>
                      <p className="m-0 mt-1 line-clamp-2 text-caption-regular text-text-secondary" title={theme.description ?? undefined}>{theme.description || "No description"}</p>
                    </div>
                    <div className="flex shrink-0">
                      <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${theme.themeName}`} title="Edit" onClick={() => openEditDialog(theme)} />
                      <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${theme.themeName}`} title="Delete" onClick={() => setDeleteTarget(theme)} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AgCard>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingTheme ? "Edit Theme" : "Add Theme"}</DialogTitle>
              <DialogDescription>
                {editingTheme ? "Update the theme details." : "Enter the new theme details."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-5 py-2 sm:grid-cols-5">
              <div className="flex flex-col gap-4 sm:col-span-3">
              <div className="space-y-2">
                <Label>Theme Name<span className="text-destructive ml-1">*</span></Label>
                <Input value={themeName} onChange={(e) => setThemeName(e.target.value)} placeholder="e.g. Peace & Conflict Resolution" autoFocus />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  value={themeDescription}
                  onChange={(e) => setThemeDescription(e.target.value)}
                  placeholder="Short note about this theme (optional)"
                  rows={3}
                  maxLength={1000}
                />
                <p className="text-xs text-text-secondary">Optional. Helps SuperAdmins remember what this theme is for. ({themeDescription.length}/1000)</p>
              </div>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Theme Image</Label>
                {themeImagePath ? (
                  <div className="relative aspect-16/10 w-full overflow-hidden rounded-2lg border border-separator-border">
                    <img
                      src={`${API_BASE_URL}${themeImagePath}`}
                      alt="Theme preview"
                      className="h-full w-full object-cover"
                    />
                    <Button
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 h-7 w-7 rounded-full"
                      aria-label="Remove image"
                      onClick={() => setThemeImagePath(null)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex aspect-16/10 w-full flex-col items-center justify-center gap-2 rounded-2lg border border-dashed border-border-button-default bg-background-secondary-default p-4 text-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.gif,.webp"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="mr-2 h-4 w-4" />
                      {uploading ? "Uploading..." : "Upload Image"}
                    </Button>
                    <p className="m-0 text-caption-regular text-text-secondary">JPG, PNG, GIF or WEBP</p>
                  </div>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !themeName.trim() || uploading}>
                {saving ? "Saving..." : editingTheme ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Theme"
          description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.themeName}</span>?</>}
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
