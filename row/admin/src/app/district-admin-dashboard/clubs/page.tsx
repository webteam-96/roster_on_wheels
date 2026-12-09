"use client";

/**
 * District Admin Dashboard — Clubs listing (table-only)
 * ---------------------------------------------------------------------------
 * Mirrors `src/app/districts/[id]/clubs/v2/page.tsx` inside the DA dashboard
 * shell. Key differences:
 *   - districtId comes from `useAuth().selectedDistrictId` (NOT useParams)
 *   - Back button fallback is `/district-admin-dashboard/membership`
 *   - Row click navigates to `/district-admin-dashboard/clubs/{clubId}` with
 *     `?returnTo=<current-url>`
 *   - LIST-ONLY view: viewMode/grid toggle removed, table only
 *
 * Palette:
 *   Navy   #17458f  — primary buttons, table header, toggle active bg
 *   Navy H #1b2c42  — button hover
 *   Gold   #F7A81B  — accent underline on table header
 *   Slate  text/backgrounds/rings
 */

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { ClubListItem } from "@/types/club";
import { PagedResult } from "@/types/member";
import { getDistrict, getClubs, deleteClub, getPhotoUrl, getDistrictMeetingCompliance, type MeetingComplianceClub } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { MEETING_STATUS, monthLabel } from "@/lib/meetingCompliance";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgTable, AgTag, agTd, agTh } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { Spinner } from "@/components/base/spinner/spinner";
import { SearchField } from "@/components/base/search-field/search-field";
import { Button as BoardButton, ButtonLink } from "@/components/base/buttons/button";
import { Pagination as BoardPagination } from "@/components/base/pagination/pagination";
import { SkeletonRows } from "@/components/row/AppKit";
import { cx } from "@/utils/cx";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";

// -----------------------------------------------------------------------------
// DA-dashboard table (list-only view; V2 grid toggle removed).
// -----------------------------------------------------------------------------
function ClubTableDA({
  clubs, onDelete, isSuperAdmin, districtId, buildDetailHref, meetings, meetingsMonth,
}: {
  clubs: ClubListItem[];
  onDelete: (club: ClubListItem) => void;
  isSuperAdmin: boolean;
  districtId: number;
  buildDetailHref: (clubId: number) => string;
  // Meeting compliance (N8 Meetings): undefined = feature off (no column), null = still loading.
  meetings: Record<number, MeetingComplianceClub> | null | undefined;
  meetingsMonth: string;
}) {
  const router = useRouter();
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

  const handleRowClick = (club: ClubListItem) => {
    if (navigatingId || !club.isActive) return;
    setNavigatingId(club.id);
    router.push(buildDetailHref(club.id));
  };

  const tone = { met: "green", due: "amber", missed: "red" } as const;
  return (
    <AgTable label="Clubs of the district">
      <thead>
        <tr>
          <th scope="col" className={agTh}>Club</th>
          <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Club ID</th>
          <th scope="col" className={cx(agTh, "hidden lg:table-cell")}>Meeting Day</th>
          <th scope="col" className={cx(agTh, "hidden md:table-cell")}>City</th>
          <th scope="col" className={cx(agTh, "text-end!")}>Members</th>
          {meetings !== undefined && (
            <th scope="col" className={cx(agTh, "hidden 2xl:table-cell")}>Meetings{meetingsMonth ? ` ${monthLabel(meetingsMonth)}` : ""}</th>
          )}
          <th scope="col" className={agTh}>Sync</th>
          <th scope="col" className={agTh}>Website</th>
          <th scope="col" className={agTh}>Status</th>
        </tr>
      </thead>
      <tbody>
        {clubs.map((club) => {
          const logoUrl = getPhotoUrl(club.clubLogoPath);
          return (
            <tr
              key={club.id}
              className={cx(club.isActive ? "cursor-pointer" : "cursor-not-allowed opacity-70", navigatingId === club.id && "pointer-events-none opacity-60")}
              onClick={() => handleRowClick(club)}
              title={!club.isActive ? "Club is inactive. Click Edit to activate." : undefined}
            >
              <td className={agTd}>
                <div className="flex min-w-0 items-center gap-3">
                  {navigatingId === club.id ? <Spinner size="sm" /> : (
                    <Avatar size="sm" color="blue" src={logoUrl || undefined} alt="" initials={club.clubName.replace(/^Rotary\s+Club\s+of\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")} aria-hidden />
                  )}
                  <p className="m-0 truncate whitespace-nowrap text-body-semibold text-text-primary">{club.clubName}</p>
                </div>
              </td>
              <td className={cx(agTd, "hidden whitespace-nowrap tabular-nums text-text-secondary md:table-cell")}>{club.clubRotaryId || "–"}</td>
              <td className={cx(agTd, "hidden whitespace-nowrap text-text-secondary lg:table-cell")}>{club.meetingDay || "–"}</td>
              <td className={cx(agTd, "hidden whitespace-nowrap text-text-secondary md:table-cell")}>{club.city || "–"}</td>
              <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>
                {club.totalMembers ?? 0}
                {(club.honoraryMembers ?? 0) > 0 && (
                  <span className="ms-1 text-body-2-medium text-text-secondary" title="Honorary members">+{club.honoraryMembers} hon.</span>
                )}
              </td>
              {meetings !== undefined && (
                <td className={cx(agTd, "hidden 2xl:table-cell")}>
                  {meetings === null ? (
                    <Skeleton className="h-4 w-20" />
                  ) : meetings[club.id] ? (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <span className="tabular-nums" title="Meetings held of required">{meetings[club.id].held}/{meetings[club.id].required}</span>
                      <AgTag tone={tone[meetings[club.id].status]}>{MEETING_STATUS[meetings[club.id].status].label}</AgTag>
                    </span>
                  ) : <span className="text-text-tertiary">–</span>}
                </td>
              )}
              <td className={agTd}>
                {/* Reflects club_master.IsSyncedFromRotaryOrg */}
                <AgTag tone={club.isSyncedFromRotaryOrg ? "blue" : "neutral"}>{club.isSyncedFromRotaryOrg ? "Sync" : "Not Sync"}</AgTag>
              </td>
              <td className={cx(agTd, "max-w-[260px]")}>
                {/* Website: live URL (client domain or subdomain), Expired, or No. */}
                {(() => {
                  if (!club.websiteSubdomain) return <AgTag>No</AgTag>;
                  const end = club.websiteEndDate ? new Date(club.websiteEndDate) : null;
                  if (end && end < new Date()) return <AgTag tone="red">Expired</AgTag>;
                  // A custom client domain wins; otherwise the shared helper resolves the subdomain (strips junk hosts).
                  const clientDomain = club.websiteClientDomain?.trim();
                  const url = clientDomain
                    ? (clientDomain.startsWith("http") ? clientDomain : `https://${clientDomain}`)
                    : clubWebsiteUrl(club.websiteSubdomain);
                  if (!url) return <AgTag>No</AgTag>;
                  return (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="block max-w-[150px] truncate text-body-2-medium text-text-primary underline decoration-border-button-default underline-offset-2"
                      title={url}
                    >
                      {url.replace(/^https?:\/\//i, "")}
                    </a>
                  );
                })()}
              </td>
              <td className={agTd}>
                <AgTag tone={club.isActive ? "green" : "red"}>{club.isActive ? "Active" : "Inactive"}</AgTag>
              </td>
            </tr>
          );
        })}
      </tbody>
    </AgTable>
  );
}

export default function DistrictAdminClubsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Shown as a tab inside Membership: Membership's hero already leads the page.
  const embedded = pathname.startsWith("/district-admin-dashboard/membership");

  const { isSuperAdmin, selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;

  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/district-admin-dashboard/membership`;
  const goBack = () => router.push(returnTo || fallbackBack);

  const [districtNumber, setDistrictNumber] = useState("");
  const [data, setData] = useState<PagedResult<ClubListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  // searchQuery / client-side quick filter removed — server search only.
  const [deleteTarget, setDeleteTarget] = useState<ClubListItem | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Meeting compliance column (N8 Meetings): last complete month, every club of the district in one call.
  const meetingsOn = useFeatureLoadedOn("meetings");
  const [meetings, setMeetings] = useState<Record<number, MeetingComplianceClub> | null>(null);
  const [meetingsMonth, setMeetingsMonth] = useState("");
  useEffect(() => {
    if (!districtId || !meetingsOn) return;
    let cancelled = false;
    getDistrictMeetingCompliance(districtId)
      .then((d) => {
        if (cancelled) return;
        setMeetings(Object.fromEntries(d.clubs.map((c) => [c.clubId, c])));
        setMeetingsMonth(d.month);
      })
      .catch(() => { if (!cancelled) setMeetings({}); });
    return () => { cancelled = true; };
  }, [districtId, meetingsOn]);

  useEffect(() => {
    if (!districtId) return;
    async function fetchDistrict() {
      try {
        const d = await getDistrict(districtId);
        setDistrictNumber(d.districtNumber);
      } catch { /* ignore */ }
    }
    fetchDistrict();
  }, [districtId]);

  const fetchClubs = useCallback(async (pageNum?: number) => {
    if (!districtId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getClubs(
        pageNum || page, 20,
        search || undefined,
        districtId
      );
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch clubs";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [districtId, page, search]);

  useEffect(() => { fetchClubs(); }, [fetchClubs]);

  const handleSearch = () => {
    setPage(1);
    fetchClubs(1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSearch();
    }
  };

  const handlePageChange = (newPage: number) => {
    if (!districtId) return;
    setPage(newPage);
    setLoading(true);
    setError(null);
    getClubs(
      newPage, 20,
      search || undefined,
      districtId
    )
      .then(result => setData(result))
      .catch(err => setError(err instanceof Error ? err.message : "Failed to fetch clubs"))
      .finally(() => setLoading(false));
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const name = deleteTarget.clubName;
    try {
      await deleteClub(deleteTarget.id);
      setDeleteTarget(null);
      setDeleteSuccess(name);
      fetchClubs();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete club.");
    }
  };

  // Forward the CURRENT DA-dashboard URL as returnTo so Back-from-detail
  // returns to this listing.
  const buildDetailHref = (clubId: number) => {
    const qs = searchParams.toString();
    const currentUrl = qs ? `${pathname}?${qs}` : pathname;
    const suffix = `?returnTo=${encodeURIComponent(currentUrl)}`;
    return `/district-admin-dashboard/clubs/${clubId}${suffix}`;
  };

  if (!districtId) return null;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <DistrictMembershipTabBar />


        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3" onKeyDown={handleKeyDown}>
            <SearchField
              aria-label="Search clubs"
              placeholder="Search by club name or Club ID"
              value={search}
              onChange={setSearch}
              className="min-w-[220px] flex-[1_1_360px]"
            />
            <BoardButton size="medium" onClick={handleSearch}>Search</BoardButton>
            {data && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-marigold px-3 py-2 text-body-medium text-accent-950">
                <span className="font-bold tabular-nums">{fmtInt(data.totalCount)}</span> Total Clubs
              </span>
            )}
            {meetingsOn && <ButtonLink href="/district-admin-dashboard/meeting-compliance" variant="secondary" size="medium">Meeting rule</ButtonLink>}
          </div>

          {loading && <SkeletonRows />}

          {error && !loading && (
            <div className="flex flex-col items-start gap-3 rounded-2lg bg-background-secondary-default p-6">
              <p role="alert" className="m-0 text-headline-semibold text-text-primary">Could not load clubs</p>
              <p className="m-0 text-body-regular text-text-secondary">{error}</p>
              <BoardButton variant="secondary" size="medium" onClick={() => fetchClubs()}>Try again</BoardButton>
            </div>
          )}

          {!loading && !error && data && data.items.length === 0 && (
            <div className="flex flex-col gap-1 rounded-2lg bg-background-secondary-default p-8 text-center">
              <p className="m-0 text-headline-semibold text-text-primary">No clubs found</p>
              <p className="m-0 text-body-regular text-text-secondary">{search ? "No club matches that search." : "No clubs in this district yet."}</p>
            </div>
          )}

          {!loading && !error && data && data.items.length > 0 && (
            <>
              <ClubTableDA
                clubs={data.items}
                onDelete={setDeleteTarget}
                isSuperAdmin={isSuperAdmin}
                districtId={districtId}
                buildDetailHref={buildDetailHref}
                meetings={meetingsOn ? meetings : undefined}
                meetingsMonth={meetingsMonth}
              />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-body-2-medium tabular-nums text-text-secondary">
                  Showing {(data.page - 1) * data.pageSize + 1}-{Math.min(data.page * data.pageSize, data.totalCount)} out of {fmtInt(data.totalCount)} records
                </span>
                {data.totalPages > 1 && <BoardPagination page={data.page} totalPages={data.totalPages} onChange={handlePageChange} />}
              </div>
            </>
          )}
        </div>

        <DeleteDialog
          open={!!deleteTarget}
          memberName={deleteTarget ? deleteTarget.clubName : ""}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
        <SuccessAlert
          open={!!deleteSuccess}
          title="Club Deleted"
          description={`${deleteSuccess} has been deleted successfully.`}
          onOk={() => setDeleteSuccess(null)}
        />
        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => setErrorMessage(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
