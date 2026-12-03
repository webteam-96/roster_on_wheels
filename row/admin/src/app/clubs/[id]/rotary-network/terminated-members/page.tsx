"use client";

import { SaBack, SaEmpty, SaFormHeader, SaSearch } from "@/components/sa/SaModuleKit";
import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { TerminatedMember } from "@/types/club";
import { getClub, getTerminatedMembers } from "@/services/api";
import { Button, Input, Card, CardContent, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/sa/SaUi";
import Pagination from "@/components/Pagination";
import { Search, UserX, X, Download } from "@/components/icons";

import ProtectedRoute from "@/components/ProtectedRoute";
import * as XLSX from "xlsx-js-style";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
export default function TerminatedMembersPage() {
  const params = useParams();
  const clubId = Number(params.id);

  const [clubName, setClubName] = useState("");
  const [members, setMembers] = useState<TerminatedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [exporting, setExporting] = useState(false);
  const pageSize = 20;

  useEffect(() => {
    async function fetchClub() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch {
        // ignore
      }
    }
    fetchClub();
  }, [clubId]);

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getTerminatedMembers(clubId, page, pageSize, search || undefined);
      setMembers(result.items);
      setTotalCount(result.totalCount);
    } catch {
      setMembers([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [clubId, page, search]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const handleSearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" });
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      // Fetch all terminated members (large page size to get all)
      const result = await getTerminatedMembers(clubId, 1, 100000);
      const rows = result.items.map((m, i) => ({
        "S.No.": i + 1,
        "Member ID": m.rotaryId || "-",
        "Member Name": m.memberName,
        "Joined Date": formatDate(m.joinedDate),
        "Termination Date": formatDate(m.terminationDate),
        "Termination Reason": m.terminationReason || "-",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Terminated Members");
      XLSX.writeFile(wb, `${clubName || "Club"}_Terminated_Members.xlsx`);
    } catch {
      // ignore
    } finally {
      setExporting(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        {/* Header */}
        <SaFormHeader back={<SaBack href={`/clubs/${clubId}/rotary-network`} label="Back" />} title="Terminated members" lead={<>Members whose membership the club ended, with the date and reason.</>} />

        {/* Search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
            <Input
              placeholder="Search by name or Rotary ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="pl-9"
            />
            {searchInput && (
              <button aria-label="Clear search" onClick={clearSearch} className="absolute right-3 top-1/2 -translate-y-1/2">
                <X className="h-4 w-4 text-text-tertiary hover:text-text-primary" />
              </button>
            )}
          </div>
          <Button onClick={handleSearch} size="sm">Search</Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={exporting || totalCount === 0}>
            <Download className="mr-2 h-4 w-4" />
            {exporting ? "Exporting..." : "Export Excel"}
          </Button>
        </div>

        {!loading && members.length > 0 && (
          <div className="rounded-2lg border border-border-button-default bg-background-primary-default p-4"><SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Filter members" /></div>
        )}

        {loading && (
          <ListPageSkeleton />
        )}

        {/* Empty state */}
        {!loading && members.length === 0 && (
          <SaEmpty icon={UserX} title={"No terminated members"} body={<>{search ? "No members found matching your search." : "No terminated members found for this club."}</>} />
        )}

        {/* Table */}
        {!loading && members.length > 0 && (() => {
          const q = searchQuery.toLowerCase();
          const filteredMembers = q
            ? members.filter((member) =>
                [member.rotaryId, member.memberName, member.terminationReason]
                  .some((val) => val && String(val).toLowerCase().includes(q))
              )
            : members;
          return (
            <>
              {filteredMembers.length === 0 && searchQuery ? (
                <SaEmpty icon={UserX} title={"No results found"} body={<>No members match your filter. Try a different term.</>} />
              ) : (
                <Card>
                  <CardContent className="p-5!">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-primary hover:bg-primary">
                          <TableHead className="w-16">S.No.</TableHead>
                          <TableHead className="">Member ID</TableHead>
                          <TableHead className="">Member Name</TableHead>
                          <TableHead className="">Joined Date</TableHead>
                          <TableHead className="">Termination Date</TableHead>
                          <TableHead className="">Termination Reason</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredMembers.map((member, index) => (
                          <TableRow key={member.id}>
                            <TableCell className="font-medium">{(page - 1) * pageSize + index + 1}</TableCell>
                            <TableCell>{member.rotaryId || "-"}</TableCell>
                            <TableCell className="font-medium">{member.memberName}</TableCell>
                            <TableCell>{formatDate(member.joinedDate)}</TableCell>
                            <TableCell>{formatDate(member.terminationDate)}</TableCell>
                            <TableCell className="max-w-[300px] truncate">{member.terminationReason || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}
            </>
          );
        })()}

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}
