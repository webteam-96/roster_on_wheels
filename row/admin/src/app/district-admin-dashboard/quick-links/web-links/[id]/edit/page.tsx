"use client";

/**
 * V2 — Edit Web Link (District Admin dashboard shell).
 * ---------------------------------------------------------------------------
 * Page form (V1 used an inline dialog). The record is loaded from the tree
 * endpoint (no dedicated "get single weblink" API in V1) and preloaded into the
 * same level-driven field set as the Add page. `level` comes from the record.
 * Save/Cancel/Back honour ?returnTo=, else fall back to the listing (preserving
 * parentId — the record's own parentId when the URL didn't carry one — + yearId).
 * Web Links are NOT year-wise — yearId is only forwarded.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { WeblinkTree } from "@/types/weblink";
import { updateDistrictWeblink, getDistrictWeblinkTree } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { isValidWebUrl, INVALID_URL_MESSAGE } from "@/lib/urlValidation";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { RiArrowLeftLine } from "@remixicon/react";
import { AgCard, AgPage } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { WebLinkFormBody, WebLinkPageHeader } from "../../WebLinkFormBody";

const WEB_LINKS_BASE = "/district-admin-dashboard/quick-links/web-links";
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

function findNode(nodes: WeblinkTree[], id: number): WeblinkTree | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const f = findNode(n.children || [], id);
    if (f) return f;
  }
  return null;
}


// Migrated paths come back as "/Documents/..." — prepend the API host; already-
// absolute URLs are rendered as-is.
function mediaUrl(p?: string | null) {
  if (!p) return "";
  return /^https?:\/\//i.test(p) ? p : `${API_BASE_URL}${p}`;
}

export default function EditWebLinkPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();

  const weblinkId = Number(params.id);
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");
  const parentIdParam = searchParams.get("parentId");

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [level, setLevel] = useState(1);
  const [recordParentId, setRecordParentId] = useState<number | null>(null);
  const [existingLogo, setExistingLogo] = useState<string | null>(null);
  const [existingBanner, setExistingBanner] = useState<string | null>(null);
  const [existingPdf, setExistingPdf] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [writeup, setWriteup] = useState("");
  const [linkType, setLinkType] = useState("None");
  const [linkUrl, setLinkUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [buttonText, setButtonText] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [pdf, setPdf] = useState<File | null>(null);

  // parentId used to rebuild the listing fallback: prefer the URL param, else
  // the record's own parentId (so Back lands in the record's folder).
  const fallbackParentId = parentIdParam ?? (recordParentId !== null ? String(recordParentId) : null);
  const listingFallback = withSearch(WEB_LINKS_BASE, { parentId: fallbackParentId, yearId });

  const load = useCallback(async () => {
    if (!districtId || !weblinkId) { setLoading(false); return; }
    try {
      const tree = await getDistrictWeblinkTree(districtId);
      const rec = findNode(tree, weblinkId);
      if (!rec) { setNotFound(true); setLoading(false); return; }
      setLevel(rec.level);
      setRecordParentId(rec.parentId);
      setTitle(rec.title);
      setWriteup(rec.writeup || "");
      setLinkType(rec.linkType || "None");
      setLinkUrl(rec.linkUrl || "");
      setYoutubeUrl(rec.youtubeUrl || "");
      setButtonText(rec.buttonText || "");
      setSortOrder(rec.sortOrder);
      setIsActive(rec.isActive);
      setExistingLogo(rec.logoPath);
      setExistingBanner(rec.bannerPath);
      setExistingPdf(rec.pdfPath);
    } catch {
      setErrorMessage("Failed to load web link.");
    } finally { setLoading(false); }
  }, [districtId, weblinkId]);

  useEffect(() => { load(); }, [load]);

  // Object-URL previews for newly-picked files (revoked on unmount / re-pick).
  const logoPreviewUrl = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  const bannerPreviewUrl = useMemo(() => (banner ? URL.createObjectURL(banner) : null), [banner]);
  useEffect(() => () => { if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl); }, [logoPreviewUrl]);
  useEffect(() => () => { if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl); }, [bannerPreviewUrl]);

  const goBack = () => router.push(returnTo || listingFallback);

  // Web links carry NO Rotary year — one live set — so changing one needs
  // CURRENT-year rights, the same rule as the listing.
  // ⚠️ The form stays VISIBLE without them: this page is the only way to read a
  // link's write-up and settings, and hiding Edit must never hide View. Only
  // Update goes.
  const { years: rotaryYears, currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(rights, dCurrentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    rotaryYears.find((y) => y.id === dCurrentYearId)?.yearLabel ?? "";

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (linkType === "URL" && !linkUrl.trim()) { setErrorMessage("Link URL is required."); return; }
    if (linkUrl.trim() && !isValidWebUrl(linkUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    if (youtubeUrl.trim() && !isValidWebUrl(youtubeUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      fd.append("writeup", writeup);
      fd.append("linkType", linkType);
      fd.append("linkUrl", linkUrl);
      fd.append("youtubeUrl", youtubeUrl);
      fd.append("buttonText", buttonText);
      fd.append("sortOrder", String(sortOrder));
      fd.append("isActive", String(isActive));
      if (logo) fd.append("logo", logo);
      if (banner) fd.append("banner", banner);
      if (pdf) fd.append("pdf", pdf);
      await updateDistrictWeblink(districtId, weblinkId, fd);
      router.push(returnTo || listingFallback);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to save web link.";
      setErrorMessage(msg);
      setSaving(false);
    }
  };

  if (!districtId) return null;

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
      )}

      <AgPage>
        <WebLinkPageHeader title="Edit web link" level={level} onBack={goBack} />
        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-8" />
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-4" />
          </div>
        ) : notFound ? (
          <AgCard>
            <div className="flex flex-col items-start gap-3 p-4">
              <p className="m-0 text-headline-semibold text-text-primary">Web link not found</p>
              <p className="m-0 text-body-regular text-text-secondary">It may have been deleted. Go back to the list to pick another link.</p>
              <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back to web links</Button>
            </div>
          </AgCard>
        ) : (
          <WebLinkFormBody
            level={level}
            title={title} setTitle={setTitle} writeup={writeup} setWriteup={setWriteup}
            linkType={linkType} setLinkType={setLinkType} linkUrl={linkUrl} setLinkUrl={setLinkUrl}
            youtubeUrl={youtubeUrl} setYoutubeUrl={setYoutubeUrl} buttonText={buttonText} setButtonText={setButtonText}
            sortOrder={sortOrder} setSortOrder={setSortOrder} isActive={isActive} setIsActive={setIsActive}
            setLogo={setLogo} setBanner={setBanner} pdf={pdf} setPdf={setPdf}
            logoPreviewUrl={logoPreviewUrl} bannerPreviewUrl={bannerPreviewUrl}
            existingLogo={existingLogo} existingBanner={existingBanner} existingPdf={existingPdf} mediaUrl={mediaUrl}
            actions={<>
              <Button variant="secondary" onClick={goBack} disabled={saving}>Cancel</Button>
              {canManage && <Button onClick={handleSave} disabled={saving}>{saving ? "Updating..." : "Update web link"}</Button>}
            </>}
          />
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
