"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { RiArrowLeftLine, RiArrowRightSLine, RiDashboardLine, RiErrorWarningLine, RiSearchLine } from "@remixicon/react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { globalSearchAll, type GlobalSearchResult, type GlobalSearchRow } from "@/services/api";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { Chip } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Spinner } from "@/components/base/spinner/spinner";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { withBase } from "@/lib/basePath";

type ResultRow = GlobalSearchRow & { type: "zone" | "district" | "club" };

// All navigation from this page passes ?returnTo=/settings/global-search so the
// dashboard pages (which already honor that query param across the codebase) send
// the back-button straight back here. The normal Zone → District → Club drill-down
// users never get returnTo, so their back-buttons behave as before — to the parent
// page in the chain.
const RETURN_TO = "/settings/global-search";

// The NEW (V2) club dashboard is scoped by AuthContext.selectedClubId, not by a URL id.
// So opening a club there = set the scope + remember which club (for the header, since a
// SuperAdmin's accessibleClubs never contains it) + stash where "back" should go.
const ACTIVE_CLUB_KEY = "da_active_club";            // { id, name } of a club opened via an override path
const ACTIVE_DISTRICT_KEY = "sa_active_district";     // { id, name } of a district opened from here
const CLUB_DASH_RETURN_KEY = "club_dash_return_to";  // where the borrowed dashboard's Back button returns

function routeFor(row: ResultRow): string {
  const ret = `returnTo=${encodeURIComponent(RETURN_TO)}`;
  if (row.type === "zone")     return `/zones/${row.id}/districts?${ret}`;
  if (row.type === "district") return `/districts/${row.id}/dashboard?${ret}`;
  // club
  const parts: string[] = [];
  if (row.districtId != null) parts.push(`districtId=${row.districtId}`);
  parts.push(ret);
  return `/clubs/${row.id}/dashboard?${parts.join("&")}`;
}

// Some clubs have garbage stored in clubWebsiteSubdomain ("https//rcthanehills/",
// "club.example.org/", etc) — strip protocol prefixes, leading/trailing
// slashes, and any trailing parent-domain suffix so we end up with the bare subdomain.
function clubWebsiteUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const sub = raw
    .trim()
    .replace(/^https?:?\/+/i, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .replace(/\.(ROW|ROW|ROW)\.org$/i, "")
    .trim()
    .toLowerCase();
  if (!sub) return null;
  return `https://${sub}.example.org`;
}

// District sites store a FULL url ("https://club.example.org/"), not a bare subdomain like
// the club ones - so take it as it is. A bare word still gets the parent domain appended, and a
// custom domain ("rid3141.org") is left alone instead of being turned into club.example.org.
function districtWebsiteUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().replace(/^https?:?\/+/i, "").replace(/^\/+/, "").replace(/\/+$/, "").trim().toLowerCase();
  if (!v) return null;
  return v.includes(".") ? `https://${v}` : `https://${v}.example.org`;
}

const TYPE_LABEL: Record<ResultRow["type"], string> = { zone: "Zone", district: "District", club: "Club" };
const TYPE_CHIP: Record<ResultRow["type"], "cyan" | "blue" | "lime"> = { zone: "cyan", district: "blue", club: "lime" };

function WebsiteCell({ status, url }: { status: string | null | undefined; url: string | null }) {
  if (status === "active") {
    return url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        <Chip variant="caption" color="lime">Active</Chip>
      </a>
    ) : <Chip variant="caption" color="lime">Active</Chip>;
  }
  if (status === "expired") return <Chip variant="caption" color="rose">Expired</Chip>;
  return <span className="text-text-tertiary">None</span>;
}

export default function GlobalSearchPage() {
  const { isSuperAdmin, selectScope } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GlobalSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  // Tracks which result row is currently navigating to its dashboard so we can
  // show a spinner on that row (Next.js client-side navigation can take 1-2s
  // on the first hit while the dashboard chunk + data loads — without feedback
  // the SA wonders if the click registered).
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);
  // Which page of results is on screen; a new search starts at the top again.
  const [page, setPage] = useState(1);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Browser Back restores this page from the back/forward cache with navigatingKey still set,
  // which dimmed every row and blocked clicks. Clear it whenever the page is shown again.
  useEffect(() => {
    const onShow = () => setNavigatingKey(null);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const navigateTo = (row: ResultRow) => {
    const key = `${row.type}-${row.id}`;
    if (navigatingKey === key) return; // already going
    setNavigatingKey(key);
    router.push(routeFor(row));
  };

  // Club + district rows — open in the NEW (V2) dashboard. Those dashboards are scoped by
  // AuthContext (selectedClubId / selectedDistrictId), not by a URL id, so we set the scope
  // then HARD-navigate: crossing into another dashboard shell needs a fresh mount of its
  // layout + cache provider (a soft push reuses this tree and renders blank).
  const openNewDashboard = (row: ResultRow) => {
    const key = `new-${row.type}-${row.id}`;
    if (navigatingKey === key) return;
    setNavigatingKey(key);
    try {
      sessionStorage.setItem(CLUB_DASH_RETURN_KEY, RETURN_TO);
      // Remember the borrowed scope's name. A SuperAdmin's accessibleClubs/accessibleDistricts
      // never contain it, so the header would otherwise fall back to THEIR own club/district.
      if (row.type === "club") {
        localStorage.setItem(ACTIVE_CLUB_KEY, JSON.stringify({ id: row.id, name: row.label }));
      } else {
        localStorage.setItem(ACTIVE_DISTRICT_KEY, JSON.stringify({ id: row.id, name: row.label }));
      }
    } catch { /* ignore storage errors */ }

    if (row.type === "club") {
      selectScope({ clubId: row.id });
      window.location.assign(withBase("/club-admin-dashboard"));
    } else {
      selectScope({ districtId: row.id });
      window.location.assign(withBase("/district-admin-dashboard"));
    }
  };

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResult(null);
      setHasSearched(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);
      setHasSearched(true);
      try {
        const data = await globalSearchAll(trimmed);
        setResult(data);
        setPage(1);   // a fresh search always starts on page 1
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Search failed.";
        setError(msg);
        setResult(null);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="mx-auto w-full max-w-[1200px]">
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiErrorWarningLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <h2 className="m-0 text-headline-semibold text-text-primary">Access denied</h2>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Only SuperAdmin can use Global Search.</p>
          </AgCard>
        </div>
      </ProtectedRoute>
    );
  }

  const rows: ResultRow[] = result
    ? [
        ...result.zones.map((r): ResultRow => ({ ...r, type: "zone" })),
        ...result.districts.map((r): ResultRow => ({ ...r, type: "district" })),
        ...result.clubs.map((r): ResultRow => ({ ...r, type: "club" })),
      ]
    : [];

  const totalCount = rows.length;

  // 20 to a page (user 2026-10-01), the same as the global member search - a broad term matches
  // hundreds of clubs and the page used to render every one of them. Paged in the browser; the
  // search itself is untouched.
  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(pageStart, pageStart + PAGE_SIZE);

  const counts = result ? { zone: result.zones.length, district: result.districts.length, club: result.clubs.length } : null;

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 text-title-1-medium text-text-primary">Global Search</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">
              Find any zone, district or club, then open its dashboard.
            </p>
          </div>
          <ButtonLink href="/settings" variant="secondary" leadingIcon={RiArrowLeftLine}>Settings</ButtonLink>
        </header>

        <AgCard>
          <SearchField
            label="Zone, district or club"
            aria-label="Search zones, districts or clubs"
            placeholder="Zone name, district number or club name"
            hint="Type at least 2 characters. Click a result to open its dashboard."
            value={query}
            onChange={setQuery}
            isLoading={loading}
            autoFocus
            className="w-full"
          />
          {error && (
            <p role="alert" className="m-0 mt-3 flex items-center gap-2 text-body-medium text-status-rose-text">
              <RiErrorWarningLine className="size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}
          {counts && totalCount > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {counts.zone > 0 && <Chip variant="subtle" color="cyan">Zones <span className="ms-1 tabular-nums">{fmtInt(counts.zone)}</span></Chip>}
              {counts.district > 0 && <Chip variant="subtle" color="blue">Districts <span className="ms-1 tabular-nums">{fmtInt(counts.district)}</span></Chip>}
              {counts.club > 0 && <Chip variant="subtle" color="lime">Clubs <span className="ms-1 tabular-nums">{fmtInt(counts.club)}</span></Chip>}
            </div>
          )}
        </AgCard>

        {!hasSearched && (
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <p className="m-0 text-body-medium text-text-primary">Start with a name or number</p>
            <p className="m-0 mt-1 max-w-[460px] text-body-regular text-text-secondary">
              A zone opens its district list, a district opens the district admin dashboard, and a club opens the club admin dashboard.
            </p>
          </AgCard>
        )}

        {hasSearched && !loading && totalCount === 0 && !error && (
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <p className="m-0 text-body-medium text-text-secondary">No results found for &ldquo;{query.trim()}&rdquo;.</p>
          </AgCard>
        )}

        {totalCount > 0 && (
          <AgCard>
            <AgSectionHead
              title={`${fmtInt(totalCount)} result${totalCount === 1 ? "" : "s"}`}
              hint={totalCount > PAGE_SIZE ? `Showing ${pageStart + 1} to ${Math.min(pageStart + PAGE_SIZE, totalCount)}` : undefined}
            />
            <AgTable label="Search results">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Name</th>
                  <th scope="col" className={cx(agTh, "hidden md:table-cell text-end")}>Clubs</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Members</th>
                  <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Rotary.org sync</th>
                  <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Website</th>
                  <th scope="col" className={agTh}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const rowKey = `${row.type}-${row.id}`;
                  const isNavigating = navigatingKey === rowKey;
                  const isNavigatingNew = navigatingKey === `new-${rowKey}`;
                  // Once ANY row is navigating, dim everything else so the SA
                  // can't queue up extra clicks while the first one's still loading.
                  const isOtherNavigating = navigatingKey != null && !isNavigating && !isNavigatingNew;
                  const isRotaract = row.type === "club" && row.clubType === "Rotaract Club";
                  // The new dashboard is the primary destination, so the whole row goes there.
                  // Zones have no V2 dashboard: their row keeps the old one.
                  const open = () => (row.type === "zone" ? navigateTo(row) : openNewDashboard(row));
                  const busy = row.type === "zone" ? isNavigating : isNavigatingNew;
                  // "Zone 0" / "N/A" are placeholders for a district with no zone: show nothing
                  const sub = row.subLabel && !/^(zone\s*0|n\/a)$/i.test(row.subLabel.trim()) ? row.subLabel : null;
                  return (
                    <tr
                      key={rowKey}
                      onClick={open}
                      className={cx(
                        isNavigating || isNavigatingNew ? "cursor-wait bg-background-primary-hover"
                          : isOtherNavigating ? "pointer-events-none opacity-60"
                          : "cursor-pointer hover:bg-background-primary-hover",
                      )}
                    >
                      <td className={agTd}>
                        <div className="flex min-w-[200px] items-center gap-3">
                          <AgClubMark name={row.label} lead={row.type !== "club"} size={36} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-body-medium text-text-primary">{row.label}</span>
                              {row.type === "club"
                                ? <Chip variant="caption" color={isRotaract ? "purple" : "lime"}>{row.clubType || "Rotary Club"}</Chip>
                                : <Chip variant="caption" color={TYPE_CHIP[row.type]}>{TYPE_LABEL[row.type]}</Chip>}
                            </div>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 text-caption-1-medium text-text-secondary">
                              {sub && <span>{sub}</span>}
                              {row.type === "club" && row.clubRotaryId && <span>Rotary ID <span className="tabular-nums text-text-primary">{row.clubRotaryId}</span></span>}
                              {row.type === "zone" && <span><span className="tabular-nums text-text-primary">{fmtInt(row.districtCount ?? 0)}</span> districts</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className={cx(agTd, "hidden md:table-cell whitespace-nowrap text-end tabular-nums")}>
                        {row.type === "club" ? null : fmtInt(row.clubCount ?? 0)}
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{fmtInt(row.memberCount ?? 0)}</td>
                      <td className={cx(agTd, "hidden md:table-cell whitespace-nowrap")}>
                        {row.type === "club" ? (
                          row.isSyncedFromRotaryOrg ? <Chip variant="caption" color="lime">Synced</Chip> : <span className="text-text-tertiary">Not synced</span>
                        ) : row.type === "district" ? (
                          <span className="tabular-nums">
                            {fmtInt(row.syncedClubCount ?? 0)} synced
                            <span className="text-text-tertiary"> · {fmtInt(row.nonSyncedClubCount ?? 0)} not</span>
                          </span>
                        ) : <span className="text-text-tertiary">Not tracked</span>}
                      </td>
                      <td className={cx(agTd, "hidden md:table-cell whitespace-nowrap")}>
                        {row.type === "club" ? <WebsiteCell status={row.clubWebsiteStatus} url={clubWebsiteUrl(row.clubWebsiteSubdomain)} />
                          : row.type === "district" ? <WebsiteCell status={row.districtWebsiteStatus} url={districtWebsiteUrl(row.districtWebsiteClientDomain || row.districtWebsiteSubdomain)} />
                          : <span className="text-text-tertiary">Not tracked</span>}
                      </td>
                      <td className={cx(agTd, "w-px whitespace-nowrap text-end")}>
                        <div className="flex items-center justify-end gap-1">
                          {/* The row opens the new dashboard; this icon is the way back to the old one. */}
                          {row.type !== "zone" && (
                            isNavigating ? <Spinner size="sm" aria-label={`Opening the old ${row.type} dashboard`} /> : (
                              <Button
                                size="small" variant="ghost" iconOnly leadingIcon={RiDashboardLine}
                                disabled={isNavigatingNew || isOtherNavigating}
                                onClick={(e) => { e.stopPropagation(); navigateTo(row); }}
                                title={`Open the old ${row.type} dashboard`} aria-label={`Open the old ${row.type} dashboard for ${row.label}`}
                              />
                            )
                          )}
                          {busy ? <Spinner size="sm" aria-label={`Opening ${row.label}`} /> : (
                            <Button
                              size="small" variant="ghost" trailingIcon={RiArrowRightSLine}
                              onClick={(e) => { e.stopPropagation(); open(); }}
                              aria-label={`Open ${row.label}`}
                            >Open</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
            {pageCount > 1 && (
              <div className="mt-4"><Pagination page={safePage} totalPages={pageCount} onChange={setPage} /></div>
            )}
          </AgCard>
        )}
      </div>
    </ProtectedRoute>
  );
}
