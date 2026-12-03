"use client";

/**
 * Potential Members v2 listing — part of the frontend overhaul.
 *
 * Visual style mirrors the Club Admin Dashboard "Rotary Network" tab
 * (KPI tiles, dense table, soft hover, chip-styled badges) but the
 * data comes from the existing v1 API surface
 * (getPotentialMembers + getClub). No backend changes.
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 *
 * Note: the API DTO only exposes id/clubId/name/email/mobileNumber/
 * referenceDetails. There is no referrer-name or date-added field
 * exposed, so the listing surfaces what's actually available rather
 * than fabricating columns.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Edit3, Trash2, AlertTriangle, UserCheck,
} from "@/components/icons";
import {
  getClub,
  getPotentialMembers,
  deletePotentialMember,
  convertPotentialMember,
} from "@/services/api";
import { useFeatureOn } from "@/components/FeatureGate";
import { Skeleton } from "@/components/dashboard/DashboardSkeleton";
import { CONTACTS_FEATURE, PROSPECT_STAGES, errorText, label } from "@/lib/contacts";
import { PotentialMember } from "@/types/potentialMember";
import { useAuth } from "@/contexts/AuthContext";
import { fmtInt } from "@/components/dashboard/formatters";
import ProtectedRoute from "@/components/ProtectedRoute";
import AlertModal from "@/components/AlertModal";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { V2Pager as Pagination, V2Hero, V2Select, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";

import { HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import { ButtonLink } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
const KPI_PAGE_SIZE = 1000;
const LIST_PAGE_SIZE = 20;

export default function PotentialMembersV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [allForKpis, setAllForKpis] = useState<PotentialMember[]>([]);
  const [members, setMembers] = useState<PotentialMember[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<PotentialMember | null>(null);
  // Prospect pipeline (feature contacts_growth): stage filter and one-click conversion to a member.
  const pipelineOn = useFeatureOn(CONTACTS_FEATURE);
  const [stage, setStage] = useState("");
  const [convertTarget, setConvertTarget] = useState<PotentialMember | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/rotary-network/potential-members/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/rotary-network/potential-members/v2/add?returnTo=${returnTo}`;

  useEffect(() => {
    let cancelled = false;
    async function fetchClub() {
      try {
        const club = await getClub(clubId);
        if (!cancelled) setClubName(club.clubName);
      } catch {
        // non-fatal
      }
    }
    fetchClub();
    return () => { cancelled = true; };
  }, [clubId]);

  // Aggregate fetch for KPI tiles — pulls a large page so the tiles reflect
  // the entire dataset for the club, not just the current paged slice.
  const fetchKpiBucket = useCallback(async () => {
    try {
      const result = await getPotentialMembers(clubId, 1, KPI_PAGE_SIZE, undefined);
      setAllForKpis(result.items);
    } catch {
      setAllForKpis([]);
    }
  }, [clubId]);

  const fetchPage = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPotentialMembers(clubId, page, LIST_PAGE_SIZE, search || undefined, stage || undefined);
      setMembers(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setMembers([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, search, stage]);

  useEffect(() => { fetchKpiBucket(); }, [fetchKpiBucket]);
  useEffect(() => { fetchPage(); }, [fetchPage]);

  const handleSearch = () => { setPage(1); setSearch(searchInput); };
  const clearSearch = () => { setSearchInput(""); setSearch(""); setPage(1); };

  const totalPages = Math.max(1, Math.ceil(totalCount / LIST_PAGE_SIZE));

  // KPI aggregates from the full bucket.
  const kpis = useMemo(() => {
    const total = allForKpis.length;
    const withEmail = allForKpis.filter((m) => !!(m.email && m.email.trim())).length;
    const withMobile = allForKpis.filter((m) => !!(m.mobileNumber && m.mobileNumber.trim())).length;
    const withoutContact = allForKpis.filter((m) =>
      !(m.email && m.email.trim()) && !(m.mobileNumber && m.mobileNumber.trim())
    ).length;
    return { total, withEmail, withMobile, withoutContact };
  }, [allForKpis]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deletePotentialMember(clubId, deleteTarget.id);
      setDeleteTarget(null);
      setSuccessMessage("Potential member deleted successfully.");
      fetchPage();
      fetchKpiBucket();
    } catch {
      setDeleteTarget(null);
      setErrorMessage("Failed to delete potential member.");
    }
  };

  // Creates the member through the member add path (duplicate checks included) and marks the prospect inducted.
  const handleConvert = async () => {
    const target = convertTarget;
    setConvertTarget(null);
    if (!target) return;
    try {
      await convertPotentialMember(clubId, target.id);
      setSuccessMessage(`${target.name} is now a member of the club.`);
      fetchPage();
      fetchKpiBucket();
    } catch (err) {
      setErrorMessage(errorText(err, "Could not add this prospect as a member."));
    }
  };

  const columnCount = 5 + (pipelineOn ? 2 : 0) + (canManage ? 2 : 0) + (canManage && pipelineOn ? 1 : 0);

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Potential Members"
        pageSubtitle="Prospective members"
        activeNavHref="/club-admin-dashboard/dashboard"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Hero title="Potential Members" lead={<>Prospective members for {clubName || "this club"}</>} backHref={`/clubs/${clubId}/rotary-network`}>
<HeroTile label="Total Potential" value={fmtInt(kpis.total)} sub="All records" />
<HeroTile label="With Email" value={fmtInt(kpis.withEmail)} sub="Reachable by email" />
<HeroTile label="With Mobile" value={fmtInt(kpis.withMobile)} sub="Reachable by phone" />
<HeroTile label="Without Contact" value={fmtInt(kpis.withoutContact)} sub="No email or mobile" />
</V2Hero>

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-6 py-4 border-b border-separator-border flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Potential Members</h3>
              <p className="text-xs text-text-secondary mt-0.5">Prospective members the club may invite to join</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search name, email or mobile…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="pl-7 pr-7 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-64 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSearch}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                Search
              </button>
              {pipelineOn && (
                <V2Select
                  aria-label="Stage"
                  value={stage}
                  onChange={(e) => { setPage(1); setStage(e.target.value); }}
                  className="text-xs px-2 py-1.5 rounded-lg border border-separator-border text-text-primary bg-background-primary-default"
                >
                  <option value="">All stages</option>
                  {PROSPECT_STAGES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </V2Select>
              )}
              {canManage && pipelineOn && (
                <Link
                  href={`/clubs/${clubId}/rotary-network/potential-members/v2/follow-ups`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-4 h-10 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default"
                >
                  Follow-ups and notifications
                </Link>
              )}
              {canManage && (
                <ButtonLink
                  href={addUrl}
                 leadingIcon={RiAddLine}>Add Potential Member</ButtonLink>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="space-y-3 p-4" aria-label="Loading potential members">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}
              </div>
            ) : (
              <table className="w-full border-collapse text-body-medium text-text-primary min-w-full">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-12")}>Sr</th>
                    <th className={agTh}>Name</th>
                    <th className={agTh}>Email</th>
                    <th className={agTh}>Mobile</th>
                    <th className={agTh}>Reference Details</th>
                    {pipelineOn && <th className={agTh}>Stage</th>}
                    {pipelineOn && <th className={agTh}>Owner</th>}
                    {canManage && pipelineOn && <th className={cx(agTh, "text-end! w-24")}>Member</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Edit</th>}
                    {canManage && <th className={cx(agTh, "text-end! w-16")}>Delete</th>}
                  </tr>
                </thead>
                <tbody>
                  {members.map((m, i) => (
                    <tr key={m.id} className="hover:bg-background-secondary-default">
                      <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * LIST_PAGE_SIZE + i + 1}</td>
                      <td className={cx(agTd, "text-text-primary")}>{m.name || "–"}</td>
                      <td className={cx(agTd, "text-text-secondary")}>{m.email || <span className="text-text-tertiary">–</span>}</td>
                      <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{m.mobileNumber || <span className="text-text-tertiary">–</span>}</td>
                      <td className={cx(agTd, "text-text-secondary max-w-[320px] truncate")} title={m.referenceDetails || ""}>
                        {m.referenceDetails || <span className="text-text-tertiary">–</span>}
                      </td>
                      {pipelineOn && (
                        <td className={cx(agTd, "text-text-primary whitespace-nowrap")} title={m.notes || ""}>{label(m.stage)}</td>
                      )}
                      {pipelineOn && <td className={cx(agTd, "text-text-secondary")}>{m.ownerName || "-"}</td>}
                      {canManage && pipelineOn && (
                        <td className={cx(agTd, "text-end")}>
                          {m.convertedMemberId ? (
                            <span className="text-xs text-status-lime-text">Member</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConvertTarget(m)}
                              className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded border border-separator-border text-text-primary hover:bg-background-secondary-default"
                            >
                              <UserCheck size={13} /> Make member
                            </button>
                          )}
                        </td>
                      )}
                      {canManage && (
                        <td className={cx(agTd, "text-end")}>
                          <Link
                            href={`/clubs/${clubId}/rotary-network/potential-members/v2/${m.id}/edit?returnTo=${returnTo}`}
                            className="inline-flex items-center justify-center size-8 rounded-lg text-text-secondary hover:text-status-blue-text hover:bg-background-secondary-default"
                            aria-label="Edit potential member"
                          >
                            <Edit3 size={16} />
                          </Link>
                        </td>
                      )}
                      {canManage && (
                        <td className={cx(agTd, "text-end")}>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="inline-flex items-center justify-center size-8 rounded-lg text-foreground-icon-secondary hover:text-status-rose-text hover:bg-status-rose-background"
                            aria-label="Delete potential member"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {members.length === 0 && (
                    <tr>
                      <td colSpan={columnCount} className="border-t border-separator-border">
<V2Empty title={<>{search ? "No potential members match your search." : "No potential members for this club yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Footer / pagination */}
          <div className="px-5 py-2.5 border-t border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-text-secondary">
            <span>
              {totalCount} potential member{totalCount === 1 ? "" : "s"}
              {search ? " (filtered)" : ""}
            </span>
          </div>
          {totalPages > 1 && <div className="px-5 py-3 border-t border-separator-border"><Pagination page={page} totalPages={totalPages} totalCount={totalCount} pageSize={LIST_PAGE_SIZE} onPageChange={setPage} /></div>}
        </div>

        {/* Delete confirm */}
        <AlertModal
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Potential Member"
          description={
            <>Are you sure you want to delete <span className="font-semibold text-foreground">{deleteTarget?.name}</span>? This action cannot be undone.</>
          }
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteTarget(null)}
        />

        <AlertModal
          open={!!convertTarget}
          onOpenChange={(o) => !o && setConvertTarget(null)}
          icon={UserCheck}
          iconClassName="text-azure"
          title="Make member"
          description={
            <>Add <span className="font-semibold text-foreground">{convertTarget?.name}</span> to the club as a member, with the details on this record? The usual duplicate checks on email and mobile apply.</>
          }
          confirmLabel="Make member"
          confirmClassName="bg-azure text-white hover:bg-mint-ink"
          onConfirm={handleConvert}
          cancelLabel="Cancel"
          onCancel={() => setConvertTarget(null)}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
