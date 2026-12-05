"use client";

// Super admin club search, AG design (3 Dec): navy lead with the figures, one aligned filter toolbar, results as an
// AgTable (or the club cards grid), BoardUI pagination. Same API calls, filters, row navigation and delete as before.
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { RiAddLine, RiDeleteBinLine, RiLayoutGridLine, RiListUnordered, RiPencilLine, RiSearchLine } from "@remixicon/react";
import { ClubListItem } from "@/types/club";
import { DistrictListItem } from "@/types/district";
import { PagedResult } from "@/types/member";
import { getClubs, deleteClub, getDistricts, getPhotoUrl } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { MEETING_DAYS } from "@/lib/constants";
import ClubCard from "@/components/ClubCard";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import AgTabSwap from "@/components/ag/AgTabSwap";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_CLUBS_TABS } from "@/components/superadmin/superAdminNav";
import { AgCard, AgPage, AgSectionHead, AgTable, AgError, AgPill, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile, ClubAvatar, FilterInput } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Pagination } from "@/components/base/pagination/pagination";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";

const ALL = "__all";

export default function ClubsPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<PagedResult<ClubListItem> | null>(null);
  const [districts, setDistricts] = useState<DistrictListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Filters come back from the URL when Back on a club returns here (openClub puts them in returnTo).
  const [initial] = useState(() => new URLSearchParams(typeof window !== "undefined" ? window.location.search : ""));
  const [page, setPage] = useState(() => Number(initial.get("page")) || 1);
  const [search, setSearch] = useState(() => initial.get("q") ?? "");
  const [districtId, setDistrictId] = useState(() => initial.get("district") ?? "");
  const [city, setCity] = useState(() => initial.get("city") ?? "");
  const [meetingDay, setMeetingDay] = useState(() => initial.get("day") ?? "");
  const [viewMode, setViewMode] = useState<"grid" | "table">("table");
  const [deleteTarget, setDeleteTarget] = useState<ClubListItem | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [navigatingId, setNavigatingId] = useState<number | null>(null);

  useEffect(() => {
    async function fetchDistricts() {
      try {
        const result = await getDistricts(1, 9999);
        setDistricts([...result.items].sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
      } catch { /* ignore */ }
    }
    fetchDistricts();
  }, []);

  const fetchClubs = useCallback(async (pageNum?: number) => {
    setLoading(true);
    setError(null);
    setHasSearched(true);
    try {
      const result = await getClubs(
        pageNum || page, 20,
        search || undefined,
        districtId ? parseInt(districtId) : undefined,
        city || undefined,
        meetingDay || undefined,
        undefined, undefined, true
      );
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch clubs");
    } finally {
      setLoading(false);
    }
  }, [page, search, districtId, city, meetingDay]);

  // The list loads on open (owner 6 Dec: no "search to list" step), with any filters brought back in the URL when
  // returning from a club.
  useEffect(() => { fetchClubs(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      districtId ? parseInt(districtId) : undefined,
      city || undefined,
      meetingDay || undefined,
      undefined, undefined, true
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
      if (hasSearched) fetchClubs();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete club.");
    }
  };

  // Same rule as ClubTable: inactive clubs are hidden everywhere; SuperAdmin may still look inside (read-only).
  const openClub = (club: ClubListItem) => {
    if (navigatingId) return;
    if (!club.isActive) {
      if (isSuperAdmin) router.push(`/clubs/${club.id}/members`);
      return;
    }
    setNavigatingId(club.id);
    // Back on the club page returns here (with this list's filters), not to Global Search.
    const qs = new URLSearchParams({ searched: "1", ...(search && { q: search }), ...(districtId && { district: districtId }),
      ...(city && { city }), ...(meetingDay && { day: meetingDay }), ...(page > 1 && { page: String(page) }) });
    router.push(`/clubs/${club.id}/dashboard?returnTo=${encodeURIComponent(`/clubs?${qs}`)}`);
  };

  const hasFilters = !!(search || districtId || city || meetingDay);
  const clearFilters = () => { setSearch(""); setDistrictId(""); setCity(""); setMeetingDay(""); };

  const q = searchQuery.toLowerCase();
  const items = data?.items ?? [];
  const filteredItems = q
    ? items.filter((club) =>
        [club.clubName, club.clubRotaryId, club.districtNumber, club.city, club.state, club.meetingDay, String(club.totalMembers)]
          .some((val) => val && String(val).toLowerCase().includes(q))
      )
    : items;
  const pageMembers = items.reduce((s, c) => s + (c.totalMembers || 0), 0);
  const pageActive = items.filter((c) => c.isActive).length;
  const districtNumber = districtId ? districts.find((d) => String(d.id) === districtId)?.districtNumber : null;

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          tabs={<HeroTabs tabs={DISTRICTS_CLUBS_TABS} label="Districts and clubs" />}
          swapKey="clubs"
          chips={
            <>
              <HeroChip>Super Admin</HeroChip>
              <HeroChip>{districtNumber ? `District ${districtNumber}` : "All districts"}</HeroChip>
            </>
          }
          title="Clubs"
          lead="Find any club by name, Rotary ID or district, then open its dashboard."
          action={isSuperAdmin ? <ButtonLink href="/clubs/new" variant="secondary" leadingIcon={RiAddLine}>Add club</ButtonLink> : undefined}
        >
          <HeroTile label="Districts" value={districts.length ? districts.length.toLocaleString() : "-"} sub="to search in" />
          <HeroTile label="Clubs found" value={data ? data.totalCount.toLocaleString() : "-"} sub={data ? `page ${data.page} of ${Math.max(1, data.totalPages)}` : "loading"} />
          <HeroTile label="Members" value={data ? pageMembers.toLocaleString() : "-"} sub="in the clubs on this page" />
          <HeroTile label="Active" value={data ? `${pageActive} of ${items.length}` : "-"} sub="clubs on this page" />
        </AgHero>

        {/* The list below the hero crossfades on a tab switch (the hero and its tabs stay still). */}
        <AgTabSwap id="clubs" className="flex flex-col gap-6">

          {/* One toolbar row: search, district, city, meeting day, actions; wraps cleanly on narrow screens. */}
          <AgCard className="p-4!" ariaLabel="Club filters">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
            >
              <SearchField
                aria-label="Club name, Rotary ID or district number"
                placeholder="Club name, Rotary ID or district number"
                value={search}
                onChange={setSearch}
                onSubmit={handleSearch}
                className="min-w-[240px] flex-[1_1_320px]"
              />
              <Select
                aria-label="District"
                placeholder="District"
                className="w-full sm:w-[150px]"
                selectedKey={districtId || ALL}
                onSelectionChange={(k) => setDistrictId(k == null || k === ALL ? "" : String(k))}
              >
                {[<SelectItem key={ALL} id={ALL} textValue="All districts">All districts</SelectItem>,
                  ...districts.map((d) => <SelectItem key={d.id} id={String(d.id)} textValue={String(d.districtNumber)}>{d.districtNumber}</SelectItem>)]}
              </Select>
              <Input aria-label="City" placeholder="City" value={city} onChange={setCity} className="w-full sm:w-[150px]" />
              <Select
                aria-label="Meeting day"
                placeholder="Meeting day"
                className="w-full sm:w-[160px]"
                selectedKey={meetingDay || ALL}
                onSelectionChange={(k) => setMeetingDay(k == null || k === ALL ? "" : String(k))}
              >
                {[<SelectItem key={ALL} id={ALL} textValue="Any day">Any day</SelectItem>,
                  ...MEETING_DAYS.map((day) => <SelectItem key={day} id={day} textValue={day}>{day}</SelectItem>)]}
              </Select>
              <div className="flex items-center gap-2">
                <Button type="submit" leadingIcon={RiSearchLine}>Search</Button>
                {hasFilters && <Button type="button" variant="ghost" onClick={clearFilters}>Clear</Button>}
              </div>
              <SegmentedControl
                aria-label="View"
                className="sm:ml-auto"
                selectedKeys={[viewMode]}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "grid" || k === "table") setViewMode(k); }}
              >
                <SegmentedControlItem id="table" aria-label="Table view"><RiListUnordered aria-hidden className="size-4" /></SegmentedControlItem>
                <SegmentedControlItem id="grid" aria-label="Card view"><RiLayoutGridLine aria-hidden className="size-4" /></SegmentedControlItem>
              </SegmentedControl>
            </form>
          </AgCard>


          {loading && (
            <AgCard ariaLabel="Loading clubs">
              <div className="flex flex-col gap-3" aria-busy="true">
                <Skeleton className="h-6 w-48 rounded-lg" />
                {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
              </div>
            </AgCard>
          )}

          {error && !loading && (
            <div className="flex flex-col gap-3">
              <AgError message={error} />
              <div><Button variant="secondary" onClick={() => fetchClubs()}>Try again</Button></div>
            </div>
          )}

          {hasSearched && !loading && !error && data && (
            <AgCard>
              <AgSectionHead
                title={`${data.totalCount.toLocaleString()} club${data.totalCount === 1 ? "" : "s"}`}
                hint={hasFilters ? "Matching your search and filters" : "All clubs"}
                action={items.length > 0 ? <FilterInput label="Filter this page" value={searchQuery} onChange={setSearchQuery} /> : undefined}
              />

              {items.length === 0 || filteredItems.length === 0 ? (
                <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-12 text-center">
                  <h3 className="m-0 text-headline-semibold text-text-primary">{items.length === 0 ? "No clubs found" : "No results on this page"}</h3>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">
                    {items.length === 0 ? "Try a different name, Rotary ID or district, or clear the filters." : "No club on this page matches your filter. Try a different term."}
                  </p>
                  {hasFilters && items.length === 0 && <Button className="mt-4" variant="secondary" onClick={clearFilters}>Clear filters</Button>}
                </div>
              ) : viewMode === "grid" ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredItems.map((club) => <ClubCard key={club.id} club={club} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} />)}
                </div>
              ) : (
                <AgTable label="Clubs">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Club</th>
                      <th scope="col" className={cx(agTh, "max-md:hidden")}>District</th>
                      <th scope="col" className={cx(agTh, "max-lg:hidden")}>City</th>
                      <th scope="col" className={cx(agTh, "max-lg:hidden")}>Meets</th>
                      <th scope="col" className={cx(agTh, "text-end!")}>Members</th>
                      <th scope="col" className={agTh}>Status</th>
                      {isSuperAdmin && <th scope="col" className={cx(agTh, "text-end!")}><span className="sr-only">Actions</span></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((club, i) => {
                      const logo = getPhotoUrl(club.clubLogoPath);
                      const clickable = club.isActive || isSuperAdmin;
                      return (
                        <tr
                          key={club.id}
                          onClick={() => openClub(club)}
                          className={cx(clickable ? "cursor-pointer hover:bg-background-secondary-default" : "cursor-not-allowed", !club.isActive && "opacity-70", navigatingId === club.id && "pointer-events-none opacity-60")}
                          title={!club.isActive ? "Club is inactive. Use Edit to activate." : undefined}
                        >
                          <td className={agTd}>
                            <div className="flex min-w-0 items-center gap-3">
                              {navigatingId === club.id ? (
                                <span className="flex size-[34px] shrink-0 items-center justify-center"><RotaryLoader size="sm" /></span>
                              ) : logo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={logo} alt="" className="size-[34px] shrink-0 rounded-full border border-separator-border object-cover" />
                              ) : (
                                <ClubAvatar name={club.clubName} index={i + 1} />
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-body-medium text-text-primary">{club.clubName}</div>
                                <div className="truncate text-caption-1-medium text-text-tertiary tabular-nums">Rotary ID {club.clubRotaryId || "-"}</div>
                              </div>
                            </div>
                          </td>
                          <td className={cx(agTd, "whitespace-nowrap tabular-nums max-md:hidden")}>{club.districtNumber}</td>
                          <td className={cx(agTd, "max-lg:hidden")}>{club.city || "-"}</td>
                          <td className={cx(agTd, "whitespace-nowrap max-lg:hidden")}>{club.meetingDay || "-"}</td>
                          <td className={cx(agTd, "text-end tabular-nums")}>{club.totalMembers.toLocaleString()}</td>
                          <td className={agTd}><AgPill tone={club.isActive ? "good" : "bad"}>{club.isActive ? "Active" : "Inactive"}</AgPill></td>
                          {isSuperAdmin && (
                            <td className={cx(agTd, "text-end")} onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1">
                                <ButtonLink href={`/clubs/edit/${club.id}`} variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${club.clubName}`} />
                                {club.isActive && (
                                  <IconButton icon={RiDeleteBinLine} aria-label={`Delete ${club.clubName}`} onClick={() => setDeleteTarget(club)} />
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </AgTable>
              )}

              {data.totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="m-0 text-body-regular text-text-secondary tabular-nums">
                    {(data.page - 1) * data.pageSize + 1} to {Math.min(data.page * data.pageSize, data.totalCount)} of {data.totalCount.toLocaleString()}
                  </p>
                  <Pagination page={data.page} totalPages={data.totalPages} onChange={handlePageChange} />
                </div>
              )}
            </AgCard>
          )}
        </AgTabSwap>

        <DeleteDialog open={!!deleteTarget} memberName={deleteTarget?.clubName || ""} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!deleteSuccess} title="Club Deleted" description={`${deleteSuccess} has been deleted successfully.`} onOk={() => setDeleteSuccess(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
