"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ClubListItem } from "@/types/club";
import { PagedResult } from "@/types/member";
import { getDistrict, getClubs, deleteClub } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import ClubCard from "@/app/districts/DistrictClubCard";
import ClubTable from "@/components/ClubTable";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { AlertCircle, LayoutGrid, List, Search, Plus } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BUIButton, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { ListSkeleton } from "@/app/districts/agAdminParts";
import Pagination from "@/components/Pagination";

export default function DistrictClubsPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const districtId = Number(params.id);
  const isModuleView = searchParams.get("view") === "module";
  const { isSuperAdmin } = useAuth();
  const [districtNumber, setDistrictNumber] = useState("");
  // upstream 2026-10-21: district or its zone inactive, so this is a SuperAdmin-only view.
  const [districtInactive, setDistrictInactive] = useState(false);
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
        setDistrictInactive(d.isChainActive === false || !d.isActive);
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
        districtId,
        undefined, undefined, undefined, undefined, true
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
      districtId,
      undefined, undefined, undefined, undefined, true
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

  const backHref = `/districts/${districtId}/dashboard`;

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>
            <HeroChip dot={districtInactive ? "#FECDD3" : "#4ADE80"}>{districtInactive ? "Inactive district" : "Active district"}</HeroChip>
            {isModuleView && <HeroChip>View only</HeroChip>}
          </>}
          title={districtNumber ? `District ${districtNumber} clubs` : "Clubs"}
          lead={districtInactive ? "This district (or its zone) is inactive and hidden everywhere. Only SuperAdmin can see this." : "Every club in this district. Open one for its dashboard."}
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={backHref} variant="secondary" size="small">Back</ButtonLink>
              {!isModuleView && isSuperAdmin && <ButtonLink href={`/clubs/new?districtId=${districtId}`} size="small" leadingIcon={Plus}>Add club</ButtonLink>}
            </div>
          }
        >
          <HeroTile label="Clubs" value={data ? data.totalCount.toLocaleString() : "..."} sub={data && data.totalPages > 1 ? `page ${data.page} of ${data.totalPages}` : "in this district"} />
          <HeroTile label="Members" value={data ? data.items.reduce((t, c) => t + c.totalMembers, 0).toLocaleString() : "..."} sub={data && data.totalPages > 1 ? "on this page" : "across the clubs"} />
          <HeroTile label="Active clubs" value={data ? data.items.filter((c) => c.isActive).length.toLocaleString() : "..."} sub={data ? `${data.items.filter((c) => !c.isActive).length} inactive` : undefined} />
        </AgHero>

        <div className="flex flex-wrap items-center gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
          <SearchField aria-label="Search by club name or Rotary ID" placeholder="Search by club name or Rotary ID" value={search} onChange={setSearch} onSubmit={() => handleSearch()} className="min-w-[200px] flex-1 sm:max-w-[360px]" />
          <BUIButton leadingIcon={Search} onClick={() => handleSearch()}>Search</BUIButton>
          {!loading && !error && data && data.items.length > 0 && (
            <SearchField aria-label="Filter clubs" placeholder="Filter results" value={searchQuery} onChange={setSearchQuery} className="min-w-[180px] flex-1 sm:max-w-[260px]" />
          )}
          <SegmentedControl aria-label="View" className="ms-auto" selectedKeys={[viewMode]} onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "grid" || k === "table") setViewMode(k); }}>
            <SegmentedControlItem id="grid" aria-label="Grid view"><LayoutGrid className="size-4" /></SegmentedControlItem>
            <SegmentedControlItem id="table" aria-label="Table view"><List className="size-4" /></SegmentedControlItem>
          </SegmentedControl>
        </div>

        {loading && <ListSkeleton />}
        {error && (
          <div className="flex flex-col items-center justify-center rounded-2lg border border-border-button-default bg-background-primary-default py-12 text-center">
            <AlertCircle className="h-12 w-12 text-destructive mb-4" />
            <h3 className="text-lg font-semibold">Error</h3>
            <p className="text-muted-foreground mt-2 max-w-md">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => fetchClubs()}>Try Again</Button>
          </div>
        )}

        {!loading && !error && data && data.items.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2lg border border-border-button-default bg-background-primary-default py-12 text-center">
            
            <h3 className="text-lg font-semibold">No clubs found</h3>
            <p className="text-muted-foreground mt-2">No clubs in this district yet.</p>
          </div>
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
                <div className="flex flex-col items-center justify-center rounded-2lg border border-border-button-default bg-background-primary-default py-12 text-center">
                  
                  <h3 className="text-lg font-semibold">No results found</h3>
                  <p className="text-muted-foreground mt-2">No clubs match your filter. Try a different term.</p>
                </div>
              ) : (
                <>
                  {viewMode === "grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredItems.map((club) => (
                        <ClubCard key={club.id} club={club} parentInactive={districtInactive} onDelete={setDeleteTarget} isSuperAdmin={!isModuleView && isSuperAdmin} districtId={districtId} viewOnly={isModuleView} />
                      ))}
                    </div>
                  ) : (
                    <ClubTable clubs={filteredItems} parentInactive={districtInactive} onDelete={setDeleteTarget} isSuperAdmin={!isModuleView && isSuperAdmin} districtId={districtId} viewOnly={isModuleView} />
                  )}
                  <Pagination page={data.page} totalPages={data.totalPages} totalCount={data.totalCount} pageSize={data.pageSize} onPageChange={handlePageChange} />
                </>
              )}
            </>
          );
        })()}

        {!isModuleView && (
          <>
            <DeleteDialog open={!!deleteTarget} memberName={deleteTarget ? deleteTarget.clubName : ""} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
            <SuccessAlert open={!!deleteSuccess} title="Club Deleted" description={`${deleteSuccess} has been deleted successfully.`} onOk={() => setDeleteSuccess(null)} />
            <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
          </>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
