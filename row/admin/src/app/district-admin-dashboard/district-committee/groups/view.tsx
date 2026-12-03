"use client";

/**
 * District Committee — Groups (DA-dashboard palette).
 *
 * Mirrors `/districts/[id]/district-committee/v2/groups/page.tsx` 1:1 in
 * behaviour, but rendered inside the DistrictAdminDashboardLayoutClient shell.
 * Reads districtId from AuthContext (selectedDistrictId) instead of the URL,
 * and defaults returnTo/back to the DA-dashboard landing page. Drilling into
 * a specific group still routes to the V1 `groups/[groupId]` page (out of
 * scope this round).
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RotaryYear } from "@/types/rotaryYear";
import {
  getCommitteeGroups, getCommitteeGroupAvailableYears,
  deleteCommitteeGroup, getRotaryYears, getDistrict, reorderCommitteeGroups,
} from "@/services/api";
import { useDragSort } from "@/hooks/useDragSort";
import { RiAddLine, RiDeleteBinLine, RiDraggable, RiPencilLine } from "@remixicon/react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button as UiButton } from "@/components/ui/button";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { ArrowLeft, AlertTriangle } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";

const PAGE_SIZE = 10000; // no pagination — full list so drag-sort works across all groups

// Auto-managed CP/CS groups — populated only via BOD; no manual edit/delete in UI.
// Pattern matches backend DcAutoGroupService.AutoGroupPattern (singular: "Club President" / "Club Secretary").
const isAutoManagedGroup = (groupName?: string): boolean => {
  if (!groupName) return false;
  return /^(Club Presidents?|Club Secretar(y|ies))( \d{4}-\d{2})?$/.test(groupName.trim());
};

export function GroupCommitteeView({ embedded = false }: { embedded?: boolean } = {}) {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const currentYearId = searchParams.get("yearId");
  // ALWAYS route back to the district-committee landing (not straight to
  // returnTo). The landing then honours returnTo. Chain: sub-page →
  // landing → returnTo. Carry returnTo + yearId forward.
  const backParams = new URLSearchParams();
  if (returnTo) backParams.set("returnTo", returnTo);
  if (currentYearId) backParams.set("yearId", currentYearId);
  const backQs = backParams.toString();
  const goBack = () => router.push(
    `/district-admin-dashboard/district-committee${backQs ? `?${backQs}` : ""}`,
  );


  const [districtName, setDistrictName] = useState("");
  const [groups, setGroups] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");

  // A committee group and its members belong to a Rotary year. Sub-groups hang
  // off a group, so the group's year governs those too.
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));
  const [loading, setLoading] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const memberTotal = groups.reduce((n: number, g: any) => n + (Number(g.memberCount) || 0), 0);
  const { dragProps } = useDragSort(groups, setGroups, async (ids) => {
    try { await reorderCommitteeGroups(districtId, ids); } catch { setErrorMessage("Failed to save order."); }
  });

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

  // Global year filter — the top-bar (?yearId=) is the ONLY year source
  // for this page. Trust it verbatim so empty years show empty state.
  const urlYearId = searchParams.get("yearId");

  useEffect(() => {
    if (!districtId) return;
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, allYrs, available] = await Promise.all([
          getDistrict(districtId), getRotaryYears(), getCommitteeGroupAvailableYears(districtId),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        const availableIds = new Set(available.map((y: any) => Number(y.id)));
        const currentYear = allYrs.find((y: any) => y.isCurrent);
        if (currentYear) availableIds.add(currentYear.id);
        const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
        setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
        if (urlYearId) {
          setSelectedYearId(urlYearId);
        } else {
          const cy = currentYear || filtered.find((y: any) => y.isCurrent) || filtered[0];
          if (cy) setSelectedYearId(String(cy.id));
        }
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

  // React to top-bar year changes verbatim.
  useEffect(() => {
    if (!urlYearId) return;
    if (urlYearId !== selectedYearId) setSelectedYearId(urlYearId);
  }, [urlYearId, selectedYearId]);

  const fetchGroups = useCallback(async (yearId: number, pageNum: number = 1, search?: string) => {
    setLoadingGroups(true);
    try {
      const data = await getCommitteeGroups(districtId, yearId, pageNum, PAGE_SIZE, search || undefined);
      if (Array.isArray(data)) {
        setGroups(data); setTotalCount(data.length); setTotalPages(1);
      } else {
        setGroups(Array.isArray(data?.items) ? data.items : []);
        setTotalCount(Number(data?.totalCount || 0));
        setTotalPages(Number(data?.totalPages || 0));
      }
    } catch { setErrorMessage("Failed to load groups."); }
    finally { setLoadingGroups(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchGroups(Number(selectedYearId), page, searchTerm);
    else { setGroups([]); setTotalCount(0); setTotalPages(0); }
  }, [selectedYearId, page, searchTerm, fetchGroups]);

  useEffect(() => { setPage(1); }, [selectedYearId]);

  if (!districtId) return null; // wait for auth

  const handlePageChange = (newPage: number) => setPage(newPage);
  const handleSearch = () => { setPage(1); setSearchTerm(searchDraft.trim()); };
  const clearSearch = () => { setSearchDraft(""); setSearchTerm(""); setPage(1); };

  const refreshYears = async () => {
    try {
      const [av, allYrs] = await Promise.all([getCommitteeGroupAvailableYears(districtId), getRotaryYears()]);
      const availableIds = new Set(av.map((y: any) => Number(y.id)));
      const currentYear = allYrs.find((y: any) => y.isCurrent);
      if (currentYear) availableIds.add(currentYear.id);
      const filtered = allYrs.filter((y: any) => availableIds.has(y.id));
      setAllYears(filtered.length > 0 ? filtered : currentYear ? [currentYear] : []);
    } catch {}
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCommitteeGroup(districtId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Group deleted.");
      fetchGroups(Number(selectedYearId), page, searchTerm);
      refreshYears();
    } catch { setDeleteTarget(null); setErrorMessage("Failed to delete."); }
  };

  const body = (
      <div className="space-y-6">
        {!canManage && (
          <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
        )}

        {!embedded && <DistrictMembershipTabBar />}
        {!embedded && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <UiButton
                variant="outline"
                size="icon"
                onClick={goBack}
                className="border-slate-200 bg-card hover:bg-slate-50 text-slate-700"
              >
                <ArrowLeft className="h-4 w-4" />
              </UiButton>
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-ink">
                  {districtName ? `${districtName} - Group Committee` : "Group Committee"}
                </h2>
                <p className="text-slate-600 text-sm">Manage groups with members and sub-groups</p>
              </div>
            </div>
          </div>
        )}

        <AgCard padded={false} className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5">
            <AgSectionHead
              title="Group committees"
              hint={loading || loadingGroups ? "Loading" : `${totalCount} group${totalCount === 1 ? "" : "s"}, ${memberTotal} member place${memberTotal === 1 ? "" : "s"}${searchTerm ? ` match "${searchTerm}"` : ""}. Open a group for its members and sub-groups`}
            />
            {!loading && allYears.length > 0 && (
              <form className="mb-4 flex w-full flex-wrap items-center gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); handleSearch(); }}>
                {/* Year comes from the top bar (?yearId=); this box only searches. */}
                <SearchField className="w-full sm:w-64" aria-label="Search groups by name" placeholder="Group name"
                  value={searchDraft} onChange={setSearchDraft} onSubmit={handleSearch} onClear={clearSearch} />
                <Button type="submit" variant="secondary">Search</Button>
                {/* Add Group opens the dedicated add page (name + mandatory members), no popup. */}
                {canManage && selectedYearId && (
                  <Button type="button" leadingIcon={RiAddLine} onClick={() => router.push(`/district-admin-dashboard/district-committee/groups/add${backQs ? `?${backQs}` : ""}`)}>Add group</Button>
                )}
              </form>
            )}
          </div>

          {(loading || loadingGroups) && (
            <div className="flex flex-col gap-3 p-6 pt-0" aria-busy="true">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          )}

          {!loading && !loadingGroups && selectedYearId && groups.length === 0 && (
            <div className="m-6 mt-0 rounded-lg border border-dashed border-separator-border p-8">
              <h3 className="m-0 text-headline-semibold text-text-primary">{searchTerm ? `No group matches "${searchTerm}"` : "No group committees for this year yet"}</h3>
              <p className="m-0 mt-2 max-w-xl text-body-regular text-text-secondary">
                {searchTerm ? "Try another name, or clear the search."
                  : "Groups gather committee members by portfolio, each with its own sub-groups. Club President and Club Secretary groups fill in by themselves from each club's Board of Directors."}
              </p>
              {!searchTerm && canManage && (
                <div className="mt-5"><Button leadingIcon={RiAddLine} onClick={() => router.push(`/district-admin-dashboard/district-committee/groups/add${backQs ? `?${backQs}` : ""}`)}>Add the first group</Button></div>
              )}
            </div>
          )}

          {!loading && !loadingGroups && groups.length > 0 && (
            <AgTable label="Group committees">
              <thead>
                <tr>
                  <th className={`${agTh} w-12 text-end`}>#</th>
                  <th className={agTh}>Group</th>
                  <th className={agTh}>Type</th>
                  <th className={`${agTh} text-end`}>Members</th>
                  <th className={`${agTh} text-end`}>Sub-groups</th>
                  <th className={agTh}><span className="sr-only">Actions</span></th>
                  {canManage && <th className={`${agTh} w-12`}><span className="sr-only">Sort</span></th>}
                </tr>
              </thead>
              <tbody>
                {groups.map((g: any, idx: number) => {
                  const auto = isAutoManagedGroup(g.groupName);
                  return (
                    <tr key={g.id} className={navigatingId === g.id ? "pointer-events-none opacity-70" : ""}>
                      <td className={`${agTd} text-end tabular-nums text-text-tertiary`}>{idx + 1}</td>
                      <td className={`${agTd} min-w-52`}>
                        {navigatingId === g.id ? <span aria-busy="true">{g.groupName}</span> : g.groupName}
                      </td>
                      <td className={agTd}>
                        {auto
                          ? <span title="Auto-managed by BOD: edit via Board of Directors"><Chip variant="caption" color="blue">Auto from BOD</Chip></span>
                          : <Chip variant="caption" color="neutral">Manual</Chip>}
                      </td>
                      <td className={`${agTd} text-end tabular-nums`}>{g.memberCount || 0}</td>
                      <td className={`${agTd} text-end tabular-nums`}>{g.subGroupCount || 0}</td>
                      <td className={agTd}>
                        <div className="flex justify-end gap-1">
                          {canManage && !auto && (
                            <>
                              <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Open ${g.groupName}`}
                                onClick={() => { setNavigatingId(g.id); router.push(`/district-admin-dashboard/district-committee/groups/${g.id}${backQs ? `?${backQs}` : ""}`); }} />
                              <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${g.groupName}`} onClick={() => setDeleteTarget(g)} />
                            </>
                          )}
                        </div>
                      </td>
                      {canManage && (
                        <td className={`${agTd} text-center`} {...dragProps(idx)}>
                          <RiDraggable className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" aria-label="Drag to reorder" />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          )}
        </AgCard>

        <AlertModal open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)} icon={AlertTriangle} iconClassName="text-red-600" title="Delete Group" description="Are you sure? This will delete the group, all its members, sub-groups, and sub-group members." confirmLabel="Delete" confirmClassName="bg-red-600 text-white hover:bg-red-700" onConfirm={handleDelete} cancelLabel="Cancel" onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
  );
  return embedded ? body : <ProtectedRoute>{body}</ProtectedRoute>;
}
