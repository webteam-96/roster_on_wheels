"use client";

/**
 * Club Admin · Communication → Web Links (V2, inside the club-admin shell).
 * Faithful port of the V1 module (src/app/clubs/[id]/weblinks/page.tsx) rendered inline
 * as a Communication tab: hierarchical breadcrumb tree (up to level 3), add/edit dialog
 * with logo/banner/PDF uploads + rich-text writeup, active toggle, and delete.
 * clubId comes from the tab prop.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { Weblink } from "@/types/weblink";
import {
  getWeblinks, createWeblink, updateWeblink, deleteWeblink, toggleWeblinkActive,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useSearchParams } from "next/navigation";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { isValidWebUrl, INVALID_URL_MESSAGE } from "@/lib/urlValidation";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle, ChevronRight } from "@/components/icons";
import { SkeletonRows } from "@/components/row/AppKit";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { HintText } from "@/components/base/input/hint-text";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Switch } from "@/components/base/switch/switch";
import { RiAddLine } from "@remixicon/react";
import { cx } from "@/utils/cx";
import { Busy, RowMenu } from "./commsUi";

// Native file picker in BoardUI's field recipe (BoardUI's FileUpload simulates the upload, so it cannot stand in).
const fileInputClass = "block w-full rounded-2lg bg-background-primary-default p-1.5 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default file:mr-3 file:rounded-lg file:border-0 file:bg-background-tertiary-default file:px-2 file:py-1 file:text-body-medium file:text-text-primary";

const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });
import "react-quill-new/dist/quill.snow.css";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const quillModules = {
  toolbar: [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

interface BreadcrumbItem { id: number | null; title: string; }

// One neutral chip for every type: the type is a label, not a status.
function LinkTypeBadge({ type }: { type: string }) {
  return <Chip variant="bold" color="neutral">{type}</Chip>;
}

// Logo cell: the neutral placeholder when there is no logo or the file fails to load.
function LinkLogo({ path }: { path?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!path || failed) return <div className="h-10 w-10 rounded bg-background-tertiary-default" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${API_BASE_URL}${path}`} alt="" className="h-10 w-10 rounded object-cover" onError={() => setFailed(true)} />;
}

// Last loaded list per level, so revisiting the tab shows the table at once and refreshes quietly.
const weblinkCache = new Map<string, Weblink[]>();

export default function WebLinksSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();

  const [weblinks, setWeblinks] = useState<Weblink[]>(() => weblinkCache.get(`${clubId}:root`) ?? []);
  const [loading, setLoading] = useState(() => !weblinkCache.has(`${clubId}:root`));
  const [searchQuery, setSearchQuery] = useState("");

  const [currentParentId, setCurrentParentId] = useState<number | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([{ id: null, title: "Root" }]);
  const currentLevel = currentParentId === null ? 1 : breadcrumb.length;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Weblink | null>(null);
  const [saving, setSaving] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formWriteup, setFormWriteup] = useState("");
  const [formLinkType, setFormLinkType] = useState("None");
  const [formLinkUrl, setFormLinkUrl] = useState("");
  const [formYoutubeUrl, setFormYoutubeUrl] = useState("");
  const [formButtonText, setFormButtonText] = useState("");
  const [formSortOrder, setFormSortOrder] = useState(0);
  const [formLogo, setFormLogo] = useState<File | null>(null);
  const [formBanner, setFormBanner] = useState<File | null>(null);
  const [formPdf, setFormPdf] = useState<File | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Weblink | null>(null);

  // Weblinks carry NO Rotary year — they are the club's current links, so
  // changing them needs CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule alone
  // kept Add and Edit on screen while a past year was selected, which reads as
  // the year rule having failed. The list is not year-filtered — nothing else
  // on the screen changes, only the buttons.
  // Both hooks are called unconditionally: folding them into the || would skip
  // one whenever the URL carries a year, which React counts as a hook-order
  // change and crashes on.
  const yearParams = useSearchParams();
  const yearCache = useClubAdminCache();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || yearCache.yearId || 0;
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = isClubAdmin
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const fetchWeblinks = useCallback(async () => {
    if (!clubId) { setLoading(false); return; }
    const ck = `${clubId}:${currentParentId ?? "root"}`;
    const hit = weblinkCache.get(ck);
    if (hit) setWeblinks(hit);
    setLoading(!hit);
    try {
      const fresh = await getWeblinks(clubId, currentParentId ?? undefined);
      weblinkCache.set(ck, fresh);
      setWeblinks(fresh);
    } catch {
      setWeblinks([]);
      setErrorMessage("Failed to load weblinks.");
    } finally {
      setLoading(false);
    }
  }, [clubId, currentParentId]);

  useEffect(() => { fetchWeblinks(); }, [fetchWeblinks]);

  const navigateInto = (weblink: Weblink) => {
    setBreadcrumb((prev) => [...prev, { id: weblink.id, title: weblink.title }]);
    setCurrentParentId(weblink.id);
    setSearchQuery("");
  };

  const handleRowClick = (w: Weblink) => {
    if (w.childCount > 0) { navigateInto(w); return; }
    if (w.linkType === "URL" && w.linkUrl) { window.open(w.linkUrl, "_blank", "noopener,noreferrer"); return; }
    if (w.linkType === "PDF" && w.pdfPath) { window.open(`${API_BASE_URL}${w.pdfPath}`, "_blank", "noopener,noreferrer"); return; }
    if (w.youtubeUrl) { window.open(w.youtubeUrl, "_blank", "noopener,noreferrer"); return; }
  };

  const isRowClickable = (w: Weblink) =>
    w.childCount > 0 || (w.linkType === "URL" && !!w.linkUrl) || (w.linkType === "PDF" && !!w.pdfPath) || !!w.youtubeUrl;

  const navigateTo = (index: number) => {
    const nb = breadcrumb.slice(0, index + 1);
    setBreadcrumb(nb);
    setCurrentParentId(nb[nb.length - 1].id);
    setSearchQuery("");
  };

  const resetForm = () => {
    setFormTitle(""); setFormWriteup(""); setFormLinkType("None"); setFormLinkUrl("");
    setFormYoutubeUrl(""); setFormButtonText(""); setFormSortOrder(0);
    setFormLogo(null); setFormBanner(null); setFormPdf(null);
  };

  const openAddDialog = () => { resetForm(); setEditing(null); setDialogOpen(true); };

  const openEditDialog = (w: Weblink) => {
    setEditing(w);
    setFormTitle(w.title);
    setFormWriteup(w.writeup || "");
    setFormLinkType(w.linkType || "None");
    setFormLinkUrl(w.linkUrl || "");
    setFormYoutubeUrl(w.youtubeUrl || "");
    setFormButtonText(w.buttonText || "");
    setFormSortOrder(w.sortOrder);
    setFormLogo(null); setFormBanner(null); setFormPdf(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formTitle.trim()) { setErrorMessage("Title is required."); return; }
    if (formLinkType === "URL" && !formLinkUrl.trim()) { setErrorMessage("Link URL is required."); return; }
    if (formLinkUrl.trim() && !isValidWebUrl(formLinkUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    if (formYoutubeUrl.trim() && !isValidWebUrl(formYoutubeUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      if (!editing && currentParentId !== null) fd.append("parentId", String(currentParentId));
      fd.append("title", formTitle.trim());
      fd.append("writeup", formWriteup);
      fd.append("linkType", formLinkType);
      fd.append("linkUrl", formLinkUrl);
      fd.append("youtubeUrl", formYoutubeUrl);
      fd.append("buttonText", formButtonText);
      fd.append("sortOrder", String(formSortOrder));
      if (editing) fd.append("isActive", String(editing.isActive));
      if (formLogo) fd.append("logo", formLogo);
      if (formBanner) fd.append("banner", formBanner);
      if (formPdf) fd.append("pdf", formPdf);

      if (editing) {
        await updateWeblink(clubId, editing.id, fd);
        setSuccessMessage("Weblink updated successfully.");
      } else {
        await createWeblink(clubId, fd);
        setSuccessMessage("Weblink created successfully.");
      }
      setDialogOpen(false); resetForm(); setEditing(null); fetchWeblinks();
    } catch (err: unknown) {
      setErrorMessage((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to save weblink.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteWeblink(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Weblink deleted successfully.");
      fetchWeblinks();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete weblink.");
    }
  };

  const handleToggleActive = async (w: Weblink) => {
    try {
      await toggleWeblinkActive(clubId, w.id);
      fetchWeblinks();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to toggle active status.");
    }
  };

  const filteredWeblinks = weblinks.filter((w) =>
    !searchQuery ||
    w.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    w.linkType?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getLinkTypeOptions = () => {
    if (currentLevel === 1) return ["None", "Page", "URL", "PDF"];
    if (currentLevel === 2) return ["URL", "PDF"];
    return [];
  };

  const formLevel = editing ? editing.level : currentLevel;

  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-separator-border px-6 pb-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 text-headline-semibold text-text-primary">Web links</h2>
              <Chip variant="bold" color="neutral" className="tabular-nums">{weblinks.length}</Chip>
            </div>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Navigation links and pages shown on the club website and in the app.</p>
          </div>
          {canManage && <Button size="small" onClick={openAddDialog} leadingIcon={RiAddLine}>Add web link</Button>}
        </div>
        {!loading && weblinks.length > 0 && (
          <SearchField aria-label="Quick filter" size="small" value={searchQuery} onChange={setSearchQuery} placeholder="Filter by title or type" className="sm:max-w-xs" />
        )}
      </div>
      {!canManage && (
        <ViewOnlyBadge currentYearOnly={currentYearLabel} className="mx-6 mt-4" />
      )}

      <div className="flex flex-col gap-4 p-6">
      {/* Breadcrumb */}
      {breadcrumb.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 text-body-medium">
          {breadcrumb.map((item, index) => (
            <span key={index} className="flex items-center gap-1">
              {index > 0 && <ChevronRight className="h-3 w-3 text-text-tertiary" />}
              <button
                type="button"
                onClick={() => navigateTo(index)}
                className={`hover:underline ${index === breadcrumb.length - 1 ? "text-text-primary" : "text-text-secondary"}`}
              >
                {item.title}
              </button>
            </span>
          ))}
        </div>
      )}


      {loading && <SkeletonRows />}

      {!loading && weblinks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <h3 className="m-0 text-headline-semibold text-text-primary">No weblinks found</h3>
          <p className="m-0 mt-2 text-body-regular text-text-secondary">{canManage ? "Links you add here show in the club website menu and the member app. Use Add web link to create the first one." : "No web links available."}</p>
        </div>
      )}

      {!loading && filteredWeblinks.length === 0 && searchQuery && weblinks.length > 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <h3 className="m-0 text-headline-semibold text-text-primary">No results found</h3>
          <p className="m-0 mt-2 text-body-regular text-text-secondary">No weblinks match &quot;{searchQuery}&quot;.</p>
        </div>
      )}

      {!loading && filteredWeblinks.length > 0 && (
        <AgTable label="Weblinks">
          <thead>
            <tr>
              <th scope="col" className={cx(agTh, "w-12")}>S.No.</th>
              <th scope="col" className={agTh}>Logo</th>
              <th scope="col" className={agTh}>Title</th>
              <th scope="col" className={cx(agTh, "text-center")}>Type</th>
              <th scope="col" className={cx(agTh, "text-center")}>Children</th>
              <th scope="col" className={cx(agTh, "text-center")}>Active</th>
              {canManage && <th scope="col" className={cx(agTh, "w-12")}><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {filteredWeblinks.map((w, index) => (
              <tr key={w.id}>
                <td className={cx(agTd, "tabular-nums")}>{index + 1}</td>
                <td className={agTd}>
                  <LinkLogo key={w.logoPath ?? ""} path={w.logoPath} />
                </td>
                <td className={agTd}>
                  {isRowClickable(w) ? (
                    <button
                      type="button"
                      onClick={() => handleRowClick(w)}
                      className="text-start text-accent-500 hover:underline"
                      title={w.childCount > 0 ? "View children" : w.linkType === "URL" ? "Open URL" : w.linkType === "PDF" ? "Open PDF" : w.youtubeUrl ? "Open YouTube" : ""}
                    >
                      {w.title}
                    </button>
                  ) : (
                    <p className="m-0">{w.title}</p>
                  )}
                </td>
                <td className={cx(agTd, "text-center")}><LinkTypeBadge type={w.linkType} /></td>
                <td className={cx(agTd, "text-center")}>
                  {w.childCount > 0 ? <Chip variant="bold" color="neutral">{w.childCount}</Chip> : <span className="text-text-tertiary">0</span>}
                </td>
                <td className={cx(agTd, "text-center")}>
                  <Switch aria-label={`Active: ${w.title}`} isSelected={w.isActive} onChange={() => handleToggleActive(w)} isDisabled={!canManage} />
                </td>
                {canManage && (
                  <td className={agTd}>
                    <RowMenu items={[
                      w.level < 3 && { label: "View Children", onSelect: () => navigateInto(w) },
                      { label: "Edit", onSelect: () => openEditDialog(w) },
                      { label: "Delete", onSelect: () => setDeleteTarget(w), danger: true },
                    ]} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}

      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) { setDialogOpen(false); setEditing(null); resetForm(); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Weblink" : "Add Weblink"}
              {formLevel > 1 && <span className="ml-2 text-body-regular text-text-secondary">(Level {formLevel})</span>}
            </DialogTitle>
            <DialogDescription>{editing ? "Update the weblink details below." : `Create a new level ${formLevel} weblink.`}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <Input label="Title" isRequired value={formTitle} onChange={setFormTitle} placeholder="Weblink title" />

            <div className="flex flex-col gap-1">
              <Label>{formLevel === 1 ? "Writeup / About" : "About Weblink"}</Label>
              <div className="min-h-[150px]">
                <ReactQuill theme="snow" value={formWriteup} onChange={setFormWriteup} modules={quillModules} placeholder="Enter content..." />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor="wl-logo">{formLevel === 1 ? "Module Logo" : "Logo"}</Label>
              {formLevel >= 2 && <HintText>Recommended: 300x300 pixels</HintText>}
              {editing?.logoPath && !formLogo && (
                // eslint-disable-next-line @next/next/no-img-element
                <div className="mb-2"><img src={`${API_BASE_URL}${editing.logoPath}`} alt="Current logo" className="h-16 w-16 rounded object-cover border border-separator-border" /></div>
              )}
              <input id="wl-logo" type="file" accept=".jpg,.jpeg,.png,.gif,.webp" onChange={(e) => setFormLogo(e.target.files?.[0] || null)} className={fileInputClass} />
              <HintText>Allowed: JPG, JPEG, PNG, GIF, WEBP</HintText>
            </div>

            {formLevel === 1 && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="wl-banner">Banner</Label>
                {editing?.bannerPath && !formBanner && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <div className="mb-2"><img src={`${API_BASE_URL}${editing.bannerPath}`} alt="Current banner" className="h-20 w-full max-w-xs rounded object-cover border border-separator-border" /></div>
                )}
                <input id="wl-banner" type="file" accept=".jpg,.jpeg,.png,.gif,.webp" onChange={(e) => setFormBanner(e.target.files?.[0] || null)} className={fileInputClass} />
                <HintText>Allowed: JPG, JPEG, PNG, GIF, WEBP</HintText>
              </div>
            )}

            {formLevel <= 2 && (
              <Select
                label="Link Type"
                placeholder="Select link type"
                className="w-full"
                selectedKey={formLinkType}
                onSelectionChange={(k) => { if (k != null) setFormLinkType(String(k)); }}
              >
                {getLinkTypeOptions().map((opt) => <SelectItem key={opt} id={opt}>{opt}</SelectItem>)}
              </Select>
            )}

            {(formLinkType === "URL" || formLevel === 3) && (
              <Input label="URL" value={formLinkUrl} onChange={setFormLinkUrl} placeholder="https://example.com" />
            )}

            {formLinkType === "PDF" && formLevel <= 2 && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="wl-pdf">PDF File</Label>
                {editing?.pdfPath && !formPdf && (
                  <p className="m-0 text-caption-1-medium text-text-secondary">Current PDF: <a href={`${API_BASE_URL}${editing.pdfPath}`} target="_blank" rel="noopener noreferrer" className="underline text-accent-500">View PDF</a></p>
                )}
                <input id="wl-pdf" type="file" accept=".pdf" onChange={(e) => setFormPdf(e.target.files?.[0] || null)} className={fileInputClass} />
                <HintText>Allowed: PDF only</HintText>
              </div>
            )}

            {formLevel === 1 && (
              <Input label="YouTube Video Link" value={formYoutubeUrl} onChange={setFormYoutubeUrl} placeholder="https://youtube.com/watch?v=..." />
            )}

            {formLevel >= 2 && (
              <Input label="Button Text" value={formButtonText} onChange={setFormButtonText} placeholder="e.g. Read More" />
            )}

            <Input label="Sort Order" type="number" value={String(formSortOrder)} onChange={(v) => setFormSortOrder(Number(v))} />
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => { setDialogOpen(false); setEditing(null); resetForm(); }} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving} leadingIcon={saving ? Busy : undefined}>
              {editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Weblink"
        description={<>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This will also delete all child weblinks. This action cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </AgCard>
  );
}
