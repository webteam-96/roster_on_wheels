"use client";

/**
 * District Admin Dashboard — Membership page (Wave 13D2)
 * ---------------------------------------------------------------------------
 * Layout (new, per user request 2026-07-03):
 *   1. Global topbar (from DashboardShell) — district + year picker
 *   2. Five-tab strip: Directory · Directors · District Committee ·
 *        Assistant Governors · Clubs
 *   3. TAB CONTENT is the whole page below the tabs.
 *        - Directory tab: 3 KPI cards (Total / New / Terminated) then a
 *          full member listing with grid/table toggle, search, pagination,
 *          MemberDetailDialog — behaviour ported from
 *          /districts/[id]/members so district admins get the same view
 *          inline in their dashboard.
 *        - Role tabs (Directors etc.): existing 3-stat blocks (count,
 *          active, read-only access) reading from the Wave 13A2
 *          DistrictAdminMembershipResponse.TabCounts array.
 *   4. The old "Set District Membership Goal" banner + Section header +
 *      Active Members KPI are removed.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AgTabSwap from "@/components/ag/AgTabSwap";
import DistrictCommitteeTab from "../district-committee/page";
import AgTab from "../ag/page";
import ClubsTab from "../clubs/page";
import { MoreHorizontal, ShieldCheck, ShieldOff, Eye, CalendarDays } from "@/components/icons";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgClubBars } from "@/components/ag/AgClubBars";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Button as BoardButton } from "@/components/base/buttons/button";
import { Pagination as BoardPagination } from "@/components/base/pagination/pagination";
import { cx } from "@/utils/cx";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import MemberDetailDialog from "@/components/MemberDetailDialog";
import { DistrictMember } from "@/types/district";
import { PagedResult } from "@/types/member";
import {
  getDistrictMembers, getPhotoUrl,
  assignDistrictAdmin, removeDistrictAdmin, assignDistrictAdminByDistrictAdmin,
  saveAdminYears, adminYearsSavedMessage,
} from "@/services/api";
import AdminYearsDialog from "@/components/AdminYearsDialog";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { districtYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { ListPageSkeleton, SkeletonRows } from "@/components/row/AppKit";

// -----------------------------------------------------------------------------
// Wave 13A2 extended shape (loose-typed — not yet on the strong DTO).
// -----------------------------------------------------------------------------
interface KpiBlock {
  totalMembers?: number;
  activeMembers?: number;
  newThisYear?: number;
  terminated?: number;
  isPending?: boolean;
}
interface TabStat {
  count?: number;
  active?: number;
  percent?: number;
  readOnlyAccess?: number;
  status?: string;
  isPending?: boolean;
}
interface TabsBlock {
  districtCommittee?: TabStat;
  assistantGovernors?: TabStat;
  clubs?: TabStat;
  isPending?: boolean;
}
interface ExtendedMembership {
  kpis?: KpiBlock;
  tabs?: TabsBlock;
}

// Role tabs — keys that map to TabsBlock fields (all except "directory")
type RoleTabKey = "districtCommittee" | "assistantGovernors" | "clubs";
type TabKey = "directory" | RoleTabKey;

const TAB_LABELS: Record<TabKey, string> = {
  directory: "Directory",
  districtCommittee: "District Committee",
  assistantGovernors: "Assistant Governors",
  clubs: "Clubs",
};

const ROLE_TAB_KEYS: RoleTabKey[] = ["districtCommittee", "assistantGovernors", "clubs"];

const TAB_HINTS: Record<RoleTabKey, string> = {
  districtCommittee: "District committee and group committees, with officer progression",
  assistantGovernors: "Who looks after which clubs this Rotary year",
  clubs: "Every club in the district, with meetings, sync and websites",
};

function PendingChip({ label = "Pending" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-amber-200">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      {label}
    </span>
  );
}

export default function DistrictAdminMembershipPage() {
  const { membership, status } = useDistrictAdminCache();
  const { isSuperAdmin, selectedDistrictId, user } = useAuth();
  // Viewer is a District Admin (this page is already district-admin-guarded, but we
  // gate the make-admin action on the precise scoped role too).
  const isDistrictAdmin = (user?.scopedRoles ?? []).some(
    (r) => r.roleName === "Admin" && r.scope === "district",
  );
  // ── YWAR-DISTRICT-DIRECTORY-REMOVE-ADMIN ────────────────────────────────
  // Remove Admin is guarded server-side by AdminYearGuard.DistrictYearlessAsync
  // (DistrictModulesController RemoveDistrictAdmin), so it needs CURRENT-year
  // district rights — a 2025-26 admin was offered the button and then told
  // "changing it needs admin rights for the current Rotary year".
  //
  // ⚠️ Make Admin is deliberately NOT gated the same way. Its server route
  // (AssignDistrictAdmin) carries no year-less guard on purpose — the years
  // BEING GRANTED decide, clamped to the ones the caller holds, so a past-year
  // admin is meant to appoint for their own year. Hiding it here would take
  // away something that works.
  //
  // `unknown` (an older API that sends no year data) and allYears ride through
  // canEditYearless — silence must never read as a lockout.
  const { years: rotaryYears, currentYearId: currentRotaryYearId } = useRotaryYears();
  const currentRotaryYearLabel =
    rotaryYears.find((y) => y.id === currentRotaryYearId)?.yearLabel ?? "";
  const searchParams = useSearchParams();
  const currentYearId = searchParams.get("yearId");

  // Read ?tab= from URL to restore the last-clicked tab on return-navigation
  // (see getRoleTabV2Href which embeds it in returnTo). If URL doesn't carry
  // a valid tab key, default to "directory".
  const initialTabFromUrl = (() => {
    const raw = searchParams.get("tab");
    if (raw === "directory") return "directory" as TabKey;
    if (raw && ROLE_TAB_KEYS.includes(raw as RoleTabKey)) return raw as TabKey;
    return "directory" as TabKey;
  })();
  // Role tabs act as navigation links — clicking one navigates away; only
  // Directory content renders inline (always visible below the tab bar).
  // that jump straight to the module's V2 page. If tabs value goes stale
  // after a click (before the route swap paints), we snap it back.
  const [activeTab, setActiveTab] = useState<TabKey>(initialTabFromUrl);
  // Tabs opened once stay mounted (hidden), so going back to one shows it at once.
  const [visited, setVisited] = useState<TabKey[]>([initialTabFromUrl]);

  // Directory-tab local state — mirrors /districts/[id]/members --------------
  const [dirData, setDirData] = useState<PagedResult<DistrictMember> | null>(null);
  const [dirLoading, setDirLoading] = useState(true);
  const [dirPage, setDirPage] = useState(1);
  const [dirSearch, setDirSearch] = useState("");
  const [detailMemberId, setDetailMemberId] = useState<number | null>(null);
  const [roleLoading, setRoleLoading] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const data = membership;
  const ext = data as unknown as ExtendedMembership | undefined;
  const districtIdForApi = selectedDistrictId ?? data?.district.districtId ?? 0;

  // See YWAR-DISTRICT-DIRECTORY-REMOVE-ADMIN above. Keyed off districtIdForApi,
  // NOT selectedDistrictId — that is null for a SuperAdmin whose district comes
  // from the cached payload, and reading rights for district 0 would hide the
  // action from someone who holds it.
  const districtRights = districtYearRights(user?.scopedRoles, districtIdForApi);
  const canRemoveAdmin = canEditYearless(districtRights, currentRotaryYearId, isSuperAdmin);

  const fetchDirectory = useCallback(async (pageNum: number, search: string) => {
    if (!districtIdForApi) return;
    setDirLoading(true);
    try {
      const result = await getDistrictMembers(districtIdForApi, pageNum, 20, search || undefined);
      setDirData(result);
    } catch { /* handled via ErrorAlert if needed */ }
    finally { setDirLoading(false); }
  }, [districtIdForApi]);

  // Load first page when the Directory tab is active (skip when user came
  // back on a role-tab highlight — content isn't rendered so a fetch would
  // be wasted).
  useEffect(() => {
    if (districtIdForApi > 0 && activeTab === "directory" && !dirData) {
      fetchDirectory(1, "");
    }
  }, [districtIdForApi, activeTab, dirData, fetchDirectory]);

  // ── Early returns — AFTER all hooks above (Rules of Hooks) ──────────────
  // District admin rights are per Rotary year — pick them before promoting.
  // ⚠️ Must sit above EVERY early return below: a hook has to run on each
  // render, or React counts a different number once the data arrives.
  const [adminYearTarget, setAdminYearTarget] = useState<{ id: number; name: string; editing?: boolean } | null>(null);

  if (status === "loading" && !membership) return <AgPageSkeleton />;
  if (status === "error" && !membership) return <AgError message="Failed to load membership." />;
  if (!membership || !data || !ext) return null;

  // ── Resolve KPI values ──────────────────────────────────────────────────
  const kpisPending = ext.kpis?.isPending === true;
  const kpiTotal        = ext.kpis?.totalMembers ?? data.totalMembers;
  const kpiNewThisYear  = ext.kpis?.newThisYear  ?? data.newMembersThisYear;
  const kpiTerminated   = ext.kpis?.terminated   ?? data.terminatedThisYear;

  // Role-tab stats block (Total / Active / Read-Only) was removed on
  // user request — the role tabs now show a single "Open Manager" button
  // that links out to the module's V2 page. No tab-stat resolution needed.

  // ── Directory listing filters/handlers ──────────────────────────────────
  const handleDirSearch = () => {
    setDirPage(1);
    fetchDirectory(1, dirSearch);
  };
  const handleDirKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); handleDirSearch(); }
  };
  const handleDirPageChange = (newPage: number) => {
    setDirPage(newPage);
    fetchDirectory(newPage, dirSearch);
  };

  const dirItems = dirData?.items ?? [];
  const dirFiltered = dirItems;

  const handleMakeAdmin = (memberId: number, memberName: string) => {
    setAdminYearTarget({ id: memberId, name: memberName });
  };

  const handleConfirmAdminYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    if (!adminYearTarget) return;
    const { id: memberId, name: memberName } = adminYearTarget;
    setRoleLoading(memberId);
    try {
      // Use the district-admin-scoped endpoint — it authorizes both SuperAdmin and a
      // District Admin of this district, and NEVER grants club access (that stays
      // SuperAdmin-only via the district directory toggle).
      await assignDistrictAdminByDistrictAdmin(districtIdForApi, memberId, picked);
      setAdminYearTarget(null);
      setSuccessMessage(
        picked.allYears
          ? `${memberName} has been made District Admin for all Rotary years.`
          : `${memberName} has been made District Admin for ${picked.yearIds.length} Rotary year${picked.yearIds.length === 1 ? "" : "s"}.`
      );
      fetchDirectory(dirPage, dirSearch);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to assign District Admin role.");
      throw err;   // keeps the dialog open with the reason
    } finally {
      setRoleLoading(null);
    }
  };

  // "Edit Years": same picker, pre-ticked with what they hold; saves in place.
  const handleConfirmEditYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    if (!adminYearTarget) return;
    const { id: memberId, name: memberName } = adminYearTarget;
    setRoleLoading(memberId);
    try {
      const res = await saveAdminYears({ kind: "district", districtId: districtIdForApi }, memberId, picked);
      setAdminYearTarget(null);
      setSuccessMessage(adminYearsSavedMessage(memberName, res));
      fetchDirectory(dirPage, dirSearch);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update admin years.");
      throw err;
    } finally {
      setRoleLoading(null);
    }
  };

  const handleRemoveAdmin = async (memberId: number, memberName: string) => {
    setRoleLoading(memberId);
    try {
      await removeDistrictAdmin(districtIdForApi, memberId);
      setSuccessMessage(`District Admin role removed from ${memberName}.`);
      fetchDirectory(dirPage, dirSearch);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to remove District Admin role.");
    } finally {
      setRoleLoading(null);
    }
  };

  const genderUnknown = Math.max(0, kpiTotal - (data.maleMembers ?? 0) - (data.femaleMembers ?? 0));
  const clubRows = [...(data.clubBreakdown ?? [])].sort((a, b) => b.members - a.members);
  const trend = data.monthlyTrend ?? [];
  const ageGroups = data.ageGroups ?? [];
  const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

  return (
    <div className="flex flex-col gap-5">
      {/* Full-screen loader while a Make/Remove Admin request is in flight. */}
      {roleLoading !== null && (
        <div className="fixed inset-0 z-100 flex flex-col items-center justify-center gap-3 bg-accent-950/60">
          <ListPageSkeleton />
          <p className="m-0 text-body-medium text-white">Updating admin role…</p>
        </div>
      )}

      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {data.district.yearLabel || "–"}</HeroChip>
          {data.district.districtNumber && <HeroChip>District {data.district.districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(data.district.totalClubs ?? clubRows.length)} clubs</HeroChip>
        </>}
        title="Membership"
        lead="Every member across the district's clubs: who joined, who left, and the full directory with admin roles."
      >
        <HeroTile label="Total Members" value={kpisPending ? "–" : fmtInt(kpiTotal)} sub={kpisPending ? "Pending" : "District-wide"} />
        <HeroTile label="New This Year" value={kpisPending ? "–" : fmtInt(kpiNewThisYear)} sub={`RY ${data.district.yearLabel}`} />
        <HeroTile label="Terminated" value={kpisPending ? "–" : fmtInt(kpiTerminated)} sub={`RY ${data.district.yearLabel}`} />
        <HeroTile label="Net Change" value={kpisPending ? "–" : `${kpiNewThisYear - kpiTerminated >= 0 ? "+" : ""}${fmtInt(kpiNewThisYear - kpiTerminated)}`} sub="Joined minus left" />
      </AgHero>

      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        <AgCard className="xl:col-span-5">
          <AgSectionHead title="Who our members are" hint="Gender split and the size of each club" />
          <AgDonut
            metric="Members"
            total={fmtInt(kpiTotal)}
            items={[
              { id: "male", name: "Male", value: data.maleMembers ?? 0, display: fmtInt(data.maleMembers ?? 0) },
              { id: "female", name: "Female", value: data.femaleMembers ?? 0, display: fmtInt(data.femaleMembers ?? 0) },
              { id: "unknown", name: "Not recorded", value: genderUnknown, display: fmtInt(genderUnknown) },
            ]}
          />
          {clubRows.length > 0 && (
            <div className="mt-5 border-t border-separator-border pt-5">
              <p className="m-0 mb-3 text-body-medium text-text-secondary">Members by club</p>
              <AgClubBars metric="members" items={clubRows.slice(0, 8).map((c) => ({ id: c.clubId, name: c.clubName, value: c.members, display: fmtInt(c.members) }))} />
            </div>
          )}
        </AgCard>

        <AgCard className="xl:col-span-7">
          <AgSectionHead title="Joiners by month" hint={`New members by month · RY ${data.district.yearLabel}`} />
          {trend.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No joiners recorded yet this year.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trend}>
                <CartesianGrid vertical={false} stroke={AG.line} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: AG.muted }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: AG.muted }} width={28} allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${AG.line}`, boxShadow: "none" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="male" name="Male" stroke={AG.blueDark} fill={AG.blueDark} fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="female" name="Female" stroke={AG.gold} fill={AG.gold} fillOpacity={0.12} strokeWidth={2} />
                <Area type="monotone" dataKey="honorary" name="Honorary" stroke={AG.blue} fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
          {ageGroups.length > 0 && (
            <div className="mt-5 flex flex-col gap-2.5 border-t border-separator-border pt-5">
              <p className="m-0 text-body-medium text-text-secondary">Age groups</p>
              {ageGroups.map((g) => (
                <div key={g.label} className="grid grid-cols-[4rem_1fr_2.5rem] items-center gap-3">
                  <span className="text-body-2-medium text-text-secondary">{g.label}</span>
                  <AgProgress value={(g.count / Math.max(1, ...ageGroups.map((x) => x.count))) * 100} tone="navy" label={`Age ${g.label}: ${g.count}`} />
                  <span className="text-end text-body-2-medium tabular-nums text-text-primary">{fmtInt(g.count)}</span>
                </div>
              ))}
            </div>
          )}
        </AgCard>
      </div>

      <AgCard>
        {/* Role tabs are NAVIGATION LINKS to their module pages; only Directory renders inline below. */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            const key = v as TabKey;
            startTransition(() => {
              setActiveTab(key);
              setVisited((list) => (list.includes(key) ? list : [...list, key]));
            });
            // Keep the tab in the URL (no navigation) so Back from a club or member returns to it.
            const qs = new URLSearchParams(window.location.search);
            if (key === "directory") qs.delete("tab"); else qs.set("tab", key);
            window.history.replaceState(null, "", `${window.location.pathname}${qs.size ? `?${qs}` : ""}`);
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="m-0 text-headline-semibold text-text-primary">{TAB_LABELS[activeTab]}</h2>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">
                {activeTab !== "directory"
                  ? TAB_HINTS[activeTab]
                  : dirData ? `${fmtInt(dirData.totalCount)} records · click a row for details` : "Members of every club"}
              </p>
            </div>
            <TabsList className="h-auto flex-wrap gap-1 rounded-2lg bg-background-secondary-default p-1">
              {(Object.keys(TAB_LABELS) as TabKey[]).map((k) => (
                <TabsTrigger key={k} value={k} className="rounded-lg px-3 py-1.5 text-body-medium">
                  {TAB_LABELS[k]}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="directory" className="mt-5 flex flex-col gap-4">
            {/* YWAR-DISTRICT-DIRECTORY-REMOVE-ADMIN: says why Remove Admin is gone, only to someone who would have had it. */}
            {(isSuperAdmin || isDistrictAdmin) && !canRemoveAdmin && (
              <ViewOnlyBadge
                currentYearOnly={currentRotaryYearLabel}
                currentYearOnlyActions="remove an admin, or add, edit and delete"
              />
            )}

            <div className="flex flex-wrap items-center gap-2" onKeyDown={handleDirKeyDown}>
              <SearchField
                aria-label="Search members"
                placeholder="Search by member name, email, or Rotary ID"
                value={dirSearch}
                onChange={setDirSearch}
                className="min-w-[220px] flex-[1_1_360px]"
              />
              <BoardButton size="medium" onClick={handleDirSearch}>Search</BoardButton>
              {dirSearch && (
                <BoardButton variant="ghost" size="medium" onClick={() => { setDirSearch(""); setDirPage(1); fetchDirectory(1, ""); }}>
                  Clear
                </BoardButton>
              )}
            </div>

            {dirLoading && <SkeletonRows />}

            {!dirLoading && dirData && dirData.items.length === 0 && (
              <div className="flex flex-col gap-1 rounded-2lg bg-background-secondary-default p-8 text-center">
                <p className="m-0 text-headline-semibold text-text-primary">No members found</p>
                <p className="m-0 text-body-regular text-text-secondary">Try a different name, email or Rotary ID.</p>
              </div>
            )}

            {!dirLoading && dirData && dirFiltered.length > 0 && (
              <>
                <AgTable label="District member directory">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Member</th>
                      <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Rotary ID</th>
                      <th scope="col" className={cx(agTh, "hidden lg:table-cell")}>Phone</th>
                      <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Club</th>
                      <th scope="col" className={agTh}>Roles</th>
                      <th scope="col" className={cx(agTh, "text-end!")}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {dirFiltered.map((member, i) => {
                      const photoUrl = getPhotoUrl(member.profilePhotoPath);
                      const displayRoles = member.roles?.filter(r => !(r === "Member" && member.roles.some(x => x === "Admin" || x === "Club Admin" || x === "District Admin" || x === "SuperAdmin")));
                      return (
                        <tr
                          // The same member appears once per club, so the id alone is not unique.
                          key={`${member.id}-${member.clubName ?? ""}-${i}`}
                          className={cx("cursor-pointer", roleLoading === member.id && "pointer-events-none opacity-60")}
                          onClick={() => setDetailMemberId(member.id)}
                        >
                          <td className={agTd}>
                            <div className="flex min-w-0 items-center gap-3">
                              <Avatar size="md" color="blue" src={photoUrl || undefined} alt="" initials={initials(member.memberName)} aria-hidden />
                              <div className="min-w-0">
                                <p className="m-0 truncate text-body-semibold text-text-primary">{member.memberName}</p>
                                <p className="m-0 truncate text-body-2-medium text-text-secondary">{member.emailId || "No email"}</p>
                              </div>
                            </div>
                          </td>
                          <td className={cx(agTd, "hidden whitespace-nowrap tabular-nums text-text-secondary md:table-cell")}>{member.rotaryId || "–"}</td>
                          <td className={cx(agTd, "hidden whitespace-nowrap tabular-nums text-text-secondary lg:table-cell")}>{member.primaryMobileNumber || "–"}</td>
                          <td className={cx(agTd, "hidden text-text-secondary md:table-cell")}>{member.clubName || "–"}</td>
                          <td className={agTd}>
                            <div className="flex flex-wrap gap-1">
                              {(displayRoles && displayRoles.length > 0 ? displayRoles : ["Member"]).map((role) => (
                                <Chip key={role} variant="subtle" color={role.includes("Admin") ? "blue" : "gray"}>{role}</Chip>
                              ))}
                            </div>
                          </td>
                          <td className={cx(agTd, "text-end")} onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              {/* View: always shown, outside every permission gate (the cell stops row clicks). */}
                              <BoardButton variant="ghost" size="small" iconOnly leadingIcon={Eye} aria-label={`View details for ${member.memberName}`} onClick={() => setDetailMemberId(member.id)} />
                              {(isSuperAdmin || isDistrictAdmin) && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8 text-text-secondary">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    {/* A SuperAdmin can also be made this district's Admin (user 2026-10-09). */}
                                    {member.hasDistrictAdminRole ? (
                                      <>
                                        {/* Edit Years follows Make Admin's rule (years being granted), not Remove Admin's gate. */}
                                        <DropdownMenuItem onClick={() => setAdminYearTarget({ id: member.id, name: member.memberName, editing: true })}>
                                          <CalendarDays className="mr-2 h-4 w-4" />Edit Years
                                        </DropdownMenuItem>
                                        {canRemoveAdmin && (
                                          <DropdownMenuItem onClick={() => handleRemoveAdmin(member.id, member.memberName)}>
                                            <ShieldOff className="mr-2 h-4 w-4" />Remove Admin
                                          </DropdownMenuItem>
                                        )}
                                      </>
                                    ) : (
                                      <DropdownMenuItem onClick={() => handleMakeAdmin(member.id, member.memberName)}>
                                        <ShieldCheck className="mr-2 h-4 w-4" />Make Admin
                                      </DropdownMenuItem>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </AgTable>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-body-2-medium tabular-nums text-text-secondary">
                    Showing {(dirData.page - 1) * dirData.pageSize + 1} to {Math.min(dirData.page * dirData.pageSize, dirData.totalCount)} of {fmtInt(dirData.totalCount)}
                  </span>
                  {dirData.totalPages > 1 && <BoardPagination page={dirData.page} totalPages={dirData.totalPages} onChange={handleDirPageChange} />}
                </div>
              </>
            )}
          </TabsContent>

          <AgTabSwap>
            {ROLE_TAB_KEYS.filter((k) => visited.includes(k)).map((k) => (
              <div key={k} hidden={activeTab !== k} className="mt-5">
                {k === "districtCommittee" ? <DistrictCommitteeTab /> : k === "assistantGovernors" ? <AgTab /> : <ClubsTab />}
              </div>
            ))}
          </AgTabSwap>
        </Tabs>
      </AgCard>

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      <MemberDetailDialog memberId={detailMemberId} open={detailMemberId !== null} onClose={() => setDetailMemberId(null)} />

      {adminYearTarget && (
        <AdminYearsDialog
          open
          scope={{ kind: "district", districtId: districtIdForApi }}
          memberId={adminYearTarget.id}
          memberName={adminYearTarget.name}
          confirmLabel={adminYearTarget.editing ? "Save" : "Make District Admin"}
          onCancel={() => setAdminYearTarget(null)}
          onConfirm={adminYearTarget.editing ? handleConfirmEditYears : handleConfirmAdminYears}
        />
      )}
    </div>
  );
}
