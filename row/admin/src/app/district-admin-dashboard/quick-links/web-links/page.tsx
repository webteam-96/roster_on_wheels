"use client";

/**
 * V2 — Web Links listing under the District Admin dashboard shell.
 * ---------------------------------------------------------------------------
 * Additive port of V1 (src/app/districts/[id]/weblinks/page.tsx) with the DA
 * shell conventions:
 *   - districtId from useAuth().selectedDistrictId (no /districts/[id] param).
 *   - Folder-tree navigation is URL-driven via ?parentId= (V1 kept it in local
 *     state). Root level = no parentId. Breadcrumb is built from the tree
 *     endpoint so a deep-linked ?parentId still shows the full path.
 *   - Add / Edit navigate to dedicated pages (V1 used inline dialogs), passing
 *     returnTo=<current full listing URL> + parentId + yearId.
 *   - Back honours ?returnTo=; from inside a folder it first pops one level up
 *     the tree, else falls back to the Quick Links landing.
 *   - Web Links are NOT year-wise (same as V1) — yearId is only forwarded so
 *     the shell top-bar year picker stays in sync; never filtered on.
 *   - Palette: navy #17458f / gold #F7A81B / slate tokens; rounded-2lg cards.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { Weblink, WeblinkTree } from "@/types/weblink";
import {
  getDistrictWeblinks,
  getDistrictWeblinkTree,
  deleteDistrictWeblink,
  toggleDistrictWeblinkActive,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless, isCurrentYearSelected, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AlertTriangle } from "@/components/icons";
import {
  RiAddLine, RiArrowLeftLine, RiArrowRightSLine, RiDeleteBinLine, RiExternalLinkLine, RiFolder3Line, RiPencilLine,
} from "@remixicon/react";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Switch } from "@/components/base/switch/switch";
import { cx } from "@/utils/cx";

const WEB_LINKS_BASE = "/district-admin-dashboard/quick-links/web-links";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

// Walk the weblink tree to the node with `id`, returning the ordered path
// (root → node). Empty when not found.
function buildPath(nodes: WeblinkTree[], id: number): WeblinkTree[] {
  for (const n of nodes) {
    if (n.id === id) return [n];
    const sub = buildPath(n.children || [], id);
    if (sub.length) return [n, ...sub];
  }
  return [];
}

const TYPE_COLOR: Record<string, ChipColor> = {
  Folder: "yellow", Page: "blue", URL: "lime", PDF: "rose", None: "neutral",
};

function targetText(w: Weblink): string {
  if (w.childCount > 0) return "-";
  if (w.linkType === "URL" && w.linkUrl) return w.linkUrl;
  if (w.linkType === "PDF" && w.pdfPath) return w.pdfPath.split("/").pop() || w.pdfPath;
  if (w.youtubeUrl) return w.youtubeUrl;
  return "-";
}

export default function DistrictAdminWebLinksPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();

  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");
  const parentIdParam = searchParams.get("parentId");
  const parentId = parentIdParam ? Number(parentIdParam) : null;

  // Web links carry NO Rotary year — one live set — so changing them needs
  // CURRENT-year rights.
  const { years: rotaryYears, currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule
  // alone kept Add and Edit on screen while a past year was selected, which
  // reads as the year rule having failed. The list is not year-filtered —
  // nothing else on the screen changes, only the buttons.
  // `yearId` above is the picker, already read from the URL on this page.
  // The badge on these screens names the CURRENT year, not the member's own
  // years — those do not help here, because only a current-year admin can
  // ever change this data.
  const currentYearLabel = rotaryYears.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYearless(rights, dCurrentYearId, isSuperAdmin)
    && isCurrentYearSelected(Number(yearId ?? "") || 0, dCurrentYearId, rights);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [weblinks, setWeblinks] = useState<Weblink[]>([]);
  const [tree, setTree] = useState<WeblinkTree[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Weblink | null>(null);

  // The current full listing URL — handed to add/edit as returnTo so the whole
  // escape chain (returnTo, parentId, yearId) is preserved.
  const currentListingUrl = withSearch(WEB_LINKS_BASE, {
    parentId: parentIdParam,
    returnTo,
    yearId,
  });

  const breadcrumb = parentId ? buildPath(tree, parentId) : [];

  const fetchWeblinks = useCallback(async () => {
    if (!districtId) return;
    setLoading(true);
    try {
      const result = await getDistrictWeblinks(districtId, parentId ?? undefined);
      setWeblinks(result);
    } catch {
      setWeblinks([]);
      setErrorMessage("Failed to load web links.");
    } finally {
      setLoading(false);
    }
  }, [districtId, parentId]);

  const fetchTree = useCallback(async () => {
    if (!districtId) return;
    try { setTree(await getDistrictWeblinkTree(districtId)); }
    catch { setTree([]); }
  }, [districtId]);

  useEffect(() => { fetchWeblinks(); }, [fetchWeblinks]);
  useEffect(() => { fetchTree(); }, [fetchTree]);
  useEffect(() => { setSearchQuery(""); }, [parentIdParam]);

  const navTo = (pid: number | null) =>
    router.push(withSearch(WEB_LINKS_BASE, { parentId: pid ? String(pid) : undefined, returnTo, yearId }));

  const goBack = () => {
    if (parentId) {
      const path = buildPath(tree, parentId);
      const parentNode = path.length >= 2 ? path[path.length - 2] : null;
      navTo(parentNode ? parentNode.id : null);
      return;
    }
    router.push(returnTo || withSearch("/district-admin-dashboard/quick-links", { yearId }));
  };

  const goAdd = () =>
    router.push(withSearch(`${WEB_LINKS_BASE}/add`, {
      parentId: parentIdParam,
      returnTo: currentListingUrl,
      yearId,
    }));

  const goEdit = (w: Weblink) =>
    router.push(withSearch(`${WEB_LINKS_BASE}/${w.id}/edit`, {
      parentId: parentIdParam,
      returnTo: currentListingUrl,
      yearId,
    }));

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDistrictWeblink(districtId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Web link deleted successfully.");
      fetchWeblinks();
      fetchTree();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete web link.");
    }
  };

  const handleToggleActive = async (w: Weblink) => {
    try {
      await toggleDistrictWeblinkActive(districtId, w.id);
      fetchWeblinks();
    } catch { setErrorMessage("Failed to toggle active status."); }
  };

  const filtered = weblinks.filter((w) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return w.title?.toLowerCase().includes(q) || w.linkType?.toLowerCase().includes(q);
  });
  const isSearching = searchQuery.trim() !== "";

  const openTarget = (w: Weblink) => {
    if (w.linkType === "URL" && w.linkUrl) { window.open(w.linkUrl, "_blank", "noopener,noreferrer"); return; }
    if (w.youtubeUrl) { window.open(w.youtubeUrl, "_blank", "noopener,noreferrer"); return; }
  };

  if (!districtId) return null;

  const typeOf = (w: Weblink) => (w.childCount > 0 ? "Folder" : w.linkType || "None");
  const typeCounts = weblinks.reduce<Record<string, number>>((m, w) => { const t = typeOf(w); m[t] = (m[t] ?? 0) + 1; return m; }, {});
  const active = weblinks.filter((w) => w.isActive).length;
  const folders = typeCounts.Folder ?? 0;
  const here = breadcrumb.length > 0 ? breadcrumb[breadcrumb.length - 1].title : "Top level";

  return (
    <ProtectedRoute>
      <AgPage>
        {!canManage && <ViewOnlyBadge currentYearOnly={currentYearLabel} />}

        <AgHero
          chips={<>
            <HeroChip dot="#4ADE80">Quick Links</HeroChip>
            <HeroChip>{here}</HeroChip>
            {currentYearLabel && <HeroChip>RY {currentYearLabel}</HeroChip>}
          </>}
          title="Web Links"
          lead="Curated URLs, PDFs, pages and folders that members open from the app. Folders hold more links inside."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</Button>
              {canManage && <Button leadingIcon={RiAddLine} onClick={goAdd}>Add link</Button>}
            </div>
          }
        >
          <HeroTile label="Links here" value={loading ? "..." : weblinks.length} sub={breadcrumb.length ? "In this folder" : "At the top level"} />
          <HeroTile label="Shown in the app" value={loading ? "..." : active} sub={loading ? undefined : `${weblinks.length - active} switched off`} />
          <HeroTile label="Folders" value={loading ? "..." : folders} sub="Open one to see its links" />
        </AgHero>

        {breadcrumb.length > 0 && (
          <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-body-medium">
            <button type="button" onClick={() => navTo(null)} className="text-text-secondary hover:text-text-primary hover:underline">Top level</button>
            {breadcrumb.map((item, index) => (
              <span key={item.id} className="flex items-center gap-1">
                <RiArrowRightSLine aria-hidden className="size-4 text-text-tertiary" />
                <button type="button" onClick={() => navTo(item.id)}
                  className={index === breadcrumb.length - 1 ? "text-body-semibold text-text-primary" : "text-text-secondary hover:text-text-primary hover:underline"}>
                  {item.title}
                </button>
              </span>
            ))}
          </nav>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
            <Skeleton className="h-[420px] rounded-2lg lg:col-span-8" />
            <Skeleton className="h-[260px] rounded-2lg lg:col-span-4" />
          </div>
        ) : weblinks.length === 0 ? (
          <AgCard>
            <div className="rounded-2lg border border-dashed border-border-primary p-8">
              <p className="m-0 text-headline-semibold text-text-primary">No web links here</p>
              <p className="m-0 mt-1 max-w-[520px] text-body-regular text-text-secondary">
                Web links are shortcuts members open from the app: a website, a PDF, a page you write, or a folder of more links.
              </p>
              {canManage && <div className="mt-4"><Button leadingIcon={RiAddLine} onClick={goAdd}>Add link</Button></div>}
            </div>
          </AgCard>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <AgCard className="min-w-0 lg:col-span-8">
              <AgSectionHead title={breadcrumb.length ? here : "All links"} hint="Click a folder to open it, or a link to try it."
                action={<SearchField aria-label="Filter links" placeholder="Filter by title or type" className="w-[240px]" value={searchQuery} onChange={setSearchQuery} />} />
              {filtered.length === 0 && isSearching ? (
                <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">No results for &quot;{searchQuery}&quot;.</p>
              ) : (
                <AgTable label="Web links">
                  <thead><tr>
                    <th className={agTh}>Title</th>
                    <th className={agTh}>Type</th>
                    <th className={agTh}>Target</th>
                    <th className={cx(agTh, "text-center")}>In app</th>
                    {canManage && <th className={agTh}><span className="sr-only">Actions</span></th>}
                  </tr></thead>
                  <tbody>
                    {filtered.map((w) => {
                      const isFolder = w.childCount > 0;
                      const isUrl = (w.linkType === "URL" && !!w.linkUrl) || !!w.youtubeUrl;
                      return (
                        <tr key={w.id}>
                          <td className={cx(agTd, "min-w-[180px] text-body-semibold")}>
                            {isFolder ? (
                              <button type="button" onClick={() => navTo(w.id)} title="Open folder"
                                className="inline-flex items-center gap-2 text-start text-text-primary hover:underline">
                                <RiFolder3Line aria-hidden className="size-4 shrink-0 text-text-tertiary" />{w.title}
                                <span className="text-body-regular text-text-tertiary">({w.childCount})</span>
                              </button>
                            ) : isUrl ? (
                              <button type="button" onClick={() => openTarget(w)} title="Open link"
                                className="inline-flex items-center gap-2 text-start text-text-primary hover:underline">
                                {w.title}<RiExternalLinkLine aria-hidden className="size-3.5 text-text-tertiary" />
                              </button>
                            ) : <span>{w.title}</span>}
                          </td>
                          <td className={agTd}><Chip variant="subtle" color={TYPE_COLOR[typeOf(w)] ?? "neutral"}>{typeOf(w)}</Chip></td>
                          <td className={cx(agTd, "max-w-[200px]")}>
                            <span className="block truncate text-text-secondary" title={targetText(w)}>{targetText(w)}</span>
                          </td>
                          <td className={cx(agTd, "text-center")}>
                            <Switch aria-label={`Active: ${w.title}`} isSelected={w.isActive} onChange={() => handleToggleActive(w)} isDisabled={!canManage} />
                          </td>
                          {canManage && (
                            <td className={cx(agTd, "whitespace-nowrap text-end")}>
                              <span className="inline-flex gap-1">
                                <Button size="small" variant="secondary" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${w.title}`} onClick={() => goEdit(w)} />
                                <Button size="small" variant="secondary" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${w.title}`} onClick={() => setDeleteTarget(w)} />
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </AgTable>
              )}
            </AgCard>

            <AgCard className="lg:col-span-4">
              <AgSectionHead title="By type" hint={`${weblinks.length} item${weblinks.length === 1 ? "" : "s"} ${breadcrumb.length ? "in this folder" : "at the top level"}`} />
              <AgShareBar metric="Links" total={weblinks.length}
                items={Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ id: t, name: t, value: n, display: String(n) }))} />
              <div className="mt-5 border-t border-separator-border pt-4">
                <AgProgress value={weblinks.length ? (active / weblinks.length) * 100 : 0} label="Share shown in the app" />
                <p className="m-0 mt-2 text-body-regular text-text-secondary">{active} of {weblinks.length} are switched on and show in the app.</p>
              </div>
            </AgCard>
          </div>
        )}

        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Web Link"
          description={
            <>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-text-primary">{deleteTarget?.title}</span>?
              This will also delete all child links.
            </>
          }
          confirmLabel="Delete"
          confirmClassName="bg-button-danger text-text-white"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
