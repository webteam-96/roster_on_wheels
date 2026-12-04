"use client";

/**
 * Past Presidents v2 listing — modernised, dashboard-style layout.
 *
 * Visuals mirror the Club Admin Dashboard's Directory + Board of Directors
 * tabs (KPI tiles, dense table, per-row edit pencil) but the data still comes
 * from the existing v1 API endpoints (getPastPresidents + getRotaryYears +
 * getClub + getClubMembers for "still active" lookup).
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, User, AlertTriangle,
} from "@/components/icons";
import {
  getClub,
  getClubMembers,
  getPastPresidents,
  deletePastPresident,
  getPhotoUrl,
} from "@/services/api";
import { PastPresident } from "@/types/pastPresident";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { SkeletonRows } from "@/components/row/AppKit";

import { V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
export default function PastPresidentsV2ListingPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [records, setRecords] = useState<PastPresident[]>([]);
  const [activeMemberIds, setActiveMemberIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedYearId, setSelectedYearId] = useState<number | "all">("all");

  const [deleteTarget, setDeleteTarget] = useState<PastPresident | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/past-presidents/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/past-presidents/v2/add?returnTo=${returnTo}`;

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const PAGE_SIZE = 500;
      const [club, pp, firstPage] = await Promise.all([
        getClub(clubId),
        getPastPresidents(clubId),
        // First page — we only need IDs to mark "still active".
        getClubMembers(clubId, 1, PAGE_SIZE).catch(() => ({
          items: [] as { id: number; membershipActive: boolean }[],
          totalCount: 0,
          page: 1,
          pageSize: PAGE_SIZE,
          totalPages: 1,
        })),
      ]);
      setClubName(club.clubName);
      setRecords(pp);

      // Map memberId → active in current club. searchClubMembers returns
      // active+ex-members at create-time; here we only flag the still-active ones.
      // Fix: clubs with more than PAGE_SIZE active members would silently
      // mis-label past-presidents on page 2+ as "Past Member". Walk every
      // page so the active-set is complete.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const allMembers: any[] = [...(firstPage.items as any[])];
      const totalPages = firstPage.totalPages || 1;
      if (totalPages > 1) {
        const extraPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            getClubMembers(clubId, i + 2, PAGE_SIZE).catch(() => ({
              items: [] as { id: number; membershipActive: boolean }[],
            })),
          ),
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        extraPages.forEach((p) => allMembers.push(...((p.items || []) as any[])));
      }
      const ids = new Set<number>();
      allMembers.forEach((m) => {
        if (m.membershipActive) ids.add(m.id);
      });
      setActiveMemberIds(ids);
      // Note: non-member entries (memberId === null) won't match the active set —
      // they're rendered as "Non-Member" rather than "Past Member".
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } | string } };
      const msg =
        (typeof e.response?.data === "object" && e.response?.data?.message) ||
        (typeof e.response?.data === "string" ? e.response.data : undefined) ||
        "Failed to load past presidents.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  }, [clubId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Years dropdown — data-only (memory rule: never pad year dropdowns).
  const yearOptions = useMemo(() => {
    const map = new Map<number, string>();
    records.forEach((r) => map.set(r.yearId, r.yearLabel));
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => b.label.localeCompare(a.label));
  }, [records]);

  const filtered = useMemo<PastPresident[]>(() => {
    let rows = records;
    if (selectedYearId !== "all") {
      rows = rows.filter((r) => r.yearId === selectedYearId);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) =>
        (r.memberName || "").toLowerCase().includes(q) ||
        (r.yearLabel || "").toLowerCase().includes(q) ||
        (r.memberId != null && String(r.memberId).includes(q)),
      );
    }
    // Most-recent year first by label string (yearLabel is "YYYY-YY" so lexical sort works).
    return [...rows].sort((a, b) => (b.yearLabel || "").localeCompare(a.yearLabel || ""));
  }, [records, search, selectedYearId]);

  // KPI aggregates
  const totalPp = records.length;
  // Member-vs-Non-Member counts (driven by the new IsMember field from backend).
  const memberCount = records.filter((r) => r.isMember).length;
  const nonMemberCount = records.filter((r) => !r.isMember).length;
  const yearsRepresented = useMemo(() => {
    const s = new Set<number>();
    records.forEach((r) => s.add(r.yearId));
    return s.size;
  }, [records]);
  const mostRecentYear = useMemo(() => {
    if (records.length === 0) return "–";
    return [...records]
      .map((r) => r.yearLabel || "")
      .sort((a, b) => b.localeCompare(a))[0] || "–";
  }, [records]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deletePastPresident(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Past president record deleted.");
      fetchAll();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete record.");
    }
  };

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Past Presidents"
        pageSubtitle="Year-wise past presidents"
        activeNavHref="/club-admin-dashboard/past-presidents"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Past Presidents" lead={<>Historical record of club presidents · {clubName || "–"}</>} backHref={`/clubs/${clubId}/dashboard`}>
<HeroTile label="Total Past Presidents" value={fmtInt(totalPp)} sub="All-time" />
<HeroTile label="Member Entries" value={fmtInt(memberCount)} sub="Linked to member record" />
<HeroTile label="Non-Member Entries" value={fmtInt(nonMemberCount)} sub="Free-text historical" />
<HeroTile label="Years Represented" value={fmtInt(yearsRepresented)} sub="Unique Rotary years" />
<HeroTile label="Most Recent Year" value={mostRecentYear} sub="Latest on record" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Past President Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {clubName || "–"} · ordered by Rotary year
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <V2Select
                value={selectedYearId === "all" ? "" : String(selectedYearId)}
                onChange={(e) => setSelectedYearId(e.target.value === "" ? "all" : Number(e.target.value))}
                className="px-2 h-9 text-body-medium border border-border-button-default rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <option value="">All Years</option>
                {yearOptions.map((y) => (
                  <option key={y.id} value={y.id}>{y.label}</option>
                ))}
              </V2Select>
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-48 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              {canManage && (
                <ButtonLink
                  href={addUrl}
                 leadingIcon={RiAddLine}>Add Past President</ButtonLink>
              )}
            </div>
          </div>

          {loading ? (
            <SkeletonRows />
          ) : (
            <>
              {/* Mobile card view (<sm) — replaces horizontally scrolling table */}
              <div className="sm:hidden divide-y divide-separator-border">
                {filtered.map((r) => {
                  const photoUrl = getPhotoUrl(r.profilePhotoPath);
                  const isActive = r.memberId != null && activeMemberIds.has(r.memberId);
                  const isNonMember = !r.isMember;
                  return (
                    <div
                      key={r.id}
                      className={`px-4 py-3 flex items-center gap-3 ${isNonMember ? "bg-background-tertiary-default" : ""}`}
                    >
                      {photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoUrl}
                          alt={r.memberName}
                          className="w-11 h-11 rounded-full object-cover border border-separator-border shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-background-tertiary-default text-text-tertiary flex items-center justify-center border border-separator-border shrink-0">
                          <User size={18} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-text-primary truncate">{r.memberName}</div>
                        <div className="text-xs text-text-secondary mt-0.5 flex items-center gap-2 flex-wrap">
                          <span>{r.yearLabel}</span>
                          {r.memberId != null && (
                            <>
                              <span className="text-text-tertiary">·</span>
                              <span>#{r.memberId}</span>
                            </>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                          {/* Member vs Non-Member chip — primary distinction */}
                          <span
                            className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${
                              r.isMember
                                ? "bg-status-lime-background text-status-lime-text"
                                : "bg-background-tertiary-default text-text-primary"
                            }`}
                          >
                            {r.isMember ? "Member" : "Non-Member"}
                          </span>
                          {/* Secondary status only for members — still active in club today? */}
                          {r.isMember && (
                            <span
                              className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${
                                isActive
                                  ? "bg-status-lime-background text-status-lime-text border-transparent"
                                  : "bg-background-secondary-default text-text-secondary border-separator-border"
                              }`}
                            >
                              {isActive ? "Active Member" : "Past Member"}
                            </span>
                          )}
                        </div>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Link
                            href={`/clubs/${clubId}/past-presidents/v2/${r.id}/edit?returnTo=${returnTo}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                            aria-label="Edit past president"
                          >
                            <Edit3 size={14} />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-text-tertiary hover:text-status-rose-text hover:bg-status-rose-background"
                            aria-label="Delete past president"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="px-4 py-10 text-center text-text-tertiary text-sm">
                    {search || selectedYearId !== "all"
                      ? "No past presidents match your filters."
                      : "No past presidents recorded yet."}
                  </div>
                )}
              </div>

              {/* Desktop table view (sm+) */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-12")}>Photo</th>
                    <th className={agTh}>Name</th>
                    <th className={agTh}>Year</th>
                    <th className={agTh}>Member ID</th>
                    <th className={agTh}>Status</th>
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const photoUrl = getPhotoUrl(r.profilePhotoPath);
                    const isActive = r.memberId != null && activeMemberIds.has(r.memberId);
                    const isNonMember = !r.isMember;
                    return (
                      <tr
                        key={r.id}
                        className={`${isNonMember ? "bg-background-tertiary-default" : ""} hover:bg-background-secondary-default`}
                      >
                        <td className={agTd}>
                          {photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={photoUrl}
                              alt={r.memberName}
                              className="w-9 h-9 rounded-full object-cover border border-separator-border"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-background-tertiary-default text-text-tertiary flex items-center justify-center border border-separator-border">
                              <User size={16} />
                            </div>
                          )}
                        </td>
                        <td className={cx(agTd, "text-text-primary")}>{r.memberName}</td>
                        <td className={cx(agTd, "text-text-primary whitespace-nowrap")}>{r.yearLabel}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>
                          {r.memberId != null ? `#${r.memberId}` : "–"}
                        </td>
                        <td className={agTd}>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${
                                r.isMember
                                  ? "bg-status-lime-background text-status-lime-text"
                                  : "bg-background-tertiary-default text-text-primary"
                              }`}
                            >
                              {r.isMember ? "Member" : "Non-Member"}
                            </span>
                            {r.isMember && (
                              <span
                                className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${
                                  isActive
                                    ? "bg-status-lime-background text-status-lime-text border-transparent"
                                    : "bg-background-secondary-default text-text-secondary border-separator-border"
                                }`}
                              >
                                {isActive ? "Active" : "Past"}
                              </span>
                            )}
                          </div>
                        </td>
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <Link
                              href={`/clubs/${clubId}/past-presidents/v2/${r.id}/edit?returnTo=${returnTo}`}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                              aria-label="Edit past president"
                            >
                              <Edit3 size={16} />
                            </Link>
                          </td>
                        )}
                        {canManage && (
                          <td className={cx(agTd, "text-end")}>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
                              aria-label="Delete past president"
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={canManage ? 7 : 5} className="border-t border-separator-border">
<V2Empty title={<>{search || selectedYearId !== "all"
                          ? "No past presidents match your filters."
                          : "No past presidents recorded yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </>
          )}

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {filtered.length} record{filtered.length === 1 ? "" : "s"}
            {selectedYearId !== "all" && yearOptions.find((y) => y.id === selectedYearId)
              ? ` · ${yearOptions.find((y) => y.id === selectedYearId)!.label}`
              : ""}
          </div>
        </div>

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Past President"
          description={
            <>
              Are you sure you want to delete the record for{" "}
              <span className="font-semibold text-foreground">{deleteTarget?.memberName}</span>{" "}
              ({deleteTarget?.yearLabel})?
            </>
          }
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
