"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams } from "next/navigation";
import { ClubListItem } from "@/types/club";
import { DistrictListItem } from "@/types/district";
import { PagedResult } from "@/types/member";
import { getClubs, deleteClub, getDistricts, getZone } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import ClubCard from "@/app/districts/DistrictClubCard";
import ClubTable from "@/components/ClubTable";
import ClubFilters from "@/components/ClubFilters";
import Pagination from "@/components/Pagination";
import DeleteDialog from "@/components/DeleteDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Plus, AlertCircle, ArrowLeft } from "@/components/icons";
import Link from "next/link";
import ProtectedRoute from "@/components/ProtectedRoute";
import SearchBox from "@/components/SearchBox";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AgPage } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { ListSkeleton } from "@/app/districts/agAdminParts";

export default function ZoneClubsPage() {
  const params = useParams();
  const zoneId = Number(params.id);
  const { isSuperAdmin } = useAuth();
  const [zoneName, setZoneName] = useState("");
  // upstream 2026-10-21: zone inactive, so this is a SuperAdmin-only view.
  const [zoneInactive, setZoneInactive] = useState(false);
  const [data, setData] = useState<PagedResult<ClubListItem> | null>(null);
  const [districts, setDistricts] = useState<DistrictListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [city, setCity] = useState("");
  const [meetingDay, setMeetingDay] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [deleteTarget, setDeleteTarget] = useState<ClubListItem | null>(null);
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

  useEffect(() => {
    async function fetchDistricts() {
      try {
        const result = await getDistricts(1, 100, undefined, undefined, zoneId);
        setDistricts([...result.items].sort((a: any, b: any) => String(a.districtNumber).localeCompare(String(b.districtNumber), undefined, { numeric: true })));
      } catch { /* ignore */ }
    }
    fetchDistricts();
  }, [zoneId]);

  const fetchClubs = useCallback(async (pageNum?: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await getClubs(
        pageNum || page, 20,
        search || undefined,
        districtId ? parseInt(districtId) : undefined,
        city || undefined,
        meetingDay || undefined,
        undefined,
        zoneId,
        true
      );
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch clubs");
    } finally {
      setLoading(false);
    }
  }, [page, search, districtId, city, meetingDay, zoneId]);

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
      districtId ? parseInt(districtId) : undefined,
      city || undefined,
      meetingDay || undefined,
      undefined,
      zoneId,
      true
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

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip dot={zoneInactive ? "#FECDD3" : "#4ADE80"}>{zoneInactive ? "Inactive zone" : "Active zone"}</HeroChip><HeroChip>Super Admin</HeroChip></>}
          title={zoneName ? `${zoneName} clubs` : "Zone clubs"}
          lead={zoneInactive ? "This zone is inactive and hidden everywhere. Only SuperAdmin can see this." : "Every club in this zone. Filter by district, city or meeting day."}
          action={<div className="flex flex-wrap gap-2"><AgButtonLink href="/admin" variant="secondary" size="small">Back</AgButtonLink>{isSuperAdmin && <AgButtonLink href="/clubs/new" size="small">Add club</AgButtonLink>}</div>}
        >
          <HeroTile label="Clubs" value={data ? data.totalCount.toLocaleString() : "..."} sub={data && data.totalPages > 1 ? `page ${data.page} of ${data.totalPages}` : "in this zone"} />
          <HeroTile label="Members" value={data ? data.items.reduce((t, c) => t + c.totalMembers, 0).toLocaleString() : "..."} sub={data && data.totalPages > 1 ? "on this page" : "across the clubs"} />
          <HeroTile label="Active clubs" value={data ? data.items.filter((c) => c.isActive).length.toLocaleString() : "..."} sub={data ? `${data.items.filter((c) => !c.isActive).length} inactive` : undefined} />
        </AgHero>

        <ClubFilters search={search} onSearchChange={setSearch} districtId={districtId} onDistrictChange={setDistrictId} city={city} onCityChange={setCity} meetingDay={meetingDay} onMeetingDayChange={setMeetingDay} viewMode={viewMode} onViewModeChange={setViewMode} districts={districts} onSearch={handleSearch} />

        {!loading && !error && data && data.items.length > 0 && (
          <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Filter clubs..." />
        )}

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
            <p className="text-muted-foreground mt-2">No clubs in this zone yet.</p>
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
                      {filteredItems.map((club) => <ClubCard key={club.id} club={club} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} parentInactive={zoneInactive} />)}
                    </div>
                  ) : (
                    <ClubTable clubs={filteredItems} onDelete={setDeleteTarget} isSuperAdmin={isSuperAdmin} parentInactive={zoneInactive} />
                  )}
                  <Pagination page={data.page} totalPages={data.totalPages} totalCount={data.totalCount} pageSize={data.pageSize} onPageChange={handlePageChange} />
                </>
              )}
            </>
          );
        })()}

        <DeleteDialog open={!!deleteTarget} memberName={deleteTarget?.clubName || ""} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
        <SuccessAlert open={!!deleteSuccess} title="Club Deleted" description={`${deleteSuccess} has been deleted successfully.`} onOk={() => setDeleteSuccess(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
