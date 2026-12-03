"use client";

/**
 * Club Admin Dashboard · Past Presidents tab.
 * Listing (photo / name / year) with Add / Edit / Delete. Add & Edit deep-link to
 * the V2 form pages under /clubs/[id]/past-presidents/v2/(add|[id]/edit), carrying
 * a returnTo back to this tab. Delete uses deletePastPresident with a confirm.
 */

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { RiAddLine, RiDeleteBinLine, RiEditLine } from "@remixicon/react";
import { AlertTriangle } from "@/components/icons";
import { fmtInt } from "@/components/dashboard/formatters";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { getPastPresidents, deletePastPresident, getPhotoUrl } from "@/services/api";
import type { PastPresident } from "@/types/pastPresident";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { AgCard, AgError, AgPageSkeleton, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

const RETURN_TO = "/club-admin-dashboard/dashboard/past-presidents";

export default function DashboardPastPresidentsPage() {
  // yearId is the GLOBAL dashboard rotary year (driven by the shared top-bar year
  // selector). The listing filters on this — there is no page-local year dropdown.
  // Source it from the URL param FIRST: it updates atomically when the user
  // changes year and is present on load, whereas the cache's yearId is briefly
  // null while the cache resets to EMPTY_STATE + refetches — which used to flash
  // the full (unfiltered) list before snapping to the year. Fall back to the
  // cache value only when the URL hasn't carried the param yet.
  const { overview, yearId: cacheYearId } = useClubAdminCache();
  const searchParams = useSearchParams();
  const urlYearRaw = searchParams.get("yearId");
  const urlYear = urlYearRaw ? parseInt(urlYearRaw, 10) || null : null;
  const effectiveYear = urlYear ?? cacheYearId;
  const { selectedClubId, loading: authLoading, user, isSuperAdmin, isAdmin } = useAuth();
  // Use selectedClubId from auth as the primary source so this page fires its
  // own fast query immediately, instead of waiting for the 9-endpoint dashboard
  // cache batch (Promise.allSettled) to settle. Fall back to the cached overview.
  const clubId = selectedClubId ?? overview?.club?.clubId ?? null;

  const [rows, setRows] = useState<PastPresident[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<PastPresident | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!clubId) return;
    setLoading(true);
    try {
      setRows(await getPastPresidents(clubId));
    } catch {
      setErrorMessage("Failed to load past presidents.");
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => { load(); }, [load]);

  // The full history is the useful default here, so we show every year on load and
  // only filter once the user actually picks a year from the global selector.
  // "Picked" can't be inferred from the year having a value — it always does, on
  // load too. So we remember the year we arrived with and latch once it changes;
  // the latch stays on afterwards, so re-picking the arrival year still filters
  // rather than snapping back to all-years.
  const arrivalYearRef = useRef<number | null>(null);
  const [yearPicked, setYearPicked] = useState(false);
  useEffect(() => {
    if (effectiveYear == null) return;
    if (arrivalYearRef.current === null) {
      arrivalYearRef.current = effectiveYear;
      return;
    }
    if (effectiveYear !== arrivalYearRef.current) setYearPicked(true);
  }, [effectiveYear]);

  const showAllYears = !yearPicked;
  // Label for the picked year. Sourced from the rows themselves, so a year with no
  // records has no label to show — fall back to generic wording rather than a blank.
  const selectedYearLabel =
    rows.find((r) => r.yearId === effectiveYear)?.yearLabel ?? "Selected year";

  // Each past president is filed under a Rotary year, and this page can show
  // ALL years at once — so the rule is per row, not per page.
  const yearRights = useMemo(
    () => clubYearRights(user?.scopedRoles, clubId ?? 0), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canEditRow = (yearId: number) => isClubAdmin && canEditYear(yearRights, yearId, isSuperAdmin);
  // Adding one defaults to the year on screen; in all-years mode there is no
  // single year to add into, so fall back to the current selection.
  const canAdd = isClubAdmin && canEditYear(yearRights, effectiveYear, isSuperAdmin);
  const editableYears = heldYearLabels(
    yearRights,
    [...new Map(rows.map((r) => [r.yearId, { id: r.yearId, label: r.yearLabel }])).values()],
  );
  const filtered = useMemo(() => {
    const base = showAllYears || effectiveYear == null
      ? rows
      : rows.filter((r) => r.yearId === effectiveYear);
    return [...base].sort((a, b) => (b.yearLabel || "").localeCompare(a.yearLabel || ""));
  }, [rows, effectiveYear, showAllYears]);

  const handleDelete = async () => {
    if (!deleteTarget || !clubId) return;
    try {
      await deletePastPresident(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Past President deleted.");
      load();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete.");
    }
  };

  // Only block on THIS page's own fetch — not the heavy dashboard cache batch.
  // Also hold the loader while auth is still hydrating clubId (avoids a flash of
  // "No club selected" before selectedClubId is restored from storage). No need to
  // wait on the year any more: all-years IS the load state, so there is nothing to
  // snap from once the year resolves.
  if (authLoading || (clubId && loading && rows.length === 0)) {
    return <AgPageSkeleton />;
  }
  if (!clubId) {
    return <AgError message="No club selected." />;
  }

  const addHref = `/clubs/${clubId}/past-presidents/v2/add?returnTo=${encodeURIComponent(RETURN_TO)}`;
  const memberCount = filtered.filter((r) => r.isMember).length;
  const earliest = filtered.length ? filtered[filtered.length - 1].yearLabel : null;

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">{showAllYears ? "All years" : `RY ${selectedYearLabel}`}</HeroChip>
          {overview?.club?.districtNumber && <HeroChip>District {overview.club.districtNumber}</HeroChip>}
        </>}
        title="Past Presidents"
        lead="Club leadership history, newest year first."
        action={canAdd ? <ButtonLink href={addHref} leadingIcon={RiAddLine}>Add Past President</ButtonLink> : undefined}
      >
        <HeroTile label="Past Presidents" value={fmtInt(filtered.length)} sub={showAllYears ? "All years" : selectedYearLabel} />
        <HeroTile label="Earliest on Record" value={earliest ?? "–"} sub={earliest ? "Rotary year" : "No records yet"} />
        <HeroTile label="Club Members" value={fmtInt(memberCount)} sub={`${fmtInt(filtered.length - memberCount)} recorded as non-members`} />
      </AgHero>

      {filtered.length === 0 ? (
        <AgCard className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          {rows.length > 0 ? (
            <div>
              <h2 className="m-0 text-headline-semibold text-text-primary">No past president for {selectedYearLabel}</h2>
              <p className="m-0 mt-2 text-body-regular text-text-secondary">Change the year in the top bar to see other records.</p>
            </div>
          ) : (
            <>
              <div className="max-w-[640px]">
                <h2 className="m-0 text-headline-semibold text-text-primary">No past presidents yet</h2>
                <p className="m-0 mt-2 text-body-regular text-text-secondary">
                  This page keeps the club&apos;s leadership history as a timeline, one president per Rotary year, with
                  their photo. Add the presidents of earlier years to build it.
                </p>
              </div>
              {canAdd && <ButtonLink href={addHref} leadingIcon={RiAddLine}>Add Past President</ButtonLink>}
            </>
          )}
        </AgCard>
      ) : (
        <AgCard>
          <AgSectionHead title="Timeline" hint={`${fmtInt(filtered.length)} president${filtered.length === 1 ? "" : "s"} by Rotary year`} />
          <ol className="m-0 list-none p-0">
            {filtered.map((r, i) => {
              const photoUrl = getPhotoUrl(r.profilePhotoPath);
              const last = i === filtered.length - 1;
              return (
                <li key={r.id} className="relative flex gap-3 sm:gap-4">
                  {/* Year column with the rail joining one year to the next. */}
                  <div className="flex w-[68px] shrink-0 flex-col items-center sm:w-[84px]">
                    <span className="w-full rounded-2lg bg-background-secondary-default py-1.5 text-center text-body-2-semibold tabular-nums sm:text-body-semibold text-text-primary">
                      {r.yearLabel}
                    </span>
                    {!last && <span aria-hidden className="w-px flex-1 bg-separator-border" />}
                  </div>
                  <div className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 ${last ? "" : "pb-5"}`}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {/* ui Avatar falls back to the initial when the photo file is missing (a broken image icon showed before). */}
                      <Avatar className="size-10 shrink-0 border border-separator-border">
                        {photoUrl && <AvatarImage src={photoUrl} alt="" className="object-cover" />}
                        <AvatarFallback className="bg-background-tertiary-default text-body-semibold text-text-secondary">{r.memberName?.charAt(0)?.toUpperCase() || "–"}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="m-0 truncate text-body-semibold text-text-primary">{r.memberName}</p>
                        <Chip variant="caption" color={r.isMember ? "lime" : "neutral"} className="mt-1">{r.isMember ? "Member" : "Non-Member"}</Chip>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canEditRow(r.yearId) && (
                        <ButtonLink
                          href={`/clubs/${clubId}/past-presidents/v2/${r.id}/edit?returnTo=${encodeURIComponent(RETURN_TO)}`}
                          variant="secondary"
                          size="small"
                          leadingIcon={RiEditLine}
                        >
                          Edit
                        </ButtonLink>
                      )}
                      <Button variant="secondary" size="small" leadingIcon={RiDeleteBinLine} onClick={() => setDeleteTarget(r)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </AgCard>
      )}

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Past President"
        description={<>Delete <span className="font-semibold text-foreground">{deleteTarget?.memberName}</span> ({deleteTarget?.yearLabel})? This cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </div>
  );
}
