"use client";

/**
 * Menu List v2 — Add Custom Menu.
 *
 * Extracted from the v1 inline Add Menu dialog in
 * `app/clubs/[id]/website-data/menu_list/page.tsx`. Every field, every API
 * call, every validation rule is preserved verbatim. Only the visual
 * presentation differs (V2FormShell wrapper, dot-accented section headers,
 * sticky save bar).
 *
 * Add page is for top-level CUSTOM menus only — sub-menus are managed
 * from the parent menu's Edit page. The 8 default menus are seeded by
 * the API and cannot be added here.
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import "react-quill-new/dist/quill.snow.css";
import { FileText, Hash, Link2, Settings, Upload, X } from "@/components/icons";
import {
  createClubMenu,
  getClub,
  getClubMenus,
  uploadMenuDocument,
  getWebsitePages,
} from "@/services/api";
import { customPageMenuOptions } from "@/lib/websiteBuilder";
import { LINK_TYPES } from "@/types/menu";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { ListPageSkeleton } from "@/components/row/AppKit";

import { V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
const ReactQuill = dynamic(() => import("react-quill-new"), { ssr: false });

function FieldLabel({
  children, hint, required = false,
}: { children: React.ReactNode; hint?: string; dot: string; required?: boolean }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label className="text-body-medium text-text-primary">
        {children}
        {required && <span className="ml-0.5 text-destructive">*</span>}
        {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
      </label>
    </div>
  );
}

function SectionCard({
  number, icon: Icon, title, children,
}: { number: number; icon: React.ElementType; title: string; dot: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2lg border border-border-button-default bg-background-primary-default mb-4 overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-separator-border">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-medium text-text-secondary tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-text-primary">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function MenuListV2AddPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/website-data/menu_list/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Form fields — same names as v1 dialog.
  const [formName, setFormName] = useState("");
  const [formLinkType, setFormLinkType] = useState<string>("page");
  const [formLinkValue, setFormLinkValue] = useState("");
  const [formContentHtml, setFormContentHtml] = useState("");
  const [formSortOrder, setFormSortOrder] = useState(1);
  const [formIsActive, setFormIsActive] = useState("1");

  const [customMenuExists, setCustomMenuExists] = useState(false);
  // Existing website pages a "Page" menu can point at (the club's seeded default pages).
  const [pageOptions, setPageOptions] = useState<{ value: string; label: string }[]>([]);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, menus, sitePages] = await Promise.all([
          getClub(clubId),
          getClubMenus(clubId),
          getWebsitePages("clubs", clubId).catch(() => []),
        ]);
        if (cancelled) return;
        setClubName(club.clubName);
        const custom = menus.filter((m) => !m.isDefault).length;
        setCustomMenuExists(custom >= 1);
        // "Page" link type can only point at an EXISTING website page — offer the club's
        // seeded default pages (value = link_value, label = menu name).
        // ...plus published custom pages from Pages and Layout (website builder).
        setPageOptions([
          ...menus.filter((m) => m.isDefault && m.linkValue)
               .map((m) => ({ value: m.linkValue, label: m.menuName })),
          ...customPageMenuOptions(sitePages),
        ]);
        // Default sort order = end of list
        setFormSortOrder(menus.length + 1);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to initialize.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadMenuDocument(clubId, file);
      setFormLinkValue(result.path);
    } catch (err: unknown) {
      const ae = err as { response?: { data?: { message?: string } | string } };
      const msg = (typeof ae.response?.data === "object" && ae.response?.data?.message)
        || (typeof ae.response?.data === "string" ? ae.response.data : undefined)
        || "Failed to upload document.";
      setErrorMessage(msg);
    } finally {
      setUploading(false);
    }
    e.target.value = "";
  };

  const handleSave = async () => {
    if (!formName.trim()) { setErrorMessage("Please enter a menu name."); return; }
    if (formLinkType !== "html" && !formLinkValue.trim()) {
      setErrorMessage(
        formLinkType === "document" ? "Please upload a document."
        : formLinkType === "external" ? "Please enter a URL."
        : "Please select a page.");
      return;
    }
    // External links must be a real http(s) URL — don't accept arbitrary text.
    if (formLinkType === "external") {
      const url = formLinkValue.trim();
      let ok = false;
      try { const u = new URL(url); ok = u.protocol === "http:" || u.protocol === "https:"; } catch { ok = false; }
      if (!ok) { setErrorMessage("Please enter a valid URL starting with http:// or https:// (e.g. https://example.com)."); return; }
    }
    if (formLinkType === "html" && !formContentHtml.trim()) {
      setErrorMessage("Please enter the page content.");
      return;
    }

    setSaving(true);
    try {
      await createClubMenu(clubId, {
        menuName: formName.trim(),
        linkType: formLinkType,
        linkValue: formLinkType === "html" ? "" : formLinkValue,
        contentHtml: formLinkType === "html" ? formContentHtml : null,
        sortOrder: formSortOrder,
        isActive: formIsActive === "1",
      });
      setSuccessMessage("Menu added successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const ae = err as { response?: { data?: { message?: string } | string }; message?: string };
      const msg =
        (typeof ae.response?.data === "object" && ae.response?.data?.message) ||
        (typeof ae.response?.data === "string" ? ae.response.data : undefined) ||
        ae.message ||
        "Failed to save.";
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  const quillModules = useMemo(() => ({
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ["bold", "italic", "underline", "strike"],
      [{ list: "ordered" }, { list: "bullet" }],
      ["link", "image"],
      ["clean"],
    ],
  }), []);

  if (loading) {
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="Add Menu Item"
          pageSubtitle="Add a custom menu entry"
          activeNavHref="/club-admin-dashboard/my-club-website"
        >
          <div className="flex items-center justify-center py-20">
            <ListPageSkeleton />
          </div>
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Add Menu Item"
        pageSubtitle="Add a custom menu entry"
        activeNavHref="/club-admin-dashboard/my-club-website"
      >
      <V2FormShell
        title="Add Custom Menu"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/website-data/menu_list/v2`}
        saving={saving}
        saveLabel="Save Menu"
        onSave={handleSave}
        banner={
          customMenuExists ? (
            <span>
              <strong className="font-semibold text-status-rose-text">Notice:</strong>{" "}
              A custom menu already exists for this club. Only 1 custom menu is allowed
              (in addition to the 8 default menus). Saving will fail: edit or delete the
              existing custom menu first.
            </span>
          ) : (
            <span>
              You can add <strong>1 custom menu</strong> in addition to the 8 default menus that
              are auto-seeded. Sub-menus can be created later from this menu&apos;s Edit page.
            </span>
          )
        }
      >
        {/* 1. Identity */}
        <SectionCard number={1} icon={FileText} title="Menu Identity" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>Menu Name</FieldLabel>
          <input
            type="text"
            placeholder="e.g. Our Initiatives"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            autoFocus
          />
        </SectionCard>

        {/* 2. Link target */}
        <SectionCard number={2} icon={Link2} title="Link Target" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>Link Type</FieldLabel>
          <V2Select
            value={formLinkType}
            onChange={(e) => { setFormLinkType(e.target.value); setFormLinkValue(""); setFormContentHtml(""); }}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default mb-4"
          >
            {LINK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </V2Select>

          {formLinkType === "html" && (
            <div>
              <FieldLabel dot="bg-accent-700" required>Content</FieldLabel>
              <ReactQuill
                theme="snow"
                value={formContentHtml}
                onChange={setFormContentHtml}
                placeholder="Write the page content…"
                modules={quillModules}
              />
              <p className="text-[14px] text-text-secondary mt-1.5">
                This content will render as a standalone page on the public site.
              </p>
            </div>
          )}

          {formLinkType === "document" && (
            <div>
              <FieldLabel dot="bg-accent-700" required>Document</FieldLabel>
              {formLinkValue ? (
                <div className="flex items-center gap-2 p-2 border border-separator-border rounded-md bg-background-secondary-default">
                  <FileText className="h-4 w-4 text-text-secondary shrink-0" />
                  <span className="text-sm truncate flex-1 text-text-primary">{formLinkValue.split("/").pop()}</span>
                  <button
                    type="button"
                    onClick={() => setFormLinkValue("")}
                    className="inline-flex items-center justify-center h-6 w-6 rounded text-text-tertiary hover:text-status-rose-text hover:bg-status-rose-background"
                    aria-label="Remove document"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <div>
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                      onChange={handleFileUpload}
                      disabled={uploading}
                    />
                    <div className="flex items-center gap-2 p-3 border-2 border-dashed border-separator-border rounded-md hover:border-blue-300 transition-colors">
                      <Upload className="h-4 w-4 text-text-tertiary" />
                      <span className="text-sm text-text-secondary">
                        {uploading ? "Uploading…" : "Click to upload document"}
                      </span>
                    </div>
                  </label>
                  <p className="text-[14px] text-text-secondary mt-1.5">
                    Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX (max 10 MB)
                  </p>
                </div>
              )}
            </div>
          )}

          {formLinkType === "page" && (
            <div>
              <FieldLabel dot="bg-accent-700" required>Page</FieldLabel>
              <V2Select
                value={formLinkValue}
                onChange={(e) => setFormLinkValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
              >
                <option value="">Select an existing page…</option>
                {pageOptions.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </V2Select>
              <p className="text-[14px] text-text-secondary mt-1.5">
                Links this menu to one of your website&apos;s existing pages.
              </p>
            </div>
          )}

          {formLinkType === "external" && (
            <div>
              <FieldLabel dot="bg-accent-700" required>URL</FieldLabel>
              <input
                type="url"
                inputMode="url"
                placeholder="https://example.com/page"
                value={formLinkValue}
                onChange={(e) => setFormLinkValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
              <p className="text-[14px] text-text-secondary mt-1.5">
                Must be a full URL starting with <code>http://</code> or <code>https://</code>.
              </p>
            </div>
          )}
        </SectionCard>

        {/* 3. Display */}
        <SectionCard number={3} icon={Settings} title="Display" dot="bg-accent-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel dot="bg-accent-700"><Hash className="h-3 w-3 inline-block mr-0.5 -mt-0.5" />Sort Order</FieldLabel>
              <input
                type="number"
                min={1}
                value={formSortOrder}
                onChange={(e) => setFormSortOrder(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
            <div>
              <FieldLabel dot="bg-accent-700">Status</FieldLabel>
              <V2Select
                value={formIsActive}
                onChange={(e) => setFormIsActive(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </V2Select>
            </div>
          </div>
        </SectionCard>

        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Menu added successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
