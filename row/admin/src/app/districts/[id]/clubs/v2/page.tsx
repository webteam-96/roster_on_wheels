"use client";

/**
 * District Clubs — V2 (dashboard palette)
 * ---------------------------------------------------------------------------
 * 1:1 port of `src/app/districts/[id]/clubs/page.tsx` with new visual chrome
 * mirroring `src/app/district-admin-dashboard/membership/page.tsx`.
 *
 * Palette:
 *   Navy   #17458f  — primary buttons, table header, toggle active bg
 *   Navy H #1b2c42  — button hover
 *   Gold   #F7A81B  — accent underline on table header, view toggle active
 *   Slate  text/backgrounds/rings
 *
 * URL params preserved from V1:
 *   ?view=module  — hides Add/Edit/Delete affordances (view-only mode)
 *   ?returnTo=... — Back button target; also forwarded to detail pages so
 *                   back-from-detail returns to the ORIGINAL caller.
 */

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import Image from "next/image";
import Link from "next/link";
import { ClubListItem } from "@/types/club";
import { PagedResult } from "@/types/member";
import { getDistrict, getClubs, deleteClub, getPhotoUrl } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { formatMeetingTime12Hour } from "@/lib/dateUtils";
import { Building2, LayoutGrid, List, Search, Plus, MoreVertical, MoreHorizontal, Pencil, Trash2, Users, MapPin, Calendar } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import Pagination from "@/components/Pagination";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Chip } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

// -----------------------------------------------------------------------------
// V2 Grid card — inline, dashboard palette. (V1's shared ClubCard is left
// untouched per the additive rule.)
// -----------------------------------------------------------------------------
function ClubCardV2({
  club, onDelete, isSuperAdmin, districtId, viewOnly, detailHref,
}: {
  club: ClubListItem;
  onDelete: (club: ClubListItem) => void;
  isSuperAdmin: boolean;
  districtId: number;
  viewOnly: boolean;
  detailHref: string;
}) {
  const logoUrl = getPhotoUrl(club.clubLogoPath);
  const router = useRouter();
  const [navigating, setNavigating] = useState(false);

  const handleClick = () => {
    if (navigating || !club.isActive) return;
    setNavigating(true);
    if (viewOnly && districtId) {
      router.push(detailHref);
    } else {
      router.push(`/clubs/${club.id}/dashboard${districtId ? `?districtId=${districtId}` : ""}`);
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2lg border border-border-button-default  bg-card transition-all duration-200 ${
        club.isActive ? "cursor-pointer hover:border-border-button-hover" : "opacity-70 cursor-not-allowed"
      } ${navigating ? "opacity-60 pointer-events-none" : ""}`}
      onClick={handleClick}
      title={!club.isActive ? "Club is inactive. Click Edit to activate." : undefined}
    >
      {navigating && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background-primary-default/60 rounded-2lg">
          <RotaryLoader size="sm" />
        </div>
      )}

      {/* Header band — navy w/ gold underline */}
      <div className="flex items-center gap-3 border-b border-separator-border p-4">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-background-secondary-default">
          {logoUrl ? (
            <Image src={logoUrl} alt={club.clubName} fill className="object-cover" unoptimized />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Building2 className="h-5 w-5 text-text-tertiary" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="m-0 truncate text-body-medium text-text-primary">{club.clubName}</h3>
              <div className="flex flex-wrap gap-1 mt-1">
                <Chip variant="caption" color="gray">{club.clubRotaryId}</Chip>
                <Chip variant="caption" color="gray">{club.districtNumber}</Chip>
              </div>
            </div>
            {isSuperAdmin && (
              <div onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8 text-text-secondary">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/clubs/edit/${club.id}${districtId ? `?districtId=${districtId}` : ""}`}>
                        <Pencil className="mr-2 h-4 w-4" />Edit
                      </Link>
                    </DropdownMenuItem>
                    {club.isActive && (
                      <DropdownMenuItem className="text-status-rose-text" onClick={() => onDelete(club)}>
                        <Trash2 className="mr-2 h-4 w-4" />Delete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-2 text-sm text-text-secondary">
        {club.meetingDay && (
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
            <span>
              {club.meetingDay}
              {club.meetingFromTime ? ` | ${formatMeetingTime12Hour(club.meetingFromTime)}` : ""}
              {club.meetingToTime ? ` - ${formatMeetingTime12Hour(club.meetingToTime)}` : ""}
            </span>
          </div>
        )}
        {(club.city || club.state) && (
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
            <span className="truncate">{[club.city, club.state].filter(Boolean).join(", ")}</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
          <span>
            {club.totalMembers} Member{club.totalMembers !== 1 ? "s" : ""}
          </span>
        </div>
        <Chip variant="caption" color={club.isActive ? "lime" : "rose"}>{club.isActive ? "Active" : "Inactive"}</Chip>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// V2 Table — inline, dashboard palette.
// -----------------------------------------------------------------------------
function ClubTableV2({
  clubs, onDelete, isSuperAdmin, districtId, viewOnly, buildDetailHref,
}: {
  clubs: ClubListItem[];
  onDelete: (club: ClubListItem) => void;
  isSuperAdmin: boolean;
  districtId: number;
  viewOnly: boolean;
  buildDetailHref: (clubId: number) => string;
}) {
  const router = useRouter();
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

  const handleRowClick = (club: ClubListItem) => {
    if (navigatingId || !club.isActive) return;
    setNavigatingId(club.id);
    if (viewOnly && districtId) {
      router.push(buildDetailHref(club.id));
    } else {
      router.push(`/clubs/${club.id}/dashboard${districtId ? `?districtId=${districtId}` : ""}`);
    }
  };

  return (
    <div className="rounded-2lg border border-border-button-default overflow-hidden bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-background-secondary-default hover:bg-background-secondary-default">
            <TableHead className="w-12/90"></TableHead>
            <TableHead className="text-body-medium font-normal text-text-tertiary">Club Name</TableHead>
            <TableHead className="hidden md:table-cell text-body-medium font-normal text-text-tertiary">Rotary ID</TableHead>
            <TableHead className="hidden md:table-cell text-body-medium font-normal text-text-tertiary">District</TableHead>
            <TableHead className="hidden lg:table-cell text-body-medium font-normal text-text-tertiary">Meeting Day</TableHead>
            <TableHead className="hidden md:table-cell text-body-medium font-normal text-text-tertiary">City</TableHead>
            <TableHead className="text-body-medium font-normal text-text-tertiary">Members</TableHead>
            <TableHead className="text-body-medium font-normal text-text-tertiary">Status</TableHead>
            <TableHead className="w-12/90"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {clubs.map((club) => {
            const logoUrl = getPhotoUrl(club.clubLogoPath);
            return (
              <TableRow
                key={club.id}
                className={`border-separator-border transition-colors ${
                  club.isActive ? "cursor-pointer hover:bg-background-primary-hover/70" : "opacity-70 cursor-not-allowed"
                } ${navigatingId === club.id ? "opacity-60 pointer-events-none" : ""}`}
                onClick={() => handleRowClick(club)}
                title={!club.isActive ? "Club is inactive. Click Edit to activate." : undefined}
              >
                <TableCell>
                  {navigatingId === club.id ? (
                    <RotaryLoader size="sm" />
                  ) : (
                    <div className="relative h-8 w-8 overflow-hidden rounded-full bg-background-secondary-default ring-1 ring-border-button-default">
                      {logoUrl ? (
                        <Image src={logoUrl} alt={club.clubName} fill className="object-cover" unoptimized />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-text-secondary">
                          <Building2 className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell className="font-semibold text-text-primary">{club.clubName}</TableCell>
                <TableCell className="hidden md:table-cell text-text-secondary text-sm">{club.clubRotaryId}</TableCell>
                <TableCell className="hidden md:table-cell text-text-secondary text-sm">{club.districtNumber}</TableCell>
                <TableCell className="hidden lg:table-cell text-text-secondary text-sm">{club.meetingDay || "-"}</TableCell>
                <TableCell className="hidden md:table-cell text-text-secondary text-sm">{club.city || "-"}</TableCell>
                <TableCell className="text-text-primary text-sm tabular-nums">{club.totalMembers}</TableCell>
                <TableCell>
                  <Chip variant="caption" color={club.isActive ? "lime" : "rose"}>{club.isActive ? "Active" : "Inactive"}</Chip>
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {isSuperAdmin && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8 text-text-secondary hover:text-text-primary hover:bg-background-primary-hover">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/clubs/edit/${club.id}${districtId ? `?districtId=${districtId}` : ""}`}>
                            <Pencil className="mr-2 h-4 w-4" />Edit
                          </Link>
                        </DropdownMenuItem>
                        {club.isActive && (
                          <DropdownMenuItem
                            className="text-status-rose-text"
                            onClick={(e) => { e.stopPropagation(); onDelete(club); }}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default function DistrictClubsV2Page() {
  const params = useParams();
  const searchParams = useSearchParams();
  const districtId = Number(params.id);

  const isModuleView = searchParams.get("view") === "module";
  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/districts/${districtId}/dashboard`;

  const { isSuperAdmin } = useAuth();
  const [districtNumber, setDistrictNumber] = useState("");
  const [data, setData] = useState<PagedResult<ClubListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ClubListItem | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function fetchDistrict() {
      try {
        const d = await getDistrict(districtId);
        setDistrictNumber(d.districtNumber);
      } catch { /* ignore */ }
    }
    fetchDistrict();
  }, [districtId]);

  const fetchClubs = useCallback(async (pageNum?: number) => {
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


  const handlePageChange = (newPage: number) => {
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

  // Forward returnTo when jumping to V2 detail so Back-from-detail returns to
  // the ORIGINAL caller, not this listing.
  const buildDetailHref = (clubId: number) => {
    const suffix = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    return `/districts/${districtId}/clubs/v2/${clubId}${suffix}`;
  };

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>{districtNumber && <HeroChip>District {districtNumber}</HeroChip>}{isModuleView && <HeroChip>View only</HeroChip>}</>}
          title={districtNumber ? `District ${districtNumber} clubs` : "Clubs"}
          lead="Every club in this district. Open one for its dashboard."
          action={
            <div className="flex flex-wrap gap-2">
              <AgButtonLink href={returnTo || fallbackBack} variant="secondary" size="small">Back</AgButtonLink>
              {!isModuleView && isSuperAdmin && <AgButtonLink href={`/clubs/new?districtId=${districtId}`} size="small" leadingIcon={Plus}>Add club</AgButtonLink>}
            </div>
          }
        >
          <HeroTile label="Clubs" value={data ? data.totalCount.toLocaleString() : "..."} sub={data && data.totalPages > 1 ? `page ${data.page} of ${data.totalPages}` : "in this district"} />
          <HeroTile label="Members" value={data ? data.items.reduce((t, c) => t + c.totalMembers, 0).toLocaleString() : "..."} sub={data && data.totalPages > 1 ? "on this page" : "across the clubs"} />
          <HeroTile label="Active clubs" value={data ? data.items.filter((c) => c.isActive).length.toLocaleString() : "..."} sub={data ? `${data.items.filter((c) => !c.isActive).length} inactive` : undefined} />
        </AgHero>

        <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
          <SearchField aria-label="Search by club name or Rotary ID" placeholder="Search by club name or Rotary ID" value={search} onChange={setSearch} onSubmit={() => handleSearch()} className="min-w-[200px] flex-1 sm:max-w-[360px]" />
          <AgButton leadingIcon={Search} onClick={() => handleSearch()}>Search</AgButton>
          {!loading && !error && data && data.items.length > 0 && (
            <SearchField aria-label="Filter clubs" placeholder="Filter results" value={searchQuery} onChange={setSearchQuery} className="min-w-[180px] flex-1 sm:max-w-[260px]" />
          )}
          <SegmentedControl aria-label="View" className="ms-auto" selectedKeys={[viewMode]} onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "grid" || k === "table") setViewMode(k); }}>
            <SegmentedControlItem id="grid" aria-label="Grid view"><LayoutGrid className="size-4" /></SegmentedControlItem>
            <SegmentedControlItem id="table" aria-label="Table view"><List className="size-4" /></SegmentedControlItem>
          </SegmentedControl>
        </div>

        {loading && <ListSkeleton />}

        {error && <EmptyCard title="The clubs could not load" text={error} action={<AgButton variant="secondary" size="small" onClick={() => fetchClubs()}>Try again</AgButton>} />}

        {!loading && !error && data && data.items.length === 0 && (
          <EmptyCard title={search ? "No club matches the search" : "No clubs in this district yet"} text={search ? "Clear the search to see every club in the district." : "Clubs appear here once they are added to this district."} action={!search && !isModuleView && isSuperAdmin ? <AgButtonLink href={`/clubs/new?districtId=${districtId}`} size="small">Add club</AgButtonLink> : undefined} />
        )}

        {!loading && !error && data && data.items.length > 0 && (() => {
          const q = searchQuery.toLowerCase();
          const filteredItems = q
            ? data.items.filter((club) =>
                [club.clubName, club.clubRotaryId, club.districtNumber, club.city, club.state, club.meetingDay, String(club.totalMembers)]
                  .some((val) => val && String(val).toLowerCase().includes(q))
              )
            : data.items;
          return (
            <>
              {filteredItems.length === 0 && searchQuery ? (
                <EmptyCard title="No club matches the filter" text="Try a different term, or clear the filter to see every club on this page." />
              ) : (
                <>
                  {viewMode === "grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredItems.map((club) => (
                        <ClubCardV2
                          key={club.id}
                          club={club}
                          onDelete={setDeleteTarget}
                          isSuperAdmin={!isModuleView && isSuperAdmin}
                          districtId={districtId}
                          viewOnly={isModuleView}
                          detailHref={buildDetailHref(club.id)}
                        />
                      ))}
                    </div>
                  ) : (
                    <ClubTableV2
                      clubs={filteredItems}
                      onDelete={setDeleteTarget}
                      isSuperAdmin={!isModuleView && isSuperAdmin}
                      districtId={districtId}
                      viewOnly={isModuleView}
                      buildDetailHref={buildDetailHref}
                    />
                  )}
                  <Pagination
                    page={data.page}
                    totalPages={data.totalPages}
                    totalCount={data.totalCount}
                    pageSize={data.pageSize}
                    onPageChange={handlePageChange}
                  />
                </>
              )}
            </>
          );
        })()}

        {!isModuleView && (
          <>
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
          </>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
