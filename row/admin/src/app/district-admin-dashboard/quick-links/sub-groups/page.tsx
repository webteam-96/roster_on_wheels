"use client";

/**
 * Sub Groups — District Admin dashboard V2 listing.
 * ---------------------------------------------------------------------------
 * Additive port of the V1 page
 *   (src/app/districts/[id]/sub-groups/page.tsx)
 * into the DA dashboard shell.
 *
 * V2 conventions:
 *   - districtId from useAuth().selectedDistrictId (no /districts/[id] param).
 *   - NO module-level year Select — the global rotary year comes in via the
 *     top bar as ?yearId=. When yearId is missing we show a "pick a year"
 *     hint instead of fetching.
 *   - Add / Edit navigate to dedicated sub-routes carrying returnTo (= this
 *     listing URL) + yearId. Back honours ?returnTo=, else the Quick Links
 *     landing.
 *   - Member list per group is shown via inline expand (no separate route).
 *   - Navy #17458f / gold #F7A81B / slate palette, rounded-2lg bg-card cards.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { SubGroup, SubGroupDetail } from "@/types/subGroup";
import {
  getDistrictSubGroups,
  getDistrictSubGroupDetail,
  deleteDistrictSubGroup,
  getPhotoUrl,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AlertTriangle } from "@/components/icons";
import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { initials } from "@/app/district-admin-dashboard/district-committee/PersonAvatar";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

export default function DistrictAdminSubGroupsPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");
  // Sub groups are filed under a Rotary year, so the year on screen decides.
  // No currentYearId here on purpose — the year in the URL is the subject.
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(yearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const listingUrl = withSearch("/district-admin-dashboard/quick-links/sub-groups", { yearId, returnTo });

  const goBack = () => {
    router.push(returnTo || withSearch("/district-admin-dashboard/quick-links", { yearId }));
  };
  const goAdd = () => {
    router.push(withSearch("/district-admin-dashboard/quick-links/sub-groups/add", { yearId, returnTo: listingUrl }));
  };
  const goEdit = (group: SubGroup) => {
    router.push(withSearch(`/district-admin-dashboard/quick-links/sub-groups/${group.id}/edit`, { yearId, returnTo: listingUrl }));
  };

  const [groups, setGroups] = useState<SubGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SubGroup | null>(null);

  // Inline member expand
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [detailCache, setDetailCache] = useState<Record<number, SubGroupDetail>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);

  const fetchGroups = useCallback(async () => {
    if (!districtId || !yearId) return;
    setLoading(true);
    try {
      const data = await getDistrictSubGroups(districtId, Number(yearId));
      setGroups(data);
    } catch { setErrorMessage("Failed to load sub groups."); }
    finally { setLoading(false); }
  }, [districtId, yearId]);

  useEffect(() => { fetchGroups(); }, [fetchGroups]);

  const toggleExpand = async (group: SubGroup) => {
    if (expandedId === group.id) { setExpandedId(null); return; }
    setExpandedId(group.id);
    if (!detailCache[group.id]) {
      setLoadingDetailId(group.id);
      try {
        const detail: SubGroupDetail = await getDistrictSubGroupDetail(districtId, group.id);
        setDetailCache((prev) => ({ ...prev, [group.id]: detail }));
      } catch { setErrorMessage("Failed to load group members."); }
      finally { setLoadingDetailId(null); }
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDistrictSubGroup(districtId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Sub group deleted successfully.");
      fetchGroups();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete sub group.");
    }
  };

  const filteredGroups = groups.filter((g) =>
    !searchQuery.trim() || (g.groupName || "").toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Open the largest group's members once the list arrives, so the detail pane is never blank.
  useEffect(() => {
    if (expandedId == null && groups.length > 0) void toggleExpand(groups.reduce((m, g) => (g.memberCount > m.memberCount ? g : m), groups[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups]);

  if (!districtId) return null;

  const totalMembers = groups.reduce((n, g) => n + g.memberCount, 0);
  const largest = groups.reduce<SubGroup | null>((m, g) => (!m || g.memberCount > m.memberCount ? g : m), null);
  const yearLabel = rotaryYears.find((y) => String(y.id) === yearId)?.yearLabel ?? groups[0]?.yearLabel;
  const selected = groups.find((g) => g.id === expandedId) ?? null;
  const detail = selected ? detailCache[selected.id] : undefined;

  return (
    <ProtectedRoute>
      <AgPage>
        {!canManage && <ViewOnlyBadge editableYears={editableYears} />}

        <AgHero
          chips={<>
            <HeroChip dot="#4ADE80">Quick Links</HeroChip>
            {yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}
          </>}
          title="Sub Groups"
          lead="Member groupings for this Rotary year. Pick a group as the recipients of a mass email."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</Button>
              {canManage && yearId && <Button leadingIcon={RiAddLine} onClick={goAdd}>Add sub group</Button>}
            </div>
          }
        >
          <HeroTile label="Groups" value={loading ? "..." : groups.length} sub={yearLabel ? `RY ${yearLabel}` : "This year"} />
          <HeroTile label="Members in groups" value={loading ? "..." : totalMembers} sub="A member can be in more than one" />
          <HeroTile label="Largest group" value={loading ? "..." : largest ? largest.memberCount : 0} sub={largest?.groupName ?? "No groups yet"} />
        </AgHero>

        {!yearId ? (
          <AgCard>
            <p className="m-0 text-headline-semibold text-text-primary">Select a year to continue</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Pick a Rotary year in the top bar to view its sub groups.</p>
          </AgCard>
        ) : loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-4" />
            <Skeleton className="h-[360px] rounded-2lg lg:col-span-8" />
          </div>
        ) : groups.length === 0 ? (
          <AgCard>
            <div className="rounded-2lg border border-dashed border-border-primary p-8">
              <p className="m-0 text-headline-semibold text-text-primary">No sub groups yet</p>
              <p className="m-0 mt-1 max-w-[520px] text-body-regular text-text-secondary">
                A sub group is a named list of members, for example a committee or a project team, that you can email in one go.
              </p>
              {canManage && <div className="mt-4"><Button leadingIcon={RiAddLine} onClick={goAdd}>Add sub group</Button></div>}
            </div>
          </AgCard>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="Groups" hint={`${groups.length} group${groups.length === 1 ? "" : "s"}`} />
              <SearchField aria-label="Search groups" placeholder="Search by group name" value={searchQuery} onChange={setSearchQuery} />
              {filteredGroups.length === 0 ? (
                <p className="m-0 mt-3 text-body-regular text-text-secondary">No results for &quot;{searchQuery}&quot;.</p>
              ) : (
                <ul className="m-0 mt-3 flex max-h-[560px] list-none flex-col gap-1 overflow-y-auto p-0">
                  {filteredGroups.map((g) => {
                    const on = g.id === expandedId;
                    return (
                      <li key={g.id}>
                        <button type="button" aria-pressed={on} onClick={() => { if (!on) void toggleExpand(g); }}
                          className={cx("w-full rounded-2lg px-3 py-2.5 text-start", on ? "bg-background-secondary-default" : "hover:bg-background-secondary-default")}>
                          <span className="flex items-center justify-between gap-2">
                            <span className={cx("min-w-0 truncate text-body-medium text-text-primary", on && "text-body-semibold")}>{g.groupName}</span>
                            <span className="shrink-0 tabular-nums text-body-medium text-text-secondary">{g.memberCount}</span>
                          </span>
                          <span className="mt-1.5 block">
                            <AgProgress value={largest && largest.memberCount > 0 ? (g.memberCount / largest.memberCount) * 100 : 0} label={`${g.groupName}: ${g.memberCount} members`} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </AgCard>

            <AgCard className="min-w-0 lg:col-span-8">
              {selected && (
                <AgSectionHead title={selected.groupName} hint={`${selected.memberCount} member${selected.memberCount === 1 ? "" : "s"}`}
                  action={canManage ? (
                    <span className="flex gap-2">
                      <Button size="small" variant="secondary" leadingIcon={RiPencilLine} onClick={() => goEdit(selected)}>Edit</Button>
                      <Button size="small" variant="secondary" leadingIcon={RiDeleteBinLine} onClick={() => setDeleteTarget(selected)}>Delete</Button>
                    </span>
                  ) : undefined} />
              )}
              {!selected || loadingDetailId === selected.id || !detail ? (
                <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-11 rounded-lg" />)}</div>
              ) : detail.members.length === 0 ? (
                <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">No members in this group.{canManage ? " Edit the group to add members." : ""}</p>
              ) : (
                <AgTable label={`Members of ${selected.groupName}`}>
                  <thead><tr><th className={agTh}>Member</th><th className={agTh}>Club</th><th className={agTh}>Mobile</th><th className={agTh}>Email</th></tr></thead>
                  <tbody>
                    {detail.members.map((m) => (
                      <tr key={m.memberId}>
                        <td className={agTd}>
                          <span className="flex items-center gap-2.5">
                            <Avatar size="sm" src={getPhotoUrl(m.profilePhotoPath) || undefined} initials={initials(m.memberName)} alt="" />
                            <span className="text-body-semibold">{m.memberName}</span>
                          </span>
                        </td>
                        <td className={cx(agTd, "text-text-secondary")}>{m.clubName || "-"}</td>
                        <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{m.mobileNumber || "-"}</td>
                        <td className={cx(agTd, "max-w-[220px] truncate text-text-secondary")} title={m.email ?? undefined}>{m.email || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
          </div>
        )}

        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-text-error-primary"
          title="Delete Sub Group"
          description={
            <>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-text-primary">{deleteTarget?.groupName}</span>? This action cannot be undone.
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
