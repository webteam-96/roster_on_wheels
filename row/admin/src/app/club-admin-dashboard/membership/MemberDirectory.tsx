"use client";

import { toast } from "@/hooks/use-toast";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { confirmDialog } from "@/lib/confirm";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  RiCalendarLine, RiCloseLine, RiEyeLine, RiPencilLine, RiShieldCheckLine, RiShieldCrossLine,
} from "@remixicon/react";
import { useAuth } from "@/contexts/AuthContext";
import { useFeature } from "@/contexts/BrandContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getClubAdminDashboardDirectory, getMember, getPhotoUrl, assignRole, removeRole, setClubMemberHonorary, saveAdminYears } from "@/services/api";
import { useAgData } from "@/components/ag/useAgData";
import { clubYearRights, canEditYearless, isCurrentYearSelected } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import AdminYearsDialog from "@/components/AdminYearsDialog";
import type {
  ClubAdminDashboardDirectoryResponse,
  ClubAdminDashboardDirectoryMemberRow,
} from "@/types/clubAdminDashboard";
import type { Member } from "@/types/member";
import { fmtInt } from "@/components/dashboard/formatters";
import { formatBirthAnniversary } from "@/lib/dateUtils";

import { appLocale } from "@/lib/appFormat";
import { Chip } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgCard, AgError, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZE_STORAGE_KEY = "directory_page_size";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "–";
  try {
    return new Date(d).toLocaleDateString(appLocale(), {
      day: "2-digit", month: "short", year: "numeric",
    });
  } catch {
    return "–";
  }
}

function MemberRow({
  row, onView, canEdit, canMakeAdmin, clubId, onMakeAdmin, onRemoveAdmin, onEditYears,
  roleActionLoading,
}: {
  row: ClubAdminDashboardDirectoryMemberRow;
  onView: (row: ClubAdminDashboardDirectoryMemberRow) => void;
  // Pencil shows only when the current user has edit rights (SA + Club Admin).
  // Backend partial-edit gate enforces the 10-field lock for Club Admin.
  canEdit: boolean;
  /**
   * Make Admin alone, which does NOT need current-year rights — see
   * YWAR-MAKE-ADMIN-ANY-YEAR below. Separate from `canEdit` because the pencil
   * and Remove Admin do need them.
   */
  canMakeAdmin: boolean;
  clubId: number | null;
  onMakeAdmin: (row: ClubAdminDashboardDirectoryMemberRow) => void;
  onRemoveAdmin: (row: ClubAdminDashboardDirectoryMemberRow) => void;
  onEditYears: (row: ClubAdminDashboardDirectoryMemberRow) => void;
  roleActionLoading: boolean;
}) {
  // V2 edit form — same UI as the V2 Add page, but loads existing member +
  // calls update. Partial-edit lock for Club Admin is enforced client-side
  // (field disabled) AND server-side (strip on save).
  // returnTo: after Save / Cancel, V2FormShell honours `?returnTo=` and brings
  // the user back HERE (the dashboard Directory tab) instead of bouncing to
  // the legacy /clubs/{id}/members listing.
  const returnTo = encodeURIComponent("/club-admin-dashboard/membership");
  const editHref = clubId
    ? `/members/edit-v2/${row.memberId}?clubId=${clubId}&returnTo=${returnTo}`
    : `/members/edit-v2/${row.memberId}?returnTo=${returnTo}`;
  return (
    <tr>
      <td className={agTd}>
        <div className="flex min-w-[220px] items-center gap-3">
          {/* Avatar falls back to initials when the photo file is missing (OMS ROW-93: the broken image's name text spilled out). */}
          <Avatar className="size-9 shrink-0 border border-separator-border">
            {row.photoPath && <AvatarImage src={getPhotoUrl(row.photoPath)} alt={row.name} className="object-cover" />}
            <AvatarFallback className="bg-background-tertiary-default text-caption-1-medium text-text-secondary">{initials(row.name) || "–"}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="m-0 text-body-semibold text-text-primary">{row.name}</p>
              {/* Role tags. Honorary chip removed per user spec 2026-06-26 — honorary
                  status is per-club and managed via SuperAdmin toggle in the detail
                  dialog, not shown as an inline tag. */}
              {row.isClubAdmin && <Chip variant="caption" color="orange">admin</Chip>}
              {row.isDistrictAdmin && <Chip variant="caption" color="blue">district admin</Chip>}
            </div>
            {row.designation && (
              <p className="m-0 text-body-2-medium text-text-secondary">{row.designation}</p>
            )}
          </div>
        </div>
      </td>
      <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{row.mobile ?? "–"}</td>
      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{row.email ?? "–"}</td>
      <td className={cx(agTd, "w-24 whitespace-nowrap text-end")}>
        <div className="inline-flex items-center gap-1.5">
          <IconButton icon={RiEyeLine} size="small" onClick={() => onView(row)} aria-label={`View details for ${row.name}`} />
          {canEdit && (
            <ButtonLink href={editHref} variant="secondary" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${row.name}`} />
          )}
          {/* Make/Remove Admin button — mirrors V1 /clubs/[id]/members.
              Remove only revokes admin in THIS club (sp_role_deactivate_admin
              filters by p_ClubId), never in other clubs the member may admin. */}
          {roleActionLoading && (canMakeAdmin || (canEdit && row.isClubAdmin)) ? (
            <Spinner size="sm" aria-label="Saving" />
          ) : (
            <>
              {canMakeAdmin && !row.isClubAdmin && (
                <IconButton icon={RiShieldCheckLine} size="small" onClick={() => onMakeAdmin(row)}
                  aria-label={`Make ${row.name} an admin`} title="Make Admin" />
              )}
              {/* Edit Years: same rule as Make Admin (the years being granted). */}
              {canMakeAdmin && row.isClubAdmin && (
                <IconButton icon={RiCalendarLine} size="small" onClick={() => onEditYears(row)}
                  aria-label={`Edit admin years for ${row.name}`} title="Edit Years" />
              )}
              {canEdit && row.isClubAdmin && (
                <IconButton icon={RiShieldCrossLine} size="small" onClick={() => onRemoveAdmin(row)}
                  aria-label={`Remove admin role from ${row.name}`} title="Remove Admin (this club only)" />
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

/** The club's member list with admin actions. Since the 4 Dec side menu change it is the list on the Membership page
 *  ("one member list, not two"), so it renders without its own lead card there. */
export function MemberDirectory({ embedded = false }: { embedded?: boolean }) {
  const { isSuperAdmin, selectedClubId, user } = useAuth();
  // SA always edits. Club Admin sees the pencil too — backend (MembersController
  // + UserPermissionHelper.DirectoryMemberLockedFields) silently locks the 10
  // identity fields server-side. Other roles see only the eye/view button.
  //
  // ⚠️ SCOPE: this used to be `isSuperAdmin || isAdmin`, and `isAdmin` is TRUE
  // for an admin of ANY club or district — so an admin of one club saw Edit and
  // Make Admin on a DIFFERENT club's directory. Scope it to the club actually
  // open. (The server refused those writes anyway; the buttons were the bug.)
  //
  // Any year counts, NOT just the current one: Make Admin / Remove Admin are
  // scoped server-side to the years the caller holds
  // (AdminController.RemoveYearsYouHoldAsync), so a past-year admin is meant to
  // reach this for their own year. Editing a member profile carries no year rule
  // at all — a person exists across years. Asking for current-year rights here
  // would lock out a past-year admin the server would have allowed.
  //
  // `unknown` (an older API that sends no year data) counts as held, matching
  // canEditYear — silence must never read as a lockout.
  const clubRights = useMemo(
    () => clubYearRights(user?.scopedRoles, selectedClubId ?? 0),
    [user?.scopedRoles, selectedClubId],
  );
  // ── YWAR-DIR-COMMS-PATTERN ──────────────────────────────────────────────
  // Directory now follows the same rule as Communication
  // (club-admin-dashboard/communication/sections.tsx:368), because a member
  // record carries no Rotary year — there is ONE live list, and the year picker
  // does not filter it. Three parts, all three required:
  //   1. CURRENT-year rights  (canEditYearless)
  //   2. the picker must be ON the current year  (isCurrentYearSelected)
  //   3. a badge saying why, whenever the buttons are hidden
  //
  // Part 2 is about CONTEXT, not permission: whatever the picker says, the
  // record being changed belongs to today, so the picker has to be on today.
  // It returns TRUE while the year is still loading, so buttons do not blink.
  //
  // The club SCOPE fix stays either way: clubRights is for the club actually
  // open, where this used to read `isAdmin` (admin of ANY club or district).
  //
  // TO REVERT: restore
  //   const isAdminOfThisClub =
  //     clubRights.allYears || clubRights.yearIds.length > 0 || clubRights.unknown;
  //   const canEdit = isSuperAdmin || isAdminOfThisClub;
  // and drop the badge block plus the useSearchParams/useRotaryYears additions.
  // Backup: MD_files/revert_backups_2026-09-28/web_directory_page.tsx.bak
  // Marker: YWAR-DIR-COMMS-PATTERN
  const { years: rotaryYears, currentYearId } = useRotaryYears();
  const yearParams = useSearchParams();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || 0;
  const currentYearLabel =
    rotaryYears.find((y) => y.id === currentYearId)?.yearLabel ?? "";
  // YWAR-DIR-EXECSEC-EXEMPT — a Club Executive Secretary holds EVERY year
  // (AdminYearService: "the post is not year-wise"), so the year on screen is
  // not a reason to hide anything — they keep the actions on ANY selected year.
  // `unknown` rides along: an older API that sends no year data must keep
  // behaving exactly as before. A President/Secretary is NOT exempt — they earn
  // only the year they hold the office, so the picker rule still applies.
  const yearRuleExempt =
    isSuperAdmin || clubRights.allYears || clubRights.unknown;
  const canEdit =
    canEditYearless(clubRights, currentYearId, isSuperAdmin) &&
    (yearRuleExempt || isCurrentYearSelected(selectedYearId, currentYearId, clubRights));
  // ── YWAR-MAKE-ADMIN-ANY-YEAR (user 2026-10-26) ──────────────────────────
  // Make Admin is NOT year-less, so it must not ride on canEdit. The server
  // route (AdminController.AssignRole) clamps the granted years to the ones the
  // caller holds and carries no current-year check — a past-year admin is meant
  // to appoint for their own year, and the year picker only offers them that
  // year. Gating it the year-less way hid a working action.
  //
  // Holding the role in ANY year is enough, which is what this page did before
  // YWAR-DIR-COMMS-PATTERN folded Make Admin in with the pencil. It matches the
  // district Directory tab, where Make Admin was never year-gated.
  //
  // Remove Admin keeps canEdit, which is STRICTER than its server route. That
  // route (AdminController.RemoveRole) takes back only the years the caller
  // holds, so a past-year admin would succeed on their own year and be refused
  // when the target holds none of it — and the row data carries no years, so the
  // client cannot tell which. Offering a button whose outcome it cannot predict
  // is worse than hiding it, and it matches the district tab, where Remove Admin
  // IS year-less (DistrictYearlessAsync) and always refused.
  const canMakeAdmin =
    isSuperAdmin ||
    clubRights.allYears ||
    clubRights.unknown ||
    clubRights.yearIds.length > 0;
  // Cached per club (owner 3 Dec: tabs must not reload): a revisit shows the last list at once and refreshes quietly.
  // Scope to the SELECTED club: a multi-club admin must see only that club's members (the backend otherwise falls
  // back to a default club and the list would not switch when the admin swaps clubs).
  const dir = useAgData<ClubAdminDashboardDirectoryResponse>(
    `club-directory:${selectedClubId}`,
    () => getClubAdminDashboardDirectory(null, selectedClubId),
  );
  const data = dir.data ?? null;
  const loading = dir.loading;
  const error = dir.error ? (((e: unknown) => (e as { response?: { data?: { message?: string } } } | null)?.response?.data?.message)(dir.error) || "Failed to load directory.") : null;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [viewRow, setViewRow] = useState<ClubAdminDashboardDirectoryMemberRow | null>(null);
  // Make-Admin in-flight tracker (memberId currently being promoted).
  const [makeAdminId, setMakeAdminId] = useState<number | null>(null);
  // Admin rights are per Rotary year — the promotion goes through a year picker.
  const [adminYearTarget, setAdminYearTarget] = useState<{ id: number; name: string; editing?: boolean } | null>(null);
  // Bump to force a refetch after a successful promotion.

  // The year picker replaces the old window.confirm: it already names the member
  // and the club, and it asks the question that actually matters now.
  const handleMakeAdmin = (row: ClubAdminDashboardDirectoryMemberRow) => {
    if (!data?.club?.clubId) return;
    setAdminYearTarget({ id: row.memberId, name: row.name });
  };

  const handleConfirmAdminYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    const clubId = data?.club?.clubId;
    if (!clubId || !adminYearTarget) return;
    try {
      setMakeAdminId(adminYearTarget.id);
      await assignRole({
        memberId: adminYearTarget.id, roleId: 2, clubId,
        yearIds: picked.yearIds, allYears: picked.allYears,
      });
      setAdminYearTarget(null);
      // Refetch the directory so the badge + sort order reflect the new admin.
      dir.reload();
    } catch (e) {
      // Rethrown so the dialog stays open and shows why — typically a year the
      // granter does not hold themselves.
      throw e;
    } finally {
      setMakeAdminId(null);
    }
  };

  const handleEditYears = (row: ClubAdminDashboardDirectoryMemberRow) => {
    if (!data?.club?.clubId) return;
    setAdminYearTarget({ id: row.memberId, name: row.name, editing: true });
  };

  // Rethrows (no catch) so the dialog stays open and shows the server's reason.
  const handleConfirmEditYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    const clubId = data?.club?.clubId;
    if (!clubId || !adminYearTarget) return;
    try {
      setMakeAdminId(adminYearTarget.id);
      await saveAdminYears({ kind: "club", clubId }, adminYearTarget.id, picked);
      setAdminYearTarget(null);
      dir.reload();
    } finally {
      setMakeAdminId(null);
    }
  };

  // Mirrors V1 /clubs/[id]/members handleRemoveAdmin — always passes the
  // current clubId so the backend (sp_role_deactivate_admin) only deactivates
  // this club's admin row, leaving the member's admin status in other clubs
  // intact. Credentials only get disabled if the member has no admin role
  // remaining ANYWHERE (handled server-side).
  const handleRemoveAdmin = async (row: ClubAdminDashboardDirectoryMemberRow) => {
    const clubId = data?.club?.clubId;
    if (!clubId) return;
    if (!(await confirmDialog({ message: `Remove Admin role from ${row.name} for ${data?.club?.clubName ?? "this club"}?\n\nThis only affects this club: admin access in other clubs (if any) is preserved.`, destructive: true }))) return;
    try {
      setMakeAdminId(row.memberId);
      await removeRole({ memberId: row.memberId, roleId: 2, clubId });
      dir.reload();
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } | string } };
      const msg = typeof err?.response?.data === "string"
        ? err.response.data
        : err?.response?.data?.message;
      toast({ variant: "destructive", title: msg || "Failed to remove Admin role." });
    } finally {
      setMakeAdminId(null);
    }
  };

  // Restore persisted page-size preference on mount.
  useEffect(() => {
    try {
      const stored = typeof window !== "undefined" ? window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY) : null;
      const n = stored ? parseInt(stored, 10) : NaN;
      if (Number.isFinite(n) && (PAGE_SIZE_OPTIONS as readonly number[]).includes(n)) {
        setPageSize(n);
      }
    } catch {
      /* ignore storage errors */
    }
  }, []);


  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const base = !q
      ? [...data.members]
      : data.members.filter((m) =>
          m.name.toLowerCase().includes(q) ||
          (m.email ?? "").toLowerCase().includes(q) ||
          (m.mobile ?? "").toLowerCase().includes(q)
        );
    // Item #6 of 2026-06-12 sort order:
    //   1) Club Admins  (alphabetical by name)
    //   2) Members with blank mobile  (alphabetical by name)
    //   3) Everyone else  (alphabetical by name)
    const groupKey = (m: ClubAdminDashboardDirectoryMemberRow) =>
      m.isClubAdmin ? 0 : (!m.mobile || m.mobile.trim() === "") ? 1 : 2;
    base.sort((a, b) => {
      const ga = groupKey(a), gb = groupKey(b);
      if (ga !== gb) return ga - gb;
      return a.name.localeCompare(b.name);
    });
    return base;
  }, [data, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => { setPage(1); }, [search]);

  function handlePageSizeChange(next: number) {
    setPageSize(next);
    setPage(1);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(next));
      }
    } catch {
      /* ignore storage errors */
    }
  }

  if (loading) return <AgPageSkeleton />;
  if (error) return <AgError message={error} />;
  if (!data) return null;

  const firstShown = (safePage - 1) * pageSize + 1;
  const lastShown = Math.min(safePage * pageSize, filtered.length);
  // Rotary year runs 1 July to 30 June; "2026-27" starts 1 July 2026. Counted from joinedDate on the rows.
  const ryStartYear = parseInt(data.club.yearLabel, 10);
  const ryStart = Number.isFinite(ryStartYear) ? new Date(ryStartYear, 6, 1) : null;
  const newThisRy = ryStart
    ? data.members.filter((m) => m.joinedDate && new Date(m.joinedDate) >= ryStart).length
    : null;
  const gendered = data.maleMembers + data.femaleMembers;
  const femalePct = gendered > 0 ? Math.round((data.femaleMembers / gendered) * 100) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* YWAR-DIR-COMMS-PATTERN part 3 — say WHY the actions are missing.
          `currentYearOnly` (not `editableYears`) on purpose: a member record has
          no Rotary year, so naming a past year the user DOES hold would mislead —
          that year cannot help them here. Same choice Communication makes. */}
      {/* Wording matched to the district Directory tab (user 2026-10-26) so the
          two screens read identically. The View (eye) button is outside
          `canEdit`, so the profile stays readable — only the actions go. */}
      {!canEdit && (
        <ViewOnlyBadge
          currentYearOnly={currentYearLabel}
          currentYearOnlyActions="remove an admin, or add, edit and delete"
          className="mb-1"
        />
      )}

      {!embedded && <>
      {/* Figures kept from the 2026-06-12 card set (Active, Male, Female, Honorary, Total), now on the navy lead card. */}
      <AgHero
        chips={<>
          {data.club.yearLabel && <HeroChip dot="#5EEAD4">RY {data.club.yearLabel}</HeroChip>}
          {data.club.districtNumber && <HeroChip>District {data.club.districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(data.clubAdminsCount)} club admin{data.clubAdminsCount === 1 ? "" : "s"}</HeroChip>
        </>}
        title="Member Directory"
        lead={<>Everyone on the roll of {data.club.clubName}, with contact details and admin roles.</>}
      >
        <HeroTile label="Active Members" value={fmtInt(data.fullMembers)} sub={`Total ${fmtInt(data.totalMembers)} · excludes honorary`} />
        <HeroTile label="Male / Female" value={`${fmtInt(data.maleMembers)} / ${fmtInt(data.femaleMembers)}`} sub={gendered > 0 ? `${femalePct}% women` : "Gender not recorded"} />
        <HeroTile label="Honorary" value={fmtInt(data.honoraryMembers)} sub="Not counted in total" />
        {newThisRy !== null && (
          <HeroTile label="New this RY" value={fmtInt(newThisRy)} sub={`Joined since 1 Jul ${ryStartYear}`} />
        )}
      </AgHero>
      </>}

      <AgCard>
        <AgSectionHead
          title="Members"
          hint="Club admins first, then members without a mobile number, then everyone else"
        />
        {/* One toolbar row: search left, page size and count right. Per the Club Admin permission rule (members are
            SuperAdmin-managed only) the "+Add New" / "Add With Minimum Details" buttons are intentionally omitted. */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SearchField aria-label="Search members" placeholder="Search name, email or mobile" value={search} onChange={setSearch} className="w-full sm:w-80" />
          <div className="flex items-center gap-2 sm:ms-auto">
            <span className="whitespace-nowrap text-body-medium text-text-secondary">Rows per page</span>
            <Select aria-label="Rows per page" className="w-20" selectedKey={pageSize}
              onSelectionChange={(k) => k != null && handlePageSizeChange(Number(k))}>
              {PAGE_SIZE_OPTIONS.map((n) => <SelectItem key={n} id={n}>{String(n)}</SelectItem>)}
            </Select>
          </div>
        </div>

        <div className={stackOnMobile}><AgTable label="Member Directory">
          <thead>
            <tr>
              <th scope="col" className={agTh}>Member</th>
              <th scope="col" className={agTh}>Mobile No.</th>
              <th scope="col" className={agTh}>Email</th>
              <th scope="col" className={cx(agTh, "w-24 text-end")}>{canEdit || canMakeAdmin ? "Actions" : "View"}</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((m) => (
              <MemberRow
                key={m.memberId}
                row={m}
                onView={setViewRow}
                canEdit={canEdit}
                canMakeAdmin={canMakeAdmin}
                clubId={data?.club?.clubId ?? null}
                onMakeAdmin={handleMakeAdmin}
                onRemoveAdmin={handleRemoveAdmin}
                onEditYears={handleEditYears}
                roleActionLoading={makeAdminId === m.memberId}
              />
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={4} className={cx(agTd, "py-10 text-center text-text-secondary")}>
                  {search.trim() ? "No members match your search." : "No members on the club roll yet."}
                </td>
              </tr>
            )}
          </tbody>
        </AgTable></div>

        {filtered.length > 0 && (
          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
            <p className="m-0 shrink-0 whitespace-nowrap text-body-medium tabular-nums text-text-secondary">
              Showing {firstShown}-{lastShown} of {filtered.length} members
            </p>
            {totalPages > 1 && <Pagination page={safePage} totalPages={totalPages} onChange={setPage} className="w-full sm:max-w-[560px]" />}
          </div>
        )}
      </AgCard>

      {viewRow && (
        <MemberDetailModal
          row={viewRow}
          clubId={data?.club?.clubId ?? 0}
          onClose={() => setViewRow(null)}
        />
      )}

      {adminYearTarget && data?.club?.clubId && (
        <AdminYearsDialog
          open
          scope={{ kind: "club", clubId: data.club.clubId }}
          memberId={adminYearTarget.id}
          memberName={adminYearTarget.name}
          scopeName={data.club.clubName}
          confirmLabel={adminYearTarget.editing ? "Save" : undefined}
          onCancel={() => setAdminYearTarget(null)}
          onConfirm={adminYearTarget.editing ? handleConfirmEditYears : handleConfirmAdminYears}
        />
      )}
    </div>
  );
}

// ─── View Member Details modal ──────────────────────────────────────────

function MemberDetailModal({
  row, clubId, onClose,
}: {
  row: ClubAdminDashboardDirectoryMemberRow;
  clubId: number;
  onClose: () => void;
}) {
  const { isSuperAdmin } = useAuth();
  const [profile, setProfile] = useState<Member | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  // Per-club honorary state — initialized from the directory row (which reads
  // cm.IsHonoraryMember on the server). SuperAdmin can toggle; Club Admin sees
  // it read-only. Optimistic update with rollback on API failure.
  const [honorary, setHonorary] = useState<boolean>(!!row.isHonorary);
  const [honorarySaving, setHonorarySaving] = useState(false);
  const [honoraryError, setHonoraryError] = useState<string | null>(null);

  const toggleHonorary = async () => {
    if (!isSuperAdmin || honorarySaving || !clubId) return;
    const next = !honorary;
    setHonorary(next);            // optimistic
    setHonorarySaving(true);
    setHonoraryError(null);
    try {
      await setClubMemberHonorary(clubId, row.memberId, next);
    } catch (err) {
      setHonorary(!next);         // rollback
      const msg = err instanceof Error ? err.message : "Failed to update honorary status.";
      setHonoraryError(msg);
    } finally {
      setHonorarySaving(false);
    }
  };

  const showBloodGroup = useFeature("member.bloodGroup");
  const showFamily = useFeature("member.familyDetails");

  // Fetch full profile for richer fields (birthDate, anniversary, bloodGroup, etc.)
  useEffect(() => {
    let cancelled = false;
    setProfileLoading(true);
    setProfileError(null);
    getMember(row.memberId)
      .then((m) => { if (!cancelled) setProfile(m); })
      .catch(() => { if (!cancelled) setProfileError("Could not load extended profile: showing summary only."); })
      .finally(() => { if (!cancelled) setProfileLoading(false); });
    return () => { cancelled = true; };
  }, [row.memberId]);

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Prefer profile photo (full path) over row.photoPath (already URL-prefixed by API)
  const photoSrc = profile?.profilePhotoPath
    ? getPhotoUrl(profile.profilePhotoPath)
    : (row.photoPath ?? "");

  const mobile = profile?.primaryMobileNumber
    ? `${profile.primaryCountryPhoneCode ?? ""} ${profile.primaryMobileNumber}`.trim()
    : (row.mobile ?? "–");
  const email      = profile?.emailId    ?? row.email   ?? "–";
  const rotaryId   = profile?.rotaryId   ?? row.rotaryId ?? "–";
  const gender     = profile?.gender     ?? row.gender   ?? "–";
  const bloodGroup = profile?.bloodGroup ?? "–";
  // Project rule: birthdays & anniversaries display DD-MM only — year is stored
  // in the DB and available in edit forms, but never shown on read surfaces.
  const birthDate  = formatBirthAnniversary(profile?.birthDate);
  const anniversary = formatBirthAnniversary(profile?.anniversaryDate);
  // Honorary is per-club (cm.IsHonoraryMember on the directory row) since 2026-06-26.
  // Local `honorary` state above drives both display and SuperAdmin toggle.
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-detail-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2lg border border-border-button-default bg-background-primary-default"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Profile header: photo, name, role chips, then the three ways to reach the member. */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar className="size-16 shrink-0 border border-separator-border">
              {photoSrc && <AvatarImage src={photoSrc} alt={row.name} className="object-cover" />}
              <AvatarFallback className="bg-background-tertiary-default text-title-2-medium text-text-secondary">{initials(row.name) || "–"}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h2 id="member-detail-title" className="m-0 text-title-2-semibold text-text-primary">
                {row.name}
              </h2>
              {row.designation && (
                <p className="m-0 mt-0.5 text-body-medium text-text-secondary">{row.designation}</p>
              )}
              {/* Honorary chip removed per Q1 2026-06-26 — status is shown
                  as a data field in the Membership section below. SuperAdmin
                  can toggle it from there. */}
              {(row.isClubAdmin || row.isDistrictAdmin) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {row.isClubAdmin && <Chip variant="caption" color="blue">Club Admin</Chip>}
                  {row.isDistrictAdmin && <Chip variant="caption" color="neutral">District Admin</Chip>}
                </div>
              )}
            </div>
          </div>
          <IconButton icon={RiCloseLine} size="small" onClick={onClose} aria-label="Close" className="shrink-0" />
        </div>

        <dl className="m-0 mx-6 mt-5 grid grid-cols-1 overflow-hidden rounded-2lg border border-separator-border sm:grid-cols-[1fr_1.7fr_0.9fr]">
          {[["Mobile", mobile], ["Email", email], ["Rotary ID", rotaryId]].map(([label, value], i) => (
            <div key={label} className={cx("min-w-0 px-4 py-3", i > 0 && "border-t border-separator-border sm:border-t-0 sm:border-s")}>
              <dt className="text-caption-1-medium text-text-secondary">{label}</dt>
              <dd className="m-0 mt-0.5 truncate text-body-medium tabular-nums text-text-primary" title={value}>{value || "–"}</dd>
            </div>
          ))}
        </dl>

        {/* Body */}
        <div className="flex flex-col gap-6 px-6 py-6">
          {profileLoading && (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading full profile…">
              <Skeleton className="h-4 w-1/3 rounded-md" />
              <Skeleton className="h-4 w-1/2 rounded-md" />
            </div>
          )}
          {profileError && (
            <p className="m-0 rounded-2lg bg-status-orange-background px-3 py-2 text-body-2-medium text-status-orange-text">{profileError}</p>
          )}

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <Section title="Personal Details">
              <DetailField label="Gender"      value={gender} />
              {showBloodGroup && <DetailField label="Blood Group" value={bloodGroup} />}
              <DetailField label="Birth Date"  value={birthDate} />
              <DetailField label="Anniversary" value={anniversary} />
            </Section>

            <Section title="Membership">
              <DetailField label="Designation" value={row.designation || "–"} />
              <DetailField label="Joined Date" value={fmtDate(row.joinedDate)} />
              <DetailField label="Club Admin" value={row.isClubAdmin ? "Yes" : "No"} />
              {/* Honorary status is per-club. SuperAdmin toggles inline (PATCH
                  /api/clubs/{clubId}/members/{memberId}/honorary-status); Club
                  Admin sees the same control disabled — read-only display. */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-separator-border py-2.5">
                <dt className="text-body-medium text-text-secondary">Honorary Member</dt>
                <dd className="m-0 flex items-center gap-2">
                  <Checkbox
                    isSelected={honorary}
                    onChange={toggleHonorary}
                    isDisabled={!isSuperAdmin || honorarySaving || !clubId}
                  >
                    {honorary ? "Yes" : "No"}
                  </Checkbox>
                  {honorarySaving && <span className="text-caption-1-medium text-text-secondary">Saving…</span>}
                  {!isSuperAdmin && (
                    <span className="text-caption-1-medium text-text-tertiary">(SuperAdmin only)</span>
                  )}
                </dd>
                {honoraryError && (
                  <p className="m-0 w-full text-caption-1-medium text-status-rose-text">{honoraryError}</p>
                )}
              </div>
            </Section>
          </div>

          {/* Address(es) */}
          {profile?.addresses && profile.addresses.length > 0 && (
            <section>
              <h3 className="m-0 mb-2.5 text-body-semibold text-text-primary">Address</h3>
              <div className="flex flex-col gap-3">
                {profile.addresses.map((a) => (
                  <div key={a.id} className="rounded-2lg bg-background-secondary-default p-3 text-body-2-medium">
                    <p className="m-0 mb-1 text-body-semibold text-text-primary">{a.addressType}</p>
                    <p className="m-0 text-text-primary">{[a.address, a.city, a.state, a.pinCode, a.country].filter(Boolean).join(", ") || "–"}</p>
                    {a.phoneNumber && <p className="m-0 mt-0.5 text-text-secondary">Phone: {`${a.countryPhoneCode ?? ""} ${a.phoneNumber}`.trim()}</p>}
                    {a.businessName && <p className="m-0 mt-0.5 text-text-secondary">Business: {a.businessName}</p>}
                    {a.businessEmailId && <p className="m-0 text-text-secondary">Email: {a.businessEmailId}</p>}
                    {a.keywords && <p className="m-0 text-text-secondary">Keywords: {a.keywords}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Family */}
          {showFamily && profile?.familyMembers && profile.familyMembers.length > 0 && (
            <section>
              <h3 className="m-0 mb-2.5 text-body-semibold text-text-primary">Family</h3>
              <div className="flex flex-col gap-2">
                {profile.familyMembers.map((f) => (
                  <div key={f.id} className="flex items-center gap-3 rounded-2lg bg-background-secondary-default p-3 text-body-2-medium">
                    <Avatar className="size-9 border border-separator-border">
                      {f.photoPath && <AvatarImage src={getPhotoUrl(f.photoPath)} alt={f.name} className="object-cover" />}
                      <AvatarFallback className="bg-background-tertiary-default text-caption-1-medium text-text-secondary">{initials(f.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-body-semibold text-text-primary">{f.name} <span className="font-normal text-text-secondary">· {f.relation}</span></p>
                      <p className="m-0 truncate text-text-secondary">{[f.phoneNumber && `${f.countryPhoneCode ?? ""} ${f.phoneNumber}`.trim(), f.emailId].filter(Boolean).join(" · ") || "–"}</p>
                      {(f.birthDate || (showBloodGroup && f.bloodGroup)) && (
                        <p className="m-0 text-caption-1-medium text-text-tertiary">{[showBloodGroup && f.bloodGroup, f.birthDate && `Birthday ${formatBirthAnniversary(f.birthDate)}`].filter(Boolean).join(" · ")}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-separator-border px-6 py-3">
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0">
      <h3 className="m-0 mb-1 text-body-semibold text-text-primary">{title}</h3>
      <dl className="m-0 [&>*:first-child]:border-t-0">{children}</dl>
    </section>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-separator-border py-2.5">
      <dt className="shrink-0 text-body-medium text-text-secondary">{label}</dt>
      <dd className="m-0 min-w-0 wrap-break-word text-end text-body-medium text-text-primary">{value || "–"}</dd>
    </div>
  );
}
