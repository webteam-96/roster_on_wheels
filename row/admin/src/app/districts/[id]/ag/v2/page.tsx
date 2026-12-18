"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * Assistant Governor (AG) — V2 page
 * ---------------------------------------------------------------------------
 * Ports src/app/districts/[id]/ag/page.tsx to the new dashboard palette:
 *   • Navy #17458f primary buttons + table header, gold #F7A81B underline
 *   • Slate typography, rounded-2lg white cards, slate-50 search wrapper
 *   • Every V1 feature preserved: year filter, member search, club multi-select,
 *     add/edit/delete flows, permission gating, dialogs — verbatim behaviour.
 *   • Accepts ?returnTo=… for Save/Cancel/Back to route back to the caller;
 *     falls back to /districts/{id}/dashboard.
 * V1 file remains untouched.
 * ---------------------------------------------------------------------------
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getAGs, getAGYearsWithData, getRotaryYears, getAvailableClubsForAG, saveAG, deleteAGByMember, searchMembersForAG, getDistrict, getPhotoUrl } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { ArrowLeft, Plus, Pencil, Trash2, AlertTriangle, UserCog, Search, Building2, Calendar, X } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import type { RotaryYear } from "@/types/rotaryYear";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as AgButton, ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { Select as AgSelect, SelectItem as AgSelectItem } from "@/components/base/select/select";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { cx } from "@/utils/cx";

interface AGGroup {
  memberId: number;
  memberName: string;
  mobile: string;
  email: string;
  profilePhoto: string | null;
  clubs: { id: number; clubId: number; clubName: string; clubRotaryId: string }[];
}

interface DataYear { id: number; yearLabel: string; isCurrent: boolean }

export default function AGV2Page() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/districts/${districtId}/dashboard`;

  const { isSuperAdmin, isAdmin } = useAuth();
  const canManage = isSuperAdmin || isAdmin;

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

  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, dy, allYrs] = await Promise.all([
          getDistrict(districtId), getAGYearsWithData(districtId), getRotaryYears(),
        ]);
        setDistrictName(`District ${d.districtNumber}`);
        setDataYears(dy);
        setAllYears(allYrs);
        const cy = dy.find((y) => y.isCurrent) || dy[0];
        setSelectedYearId(cy ? String(cy.id) : "");
      } catch { setErrorMessage("Failed to load data."); }
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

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
    setSearchResults([]);
    setMemberSearch("");
  };

  const clearSelectedMember = () => {
    setFormMemberId(null);
    setFormMemberName("");
    setFormMemberPhoto("");
    setFormSelectedClubIds(new Set());
    setSearchResults([]);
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

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip>{dataYears.find((y) => String(y.id) === selectedYearId) && <HeroChip>RY {dataYears.find((y) => String(y.id) === selectedYearId)?.yearLabel}</HeroChip>}</>}
          title="Assistant governors"
          lead="Who looks after which clubs this Rotary year. Each AG gets their own dashboard for the clubs listed here."
          action={
            <div className="flex flex-wrap items-end gap-2">
              <AgButtonLink href={returnTo || fallbackBack} variant="secondary" size="small">Back</AgButtonLink>
              {!loading && dataYears.length > 0 && (
                <AgSelect aria-label="Rotary year" size="sm" className="w-44" selectedKey={selectedYearId || null} onSelectionChange={(k) => { if (k != null) setSelectedYearId(String(k)); }}>
                  {dataYears.map((y) => <AgSelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (Current)" : ""}`}</AgSelectItem>)}
                </AgSelect>
              )}
              {canManage && <AgButton size="small" onClick={openAddDialog}>Add AG</AgButton>}
            </div>
          }
        >
          <HeroTile label="Assistant governors" value={loading || loadingList ? "..." : String(agList.length)} sub="assigned this year" />
          <HeroTile label="Clubs covered" value={loading || loadingList ? "..." : String(new Set(agList.flatMap((a) => a.clubs.map((c) => c.clubId))).size)} sub="have an AG" />
          <HeroTile label="Clubs per AG" value={loading || loadingList ? "..." : agList.length ? (agList.reduce((t, a) => t + a.clubs.length, 0) / agList.length).toFixed(1) : "0"} sub="on average" />
        </AgHero>

        {(loading || loadingList) && <ListSkeleton />}

        {!loading && !loadingList && agList.length === 0 && (
          <EmptyCard title="No assistant governors this year" text={canManage ? "Assign a member as AG and pick the clubs they look after. They then see those clubs on their AG dashboard." : "No assistant governors are assigned for this Rotary year."} action={canManage ? <AgButton size="small" onClick={openAddDialog}>Add AG</AgButton> : undefined} />
        )}

        {!loading && !loadingList && agList.length > 0 && (
          <AgCard>
            <AgSectionHead title="AG assignments" hint={`${agList.length} assistant governor${agList.length === 1 ? "" : "s"}`} />
            <AgTable label="Assistant governors and their clubs">
              <thead><tr><th scope="col" className={agTh}>Assistant governor</th><th scope="col" className={agTh}>Clubs</th><th scope="col" className={cx(agTh, "text-end")}>Count</th>{canManage && <th scope="col" className={cx(agTh, "text-end")}><span className="sr-only">Actions</span></th>}</tr></thead>
              <tbody>
                {agList.map((ag) => (
                  <tr key={ag.memberId}>
                    <td className={agTd}>
                      <div className="flex min-w-[220px] items-center gap-3">
                        <Avatar size="md" src={ag.profilePhoto ? getPhotoUrl(ag.profilePhoto) : undefined} alt={ag.memberName} initials={ag.memberName?.charAt(0)} />
                        <div className="min-w-0">
                          <div className="font-medium text-text-primary">{ag.memberName}</div>
                          <div className="text-caption-1-medium text-text-secondary wrap-anywhere">{[ag.mobile, ag.email].filter(Boolean).join(", ")}</div>
                        </div>
                      </div>
                    </td>
                    <td className={agTd}><div className="flex flex-wrap gap-1.5">{ag.clubs.map((c) => <Chip key={c.clubId} variant="caption" color="blue">{c.clubName}</Chip>)}</div></td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{ag.clubs.length}</td>
                    {canManage && <td className={cx(agTd, "whitespace-nowrap text-end")}><div className="inline-flex gap-1">
                      <AgButton variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label="Edit assistant governor" title="Edit" onClick={() => openEditDialog(ag)} />
                      <AgButton variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label="Delete assistant governor" title="Delete" onClick={() => setDeleteTarget(ag)} />
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </AgCard>
        )}

        {/* ── Add/Edit Dialog ───────────────────────────────────────── */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-text-primary">
                {editing ? "Edit Assistant Governor" : "Add Assistant Governor"}
              </DialogTitle>
              <DialogDescription className="text-text-secondary">
                {editing ? "Update assigned clubs." : "Search a member and assign clubs."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {/* Rotary Year (all years) */}
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm">Rotary Year *</Label>
                <Select value={formYearId} onValueChange={handleFormYearChange}>
                  <SelectTrigger className="border-border-button-default bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {allYears.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>{y.yearLabel}{y.isCurrent ? " (Current)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Member Search — hidden once selected (use the ✕ to change) */}
              {!formMemberId && (
              <div className="space-y-2">
                <Label className="text-text-secondary text-sm">Search Member *</Label>
                <div className="relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
                    <Input
                      className="pl-9 border-border-button-default bg-card focus:border-azure focus:ring-azure/20"
                      placeholder="Search by name, mobile, email..."
                      value={memberSearch}
                      onChange={(e) => handleMemberSearch(e.target.value)}
                      onFocus={() => searchResults.length > 0 && setShowSearchResults(true)}
                    />
                  </div>
                  {showSearchResults && searchResults.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-card border border-border-button-default rounded-md max-h-48 overflow-y-auto">
                      {searchResults.map((r: any) => (
                        <div
                          key={r.memberId}
                          className={`px-3 py-2 flex items-center gap-2 border-b border-separator-border last:border-b-0 ${r.ineligibleReason ? "opacity-70 cursor-not-allowed bg-status-rose-background/40" : "hover:bg-background-primary-hover cursor-pointer"}`}
                          onClick={() => { if (!r.ineligibleReason) selectMember(r); }}
                          title={r.ineligibleReason || undefined}
                        >
                          {r.profilePhoto ? (
                            <img src={getPhotoUrl(r.profilePhoto)} alt="" className="rounded-full object-cover w-7 h-7 ring-1 ring-slate-200" />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-background-secondary-default flex items-center justify-center text-xs font-semibold text-text-secondary">
                              {r.name?.charAt(0)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-text-primary">{r.name}</p>
                            <p className="text-xs text-text-secondary">{r.mobile} | {r.clubName}</p>
                            {r.ineligibleReason && (
                              <p className="text-xs text-status-rose-text font-medium flex items-center gap-1"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> {r.ineligibleReason}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {showSearchResults && memberSearch.length >= 2 && searchResults.length === 0 && !searchLoading && (
                    <p className="text-sm text-status-yellow-text mt-1">No members found.</p>
                  )}
                </div>
              </div>
              )}

              {/* Selected Member — with a ✕ to remove and search again */}
              {formMemberId && (
                <div className="flex items-center gap-3 p-3 bg-status-lime-background border border-status-lime-background rounded-lg">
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
                    <p className="text-xs text-status-lime-text">Selected as Assistant Governor</p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedMember}
                    title="Remove & search again"
                    aria-label="Remove selected member"
                    className="ml-auto shrink-0 text-status-lime-text hover:text-status-rose-text hover:bg-status-rose-background rounded-full p-1.5 transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Club Selection */}
              {formMemberId && (
                <div className="space-y-2">
                  <Label className="text-text-secondary text-sm">
                    Assign Clubs * ({formSelectedClubIds.size} selected)
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
                    <Input
                      className="pl-9 border-border-button-default bg-card focus:border-azure focus:ring-azure/20"
                      placeholder="Search clubs..."
                      value={clubSearchQuery}
                      onChange={(e) => setClubSearchQuery(e.target.value)}
                    />
                  </div>
                  {loadingClubs && <div className="flex justify-center py-4"><RotaryLoader size="sm" /></div>}
                  {!loadingClubs && (
                    <div className="border border-border-button-default rounded-md max-h-60 overflow-y-auto bg-card">
                      {filteredClubs.length === 0 ? (
                        <p className="p-3 text-sm text-text-secondary text-center">No available clubs.</p>
                      ) : (
                        filteredClubs.map((c: any) => (
                          <div
                            key={c.id}
                            className={`flex items-center gap-3 px-3 py-2 cursor-pointer border-b border-separator-border last:border-b-0 transition-colors ${
                              formSelectedClubIds.has(c.id)
                                ? "bg-azure/5 hover:bg-azure/10"
                                : "hover:bg-background-primary-hover"
                            }`}
                            onClick={() => toggleClub(c.id)}
                          >
                            <Checkbox
                              checked={formSelectedClubIds.has(c.id)}
                              className="border-border-button-default data-[state=checked]:bg-azure data-[state=checked]:border-azure"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-text-primary truncate">{c.clubName}</p>
                              {c.clubRotaryId && <p className="text-xs text-text-secondary">{c.clubRotaryId}</p>}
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
                className="border-border-button-default text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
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
              <DialogTitle className="flex items-center gap-2 text-text-primary">
                <AlertTriangle className="h-5 w-5 text-status-rose-text" />Remove Assistant Governor
              </DialogTitle>
              <DialogDescription className="text-text-secondary">
                Remove {deleteTarget?.memberName} as Assistant Governor? All club assignments will be removed and a removal email will be sent.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="border-border-button-default text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
              >
                Cancel
              </Button>
              <Button
                className="bg-button-danger hover:bg-button-danger text-white"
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
      </AgPage>
    </ProtectedRoute>
  );
}
