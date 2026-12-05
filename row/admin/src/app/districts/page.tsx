"use client";

import { useState, useCallback, useEffect } from "react";
import { DistrictListItem } from "@/types/district";
import { PagedResult } from "@/types/member";
import { getDistricts, deleteDistrict } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import DistrictCard from "@/components/DistrictCard";
import DistrictTable from "@/components/DistrictTable";
import DistrictFilters from "@/components/DistrictFilters";
import Pagination from "@/components/Pagination";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { RiAddLine, RiSearchLine } from "@remixicon/react";
import ProtectedRoute from "@/components/ProtectedRoute";
import AgTabSwap from "@/components/ag/AgTabSwap";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_CLUBS_TABS } from "@/components/superadmin/superAdminNav";
import { AgCard, AgError, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile, FilterInput } from "@/app/ag-dashboard/membership/agPageParts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { EmptyCard } from "@/app/districts/agAdminParts";

export default function DistrictsPage() {
  const { isSuperAdmin } = useAuth();
  const [data, setData] = useState<PagedResult<DistrictListItem> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("table");
  const [deleteTarget, setDeleteTarget] = useState<DistrictListItem | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchDistricts = useCallback(async (pageNum?: number) => {
    setLoading(true);
    setError(null);
    setHasSearched(true);
    try {
      const isActive = status ? parseInt(status) : undefined;
      const result = await getDistricts(pageNum || page, 20, search || undefined, isActive, undefined, undefined, undefined, undefined, true);
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch districts";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  // The list loads on open (owner 6 Dec: no "search to list" step); filters then narrow it.
  useEffect(() => { fetchDistricts(1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = () => {
    setPage(1);
    fetchDistricts(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    // Fetch with new page
    setLoading(true);
    setError(null);
    const isActive = status ? parseInt(status) : undefined;
    getDistricts(newPage, 20, search || undefined, isActive, undefined, undefined, undefined, undefined, true)
      .then(result => setData(result))
      .catch(err => setError(err instanceof Error ? err.message : "Failed to fetch districts"))
      .finally(() => setLoading(false));
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const name = `District ${deleteTarget.districtNumber}`;
    try {
      await deleteDistrict(deleteTarget.id);
      setDeleteTarget(null);
      setDeleteSuccess(name);
      if (hasSearched) fetchDistricts();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete district.");
    }
  };

  const pageItems = data?.items ?? [];
  const pageClubs = pageItems.reduce((n, d) => n + (d.totalClubs || 0), 0);
  const pageMembers = pageItems.reduce((n, d) => n + (d.totalMembers || 0), 0);
  const pageActive = pageItems.filter((d) => d.isActive).length;

  return (
    <ProtectedRoute>
      <AgPage>
        {/* Same layout as the Clubs tab next to it: navy hero with tiles, one filter toolbar, search-first list. */}
        <AgHero
          tabs={<HeroTabs tabs={DISTRICTS_CLUBS_TABS} label="Districts and clubs" />}
          swapKey="districts"
          chips={
            <>
              <HeroChip>Super Admin</HeroChip>
              <HeroChip>{status === "1" ? "Active districts" : status === "0" ? "Inactive districts" : "All districts"}</HeroChip>
            </>
          }
          title="Districts"
          lead="Find a district by its number, then open its dashboard, clubs or settings."
          action={isSuperAdmin ? <ButtonLink href="/districts/new" variant="secondary" leadingIcon={RiAddLine}>Add district</ButtonLink> : undefined}
        >
          <HeroTile label="Districts found" value={data ? data.totalCount.toLocaleString() : "-"} sub={data ? `page ${data.page} of ${Math.max(1, data.totalPages)}` : "loading"} />
          <HeroTile label="Clubs" value={data ? pageClubs.toLocaleString() : "-"} sub="in the districts on this page" />
          <HeroTile label="Members" value={data ? pageMembers.toLocaleString() : "-"} sub="in the districts on this page" />
          <HeroTile label="Active" value={data ? `${pageActive} of ${pageItems.length}` : "-"} sub="districts on this page" />
        </AgHero>

        {/* The list below the hero crossfades on a tab switch (the hero and its tabs stay still). */}
        <AgTabSwap id="districts" className="flex flex-col gap-6">

          <DistrictFilters search={search} onSearchChange={setSearch} status={status} onStatusChange={setStatus} viewMode={viewMode} onViewModeChange={setViewMode} onSearch={handleSearch} />


          {loading && (
            <AgCard ariaLabel="Loading districts">
              <div className="flex flex-col gap-3" aria-busy="true">
                <Skeleton className="h-6 w-48 rounded-lg" />
                {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
              </div>
            </AgCard>
          )}

          {error && !loading && (
            <div className="flex flex-col gap-3">
              <AgError message={error} />
              <div><Button variant="secondary" onClick={() => fetchDistricts()}>Try again</Button></div>
            </div>
          )}

          {hasSearched && !loading && !error && data && data.items.length === 0 && (
            <EmptyCard title="No districts found" text="Try a different district number or status." />
          )}

          {hasSearched && !loading && !error && data && data.items.length > 0 && (() => {
            const q = searchQuery.toLowerCase();
            const filteredItems = q
              ? data.items.filter((district) =>
                  [district.districtNumber, district.zoneName, String(district.totalClubs), String(district.totalMembers)]
                    .some((val) => val && String(val).toLowerCase().includes(q))
                )
              : data.items;
            return (
              <AgCard>
                <AgSectionHead
                  title={`${data.totalCount.toLocaleString()} district${data.totalCount === 1 ? "" : "s"}`}
                  hint={search || status ? "Matching your search and filters" : "Open a district for its dashboard. Inactive districts open read-only."}
                  action={<FilterInput label="Filter this page" value={searchQuery} onChange={setSearchQuery} />}
                />
                {filteredItems.length === 0 && searchQuery ? (
                  <p className="m-0 py-8 text-center text-body-regular text-text-secondary">No districts match your filter. Try a different term.</p>
                ) : (
                  <div className="flex flex-col gap-4">
                    {viewMode === "grid" ? (
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {filteredItems.map((district) => (
                          <DistrictCard key={district.id} district={district} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} />
                        ))}
                      </div>
                    ) : (
                      <DistrictTable districts={filteredItems} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} />
                    )}
                    <Pagination page={data.page} totalPages={data.totalPages} totalCount={data.totalCount} pageSize={data.pageSize} onPageChange={handlePageChange} />
                  </div>
                )}
              </AgCard>
            );
          })()}
        </AgTabSwap>

        <DeleteDialog open={!!deleteTarget} memberName={deleteTarget ? `District ${deleteTarget.districtNumber}` : ""} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!deleteSuccess} title="District Deleted" description={`${deleteSuccess} has been deleted successfully.`} onOk={() => setDeleteSuccess(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
