"use client";

/**
 * District Events V2 — listing.
 *
 * Same data semantics as v1 (src/app/districts/[id]/district-events/page.tsx):
 * every API call, every filter, every "no data → show current year" fallback
 * preserved verbatim. Only the chrome changes — wrapped in DistrictAdminShell
 * with the KPI-row + card + dense table pattern from clubs/[id]/documents/v2.
 *
 * v2 reads ONLY `?returnTo=` for header-back and for chaining into add/edit.
 *
 * NOTE: district-events is year-wise, so edit URLs also carry `?yearId=` (the
 * v1 pattern) because the detail/update/delete APIs are keyed by (yearId, id).
 * That query param sits alongside returnTo and is unrelated to it.
 *
 * districtId comes from URL params (source of truth) and is pushed into
 * AuthContext.selectedDistrictId on mount so the shell scope-picker stays
 * in sync — mirrors useSyncClubIdFromUrl's pattern.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Search, Edit3, Trash2, AlertTriangle } from "@/components/icons";
import { getDistrict, getDistrictEventsList, deleteDistrictEventItem, getDistrictEventAvailableYears, getRotaryYears } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import Pagination from "@/components/Pagination";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import DistrictAdminShell from "@/components/v2/DistrictAdminShell";

import { appLocale } from "@/lib/appFormat";
import { AgPage, AgCard, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { RecordHero, HeroChip, HeroTile } from "@/app/clubs/[id]/recordParts";
import { V2Empty, V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { RiAddLine } from "@remixicon/react";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { ListSkeleton } from "@/app/districts/agAdminParts";
interface EventListItem {
  id: number;
  title: string | null;
  eventDate: string | null;
}

interface YearOption {
  id: number;
  yearLabel: string;
  isCurrent?: boolean;
}

// Inline mirror of useSyncClubIdFromUrl for district scope. Kept here (not a
// shared hook) until a second v2 district page needs it.
function useSyncDistrictIdFromUrl(): void {
  const params = useParams();
  const rawId = params?.id;
  const urlDistrictId = typeof rawId === "string" ? Number(rawId) : NaN;
  const { selectedDistrictId, selectScope } = useAuth();

  useEffect(() => {
    if (
      Number.isFinite(urlDistrictId) &&
      urlDistrictId > 0 &&
      urlDistrictId !== selectedDistrictId
    ) {
      selectScope({ districtId: urlDistrictId });
    }
  }, [urlDistrictId, selectedDistrictId, selectScope]);
}

function fmtDate(s?: string | null): string {
  if (!s) return "–";
  try {
    return new Date(s).toLocaleDateString(appLocale(), {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return s;
  }
}

export default function DistrictEventsV2Page() {
  useSyncDistrictIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const districtId = Number(params.id);

  const [districtName, setDistrictName] = useState("");
  const [items, setItems] = useState<EventListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [years, setYears] = useState<YearOption[]>([]);
  const [yearId, setYearId] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<EventListItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: parent → this listing → add/edit → this listing → parent.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/districts/${districtId}/district-events/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const childReturnTo = encodeURIComponent(myListingUrl);
  const addUrl = `/districts/${districtId}/district-events/v2/add?returnTo=${childReturnTo}`;

  useEffect(() => {
    getDistrict(districtId)
      .then((d) => setDistrictName(`District ${d.districtNumber}`))
      .catch(() => {});
  }, [districtId]);

  // v1 parity: try available-years first, fall back to current rotary year.
  useEffect(() => {
    let cancelled = false;
    async function loadYears() {
      try {
        const available: YearOption[] = await getDistrictEventAvailableYears(districtId);
        if (cancelled) return;
        if (available.length > 0) {
          setYears(available);
          const c = available.find((y) => y.isCurrent) || available[0];
          setYearId(String(c.id));
        } else {
          const all: YearOption[] = await getRotaryYears();
          if (cancelled) return;
          const c = all.find((y) => y.isCurrent);
          if (c) {
            setYears([c]);
            setYearId(String(c.id));
          }
        }
      } catch {
        // silent — matches v1
      }
    }
    loadYears();
    return () => { cancelled = true; };
  }, [districtId]);

  const fetchData = useCallback(async () => {
    if (!yearId) return;
    setLoading(true);
    try {
      const res = await getDistrictEventsList(districtId, {
        yearId: Number(yearId),
        search: search || undefined,
        page,
        pageSize,
      });
      setItems(res.items || []);
      setTotalCount(res.totalCount || 0);
    } catch {
      setItems([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [districtId, yearId, search, page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalPages = Math.ceil(totalCount / pageSize);

  const currentYearLabel = useMemo(() => {
    const y = years.find((x) => String(x.id) === yearId);
    return y ? y.yearLabel : "–";
  }, [years, yearId]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDistrictEventItem(districtId, Number(yearId) || 0, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Event deleted.");
      fetchData();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete.");
    }
  };

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  return (
    <ProtectedRoute>
      <DistrictAdminShell
        pageTitle="District Events"
        pageSubtitle={districtName ? `${districtName} · district-executed events for the website` : undefined}
        activeNavHref="/district-admin-dashboard/foundation"
      >
        <AgPage>
          <RecordHero
            back={`/districts/${districtId}/dashboard`}
            chips={<><HeroChip>{districtName || "District"}</HeroChip>{yearId && <HeroChip>RY {currentYearLabel}</HeroChip>}</>}
            title="District events"
            lead="Events the district itself runs, posted for the district website and the year's record."
          >
            <HeroTile label="Events" value={loading ? "..." : fmtInt(totalCount)} sub={search ? "match the search" : "in this Rotary year"} />
            <HeroTile label="Upcoming" value={loading ? "..." : String(items.filter((i) => i.eventDate && Date.parse(i.eventDate) >= new Date().setHours(0, 0, 0, 0)).length)} sub={totalPages > 1 ? "on this page" : "from today on"} />
            <HeroTile label="Years with events" value={fmtInt(years.length)} sub="pick one below" />
          </RecordHero>

          <AgCard className="overflow-hidden p-0">
            <div className="flex flex-col gap-3 border-b border-separator-border px-6 py-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 className="m-0 text-headline-semibold text-text-primary">Event records</h2>
                <p className="m-0 mt-0.5 text-caption-1-regular text-text-secondary">District-executed events · {loading ? "..." : `Showing ${items.length} of ${totalCount}`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <V2Select aria-label="Rotary year" value={yearId} onChange={(e) => { setYearId(e.target.value); setPage(1); }} className="w-full sm:w-44">
                  {years.map((y) => <option key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</option>)}
                </V2Select>
                <div className="relative w-full sm:w-auto">
                  <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  <input
                    type="text"
                    aria-label="Search events"
                    placeholder="Search title..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applySearch(); } }}
                    className="h-9 w-full rounded-2lg border border-border-button-default bg-background-primary-default pl-7 pr-2 text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:w-48"
                  />
                </div>
                <AgButton variant="secondary" size="small" leadingIcon={Search} onClick={applySearch}>Search</AgButton>
                <AgButtonLink href={addUrl} leadingIcon={RiAddLine}>Add event</AgButtonLink>
              </div>
            </div>

            {loading ? <div className="p-6"><ListSkeleton /></div> : items.length === 0 ? (
              <V2Empty title={search ? "No event matches the search" : "No district events this year"} action={search ? undefined : <AgButtonLink href={addUrl} size="small">Add event</AgButtonLink>}>
                {search ? "Clear the search to see every event in this year." : "Post each event the district runs, with its date. They appear on the district website and in the year's record."}
              </V2Empty>
            ) : (
              <div className="p-4"><AgTable label="District events">
                <thead><tr><th className={agTh}>Date</th><th className={agTh}>Title</th><th className={`${agTh} text-end`}><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {items.map((item) => {
                    const d = item.eventDate ? new Date(item.eventDate) : null;
                    return (
                      <tr key={item.id}>
                        <td className={`${agTd} w-24`}>
                          {d ? (
                            <div className="flex w-14 flex-col items-center rounded-lg border border-separator-border py-1 leading-tight">
                              <span className="text-caption-1-medium uppercase text-text-tertiary">{d.toLocaleDateString(appLocale(), { month: "short" })}</span>
                              <span className="text-headline-semibold tabular-nums text-text-primary">{d.getDate()}</span>
                              <span className="text-caption-1-medium tabular-nums text-text-tertiary">{d.getFullYear()}</span>
                            </div>
                          ) : <span className="text-text-tertiary">{fmtDate(item.eventDate)}</span>}
                        </td>
                        <td className={`${agTd} min-w-[200px] font-medium`}>{item.title || "–"}</td>
                        <td className={`${agTd} whitespace-nowrap text-end`}>
                          <div className="inline-flex gap-1">
                            <AgButtonLink href={`/districts/${districtId}/district-events/v2/${item.id}/edit?yearId=${yearId}&returnTo=${childReturnTo}`} variant="ghost" size="small" iconOnly leadingIcon={Edit3} aria-label="Edit event" title="Edit" />
                            <AgButton variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label="Delete event" title="Delete" onClick={() => setDeleteTarget(item)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </AgTable></div>
            )}
          </AgCard>

          {!loading && totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={pageSize} onPageChange={setPage} />
          )}

          <AlertModal
            open={!!deleteTarget}
            onOpenChange={(o) => !o && setDeleteTarget(null)}
            icon={AlertTriangle}
            iconClassName="text-destructive"
            title="Delete Event"
            description={
              <>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This action cannot be undone.</>
            }
            confirmLabel="Delete"
            confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onConfirm={handleDelete}
            cancelLabel="Cancel"
            onCancel={() => setDeleteTarget(null)}
          />

          <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
          <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        </AgPage>
      </DistrictAdminShell>
    </ProtectedRoute>
  );
}
