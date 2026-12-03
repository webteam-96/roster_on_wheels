"use client";

/**
 * Terminated Members v2 listing — modernised, dashboard-style layout.
 *
 * Data still comes from the existing v1 API endpoint (getTerminatedMembers +
 * getClub). Listing is server-paginated (pageSize 20, matching v1) — the
 * earlier 100k-rows-per-fetch approach was a regression for large/migrated
 * clubs.
 *
 * v2 reads ONLY `?returnTo=` — never any other param name.
 *
 * Per memory rule "Club termination cascade rules" — terminate from THIS club
 * only. We do not redo the cascade logic; the Add page calls the same
 * `removeClubMember` endpoint that v1 uses, and the backend stamps
 * TerminationDate + TerminationReason on the club_members row.
 *
 * Note on dropped KPIs / Member-Type column: v1 had no KPI tiles on this
 * page. The earlier v2 "Now Member" KPI compared the terminated-row id to
 * the active-row id, which never match after re-admission (a returning
 * member gets a NEW club_members row). Without a backend aggregate (the
 * dashboard's server-computed `data.nowMember`) we cannot derive it
 * correctly here, so the misleading tile + Member-Type column were
 * removed rather than left silently broken.
 */

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search, Plus, Download,
} from "@/components/icons";
import { getClub, getTerminatedMembers } from "@/services/api";
import { TerminatedMember } from "@/types/club";
import { useAuth } from "@/contexts/AuthContext";
import { fmtDate } from "@/components/dashboard/formatters";
import { V2Pager as Pagination, V2Header, V2Empty } from "@/app/clubs/[id]/v2/ClubV2Kit";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorAlert from "@/components/ErrorAlert";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import { fileTimestamp } from "@/lib/dateUtils";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { SkeletonRows } from "@/components/row/AppKit";

import { agTh, agTd } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
// Chip styling mirrors the Club Admin Dashboard's reasonChip helper.
function reasonChip(reason: string | null | undefined): string {
  const r = (reason ?? "").toLowerCase();
  if (r.includes("particip")) return "bg-status-orange-background text-status-orange-text border-transparent";
  if (r.includes("business") || r.includes("relocat")) return "bg-status-blue-background text-status-blue-text border-transparent";
  if (r.includes("personal") || r.includes("health")) return "bg-status-rose-background text-status-rose-text border-transparent";
  if (r.includes("transfer")) return "bg-status-lime-background text-status-lime-text border-transparent";
  return "bg-background-tertiary-default text-text-secondary border-separator-border";
}

// Split full name into first / middle / last (same heuristic the dashboard uses).
function splitName(full: string): { first: string; middle: string; last: string } {
  const parts = (full || "").trim().split(/\s+/).filter(Boolean);
  const first = parts[0] || "";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  const middle = parts.length > 2 ? parts.slice(1, -1).join(" ") : "";
  return { first, middle, last };
}

function exportToCsv(rows: TerminatedMember[], clubName: string) {
  const header = ["Sr", "Member ID", "First Name", "Middle Name", "Last Name", "Admission Date", "Termination Date", "Termination Reason"];
  const lines = rows.map((r, i) => {
    const n = splitName(r.memberName);
    return [
      i + 1,
      `"${r.rotaryId || ""}"`,
      `"${n.first.replace(/"/g, '""')}"`,
      `"${n.middle.replace(/"/g, '""')}"`,
      `"${n.last.replace(/"/g, '""')}"`,
      `"${r.joinedDate ? fmtDate(r.joinedDate) : ""}"`,
      `"${r.terminationDate ? fmtDate(r.terminationDate) : ""}"`,
      `"${(r.terminationReason || "").replace(/"/g, '""')}"`,
    ].join(",");
  });
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `terminated-members-${clubName.replace(/\s+/g, "-").toLowerCase()}-${fileTimestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const PAGE_SIZE = 20;

export default function TerminatedMembersV2Page() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

  const [clubName, setClubName] = useState("");
  const [records, setRecords] = useState<TerminatedMember[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Two-hop returnTo chain: dashboard → listing → add/edit → listing → dashboard.
  // childReturnTo points at THIS listing (with parent's returnTo nested inside),
  // so save goes back to the listing, then user clicks back → dashboard.
  const parentReturnTo = searchParams.get("returnTo") || "";
  const myListingUrl = `/clubs/${clubId}/rotary-network/terminated-members/v2${parentReturnTo ? `?returnTo=${encodeURIComponent(parentReturnTo)}` : ""}`;
  const returnTo = encodeURIComponent(myListingUrl);

  const addUrl = `/clubs/${clubId}/rotary-network/terminated-members/v2/add?returnTo=${returnTo}`;

  // Club name — fetched once.
  useEffect(() => {
    let cancelled = false;
    getClub(clubId)
      .then((club) => { if (!cancelled) setClubName(club.clubName); })
      .catch(() => { /* ignore: listing still works */ });
    return () => { cancelled = true; };
  }, [clubId]);

  const fetchPage = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getTerminatedMembers(clubId, page, PAGE_SIZE, search || undefined);
      setRecords(result.items);
      setTotalCount(result.totalCount);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } | string }; message?: string };
      const msg =
        (typeof e.response?.data === "object" && e.response?.data?.message) ||
        (typeof e.response?.data === "string" ? e.response.data : undefined) ||
        e.message ||
        "Failed to load terminated members.";
      setErrorMessage(msg);
      setRecords([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, search]);

  useEffect(() => { fetchPage(); }, [fetchPage]);

  const handleSearch = () => {
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      // Export uses a single large fetch — same approach as v1's Export Excel.
      // Acceptable because export is a user-initiated, infrequent action,
      // unlike the per-page-render listing fetch.
      const result = await getTerminatedMembers(clubId, 1, 100000, search || undefined);
      exportToCsv(result.items, clubName || "club");
    } catch {
      setErrorMessage("Failed to export terminated members.");
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Terminated Members"
        pageSubtitle="Member termination history"
        activeNavHref="/club-admin-dashboard/dashboard"
      >
      <div className="space-y-5">
        {/* Header */}
        <V2Header title="Terminated Members" lead={<>Members terminated or resigned from the club · {clubName || "–"}</>} backHref={`/clubs/${clubId}/rotary-network`} />

        {/* Table card */}
        <div className="bg-background-primary-default rounded-2lg border border-separator-border overflow-hidden">
          <div className="px-5 py-3 border-b border-separator-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-headline-semibold text-text-primary">Terminated Member Records</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {clubName || "–"} · ordered by termination date
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder="Search name, ID, reason…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
                  className="pl-7 pr-3 h-9 text-body-medium border border-border-button-default rounded-2lg w-full sm:w-56 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              <button
                type="button"
                onClick={handleSearch}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-slate-800 text-white hover:bg-slate-900"
              >
                Search
              </button>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || totalCount === 0}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border border-separator-border text-text-primary hover:bg-background-secondary-default disabled:opacity-50"
              >
                <Download size={13} /> {exporting ? "Exporting…" : "Export"}
              </button>
              {canManage && (
                <Link
                  href={addUrl}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 h-10 rounded-full bg-amber-600 text-white hover:bg-amber-700"
                >
                  <Plus size={13} /> Add (Terminate Member)
                </Link>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <SkeletonRows />
            ) : (
              <table className="w-full border-collapse text-body-medium text-text-primary min-w-[860px] md:min-w-full">
                <thead>
                  <tr>
                    <th className={cx(agTh, "w-10")}>Sr</th>
                    <th className={agTh}>Member ID</th>
                    <th className={agTh}>First Name</th>
                    <th className={agTh}>Middle Name</th>
                    <th className={agTh}>Last Name</th>
                    <th className={cx(agTh, "whitespace-nowrap")}>Admission Date</th>
                    <th className={cx(agTh, "whitespace-nowrap")}>Termination Date</th>
                    <th className={agTh}>Termination Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => {
                    const n = splitName(r.memberName);
                    return (
                      <tr key={r.id} className="hover:bg-background-secondary-default">
                        <td className={cx(agTd, "text-text-secondary")}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{r.rotaryId || "–"}</td>
                        <td className={cx(agTd, "text-text-primary")}>{n.first || "–"}</td>
                        <td className={cx(agTd, "text-text-secondary")}>{n.middle || "–"}</td>
                        <td className={cx(agTd, "text-text-primary")}>{n.last || "–"}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.joinedDate)}</td>
                        <td className={cx(agTd, "text-text-secondary whitespace-nowrap")}>{fmtDate(r.terminationDate)}</td>
                        <td className={agTd}>
                          {r.terminationReason ? (
                            <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${reasonChip(r.terminationReason)}`}>
                              {r.terminationReason}
                            </span>
                          ) : (
                            <span className="text-xs text-text-tertiary">–</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {records.length === 0 && (
                    <tr>
                      <td colSpan={8} className="border-t border-separator-border">
<V2Empty title={<>{search
                          ? "No terminated members match your search."
                          : "No terminated members recorded yet."}</>} />
</td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          <div className="px-5 py-2.5 border-t border-separator-border text-xs text-text-secondary">
            {totalCount} record{totalCount === 1 ? "" : "s"}
            {search ? ` · matching "${search}"` : ""}
          </div>
        </div>

        {!loading && totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        )}

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
