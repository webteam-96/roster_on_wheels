"use client";

/**
 * V2 — Add Web Link (District Admin dashboard shell).
 * ---------------------------------------------------------------------------
 * Page form (V1 used an inline dialog). Field set mirrors the V1 dialog and is
 * level-driven exactly like V1:
 *   - level = parent.level + 1 (root add = level 1), resolved from the tree via
 *     ?parentId=.
 *   - Link Type options: L1 None/Page/URL/PDF, L2 URL/PDF, L3 URL-only.
 *   - Banner + YouTube only at L1; Button Text at L2+; PDF upload when type=PDF
 *     and level<=2; URL input when type=URL or level 3.
 * Save/Cancel/Back honour ?returnTo=, else fall back to the listing (preserving
 * parentId + yearId). Web Links are NOT year-wise — yearId is only forwarded.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { WeblinkTree } from "@/types/weblink";
import { createDistrictWeblink, getDistrictWeblinkTree } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { isValidWebUrl, INVALID_URL_MESSAGE } from "@/lib/urlValidation";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { WebLinkFormBody, WebLinkPageHeader } from "../WebLinkFormBody";

const WEB_LINKS_BASE = "/district-admin-dashboard/quick-links/web-links";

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


export default function AddWebLinkPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();

  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");
  const parentIdParam = searchParams.get("parentId");
  const parentId = parentIdParam ? Number(parentIdParam) : null;

  const listingFallback = withSearch(WEB_LINKS_BASE, { parentId: parentIdParam, yearId });

  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState(1);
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

  const resolveLevel = useCallback(async () => {
    if (!districtId) { setLoading(false); return; }
    if (!parentId) { setLevel(1); setLinkType("None"); setLoading(false); return; }
    try {
      const tree = await getDistrictWeblinkTree(districtId);
      const parent = findNode(tree, parentId);
      const lvl = parent ? parent.level + 1 : 1;
      setLevel(lvl);
      setLinkType(lvl >= 2 ? "URL" : "None");
    } catch {
      setLevel(1);
      setLinkType("None");
    } finally { setLoading(false); }
  }, [districtId, parentId]);

  useEffect(() => { resolveLevel(); }, [resolveLevel]);

  // Object-URL previews for newly-picked files (revoked on unmount / re-pick).
  const logoPreviewUrl = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  const bannerPreviewUrl = useMemo(() => (banner ? URL.createObjectURL(banner) : null), [banner]);
  useEffect(() => () => { if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl); }, [logoPreviewUrl]);
  useEffect(() => () => { if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl); }, [bannerPreviewUrl]);

  const goBack = () => router.push(returnTo || listingFallback);

  // Web links carry NO Rotary year — one live set — so adding one needs
  // CURRENT-year rights, the same rule as the listing. Nothing here is worth
  // reading, so someone without those rights goes straight back rather than
  // filling in a form the server would refuse.
  //
  // ⚠️ Waits for dCurrentYearId. Until the years arrive it is undefined, which
  // reads as "cannot edit" — bouncing on that would throw out an admin who is
  // entitled to be here, on nothing more than a slow request.
  const { currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(rights, dCurrentYearId, isSuperAdmin);
  const backTo = returnTo || listingFallback;
  useEffect(() => {
    if (dCurrentYearId !== undefined && !canManage) router.replace(backTo);
  }, [canManage, dCurrentYearId, backTo, router]);

  const handleSave = async () => {
    if (!title.trim()) { setErrorMessage("Title is required."); return; }
    if (linkType === "URL" && !linkUrl.trim()) { setErrorMessage("Link URL is required."); return; }
    if (linkUrl.trim() && !isValidWebUrl(linkUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    if (youtubeUrl.trim() && !isValidWebUrl(youtubeUrl)) { setErrorMessage(INVALID_URL_MESSAGE); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      if (parentId !== null) fd.append("parentId", String(parentId));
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
      await createDistrictWeblink(districtId, fd);
      router.push(returnTo || listingFallback);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to save web link.";
      setErrorMessage(msg);
      setSaving(false);
    }
  };

  if (!districtId) return null;
  // The effect above is already sending them back; don't flash the form first.
  if (dCurrentYearId !== undefined && !canManage) return null;

  return (
    <ProtectedRoute>
      <AgPage>
        <WebLinkPageHeader title="Add web link" level={level} onBack={goBack} />
        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-8" />
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-4" />
          </div>
        ) : (
          <WebLinkFormBody
            level={level}
            title={title} setTitle={setTitle} writeup={writeup} setWriteup={setWriteup}
            linkType={linkType} setLinkType={setLinkType} linkUrl={linkUrl} setLinkUrl={setLinkUrl}
            youtubeUrl={youtubeUrl} setYoutubeUrl={setYoutubeUrl} buttonText={buttonText} setButtonText={setButtonText}
            sortOrder={sortOrder} setSortOrder={setSortOrder} isActive={isActive} setIsActive={setIsActive}
            setLogo={setLogo} setBanner={setBanner} pdf={pdf} setPdf={setPdf}
            logoPreviewUrl={logoPreviewUrl} bannerPreviewUrl={bannerPreviewUrl}
            actions={<>
              <Button variant="secondary" onClick={goBack} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? "Creating..." : "Create web link"}</Button>
            </>}
          />
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
