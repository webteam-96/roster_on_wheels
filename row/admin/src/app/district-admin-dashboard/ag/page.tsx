"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * Assistant Governor (AG) — District Admin Dashboard route
 * ---------------------------------------------------------------------------
 * Mirror of src/app/districts/[id]/ag/v2/page.tsx (READ-ONLY source) rendered
 * inside the DA dashboard navy sidebar shell.
 *
 * Differences vs the V2 source:
 *   • districtId comes from AuthContext (selectedDistrictId) — NOT from
 *     useParams — because this route has no [id] segment.
 *   • Back button falls back to /district-admin-dashboard/membership when
 *     no ?returnTo= is supplied. ?returnTo= is still honoured verbatim.
 *
 * Everything else is preserved verbatim: year filter (data-only years for
 * listing, all years for form), 400ms debounced member search, edit-mode
 * force-include of assigned clubs, club-search filter, save reconciliation,
 * deleteAGByMember with year, permission gating (SA || Admin), palette
 * (#17458f navy, #F7A81B gold, slate typography), rounded-2xl cards, all
 * dialogs and alerts.
 * ---------------------------------------------------------------------------
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  getAGs, getAGYearsWithData, getRotaryYears, getAvailableClubsForAG, saveAG,
  deleteAGByMember,
  searchMembersForAG, getDistrict, getPhotoUrl,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { ArrowLeft, Plus, Pencil, Trash2, AlertTriangle, UserCog, Search, Building2, Calendar } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import DistrictMembershipTabBar from "@/components/dashboard/DistrictMembershipTabBar";
import type { RotaryYear } from "@/types/rotaryYear";
import { SkeletonRows } from "@/components/row/AppKit";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgProgress } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Button as BoardButton } from "@/components/base/buttons/button";

interface AGGroup {
  memberId: number;
  memberName: string;
  mobile: string;
  email: string;
  profilePhoto: string | null;
  clubs: { id: number; clubId: number; clubName: string; clubRotaryId: string }[];
}

interface DataYear { id: number; yearLabel: string; isCurrent: boolean }

export default function DistrictAdminAGPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Shown as a tab inside Membership: Membership's hero already leads the page.
  const embedded = usePathname().startsWith("/district-admin-dashboard/membership");
  const returnTo = searchParams.get("returnTo");
  const fallbackBack = "/district-admin-dashboard/membership";
  const goBack = () => router.push(returnTo || fallbackBack);

  const { isSuperAdmin, isAdmin, selectedDistrictId, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const { overview } = useDistrictAdminCache();

  const [districtName, setDistrictName] = useState("");
  const [agList, setAgList] = useState<AGGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingList, setLoadingList] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Years: listing filter shows only years that HAVE data; the add/edit dialog shows ALL years.
  const [dataYears, setDataYears] = useState<DataYear[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");

  // An AG assignment belongs to a Rotary year, and this page has its own year
  // selector, so that year decides.
  const { years: rotaryYears, currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const currentYearId = allYears.find((y) => y.isCurrent)?.id;

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AGGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AGGroup | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form
  const [formYearId, setFormYearId] = useState<string>("");
  const [formMemberId, setFormMemberId] = useState<number | null>(null);
  const [formMemberName, setFormMemberName] = useState("");
  const [formMemberPhoto, setFormMemberPhoto] = useState("");
  const [formSelectedClubIds, setFormSelectedClubIds] = useState<Set<number>>(new Set());
  const [availableClubs, setAvailableClubs] = useState<any[]>([]);
  const [loadingClubs, setLoadingClubs] = useState(false);
  const [clubSearchQuery, setClubSearchQuery] = useState("");

  // Member search
  const [memberSearch, setMemberSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchTimeout = useRef<any>(null);

  // Global year filter — the top-bar (?yearId=) is the ONLY year source
  // for this page. Whatever year is in the URL wins; we don't filter it
  // against the "years-with-data" list because the user should see an
  // empty state when picking a year that has no AGs yet.
  const urlYearId = searchParams.get("yearId");

  useEffect(() => {
    if (!districtId) return;
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, dy, allYrs] = await Promise.all([
          getDistrict(districtId), getAGYearsWithData(districtId), getRotaryYears(),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setDataYears(dy);
        setAllYears(allYrs);
        // Trust the URL. If no URL yearId, fall back to current RY, then
        // first year with AG data.
        if (urlYearId) {
          setSelectedYearId(urlYearId);
        } else {
          const cy = allYrs.find((y: any) => y.isCurrent) || dy.find((y) => y.isCurrent) || dy[0];
          setSelectedYearId(cy ? String(cy.id) : "");
        }
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

  // React to top-bar year changes. Always take the URL yearId — no
  // dataYears gating; empty state is fine.
  useEffect(() => {
    if (!urlYearId) return;
    if (urlYearId !== selectedYearId) setSelectedYearId(urlYearId);
  }, [urlYearId, selectedYearId]);

  const groupAGs = (data: any[]) => {
    const map = new Map<number, AGGroup>();
    for (const row of data) {
      if (!map.has(row.memberId)) {
        map.set(row.memberId, {
          memberId: row.memberId,
          memberName: row.memberName,
          mobile: row.mobile,
          email: row.email,
          profilePhoto: row.profilePhoto,
          clubs: [],
        });
      }
      map.get(row.memberId)!.clubs.push({
        id: row.id,
        clubId: row.clubId,
        clubName: row.clubName,
        clubRotaryId: row.clubRotaryId,
      });
    }
    setAgList(Array.from(map.values()));
  };

  const fetchAGs = useCallback(async (yearId: number) => {
    if (!districtId) return;
    setLoadingList(true);
    try {
      const data = await getAGs(districtId, yearId);
      groupAGs(data);
    } catch { setErrorMessage("Failed to load data."); }
    finally { setLoadingList(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchAGs(Number(selectedYearId));
    else setAgList([]);
  }, [selectedYearId, fetchAGs]);

  // Reconcile the listing year list + selection after a save/delete (a year may have just
  // gained its first record, or lost its last one). preferYearId selects that year if it has data.
  const reconcileAfterChange = async (preferYearId?: number) => {
    let dy: DataYear[] = [];
    try { dy = await getAGYearsWithData(districtId); } catch { return; }
    setDataYears(dy);
    if (preferYearId && dy.find((y) => y.id === preferYearId)) {
      if (String(preferYearId) === selectedYearId) fetchAGs(preferYearId);
      else setSelectedYearId(String(preferYearId));
      return;
    }
    if (dy.find((y) => String(y.id) === selectedYearId)) { fetchAGs(Number(selectedYearId)); return; }
    const cy = dy.find((y) => y.isCurrent) || dy[0];
    if (cy) setSelectedYearId(String(cy.id));
    else { setSelectedYearId(""); setAgList([]); }
  };

  // Member search (year-scoped — excludes members already AG in the selected form year)
  const handleMemberSearch = (val: string) => {
    setMemberSearch(val);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (val.length < 2) { setSearchResults([]); setShowSearchResults(false); return; }
    setSearchLoading(true);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchMembersForAG(districtId, val, formYearId ? Number(formYearId) : undefined);
        setSearchResults(results);
        setShowSearchResults(true);
      } catch { setSearchResults([]); }
      finally { setSearchLoading(false); }
    }, 400);
  };

  const selectMember = (m: any) => {
    setFormMemberId(m.memberId);
    setFormMemberName(m.name);
    setFormMemberPhoto(m.profilePhoto || "");
    setShowSearchResults(false);
    setMemberSearch("");
  };

  // Available clubs are year-scoped — (re)load whenever the dialog opens, the member changes,
  // or the chosen year changes. Assigned clubs (edit mode) are force-included so they stay visible.
  useEffect(() => {
    if (!dialogOpen || !formMemberId || !formYearId) return;
    let cancelled = false;
    (async () => {
      setLoadingClubs(true);
      try {
        const available = await getAvailableClubsForAG(districtId, editing ? editing.memberId : undefined, Number(formYearId));
        const allClubs = [...available];
        if (editing) {
          for (const c of editing.clubs) {
            if (!allClubs.find((ac: any) => ac.id === c.clubId)) {
              allClubs.push({ id: c.clubId, clubName: c.clubName, clubRotaryId: c.clubRotaryId });
            }
          }
        }
        allClubs.sort((a: any, b: any) => a.clubName.localeCompare(b.clubName));
        if (!cancelled) setAvailableClubs(allClubs);
      } catch { if (!cancelled) setAvailableClubs([]); }
      finally { if (!cancelled) setLoadingClubs(false); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogOpen, formMemberId, formYearId]);

  const openAddDialog = () => {
    setEditing(null);
    setFormMemberId(null);
    setFormMemberName("");
    setFormMemberPhoto("");
    setFormSelectedClubIds(new Set());
    setAvailableClubs([]);
    setMemberSearch("");
    setSearchResults([]);
    setShowSearchResults(false);
    setClubSearchQuery("");
    // Add always defaults to the CURRENT year, regardless of which year the listing is filtered to.
    setFormYearId(currentYearId ? String(currentYearId) : (selectedYearId || (allYears[0] ? String(allYears[0].id) : "")));
    setDialogOpen(true);
  };

  const openEditDialog = (ag: AGGroup) => {
    setEditing(ag);
    setFormMemberId(ag.memberId);
    setFormMemberName(ag.memberName);
    setFormMemberPhoto(ag.profilePhoto || "");
    setFormSelectedClubIds(new Set(ag.clubs.map((c) => c.clubId)));
    setClubSearchQuery("");
    setMemberSearch("");
    setSearchResults([]);
    setShowSearchResults(false);
    setAvailableClubs([]);
    setFormYearId(selectedYearId);
    setDialogOpen(true);
  };

  // Clubs are year-specific, so clear the selection whenever the user switches year.
  const handleFormYearChange = (v: string) => {
    setFormYearId(v);
    setFormSelectedClubIds(new Set());
  };

  const toggleClub = (clubId: number) => {
    setFormSelectedClubIds((prev) => {
      const next = new Set(prev);
      if (next.has(clubId)) next.delete(clubId);
      else next.add(clubId);
      return next;
    });
  };

  const handleSave = async () => {
    if (!formYearId) { setErrorMessage("Select a year."); return; }
    if (!formMemberId) { setErrorMessage("Select a member."); return; }
    if (formSelectedClubIds.size === 0) { setErrorMessage("Select at least one club."); return; }
    setSaving(true);
    try {
      await saveAG(districtId, {
        memberId: formMemberId,
        clubIds: Array.from(formSelectedClubIds),
        oldMemberId: editing ? editing.memberId : undefined,
        yearId: Number(formYearId),
      });
      setDialogOpen(false);
      setSuccessMessage(editing ? "Assistant Governor updated." : "Assistant Governor added.");
      await reconcileAfterChange(Number(formYearId));
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save.");
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAGByMember(districtId, deleteTarget.memberId, selectedYearId ? Number(selectedYearId) : undefined);
      setDeleteTarget(null);
      setSuccessMessage("Assistant Governor removed.");
      await reconcileAfterChange();
    } catch { setDeleteTarget(null); setErrorMessage("Failed to delete."); }
    finally { setDeleting(false); }
  };

  const filteredClubs = clubSearchQuery
    ? availableClubs.filter((c: any) => c.clubName.toLowerCase().includes(clubSearchQuery.toLowerCase()) || c.clubRotaryId?.toLowerCase().includes(clubSearchQuery.toLowerCase()))
    : availableClubs;

  if (!districtId) return null;
  const coveredClubs = new Set(agList.flatMap((g) => g.clubs.map((c) => c.clubId))).size;
  const districtClubs = overview?.totalClubs ?? 0;

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <div className="flex flex-col gap-5">
        <DistrictMembershipTabBar />
        {embedded ? (canManage && <div className="flex justify-end"><BoardButton size="medium" leadingIcon={Plus} onClick={openAddDialog}>Add AG</BoardButton></div>) : (
        <AgHero
          chips={<>
            {overview?.district?.yearLabel && <HeroChip dot="#5EEAD4">RY {overview.district.yearLabel}</HeroChip>}
            {districtName && <HeroChip>{districtName}</HeroChip>}
          </>}
          title="Assistant Governors"
          lead="Who looks after which clubs this Rotary year. Each AG card lists the clubs assigned to them."
          action={canManage ? <BoardButton size="medium" variant="secondary" leadingIcon={Plus} onClick={openAddDialog}>Add AG</BoardButton> : undefined}
        >
          <HeroTile label="Assistant Governors" value={loading || loadingList ? "–" : fmtInt(agList.length)} sub="For the year in the top bar" />
          <HeroTile
            label="Clubs covered"
            value={loading || loadingList ? "–" : fmtInt(coveredClubs)}
            sub={districtClubs > 0 ? (
              <span className="flex flex-col gap-2">
                <span>of {fmtInt(districtClubs)} clubs in the district</span>
                <AgProgress dark value={(coveredClubs / districtClubs) * 100} label="Clubs with an assistant governor" />
              </span>
            ) : undefined}
          />
          <HeroTile label="Clubs per AG" value={agList.length ? (coveredClubs / agList.length).toFixed(1) : "–"} sub="Average load" />
        </AgHero>
        )}

        {(loading || loadingList) && <SkeletonRows />}

        {!loading && !loadingList && agList.length === 0 && (
          <AgCard>
            <div className="flex flex-col items-start gap-3 rounded-2lg bg-background-secondary-default p-6">
              <p className="m-0 text-headline-semibold text-text-primary">No assistant governors yet</p>
              <p className="m-0 max-w-[560px] text-body-regular text-text-secondary">
                Assistant governors support a group of clubs on behalf of the district. Once assigned, each one shows here with their clubs.
              </p>
              {canManage && <BoardButton size="medium" leadingIcon={Plus} onClick={openAddDialog}>Add AG</BoardButton>}
            </div>
          </AgCard>
        )}

        {!loading && !loadingList && agList.length > 0 && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {agList.map((ag) => (
              <AgCard key={ag.memberId}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      size="lg"
                      color="blue"
                      src={ag.profilePhoto ? getPhotoUrl(ag.profilePhoto) || undefined : undefined}
                      alt=""
                      initials={ag.memberName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <p className="m-0 truncate text-headline-semibold text-text-primary">{ag.memberName}</p>
                      <p className="m-0 truncate text-body-2-medium text-text-secondary">{[ag.mobile, ag.email].filter(Boolean).join(" · ") || "No contact details"}</p>
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 items-center gap-1">
                      <BoardButton variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit ${ag.memberName}`} onClick={() => openEditDialog(ag)} />
                      <BoardButton variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Remove ${ag.memberName}`} onClick={() => setDeleteTarget(ag)} />
                    </div>
                  )}
                </div>
                <div className="mt-4 border-t border-separator-border pt-4">
                  <p className="m-0 mb-2 text-body-2-medium text-text-secondary">{ag.clubs.length} club{ag.clubs.length === 1 ? "" : "s"}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ag.clubs.map((c) => <Chip key={c.clubId} variant="subtle" color="gray">{c.clubName}</Chip>)}
                  </div>
                </div>
              </AgCard>
            ))}
          </div>
        )}

        {/* ── Add/Edit Dialog ───────────────────────────────────────── */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-slate-800">
                {editing ? "Edit Assistant Governor" : "Add Assistant Governor"}
              </DialogTitle>
              <DialogDescription className="text-slate-500">
                {editing ? "Update assigned clubs." : "Search a member and assign clubs."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {/* Rotary Year (all years) */}
              <div className="space-y-2">
                <Label className="text-slate-600 text-sm">Rotary Year *</Label>
                <Select value={formYearId} onValueChange={handleFormYearChange}>
                  <SelectTrigger className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {allYears.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Member Search */}
              <div className="space-y-2">
                <Label className="text-slate-600 text-sm">Search Member *</Label>
                <div className="relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      className="pl-9 border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                      placeholder="Search by name, mobile, email..."
                      value={memberSearch}
                      onChange={(e) => handleMemberSearch(e.target.value)}
                      onFocus={() => searchResults.length > 0 && setShowSearchResults(true)}
                    />
                  </div>
                  {showSearchResults && searchResults.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-card border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto">
                      {searchResults.map((r: any) => (
                        <div
                          key={r.memberId}
                          className="px-3 py-2 hover:bg-slate-50 cursor-pointer flex items-center gap-2 border-b border-slate-100 last:border-b-0"
                          onClick={() => selectMember(r)}
                        >
                          {r.profilePhoto ? (
                            <img src={getPhotoUrl(r.profilePhoto)} alt="" className="rounded-full object-cover w-7 h-7 ring-1 ring-slate-200" />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600">
                              {r.name?.charAt(0)}
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-medium text-slate-800">{r.name}</p>
                            <p className="text-xs text-slate-500">{r.mobile} | {r.clubName}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {showSearchResults && memberSearch.length >= 2 && searchResults.length === 0 && !searchLoading && (
                    <p className="text-sm text-amber-600 mt-1">No members found.</p>
                  )}
                </div>
              </div>

              {/* Selected Member */}
              {formMemberId && (
                <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  {formMemberPhoto ? (
                    <img src={getPhotoUrl(formMemberPhoto)} alt="" className="w-9 h-9 rounded-full object-cover ring-1 ring-emerald-200" />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white"
                      style={{ backgroundColor: "#17458f" }}
                    >
                      {formMemberName?.charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="font-medium text-sm text-emerald-800">{formMemberName}</p>
                    <p className="text-xs text-emerald-600">Selected as Assistant Governor</p>
                  </div>
                </div>
              )}

              {/* Club Selection */}
              {formMemberId && (
                <div className="space-y-2">
                  <Label className="text-slate-600 text-sm">
                    Assign Clubs * ({formSelectedClubIds.size} selected)
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      className="pl-9 border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                      placeholder="Search clubs..."
                      value={clubSearchQuery}
                      onChange={(e) => setClubSearchQuery(e.target.value)}
                    />
                  </div>
                  {loadingClubs && <div className="flex justify-center py-4"><RotaryLoader size="sm" /></div>}
                  {!loadingClubs && (
                    <div className="border border-slate-200 rounded-md max-h-60 overflow-y-auto bg-card">
                      {filteredClubs.length === 0 ? (
                        <p className="p-3 text-sm text-slate-500 text-center">No available clubs.</p>
                      ) : (
                        filteredClubs.map((c: any) => (
                          <div
                            key={c.id}
                            className={`flex items-center gap-3 px-3 py-2 cursor-pointer border-b border-slate-100 last:border-b-0 transition-colors ${
                              formSelectedClubIds.has(c.id)
                                ? "bg-azure/5 hover:bg-azure/10"
                                : "hover:bg-slate-50"
                            }`}
                            onClick={() => toggleClub(c.id)}
                          >
                            <Checkbox
                              checked={formSelectedClubIds.has(c.id)}
                              className="border-slate-300 data-[state=checked]:bg-azure data-[state=checked]:border-azure"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">{c.clubName}</p>
                              {c.clubRotaryId && <p className="text-xs text-slate-500">{c.clubRotaryId}</p>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            <RequiredNote missing={[!formYearId && "Rotary Year", !formMemberId && "Member", formSelectedClubIds.size === 0 && "Assign Clubs"]} />
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
                className="border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || !formYearId || !formMemberId || formSelectedClubIds.size === 0}
                className="bg-azure hover:bg-mint-ink text-white"
              >
                {saving ? "Saving..." : editing ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Delete confirmation ───────────────────────────────────── */}
        <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o && !deleting) setDeleteTarget(null); }}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-slate-800">
                <AlertTriangle className="h-5 w-5 text-red-500" />Remove Assistant Governor
              </DialogTitle>
              <DialogDescription className="text-slate-500">
                Remove {deleteTarget?.memberName} as Assistant Governor? All club assignments will be removed and a removal email will be sent.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800"
              >
                Cancel
              </Button>
              <Button
                className="bg-red-600 hover:bg-red-700 text-white"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? <><RotaryLoader size="sm" /><span className="ml-2">Removing...</span></> : "Remove"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
