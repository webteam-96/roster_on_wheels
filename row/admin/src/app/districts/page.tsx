"use client";

import { useState, useCallback } from "react";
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
import { Plus } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { PageHead, EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

export default function DistrictsPage() {
  const { isSuperAdmin } = useAuth();
  const [data, setData] = useState<PagedResult<DistrictListItem> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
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

  return (
    <ProtectedRoute>
      <AgPage>
        <PageHead
          title="Districts"
          lead="Find a district by its number, then open its dashboard, clubs or settings."
          back="/"
          action={isSuperAdmin && <ButtonLink href="/districts/new" leadingIcon={Plus}>Add district</ButtonLink>}
        />

        <DistrictFilters search={search} onSearchChange={setSearch} status={status} onStatusChange={setStatus} viewMode={viewMode} onViewModeChange={setViewMode} onSearch={handleSearch} />

        {!hasSearched && !loading && (
          <EmptyCard title="Search districts" text="Type a district number (or leave it empty for all) and press Search." />
        )}

        {loading && <ListSkeleton />}

        {error && (
          <AgCard className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="m-0 text-body-medium text-text-primary">{error}</p>
            <Button variant="secondary" onClick={() => fetchDistricts()}>Try again</Button>
          </AgCard>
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
                hint="Open a district for its dashboard. Inactive districts open read-only."
                action={<SearchField aria-label="Filter results" placeholder="Filter results" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" />}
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

        <DeleteDialog open={!!deleteTarget} memberName={deleteTarget ? `District ${deleteTarget.districtNumber}` : ""} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!deleteSuccess} title="District Deleted" description={`${deleteSuccess} has been deleted successfully.`} onOk={() => setDeleteSuccess(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
