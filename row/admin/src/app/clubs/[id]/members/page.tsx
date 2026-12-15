"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ClubMemberItem } from "@/types/club";
import { PagedResult } from "@/types/member";
import { downloadClubMembersExport, downloadClubMembersPrint, type PrintKind, type PrintPaper, getClub, getClubMembers, getClubMemberYears, removeClubMember, getPhotoUrl, assignRole, removeRole, getMemberRemovalPreview, getDistricts, getRotaryYears, updateCogDesignation, getRiCodes, saveAdminYears, adminYearsSavedMessage } from "@/services/api";
import { MemberRemovalPreview } from "@/types/memberRemoval";
import AdminYearsDialog from "@/components/AdminYearsDialog";
import { formatDMY } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Input, Badge, Card, CardContent, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Label } from "@/components/sa/SaUi";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import Pagination from "@/components/Pagination";
import MemberRemovalDialog from "@/components/MemberRemovalDialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Search, User, Users, MoreVertical, MoreHorizontal, Pencil, Trash2, ShieldCheck, ShieldOff, Mail, Phone, IdCard, Calendar, LayoutGrid, List, X, MapPin, FileSpreadsheet, Printer, CalendarDays, ChevronDown, ChevronUp, ChevronsUpDown } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import Link from "next/link";
import Image from "next/image";
import ProtectedRoute from "@/components/ProtectedRoute";
import MemberDetailDialog from "@/components/MemberDetailDialog";
import SearchableCombo from "@/components/SearchableCombo";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { Button as BButton } from "@/components/base/buttons/button";
import MemberImportDialog from "@/components/members/MemberImportDialog";
import { RiAddLine, RiUploadLine } from "@remixicon/react";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaSearch, SaToolbar } from "@/components/sa/SaModuleKit";

// Avery stock the API lays out for: A4 = L7160 labels / L7418 badges, Letter = 5160 labels / 5395 badges.
const PRINT_OPTIONS: { kind: PrintKind; paper: PrintPaper; label: string }[] = [
  { kind: "badges", paper: "a4", label: "Name badges (A4, Avery L7418)" },
  { kind: "badges", paper: "letter", label: "Name badges (Letter, Avery 5395)" },
  { kind: "labels", paper: "a4", label: "Mailing labels (A4, Avery L7160)" },
  { kind: "labels", paper: "letter", label: "Mailing labels (Letter, Avery 5160)" },
  { kind: "tents", paper: "a4", label: "Table tents (A4)" },
  { kind: "tents", paper: "letter", label: "Table tents (Letter)" },
];

export default function ClubMembersPage() {
  const params = useParams();
  const clubId = Number(params.id);
  // Preserve the current URL's districtId + returnTo so the back button to the
  // club dashboard keeps the chain intact (e.g. Global Search → Dashboard →
  // Directory → back → Dashboard → back → Global Search).
  const searchParams = useSearchParams();
  const dashboardBackQs = (() => {
    const p = new URLSearchParams();
    const dId = searchParams.get("districtId");
    const rt = searchParams.get("returnTo");
    if (dId) p.set("districtId", dId);
    if (rt) p.set("returnTo", rt);
    const q = p.toString();
    return q ? `?${q}` : "";
  })();
  const { isSuperAdmin, isAdmin } = useAuth();
  const [clubName, setClubName] = useState("");
  // upstream 2026-10-21: club, district or zone inactive, so this is a SuperAdmin-only view.
  const [clubInactive, setClubInactive] = useState(false);
  const [, setDistrictId] = useState<number | null>(null);
  const [data, setData] = useState<PagedResult<ClubMemberItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("table");
  const [importOpen, setImportOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: number; name: string } | null>(null);
  const [removalPreview, setRemovalPreview] = useState<MemberRemovalPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  // RI termination reasons (build spec 3.12) for the removal dialog
  const [terminationReasons, setTerminationReasons] = useState<{ code: string; label: string }[]>([]);
  const [reasonCode, setReasonCode] = useState("");
  useEffect(() => {
    getRiCodes().then((c) => setTerminationReasons(c.filter((x) => x.kind === "termination_reason"))).catch(() => {});
  }, []);
  const [roleLoading, setRoleLoading] = useState<number | null>(null);
  // Admin rights are per Rotary year, so the promotion goes through a year
  // picker rather than straight to assignRole.
  const [adminYearTarget, setAdminYearTarget] = useState<{ id: number; name: string; editing?: boolean } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [detailMemberId, setDetailMemberId] = useState<number | null>(null);

  // COG (club 31598) — past-District-Governor roster. The generic search box
  // above only matches name + mobile; these extra fields are exact, dedicated
  // filters (see ClubService.GetMembersAsync) so a district-number lookup
  // can't collide with an unrelated Rotary ID or mobile number substring.
  const isCog = clubId === 31598;
  // COG's Edit goes to the v2 member form — that's the only edit form carrying the
  // District/Year pickers that replace COG's (meaningless) Date of Joining. Every
  // other club keeps the v1 route it has always used.
  const editHref = (memberId: number) =>
    isCog ? `/members/edit-v2/${memberId}?clubId=${clubId}` : `/members/edit/${memberId}?clubId=${clubId}`;
  const [filterEmail, setFilterEmail] = useState("");
  const [filterRotaryId, setFilterRotaryId] = useState("");
  const [filterDistrictNumber, setFilterDistrictNumber] = useState("");
  const [filterDesignation, setFilterDesignation] = useState("");
  const [filterClassification, setFilterClassification] = useState("");
  const [filterFamilyMemberName, setFilterFamilyMemberName] = useState("");
  const [filterYear, setFilterYear] = useState<string>("");
  const [availableYears, setAvailableYears] = useState<number[]>([]);

  // Option lists for the COG district/year pickers. District numbers come from
  // district_master, Rotary years from rotary_year_master (labels like "2025-26";
  // a few legacy rows are malformed, so only well-formed labels are offered).
  const [districtNumbers, setDistrictNumbers] = useState<string[]>([]);
  const [rotaryYearLabels, setRotaryYearLabels] = useState<string[]>([]);

  // SuperAdmin "Set District & Year" dialog (COG only).
  const [cogEditTarget, setCogEditTarget] = useState<ClubMemberItem | null>(null);
  const [cogEditDistrict, setCogEditDistrict] = useState("");
  const [cogEditYear, setCogEditYear] = useState("");
  const [cogSaving, setCogSaving] = useState(false);

  useEffect(() => {
    async function fetchClub() {
      try {
        const c = await getClub(clubId);
        setClubName(c.clubName);
        setDistrictId(c.fkDistrictId);
        setClubInactive(c.isChainActive === false);
      } catch { /* ignore */ }
    }
    fetchClub();
  }, [clubId]);

  useEffect(() => {
    if (!isCog) return;
    getClubMemberYears(clubId).then(setAvailableYears).catch(() => {});
    getDistricts(1, 9999)
      .then((d) => setDistrictNumbers(
        Array.from(new Set(d.items.map((x) => (x.districtNumber ?? "").trim()).filter((x) => /^\d{3,5}$/.test(x))))
          .sort((a, b) => Number(a) - Number(b))
      ))
      .catch(() => {});
    getRotaryYears()
      .then((y) => setRotaryYearLabels(
        y.map((x) => x.yearLabel).filter((l) => /^\d{4}-\d{2}$/.test(l)).sort((a, b) => b.localeCompare(a))
      ))
      .catch(() => {});
  }, [isCog, clubId]);

  // COG advanced-filter values, packaged for getClubMembers — undefined (not
  // just falsy) when not the COG club, so other clubs' requests are unaffected.
  const cogFilterOptions = useCallback(() => (
    isCog
      ? {
          year: filterYear ? Number(filterYear) : undefined,
          email: filterEmail || undefined,
          rotaryId: filterRotaryId || undefined,
          districtNumber: filterDistrictNumber || undefined,
          designation: filterDesignation || undefined,
          classification: filterClassification || undefined,
          familyMemberName: filterFamilyMemberName || undefined,
        }
      : undefined
  ), [isCog, filterYear, filterEmail, filterRotaryId, filterDistrictNumber, filterDesignation, filterClassification, filterFamilyMemberName]);

  // Column sort, done by the API across all pages: "" (the API's own order), "name", "-name", "type" or "-type".
  const [sort, setSort] = useState("");
  const memberOptions = useCallback((sortKey: string = sort) => ({ ...(cogFilterOptions() ?? {}), sort: sortKey || undefined }), [cogFilterOptions, sort]);

  const fetchMembers = useCallback(async (pageNum?: number) => {
    setLoading(true);
    try {
      const result = await getClubMembers(clubId, pageNum || page, 20, search || undefined, memberOptions());
      setData(result);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [clubId, page, search, memberOptions]);

  /** A heading click: ascending, then descending, then back to the API's own order. Starts again at page 1. */
  const sortBy = (key: string) => {
    const next = sort === key ? `-${key}` : sort === `-${key}` ? "" : key;
    setSort(next);
    setPage(1);
    setLoading(true);
    getClubMembers(clubId, 1, 20, search || undefined, memberOptions(next))
      .then(result => setData(result))
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  const sortHead = (key: string, label: string) => {
    const dir = sort === key ? "ascending" : sort === `-${key}` ? "descending" : undefined;
    const Icon = dir === "ascending" ? ChevronUp : dir === "descending" ? ChevronDown : ChevronsUpDown;
    return (
      <TableHead aria-sort={dir ?? "none"}>
        <button type="button" className="inline-flex items-center gap-1 [font:inherit] [letter-spacing:inherit] [text-transform:inherit] text-inherit" onClick={() => sortBy(key)}>
          {label}
          <Icon size={12} aria-hidden />
        </button>
      </TableHead>
    );
  };

  // Load members on page load
  useEffect(() => { fetchMembers(); }, []);

  const handleSearch = () => {
    setPage(1);
    fetchMembers(1);
  };

  // Downloads the whole filtered list, not just the visible page. The API refuses anyone who does not manage the club.
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | PrintKind | null>(null);

  const saveBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrint = async (kind: PrintKind, paper: PrintPaper) => {
    setExporting(kind);
    try {
      const { blob, withoutAddress } = await downloadClubMembersPrint(clubId, kind, paper, search || undefined);
      saveBlob(blob, `${clubName || "Club"} ${kind}.pdf`);
      if (kind === "labels" && withoutAddress > 0)
        setSuccessMessage(`Labels downloaded. ${withoutAddress} member(s) have no postal address and were left out.`);
    } catch (e: unknown) {
      const res = (e as { response?: { status?: number; data?: unknown } })?.response;
      // A blob request gets its error body as a Blob: read the server's message (e.g. "no postal address").
      let message: string | undefined;
      if (res?.status === 400 && res.data instanceof Blob) {
        try { message = JSON.parse(await res.data.text())?.message; } catch { /* not JSON */ }
      }
      setErrorMessage(message ?? (res?.status === 403
        ? "Only the club's managers can print member labels and badges."
        : "The file could not be downloaded. Please try again."));
    } finally {
      setExporting(null);
    }
  };
  const handleExport = async (format: "xlsx" | "pdf") => {
    setExporting(format);
    try {
      const cog = cogFilterOptions();
      const blob = await downloadClubMembersExport(clubId, format, {
        search: search || undefined,
        year: cog?.year,
        designation: cog?.designation,
        classification: cog?.classification,
      });
      saveBlob(blob, `${clubName || "Club"} members.${format}`);
    } catch (e: unknown) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      setErrorMessage(status === 403
        ? "Only the club's managers can download the member directory."
        : "The member directory could not be downloaded. Please try again.");
    } finally {
      setExporting(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSearch();
    }
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    setLoading(true);
    getClubMembers(clubId, newPage, 20, search || undefined, memberOptions())
      .then(result => setData(result))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  // When a member is selected for removal, fetch the impact preview to show in the dialog.
  useEffect(() => {
    if (!removeTarget) {
      setRemovalPreview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setPreviewLoading(true);
      setRemovalPreview(null);
      try {
        const preview = await getMemberRemovalPreview(clubId, removeTarget.id);
        if (!cancelled) setRemovalPreview(preview);
      } catch {
        if (!cancelled) {
          setErrorMessage("Failed to load removal preview.");
          setRemoveTarget(null);
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [removeTarget, clubId]);

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    const wasLast = removalPreview?.isLastClub === true;
    try {
      await removeClubMember(clubId, removeTarget.id, undefined, reasonCode || undefined);
      setReasonCode("");
      const name = removeTarget.name;
      setRemoveTarget(null);
      setRemovalPreview(null);
      setSuccessMessage(wasLast
        ? `${name} fully removed (login disabled, all roles revoked).`
        : `${name} removed from club. Other club memberships kept.`);
      fetchMembers();
    } catch {
      setRemoveTarget(null);
      setRemovalPreview(null);
      setErrorMessage("Failed to remove member.");
    }
  };

  // Opens the year picker. The actual promotion happens in handleConfirmAdminYears.
  const handleMakeAdmin = (memberId: number, memberName: string) => {
    setAdminYearTarget({ id: memberId, name: memberName });
  };

  const handleConfirmAdminYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    if (!adminYearTarget) return;
    const { id: memberId, name: memberName } = adminYearTarget;
    setRoleLoading(memberId);
    try {
      await assignRole({ memberId, roleId: 2, clubId, yearIds: picked.yearIds, allYears: picked.allYears });
      setAdminYearTarget(null);
      setSuccessMessage(
        picked.allYears
          ? `${memberName} has been made Admin for all Rotary years.`
          : `${memberName} has been made Admin for ${picked.yearIds.length} Rotary year${picked.yearIds.length === 1 ? "" : "s"}.`
      );
      fetchMembers();
    } catch (err: any) {
      // Rethrown so the dialog shows the reason in place and stays open — the
      // server refuses years the granter does not hold, which is worth reading.
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to assign Admin role.");
      throw err;
    } finally {
      setRoleLoading(null);
    }
  };

  // "Edit Years": same picker, pre-ticked with what they hold; saves in place.
  const handleConfirmEditYears = async (picked: { yearIds: number[]; allYears: boolean }) => {
    if (!adminYearTarget) return;
    const { id: memberId, name: memberName } = adminYearTarget;
    setRoleLoading(memberId);
    try {
      const res = await saveAdminYears({ kind: "club", clubId }, memberId, picked);
      setAdminYearTarget(null);
      setSuccessMessage(adminYearsSavedMessage(memberName, res));
      fetchMembers();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update admin years.");
      throw err;
    } finally {
      setRoleLoading(null);
    }
  };

  // COG only. Opens the dialog pre-filled with whatever the member's current
  // designation parses to (blank when the label isn't year-structured).
  const openCogEdit = (member: ClubMemberItem) => {
    setCogEditTarget(member);
    setCogEditDistrict(member.cogDistrictNumber || "");
    setCogEditYear(member.cogYear || "");
  };

  const handleSaveCogDesignation = async () => {
    if (!cogEditTarget || !cogEditDistrict || !cogEditYear) return;
    setCogSaving(true);
    try {
      await updateCogDesignation(clubId, cogEditTarget.id, { districtNumber: cogEditDistrict, yearLabel: cogEditYear });
      const name = cogEditTarget.memberName;
      setCogEditTarget(null);
      setSuccessMessage(`${name}: district ${cogEditDistrict}, year ${cogEditYear} saved.`);
      // Year list is derived from the stored designations — refresh it too.
      getClubMemberYears(clubId).then(setAvailableYears).catch(() => {});
      fetchMembers();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setErrorMessage(axiosErr?.response?.data?.message || "Failed to save district and year.");
    } finally {
      setCogSaving(false);
    }
  };

  const handleRemoveAdmin = async (memberId: number, memberName: string) => {
    setRoleLoading(memberId);
    try {
      await removeRole({ memberId, roleId: 2, clubId });
      setSuccessMessage(`Admin role removed from ${memberName}.`);
      fetchMembers();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to remove Admin role.");
    } finally {
      setRoleLoading(null);
    }
  };

  const filteredMembers = (data?.items || []).filter((member) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      member.memberName?.toLowerCase().includes(q) ||
      member.emailId?.toLowerCase().includes(q) ||
      member.primaryMobileNumber?.toLowerCase().includes(q) ||
      member.rotaryId?.toLowerCase().includes(q) ||
      String(member.id).includes(q) ||
      member.roles?.some(r => r.toLowerCase().includes(q))
    );
  });

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        {clubInactive && (
          <p className="m-0 rounded-2lg bg-status-rose-background px-4 py-3 text-body-semibold text-status-rose-text">
            This club (or its district or zone) is inactive and hidden everywhere. Only SuperAdmin can see this.
          </p>
        )}
        <SaBack href={`/clubs/${clubId}/dashboard${dashboardBackQs}`} />
        <AgHero
          chips={<><HeroChip>{clubName || "Club"}</HeroChip><HeroChip>Membership</HeroChip></>}
          title="Members"
          lead={isCog ? "Search by name or mobile number. Use Advanced Filters below for everything else." : "Every member of the club with their contact details and roles. Search by name, email or Rotary ID."}
          action={isSuperAdmin || isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <BButtonLink variant="secondary" href={`/clubs/${clubId}/rotary-differences`}>Compare with Rotary.org</BButtonLink>
              {isSuperAdmin && <BButton variant="secondary" leadingIcon={RiUploadLine} onClick={() => setImportOpen(true)}>Import members</BButton>}
              {isSuperAdmin && <BButtonLink variant="secondary" leadingIcon={RiAddLine} href={`/members/new?clubId=${clubId}`}>Add member</BButtonLink>}
            </div>
          ) : undefined}
        >
          <HeroTile label="Members" value={data?.memberCount ?? (loading ? "-" : 0)} sub="Active roster" />
          <HeroTile label="Honorary" value={data?.honoraryCount ?? (loading ? "-" : 0)} />
          <HeroTile label="Listed now" value={data ? data.totalCount : "-"} sub={search ? `Matching "${search}"` : "All records"} />
        </AgHero>

        <SaToolbar
          end={
            <>
              <Button variant="outline" asChild><Link href={`/clubs/${clubId}/password-resets`}>Password resets</Link></Button>
              <Button variant="outline" disabled={exporting !== null} onClick={() => handleExport("xlsx")}>
                <FileSpreadsheet className="h-4 w-4" />{exporting === "xlsx" ? "Preparing..." : "Export to Excel"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" disabled={exporting !== null}>
                    <Printer className="h-4 w-4" />{exporting && exporting !== "xlsx" ? "Preparing..." : "Print"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleExport("pdf")}>Member directory</DropdownMenuItem>
                  {PRINT_OPTIONS.map((o) => (
                    <DropdownMenuItem key={`${o.kind}-${o.paper}`} onClick={() => handlePrint(o.kind, o.paper)}>
                      {o.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="flex items-center gap-1 rounded-2lg border border-border-button-default p-0.5">
                <Button variant={viewMode === "grid" ? "default" : "ghost"} aria-label="Grid view" aria-pressed={viewMode === "grid"} size="icon" className="size-8" onClick={() => setViewMode("grid")}>
                  <LayoutGrid className="h-4 w-4" />
                </Button>
                <Button variant={viewMode === "table" ? "default" : "ghost"} aria-label="Table view" aria-pressed={viewMode === "table"} size="icon" className="size-8" onClick={() => setViewMode("table")}>
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </>
          }
        >
          <div className="flex w-full min-w-0 flex-col gap-3 sm:w-auto sm:flex-1 sm:flex-row sm:items-end">
          <SaSearch
            value={search}
            onChange={setSearch}
            onSubmit={handleSearch}
            onClear={() => setSearch("")}
            placeholder={isCog ? "Name or mobile number, then Enter" : "Name, email or Rotary ID, then Enter"}
          />
          {!loading && data && data.items.length > 0 && (
            <SaSearch label="Quick filter" value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Filter this page" />
          )}
          </div>
        </SaToolbar>

        {/* Advanced filters — COG (club 31598) only. Each field targets one
            exact column server-side instead of the fuzzy multi-field search
            box above, so a district-number lookup can't collide with an
            unrelated Rotary ID/mobile-number substring. */}
        {isCog && (
          <div className="grid grid-cols-1 gap-4 rounded-2lg border border-border-button-default bg-background-primary-default p-5 sm:grid-cols-2 lg:grid-cols-4">
            <h2 className="m-0 text-headline-semibold text-text-primary sm:col-span-2 lg:col-span-4">Advanced filters</h2>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Email</label>
              <Input value={filterEmail} onChange={(e) => setFilterEmail(e.target.value)} onKeyDown={handleKeyDown} placeholder="Email" />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Rotary ID</label>
              <Input value={filterRotaryId} onChange={(e) => setFilterRotaryId(e.target.value)} onKeyDown={handleKeyDown} placeholder="Rotary ID" />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">District Number</label>
              <SearchableCombo
                value={filterDistrictNumber}
                onChange={setFilterDistrictNumber}
                options={districtNumbers.map((d) => ({ value: d, label: d }))}
                placeholder="All districts"
                searchPlaceholder="Type a district number…"
                emptyText="No district found."
                allowClear
              />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Designation</label>
              <Input value={filterDesignation} onChange={(e) => setFilterDesignation(e.target.value)} onKeyDown={handleKeyDown} placeholder="Designation" />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Classification</label>
              <Input value={filterClassification} onChange={(e) => setFilterClassification(e.target.value)} onKeyDown={handleKeyDown} placeholder="Classification" />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Family Member Name</label>
              <Input value={filterFamilyMemberName} onChange={(e) => setFilterFamilyMemberName(e.target.value)} onKeyDown={handleKeyDown} placeholder="Family member name" />
            </div>
            <div>
              <label className="mb-1.5 block text-body-medium text-text-primary">Year</label>
              {/* Values are the Rotary-year START year (what the API filters on);
                  the label shows the full "2025-26" span. */}
              <SearchableCombo
                value={filterYear}
                onChange={setFilterYear}
                options={availableYears.map((y) => ({ value: String(y), label: `${y}-${String((y + 1) % 100).padStart(2, "0")}` }))}
                placeholder="All years"
                searchPlaceholder="Type a year…"
                emptyText="No year found."
                allowClear
              />
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={handleSearch} size="sm" className="w-full">
                <Search className="mr-2 h-4 w-4" />Apply Filters
              </Button>
              {(filterEmail || filterRotaryId || filterDistrictNumber || filterDesignation || filterClassification || filterFamilyMemberName || filterYear) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    setFilterEmail(""); setFilterRotaryId(""); setFilterDistrictNumber("");
                    setFilterDesignation(""); setFilterClassification(""); setFilterFamilyMemberName(""); setFilterYear("");
                    setPage(1);
                    // Fetch directly with explicit empty filters — state setters
                    // above haven't re-rendered yet, so fetchMembers()'s
                    // cogFilterOptions() would still see the OLD values if called
                    // synchronously here.
                    setLoading(true);
                    try {
                      const result = await getClubMembers(clubId, 1, 20, search || undefined, { sort: sort || undefined });
                      setData(result);
                    } catch { /* ignore */ }
                    finally { setLoading(false); }
                  }}
                >
                  <X className="mr-1 h-4 w-4" />Clear
                </Button>
              )}
            </div>
          </div>
        )}

        {loading && <ListPageSkeleton />}

        {!loading && data && data.items.length === 0 && (
          <SaEmpty
            icon={Users}
            title="No members found"
            body={search ? `Nobody matches "${search}". Try a different search term or clear it.` : "Members added to this club, or imported from Rotary, appear here with their contact details and roles."}
            action={search ? <Button variant="outline" onClick={() => setSearch("")}>Clear search</Button> : undefined}
          />
        )}

        {!loading && data && filteredMembers.length === 0 && searchQuery && data.items.length > 0 && (
          <SaEmpty
            icon={Search}
            title="No members on this page match"
            body={<>The quick filter only looks at the members listed on this page. Nobody here matches &quot;{searchQuery}&quot;. Clear it, or use the search box to look across the whole club.</>}
            action={<Button variant="outline" onClick={() => setSearchQuery("")}>Clear filter</Button>}
          />
        )}

        {!loading && data && filteredMembers.length > 0 && (
          <>
            {viewMode === "grid" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredMembers.map((member) => {
                  const photoUrl = getPhotoUrl(member.profilePhotoPath);
                  return (
                    <Card key={member.id} className={`overflow-hidden hover:border-border-button-hover cursor-pointer group relative ${roleLoading === member.id ? "opacity-60 pointer-events-none" : ""}`} onClick={() => setDetailMemberId(member.id)}>
                      {roleLoading === member.id && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/50 rounded-lg">
                          <RotaryLoader size="sm" />
                        </div>
                      )}
                      <CardContent className="p-0">
                        <div className="flex items-center gap-4 p-4 bg-primary text-primary-foreground rounded-t-lg group-hover:bg-primary/90 transition-colors">
                          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-white/20 border-2 border-white/40">
                            {photoUrl ? (
                              <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-white">
                                <User className="h-8 w-8" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            {/* Long names previously truncated, pushing the 3-dot menu off-screen on
                                narrow viewports. Now the name wraps to multiple lines (break-words +
                                leading-snug) and the 3-dot menu is shrink-0 + self-start so it
                                stays anchored top-right even when the name takes 2-3 lines. */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <h3 className="font-semibold text-base text-white wrap-break-word leading-snug">{member.memberName}</h3>
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {(() => {
                                    const displayRoles = member.roles?.filter(r => !(r === "Member" && member.roles.some(x => x === "Admin" || x === "Club Admin" || x === "District Admin" || x === "SuperAdmin")));
                                    return displayRoles && displayRoles.length > 0 ? displayRoles.map((role) => (
                                      <Badge key={role} className="text-xs bg-white/20 text-white border-white/30">{role}</Badge>
                                    )) : (
                                      <Badge className="text-xs bg-white/20 text-white border-white/30">Member</Badge>
                                    );
                                  })()}
                                </div>
                              </div>
                              {isSuperAdmin && (
                                <div onClick={(e) => e.stopPropagation()} className="shrink-0 self-start">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20" aria-label="More actions">
                                        <MoreVertical className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem asChild>
                                        <Link href={editHref(member.id)}>
                                          <Pencil className="mr-2 h-4 w-4" />Edit
                                        </Link>
                                      </DropdownMenuItem>
                                      {isCog && (
                                        <DropdownMenuItem onClick={() => openCogEdit(member)}>
                                          <MapPin className="mr-2 h-4 w-4" />Set District &amp; Year
                                        </DropdownMenuItem>
                                      )}
                                      {!member.roles?.includes("SuperAdmin") && (
                                        member.hasAdminRole ? (
                                          <>
                                          <DropdownMenuItem onClick={() => setAdminYearTarget({ id: member.id, name: member.memberName, editing: true })}>
                                            <CalendarDays className="mr-2 h-4 w-4" />Edit Years
                                          </DropdownMenuItem>
                                          <DropdownMenuItem onClick={() => handleRemoveAdmin(member.id, member.memberName)}>
                                            <ShieldOff className="mr-2 h-4 w-4" />Remove Admin
                                          </DropdownMenuItem>
                                          </>
                                        ) : (
                                          <DropdownMenuItem onClick={() => handleMakeAdmin(member.id, member.memberName)}>
                                            <ShieldCheck className="mr-2 h-4 w-4" />Make Admin
                                          </DropdownMenuItem>
                                        )
                                      )}
                                      <DropdownMenuItem className="text-text-error-primary" onClick={() => setRemoveTarget({ id: member.id, name: member.memberName })}>
                                        <Trash2 className="mr-2 h-4 w-4" />Delete
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="border-t px-4 py-3 space-y-2 text-sm text-text-tertiary group-hover:bg-primary/5 transition-colors">
                          {member.rotaryId && (
                            <div className="flex flex-wrap items-center gap-2">
                              <IdCard className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{member.rotaryId}</span>
                            </div>
                          )}
                          {member.emailId && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Mail className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{member.emailId}</span>
                            </div>
                          )}
                          {member.primaryMobileNumber && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Phone className="h-3.5 w-3.5 shrink-0" />
                              <span>{member.primaryMobileNumber}</span>
                            </div>
                          )}
                          {/* COG shows District + Rotary Year instead of the admission/
                              joining date — COG is a past-Governors roster, not a club
                              anyone joins, so the date was meaningless there. The API
                              already returns joinedDate as null for COG; this guard keeps
                              the intent explicit. */}
                          {isCog ? (
                            <>
                              {member.cogDistrictNumber && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                                  <span>District {member.cogDistrictNumber}</span>
                                </div>
                              )}
                              {member.cogYear && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                                  <span>{member.cogYear}</span>
                                </div>
                              )}
                            </>
                          ) : (
                            member.joinedDate && (
                              <div className="flex flex-wrap items-center gap-2">
                                <Calendar className="h-3.5 w-3.5 shrink-0" />
                                <span>Joined {formatDMY(member.joinedDate)}</span>
                              </div>
                            )
                          )}
                          <Badge variant={member.membershipActive ? "default" : "destructive"} className="text-xs">
                            {member.membershipActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              /* Table view */
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-primary hover:bg-primary">
                      <TableHead className="w-12"></TableHead>
                      {sortHead("name", "Member Name")}
                      <TableHead className="hidden md:table-cell">Rotary ID</TableHead>
                      <TableHead className="hidden md:table-cell">Email</TableHead>
                      <TableHead className="hidden lg:table-cell">Phone</TableHead>
                      {isCog && <TableHead>District</TableHead>}
                      {isCog && <TableHead>Year</TableHead>}
                      <TableHead>Roles</TableHead>
                      {sortHead("type", "Status")}
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMembers.map((member) => {
                      const photoUrl = getPhotoUrl(member.profilePhotoPath);
                      return (
                        <TableRow key={member.id} className={`hover:bg-primary/5 transition-colors cursor-pointer ${roleLoading === member.id ? "opacity-60 pointer-events-none" : ""}`} onClick={() => setDetailMemberId(member.id)}>
                          <TableCell>
                            <div className="relative h-8 w-8 overflow-hidden rounded-full bg-background-tertiary-default">
                              {photoUrl ? (
                                <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-background-secondary-default text-primary">
                                  <User className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-semibold text-primary wrap-break-word max-w-56 whitespace-normal">{member.memberName}{clubInactive && <span className="ml-2 text-xs font-semibold text-text-error-primary">Inactive</span>}</TableCell>
                          <TableCell className="hidden md:table-cell">{member.rotaryId || "-"}</TableCell>
                          <TableCell className="hidden md:table-cell">{member.emailId || "-"}</TableCell>
                          <TableCell className="hidden lg:table-cell">{member.primaryMobileNumber || "-"}</TableCell>
                          {isCog && <TableCell>{member.cogDistrictNumber || "-"}</TableCell>}
                          {isCog && <TableCell>{member.cogYear || "-"}</TableCell>}
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {(() => {
                                const displayRoles = member.roles?.filter(r => !(r === "Member" && member.roles.some(x => x === "Admin" || x === "Club Admin" || x === "District Admin" || x === "SuperAdmin")));
                                return displayRoles && displayRoles.length > 0 ? displayRoles.map((role) => (
                                  <Badge key={role} variant="secondary" className="text-xs">{role}</Badge>
                                )) : (
                                  <Badge variant="secondary" className="text-xs">Member</Badge>
                                );
                              })()}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={member.membershipActive ? "default" : "destructive"} className="text-xs">
                              {member.membershipActive ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            {isSuperAdmin && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More actions">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link href={editHref(member.id)}>
                                      <Pencil className="mr-2 h-4 w-4" />Edit
                                    </Link>
                                  </DropdownMenuItem>
                                  {isCog && (
                                    <DropdownMenuItem onClick={() => openCogEdit(member)}>
                                      <MapPin className="mr-2 h-4 w-4" />Set District &amp; Year
                                    </DropdownMenuItem>
                                  )}
                                  {member.hasAdminRole ? (
                                    <>
                                    <DropdownMenuItem onClick={() => setAdminYearTarget({ id: member.id, name: member.memberName, editing: true })}>
                                      <CalendarDays className="mr-2 h-4 w-4" />Edit Years
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleRemoveAdmin(member.id, member.memberName)}>
                                      <ShieldOff className="mr-2 h-4 w-4" />Remove Admin
                                    </DropdownMenuItem>
                                    </>
                                  ) : (
                                    <DropdownMenuItem onClick={() => handleMakeAdmin(member.id, member.memberName)}>
                                      <ShieldCheck className="mr-2 h-4 w-4" />Make Admin
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem className="text-text-error-primary" onClick={() => setRemoveTarget({ id: member.id, name: member.memberName })}>
                                    <Trash2 className="mr-2 h-4 w-4" />Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
            <Pagination page={data.page} totalPages={data.totalPages} totalCount={data.totalCount} pageSize={data.pageSize} onPageChange={handlePageChange} />
          </>
        )}

        <MemberRemovalDialog
          open={!!removeTarget}
          loading={previewLoading}
          preview={removalPreview}
          onConfirm={handleRemoveMember}
          onCancel={() => setRemoveTarget(null)}
          terminationReasons={terminationReasons}
          reasonCode={reasonCode}
          onReasonCodeChange={setReasonCode}
        />
        {/* COG (club 31598) SuperAdmin editor. Saves district number + Rotary year
            back into that member's COG membership row only — the member's own club
            keeps its own designation untouched. */}
        <Dialog open={!!cogEditTarget} onOpenChange={(o) => { if (!o) setCogEditTarget(null); }}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Set District &amp; Year</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <p className="text-sm text-text-tertiary">{cogEditTarget?.memberName}</p>
              <div className="flex flex-col gap-1.5">
                <Label>District Number<span className="text-text-error-primary ml-1">*</span></Label>
                <SearchableCombo
                  value={cogEditDistrict}
                  onChange={setCogEditDistrict}
                  options={districtNumbers.map((d) => ({ value: d, label: d }))}
                  placeholder="Select district"
                  searchPlaceholder="Type a district number…"
                  emptyText="No district found."
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Year<span className="text-text-error-primary ml-1">*</span></Label>
                <SearchableCombo
                  value={cogEditYear}
                  onChange={setCogEditYear}
                  options={rotaryYearLabels.map((y) => ({ value: y, label: y }))}
                  placeholder="Select Rotary year"
                  searchPlaceholder="Type a year…"
                  emptyText="No year found."
                />
              </div>
            </div>
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setCogEditTarget(null)} disabled={cogSaving}>Cancel</Button>
              <Button onClick={handleSaveCogDesignation} disabled={cogSaving || !cogEditDistrict || !cogEditYear}>
                {cogSaving ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {isSuperAdmin && <MemberImportDialog open={importOpen} onClose={() => setImportOpen(false)} clubId={clubId} onAdded={() => fetchMembers(1)} />}
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
        <MemberDetailDialog memberId={detailMemberId} open={detailMemberId !== null} onClose={() => setDetailMemberId(null)} />

        {adminYearTarget && (
          <AdminYearsDialog
            open
            scope={{ kind: "club", clubId }}
            memberId={adminYearTarget.id}
            memberName={adminYearTarget.name}
            scopeName={clubName}
            confirmLabel={adminYearTarget.editing ? "Save" : undefined}
            onCancel={() => setAdminYearTarget(null)}
            onConfirm={adminYearTarget.editing ? handleConfirmEditYears : handleConfirmAdminYears}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}
