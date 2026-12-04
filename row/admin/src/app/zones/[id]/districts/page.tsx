"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { DistrictListItem } from "@/types/district";
import { PagedResult } from "@/types/member";
import { getDistricts, deleteDistrict, getZone } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import DistrictCard from "@/components/DistrictCard";
import DistrictTable from "@/components/DistrictTable";
import DistrictFilters from "@/components/DistrictFilters";
import Pagination from "@/components/Pagination";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Plus } from "@/components/icons";
import { AG, AgCard, AgPage, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";

export default function ZoneDistrictsPage() {
  const params = useParams();
  // ?returnTo=/some/path overrides the default home back URL — used by
  // Settings → Global Search and any other entry point that wants the back
  // button to return to its own page.
  const searchParams = useSearchParams();
  const backHref = searchParams.get("returnTo") ?? "/admin";
  const zoneId = Number(params.id);
  const { isSuperAdmin } = useAuth();
  const [zoneName, setZoneName] = useState("");
  // upstream 2026-10-21: zone inactive, so this is a SuperAdmin-only view.
  const [zoneInactive, setZoneInactive] = useState(false);
  const [data, setData] = useState<PagedResult<DistrictListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [deleteTarget, setDeleteTarget] = useState<DistrictListItem | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function fetchZone() {
      try {
        const z = await getZone(zoneId);
        setZoneName(z.zoneName);
        setZoneInactive(!z.isActive);
      } catch { /* ignore */ }
    }
    fetchZone();
  }, [zoneId]);

  const fetchDistricts = useCallback(async (pageNum?: number) => {
    setLoading(true);
    setError(null);
    try {
      const isActive = status ? parseInt(status) : undefined;
      const result = await getDistricts(pageNum || page, 20, search || undefined, isActive, zoneId, undefined, undefined, undefined, true);
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch districts";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, zoneId]);

  useEffect(() => { fetchDistricts(); }, [fetchDistricts]);

  const handleSearch = () => {
    setPage(1);
    fetchDistricts(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    setLoading(true);
    setError(null);
    const isActive = status ? parseInt(status) : undefined;
    getDistricts(newPage, 20, search || undefined, isActive, zoneId, undefined, undefined, undefined, true)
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
      fetchDistricts();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete district.");
    }
  };

  const items = data?.items ?? [];
  const clubsSum = items.reduce((t, d) => t + d.totalClubs, 0);
  const membersSum = items.reduce((t, d) => t + d.totalMembers, 0);
  const onPage = data && data.totalPages > 1 ? " on this page" : "";
  const ranked = [...items].sort((a, b) => b.totalClubs - a.totalClubs).slice(0, 10);
  const maxClubs = Math.max(1, ...ranked.map((d) => d.totalClubs));

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>
            <HeroChip dot={zoneInactive ? "#FECDD3" : "#4ADE80"}>{zoneInactive ? "Inactive zone" : "Active zone"}</HeroChip>
            <HeroChip>Super Admin</HeroChip>
          </>}
          title={zoneName ? `${zoneName} districts` : "Zone districts"}
          lead={zoneInactive ? "This zone is inactive and hidden everywhere. Only SuperAdmin can see this." : "Every district in this zone, with its clubs and members."}
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={backHref} variant="secondary" size="small">Back</ButtonLink>
              {isSuperAdmin && <ButtonLink href={`/districts/new?zoneId=${zoneId}`} variant="primary" size="small" leadingIcon={Plus}>Add district</ButtonLink>}
            </div>
          }
        >
          <HeroTile label="Districts" value={data ? data.totalCount.toLocaleString() : "..."} sub={`${items.filter((d) => d.isActive).length} active${onPage}`} />
          <HeroTile label="Clubs" value={data ? clubsSum.toLocaleString() : "..."} sub={`across the districts${onPage}`} />
          <HeroTile label="Members" value={data ? membersSum.toLocaleString() : "..."} sub={`across the districts${onPage}`} />
        </AgHero>

        {ranked.length > 1 && (
          <AgCard>
            <AgSectionHead title="Clubs per district" hint={`The ${ranked.length} districts with the most clubs${onPage}`} />
            <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
              {ranked.map((d, n) => (
                <li key={d.id} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3">
                  <span className="truncate text-body-medium text-text-primary">District {d.districtNumber}</span>
                  <span className="h-3 rounded-full bg-background-tertiary-default">
                    <span className="block h-full rounded-full" style={{ width: `${(d.totalClubs / maxClubs) * 100}%`, background: n === 0 ? AG.navy : AG.blue }} />
                  </span>
                  <span className="text-end text-body-semibold tabular-nums text-text-primary">{d.totalClubs.toLocaleString()} <span className="text-body-regular text-text-secondary">{d.totalClubs === 1 ? "club" : "clubs"}</span></span>
                </li>
              ))}
            </ol>
          </AgCard>
        )}

        <DistrictFilters search={search} onSearchChange={setSearch} status={status} onStatusChange={setStatus} viewMode={viewMode} onViewModeChange={setViewMode} onSearch={handleSearch} />

        {loading && <ListSkeleton />}

        {error && (
          <AgCard className="flex flex-wrap items-center justify-between gap-3">
            <p role="alert" className="m-0 text-body-medium text-text-primary">{error}</p>
            <Button variant="secondary" onClick={() => fetchDistricts()}>Try again</Button>
          </AgCard>
        )}

        {!loading && !error && data && data.items.length === 0 && (
          <EmptyCard
            title="No districts found"
            text="No districts in this zone match yet. Add one, or clear the filters."
            action={isSuperAdmin && <ButtonLink href={`/districts/new?zoneId=${zoneId}`} leadingIcon={Plus}>Add district</ButtonLink>}
          />
        )}

        {!loading && !error && data && data.items.length > 0 && (() => {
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
                title="Districts"
                hint="Open a district for its dashboard."
                action={<SearchField aria-label="Filter districts" placeholder="Filter districts" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" />}
              />
              {filteredItems.length === 0 && searchQuery ? (
                <p className="m-0 py-8 text-center text-body-regular text-text-secondary">No districts match your filter. Try a different term.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {viewMode === "grid" ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredItems.map((district) => (
                        <DistrictCard key={district.id} district={district} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} zoneId={zoneId} parentInactive={zoneInactive} />
                      ))}
                    </div>
                  ) : (
                    <DistrictTable districts={filteredItems} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} zoneId={zoneId} parentInactive={zoneInactive} />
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
