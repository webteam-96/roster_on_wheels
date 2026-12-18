"use client";

import { confirmDialog } from "@/lib/confirm";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams, usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { RiAddLine, RiDeleteBinLine, RiEditLine } from "@remixicon/react";
import { getClubAdminDashboardRotaryNetwork, deletePotentialMember, getRotaryOrgTerminatedMembers } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type {
  ClubAdminDashboardRotaryNetworkResponse,
  ClubAdminDashboardRotaryNetworkRow,
} from "@/types/clubAdminDashboard";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { useCurrentRotaryYear } from "@/hooks/useCurrentRotaryYear";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { ButtonLink } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgCard, AgError, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

// Re-enabled per user request. Kept as a plain (unexported) function rather
// than deleted, in case the "Coming Soon" placeholder needs to come back.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function DashboardRotaryNetworkComingSoonStub() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h2 className="m-0 mb-2 text-title-2-semibold text-text-primary">Rotary Network: Coming Soon</h2>
      <p className="m-0 max-w-md text-body-regular text-text-secondary">
        Terminated members (live from Rotary.org) and potential members will
        appear here once the integration is finalised.
      </p>
    </div>
  );
}

function reasonChip(reason: string | null | undefined): ChipColor {
  const r = (reason ?? "").toLowerCase();
  if (r.includes("particip")) return "orange";
  if (r.includes("business") || r.includes("relocat")) return "blue";
  if (r.includes("personal") || r.includes("health")) return "rose";
  if (r.includes("transfer")) return "lime";
  return "neutral";
}

// Session-scoped cache of the live Rotary.org terminated list, keyed by club id. Terminated
// members are year-independent, so when the year changes (which remounts this embedded view)
// we reuse the cached list instead of re-hitting Rotary.org — the count + listing stay put.
const liveTerminatedCache = new Map<number, ClubAdminDashboardRotaryNetworkRow[]>();

type ToggleView = "terminated" | "potential";

function isToggleView(v: string | null): v is ToggleView {
  return v === "terminated" || v === "potential";
}

// Named export so it can be embedded inside the E-Governance tab strip
// (`embedded`) as well as rendered by its own route via the thin page.tsx
// wrapper. When embedded we DON'T sync ?view= to the URL — that would clobber
// the parent page's ?tab= param.
export function DashboardRotaryNetworkView({ embedded = false }: { embedded?: boolean } = {}) {
  const { selectedClubId, user, isSuperAdmin } = useAuth();

  // Potential members carry NO Rotary year — they are the club's current pipeline.
  // Year-less data follows the same rule the server applies: changing it needs
  // CURRENT-year rights, so a past-year admin can read but not alter it.
  const currentYearId = useCurrentRotaryYear();
  const { years: ywarYears } = useRotaryYears();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Initial view is read from ?view= — falls back to "terminated" (the page default).
  const initialView: ToggleView = (() => {
    const v = searchParams?.get("view");
    return isToggleView(v) ? v : "terminated";
  })();

  const [data, setData] = useState<ClubAdminDashboardRotaryNetworkResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ToggleView>(initialView);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // Reload tick — bump to refetch the dashboard after a successful delete.
  const [reloadTick, setReloadTick] = useState(0);

  // Live Rotary.org terminated members — fetched on demand when the Terminated
  // view is opened. Display-only; never stored. Item #2 of the 2026-06-12 cleanup.
  // Seed from the session cache (by club) so a year-change remount shows the terminated
  // count/listing immediately — no loader, no refetch.
  const [liveTerminated, setLiveTerminated] = useState<ClubAdminDashboardRotaryNetworkRow[] | null>(
    () => (selectedClubId ? liveTerminatedCache.get(selectedClubId) ?? null : null),
  );
  const [liveTerminatedLoading, setLiveTerminatedLoading] = useState(false);
  const [liveTerminatedWarning, setLiveTerminatedWarning] = useState<string | null>(null);

  // Keep ?view= in sync with the toggle. Uses router.replace so toggling does
  // not pollute browser history. Omits ?view= for "terminated" (default).
  const handleViewChange = (next: ToggleView) => {
    setView(next);
    if (embedded) return; // don't touch the URL — parent owns ?tab=
    const params = new URLSearchParams(Array.from(searchParams?.entries() ?? []));
    if (next === "terminated") params.delete("view");
    else params.set("view", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getClubAdminDashboardRotaryNetwork(null, selectedClubId)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || "Failed to load network."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadTick, selectedClubId]);

  // Fetch live Rotary.org terminated members the first time the Terminated
  // view is opened. Cached for the page lifetime; no refresh button (live
  // fetch is the source of truth — open the page again to refresh).
  useEffect(() => {
    // Fetch the live Rotary.org terminated list once, on mount — regardless of the
    // current view — so the "Total Terminated" KPI is always the live count (not the
    // smaller DB fallback) even while the Potential Members view is showing.
    if (liveTerminated !== null || liveTerminatedLoading) return;
    if (!data?.club?.clubId) return;
    const cid = data.club.clubId;
    // Cache hit (e.g. after a year-change remount) — reuse it, don't re-fetch.
    const cached = liveTerminatedCache.get(cid);
    if (cached) { setLiveTerminated(cached); return; }
    let cancelled = false;
    setLiveTerminatedLoading(true);
    setLiveTerminatedWarning(null);
    getRotaryOrgTerminatedMembers(cid)
      .then((res) => {
        if (cancelled) return;
        if (res.warning) setLiveTerminatedWarning(res.warning);
        // Map the upstream shape onto our row shape so the existing table render
        // doesn't need to know we swapped sources.
        const rows: ClubAdminDashboardRotaryNetworkRow[] = (res.members || []).map((m) => ({
          id: m.id,
          memberId: m.memberId,
          memberType: m.memberType,
          firstName: m.firstName,
          middleName: m.middleName,
          lastName: m.lastName,
          admissionDate: m.admissionDate,
          terminationDate: m.terminationDate,
          terminationReason: m.terminationReason,
          mobile: m.mobile,
          email: m.email,
        } as ClubAdminDashboardRotaryNetworkRow));
        liveTerminatedCache.set(cid, rows);
        setLiveTerminated(rows);
      })
      .catch(() => { if (!cancelled) setLiveTerminatedWarning("Failed to fetch live data from Rotary.org. Showing locally stored records."); })
      .finally(() => { if (!cancelled) setLiveTerminatedLoading(false); });
    return () => { cancelled = true; };
    // liveTerminatedLoading is deliberately excluded — it's set to true synchronously
    // above, and including it here made the effect immediately re-run and cancel its
    // own in-flight fetch (the cleanup set `cancelled` before the request resolved),
    // leaving the loading spinner stuck forever and the live data never applied.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, data, liveTerminated]);

  const handleDeletePotential = async (row: ClubAdminDashboardRotaryNetworkRow) => {
    if (!data) return;
    const name = `${row.firstName || ""} ${row.lastName || ""}`.trim() || "this potential member";
    if (!(await confirmDialog({ message: `Delete ${name}? This action cannot be undone.`, destructive: true }))) return;
    try {
      setDeletingId(row.id);
      await deletePotentialMember(data.club.clubId, row.id);
      setReloadTick((t) => t + 1);
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err?.response?.data?.message || "Failed to delete potential member.");
    } finally {
      setDeletingId(null);
    }
  };

  const rows = useMemo<ClubAdminDashboardRotaryNetworkRow[]>(() => {
    if (!data) return [];
    // Terminated view: prefer live Rotary.org data once it has loaded. While the
    // live fetch is still in flight, show an empty list (the "Fetching live…" banner
    // is shown above) rather than briefly flashing the smaller DB-stored list — that
    // caused the confusing "2 records, then 265" jump. Fall back to the DB list only
    // if the live fetch actually finished without data (i.e. it failed).
    const source = view === "terminated"
      ? (liveTerminated ?? (liveTerminatedLoading ? [] : data.terminatedMembers))
      : data.potentialMembers;
    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter((r) =>
      `${r.firstName} ${r.middleName} ${r.lastName}`.toLowerCase().includes(q) ||
      (r.memberId ?? "").toLowerCase().includes(q) ||
      (r.terminationReason ?? "").toLowerCase().includes(q)
    );
  }, [data, view, search, liveTerminated, liveTerminatedLoading]);

  if (loading) return <AgPageSkeleton />;
  if (error) return <AgError message={error} />;
  if (!data) return null;

  // The live terminated count is still resolving when we have no live data yet AND the
  // fetch hasn't failed (no warning). Used for the KPI count on ANY view. terminatedPending
  // is the same thing but scoped to the terminated LIST (only shown on that view).
  const terminatedCountLoading = liveTerminated === null && liveTerminatedWarning === null;
  const terminatedPending = view === "terminated" && terminatedCountLoading;

  const clubId = data.club.clubId;
  const yearRights = clubYearRights(user?.scopedRoles, clubId);
  const canManage = canEditYearless(yearRights, currentYearId, isSuperAdmin);
  // YWAR-BADGE-YEARLESS — name the CURRENT year, not the years held.
  // This data is not filed by Rotary year, so "you can make changes in
  // 2025-26" is untrue: those years cannot help here. See ViewOnlyBadge.
  const ywarCurrentYearLabel =
    ywarYears.find((y) => y.id === currentYearId)?.yearLabel ?? "";

  // Encode the current view in returnTo so V2 form Save/Back lands on the same view.
  const returnTo = encodeURIComponent(
    `/club-admin-dashboard/dashboard/rotary-network?view=${view}`,
  );
  // Per-view Add destination — v2 sub-modules under rotary-network now have their own Add pages.
  const addUrl = view === "potential"
    ? `/clubs/${clubId}/rotary-network/potential-members/v2/add?returnTo=${returnTo}`
    : `/clubs/${clubId}/rotary-network/terminated-members/v2/add?returnTo=${returnTo}`;

  return (
    <div className="flex flex-col gap-5">
      {!canManage && view === "potential" && (
        <ViewOnlyBadge currentYearOnly={ywarCurrentYearLabel} className="mb-4" />
      )}

      {/* Cards "This Rotary Year", "Now Member", "Lack of Participation" removed
          per user request (2026-06-12). Only Total Terminated retained — shows
          live Rotary.org count once that fetch lands. */}
      {/* Embedded (e-governance tab): the two counts move into the section head instead of two half-empty cards */}
      {!embedded && (
        <AgHero
          chips={<>{data.club.clubName && <HeroChip>{data.club.clubName}</HeroChip>}<HeroChip dot="#F7A81B">Rotary.org</HeroChip></>}
          title="Rotary Network"
          lead="Members who left the club, live from Rotary.org, and the prospective members the club is talking to."
        >
          <HeroTile
            label="Total Terminated"
            value={terminatedCountLoading ? <Spinner size="sm" aria-label="Loading" /> : fmtInt(liveTerminated ? liveTerminated.length : data.totalTerminated)}
            sub={terminatedCountLoading ? "Loading…" : (liveTerminated ? "Live from Rotary.org" : "All records")}
          />
          <HeroTile label="Total Prospective" value={fmtInt(data.potentialMembers.length)} sub="All records" />
          <HeroTile label="Showing" value={terminatedPending ? "-" : fmtInt(rows.length)} sub={search.trim() ? "Matching the search" : view === "terminated" ? "Terminated members" : "Potential members"} />
        </AgHero>
      )}

      {view === "terminated" && liveTerminatedLoading && (
        <AgCard padded={false} className="flex items-center gap-2 px-4 py-3" ariaLabel="Loading">
          <Spinner size="sm" aria-hidden />
          <span className="text-body-medium text-text-secondary">Fetching live terminated members from Rotary.org…</span>
        </AgCard>
      )}
      {view === "terminated" && liveTerminatedWarning && (
        <p className="m-0 rounded-2lg bg-status-orange-background px-4 py-3 text-body-medium text-status-orange-text">{liveTerminatedWarning}</p>
      )}

      <AgCard>
        <AgSectionHead
          title="Rotary Network"
          hint={embedded
            ? `${terminatedCountLoading ? "…" : fmtInt(liveTerminated ? liveTerminated.length : data.totalTerminated)} terminated${liveTerminated ? " (live from Rotary.org)" : ""} · ${fmtInt(data.potentialMembers.length)} prospective`
            : "Manage terminated and prospective members"}
          action={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                aria-label="Member list"
                selectedKeys={[view]}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (isToggleView(k == null ? null : String(k))) handleViewChange(k as ToggleView); }}
              >
                <SegmentedControlItem id="terminated">Terminated<span className="max-sm:hidden">&nbsp;Members</span></SegmentedControlItem>
                <SegmentedControlItem id="potential">Potential<span className="max-sm:hidden">&nbsp;Members</span></SegmentedControlItem>
              </SegmentedControl>
              </div>
              <SearchField aria-label="Search members" placeholder="Search…" value={search} onChange={setSearch} className="w-full sm:w-48" />
              {/* Add is hidden for Terminated Members — terminated rows come from
                  the upstream API and are not user-creatable from this screen. */}
              {view === "potential" && canManage && <ButtonLink href={addUrl} leadingIcon={RiAddLine}>Add</ButtonLink>}
            </div>
          }
        />

        <AgTable label="Rotary Network">
          <thead>
            <tr>
              <th scope="col" className={cx(agTh, "w-12")}>Sr No</th>
              <th scope="col" className={agTh}>Member ID</th>
              <th scope="col" className={agTh}>Member Type</th>
              <th scope="col" className={agTh}>First Name</th>
              <th scope="col" className={agTh}>Middle Name</th>
              <th scope="col" className={agTh}>Last Name</th>
              <th scope="col" className={agTh}>Mobile</th>
              <th scope="col" className={agTh}>Email</th>
              <th scope="col" className={agTh}>Admission Date</th>
              {view === "terminated" && (
                <>
                  <th scope="col" className={agTh}>Termination Date</th>
                  <th scope="col" className={agTh}>Termination Reason</th>
                </>
              )}
              {view === "potential" && <th scope="col" className={agTh}>Notes</th>}
              {/* Actions column (Edit/Delete) is only rendered for Potential
                  members. Terminated members are read-only — sourced from the
                  upstream membership API. */}
              {view === "potential" && <th scope="col" className={cx(agTh, "w-24 text-end")}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, index) => {
              const editUrl = view === "terminated"
                ? `/clubs/${clubId}/rotary-network/terminated-members/v2/${r.id}/edit?returnTo=${returnTo}`
                : `/clubs/${clubId}/rotary-network/potential-members/v2/${r.id}/edit?returnTo=${returnTo}`;
              return (
                <tr key={`${view}-${r.id}`}>
                  <td className={cx(agTd, "text-text-secondary")}>{index + 1}</td>
                  <td className={cx(agTd, "text-text-secondary")}>{r.memberId || "–"}</td>
                  <td className={agTd}><Chip variant="caption" color="neutral">{r.memberType || "–"}</Chip></td>
                  <td className={cx(agTd, "text-body-semibold")}>{r.firstName || "–"}</td>
                  <td className={cx(agTd, "text-text-secondary")}>{r.middleName || "–"}</td>
                  <td className={cx(agTd, "text-body-semibold")}>{r.lastName || "–"}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.mobile || "–"}</td>
                  <td className={cx(agTd, "text-text-secondary")}>{r.email || "–"}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(r.admissionDate)}</td>
                  {view === "terminated" && (
                    <>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(r.terminationDate)}</td>
                      <td className={agTd}>
                        {r.terminationReason
                          ? <Chip variant="caption" color={reasonChip(r.terminationReason)}>{r.terminationReason}</Chip>
                          : <span className="text-text-tertiary">–</span>}
                      </td>
                    </>
                  )}
                  {view === "potential" && (
                    <td className={cx(agTd, "max-w-xs truncate text-text-secondary")} title={r.notes || undefined}>{r.notes || "–"}</td>
                  )}
                  {/* Actions cell (Edit + Delete) is rendered only for Potential
                      members — Terminated members are read-only on this screen. */}
                  {view === "potential" && (
                    <td className={cx(agTd, "whitespace-nowrap text-end")}>
                      <div className="inline-flex items-center justify-end gap-1">
                        {canManage && (
                          <ButtonLink href={editUrl} variant="ghost" size="small" iconOnly leadingIcon={RiEditLine}
                            aria-label="Edit potential member" title="Edit potential member" />
                        )}
                        {canManage && (deletingId === r.id
                          ? <Spinner size="sm" aria-label="Deleting potential member" />
                          : <IconButton icon={RiDeleteBinLine} size="small" onClick={() => handleDeletePotential(r)}
                              aria-label="Delete potential member" title="Delete potential member" />)}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {terminatedPending && (
              <tr>
                <td colSpan={11} className={cx(agTd, "py-6")} aria-busy="true" aria-label="Loading terminated members">
                  <div className="flex flex-col gap-2">
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-5 rounded-md" />)}
                  </div>
                </td>
              </tr>
            )}
            {!terminatedPending && rows.length === 0 && (
              <tr>
                <td colSpan={11} className={cx(agTd, "py-8 text-center text-text-secondary")}>
                  No {view === "terminated" ? "terminated" : "potential"} members{search ? " match your search" : ""}.
                </td>
              </tr>
            )}
          </tbody>
        </AgTable>

        <p className="m-0 mt-3 text-body-2-medium text-text-secondary">
          {terminatedPending
            ? "Loading…"
            : `${rows.length} ${view === "terminated" ? "terminated" : "potential"} member${rows.length === 1 ? "" : "s"}`}
        </p>
      </AgCard>
    </div>
  );
}
