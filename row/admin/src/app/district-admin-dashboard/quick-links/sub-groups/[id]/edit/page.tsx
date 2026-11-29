"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * Sub Groups — Edit form (District Admin dashboard V2).
 * ---------------------------------------------------------------------------
 * Additive port of the V1 edit dialog
 *   (src/app/districts/[id]/sub-groups/page.tsx — Add/Edit dialog)
 * as a dedicated route under the DA dashboard shell.
 *
 *   - districtId from useAuth().selectedDistrictId; sub-group id from route.
 *   - Record is preloaded via getDistrictSubGroupDetail.
 *   - NO year Select — on save the record keeps its OWN year (detail.yearId),
 *     not the top-bar year (moving a group across years is out of scope).
 *   - Save / Cancel / Back honour ?returnTo=, else the Quick Links Sub Groups
 *     listing (with yearId preserved).
 *   - Navy #17458f / gold #F7A81B / slate palette.
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter, useSearchParams, useParams } from "next/navigation";
import Image from "next/image";
import { SubGroupMember, SubGroupDetail } from "@/types/subGroup";
import {
  getDistrictSubGroupDetail,
  updateDistrictSubGroup,
  getDistrictSubGroupMembers,
  getPhotoUrl,
  getRotaryYears,
} from "@/services/api";
import { RotaryYear } from "@/types/rotaryYear";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ArrowLeft, Search, X, User } from "@/components/icons";
import { ListPageSkeleton } from "@/components/row/AppKit";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

export default function DistrictAdminEditSubGroupPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const params = useParams();
  const subGroupId = Number(params.id);
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");

  const fallback = withSearch("/district-admin-dashboard/quick-links/sub-groups", { yearId });
  const goBack = () => router.push(returnTo || fallback);

  const [groupName, setGroupName] = useState("");
  const [dataYearId, setDataYearId] = useState<number | null>(null);
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [allMembers, setAllMembers] = useState<SubGroupMember[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // A sub-group belongs to a Rotary year, and this form can MOVE it to another
  // one — so both ends have to be the admin's: the year it is in now
  // (dataYearId) and the year the picker is on. The server checks the same two
  // (DistrictModulesController.UpdateDistrictSubGroup); checking one end here
  // would offer a save it refuses.
  // ⚠️ selectedYearId is a string; Number("") is 0, which reads as "no year".
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin)
    && canEditYear(rights, dataYearId ?? undefined, isSuperAdmin)
    && canEditYear(rights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const loadData = useCallback(async () => {
    if (!districtId || !subGroupId) return;
    setLoading(true);
    try {
      const [members, detail] = await Promise.all([
        getDistrictSubGroupMembers(districtId) as Promise<SubGroupMember[]>,
        getDistrictSubGroupDetail(districtId, subGroupId) as Promise<SubGroupDetail>,
      ]);
      setAllMembers(members);
      setGroupName(detail.groupName);
      setDataYearId(detail.yearId);
      setSelectedYearId(String(detail.yearId));
      setSelectedMemberIds(new Set(detail.members.map((m) => m.memberId)));
    } catch { setErrorMessage("Failed to load sub group."); }
    finally { setLoading(false); }
  }, [districtId, subGroupId]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    (async () => {
      try { setYears(await getRotaryYears()); } catch { /* silent */ }
    })();
  }, []);

  // LEFT (Available): one row PER member-club membership so a member in N
  // clubs shows N rows on the left. Token-based AND-match search across name
  // / mobile / email / clubName; whitespace-tolerant.
  const availableMembers = useMemo(() => {
    const available = allMembers.filter((m) => !selectedMemberIds.has(m.memberId));
    const raw = memberSearchQuery.trim().toLowerCase();
    if (!raw) return available;
    const tokens = raw.split(/\s+/).filter(Boolean);
    return available.filter((m) => {
      const hay = [m.memberName, m.mobileNumber, m.email, m.clubName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .replace(/\s+/g, " ");
      return tokens.every((t) => hay.includes(t));
    });
  }, [allMembers, selectedMemberIds, memberSearchQuery]);

  // RIGHT (Selected): dedupe by memberId — selecting any club row for a
  // person promotes just ONE entry to the Selected list.
  const selectedMembers = useMemo(() => {
    const map = new Map<number, SubGroupMember & { clubNames: string[] }>();
    for (const m of allMembers) {
      if (!selectedMemberIds.has(m.memberId)) continue;
      const existing = map.get(m.memberId);
      if (existing) {
        if (m.clubName && !existing.clubNames.includes(m.clubName)) existing.clubNames.push(m.clubName);
      } else {
        map.set(m.memberId, { ...m, clubNames: m.clubName ? [m.clubName] : [] });
      }
    }
    return Array.from(map.values());
  }, [allMembers, selectedMemberIds]);

  const toggleMember = (memberId: number) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) next.delete(memberId); else next.add(memberId);
      return next;
    });
  };
  const removeMember = (memberId: number) => {
    setSelectedMemberIds((prev) => { const next = new Set(prev); next.delete(memberId); return next; });
  };
  const selectAllAvailable = (checked: boolean) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (checked) availableMembers.forEach((m) => next.add(m.memberId));
      else availableMembers.forEach((m) => next.delete(m.memberId));
      return next;
    });
  };

  const handleSave = async () => {
    if (!groupName.trim()) { setErrorMessage("Please enter a group name."); return; }
    if (!selectedYearId) { setErrorMessage("Please select a Rotary year."); return; }
    if (selectedMemberIds.size === 0) { setErrorMessage("Please select at least one member."); return; }
    setSaving(true);
    try {
      await updateDistrictSubGroup(districtId, subGroupId, {
        yearId: Number(selectedYearId),
        groupName: groupName.trim(),
        memberIds: Array.from(selectedMemberIds),
      });
      setSuccessMessage("Sub group updated successfully.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save sub group.");
      setSaving(false);
    }
  };

  if (!districtId) return null;

  return (
    <ProtectedRoute>
      {/* Not while loading — dataYearId is still null then, which would flash
          "view only" at an admin who turns out to hold the year. */}
      {!loading && !canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <div className="space-y-6">
        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={goBack}
            className="border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">Edit Sub Group</h2>
            <div className="h-0.5 w-16 bg-marigold rounded mt-1.5" />
            <p className="text-sm text-slate-500 mt-1.5">Update the group name and manage members</p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20"><ListPageSkeleton /></div>
        ) : (
          <div className="rounded-2xl border border-slate-200 shadow-sm bg-card p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-700 text-sm font-medium">Group Name *</Label>
                <Input
                  className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                  placeholder="Enter group name"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-700 text-sm font-medium">Rotary Year *</Label>
                <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                  <SelectTrigger className="border-slate-200 bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {years.map((y) => (
                      <SelectItem key={y.id} value={String(y.id)}>
                        {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-700 text-sm font-medium">Members *</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Available */}
                <div className="border border-slate-200 rounded-md flex flex-col overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-slate-700">Available Members</span>
                      <span className="text-xs text-slate-500">{availableMembers.length} available</span>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        placeholder="Search..."
                        value={memberSearchQuery}
                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                        className="pl-8 h-8 text-sm border-slate-200 bg-card focus:border-azure focus:ring-azure/20"
                      />
                      {memberSearchQuery && (
                        <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-5 w-5" onClick={() => setMemberSearchQuery("")}>
                          <X className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {availableMembers.length > 0 && (
                    <div className="px-3 py-1.5 border-b border-slate-200 flex items-center gap-2">
                      <Checkbox
                        id="selectAll"
                        checked={availableMembers.length > 0 && availableMembers.every((m) => selectedMemberIds.has(m.memberId))}
                        onCheckedChange={(checked) => selectAllAvailable(!!checked)}
                      />
                      <label htmlFor="selectAll" className="text-xs font-medium cursor-pointer text-slate-600">
                        Select All ({availableMembers.length})
                      </label>
                    </div>
                  )}
                  <div className="flex-1 overflow-y-auto max-h-[320px]">
                    {availableMembers.length === 0 ? (
                      <div className="flex items-center justify-center py-8 text-sm text-slate-500">
                        {memberSearchQuery ? "No members match search" : "No available members"}
                      </div>
                    ) : (
                      availableMembers.map((member, idx) => {
                        const photoUrl = getPhotoUrl(member.profilePhotoPath);
                        return (
                          <div
                            key={`${member.memberId}-${member.clubName ?? "_"}-${idx}`}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 transition-colors cursor-pointer border-b border-slate-100 last:border-b-0"
                            onClick={() => toggleMember(member.memberId)}
                          >
                            <Checkbox
                              checked={selectedMemberIds.has(member.memberId)}
                              onCheckedChange={() => toggleMember(member.memberId)}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <div className="relative h-7 w-7 flex-shrink-0 overflow-hidden rounded-full bg-slate-100">
                              {photoUrl ? (
                                <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-azure/10 text-ink">
                                  <User className="h-3.5 w-3.5" />
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">{member.memberName}</p>
                              <p className="text-xs text-slate-500 truncate">
                                {[member.clubName, member.mobileNumber, member.email].filter(Boolean).join(" | ") || "–"}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Selected */}
                <div className="border border-slate-200 rounded-md flex flex-col overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-700">Selected Members</span>
                    <Badge variant="outline" className="text-xs border-slate-200 bg-card text-slate-700">{selectedMemberIds.size} selected</Badge>
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-[366px]">
                    {selectedMembers.length === 0 ? (
                      <div className="flex items-center justify-center py-8 text-sm text-slate-500">No members selected</div>
                    ) : (
                      selectedMembers.map((member) => {
                        const photoUrl = getPhotoUrl(member.profilePhotoPath);
                        return (
                          <div key={member.memberId} className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 last:border-b-0">
                            <div className="relative h-7 w-7 flex-shrink-0 overflow-hidden rounded-full bg-slate-100">
                              {photoUrl ? (
                                <Image src={photoUrl} alt={member.memberName} fill className="object-cover" unoptimized />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-azure/10 text-ink">
                                  <User className="h-3.5 w-3.5" />
                                </div>
                              )}
                            </div>
                            <span className="text-sm font-medium flex-1 truncate text-slate-800">{member.memberName}</span>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400 hover:text-red-600" onClick={() => removeMember(member.memberId)}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            <RequiredNote missing={[!groupName.trim() && "Group Name", !selectedYearId && "Rotary Year", selectedMemberIds.size === 0 && "Members"]} />
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button variant="outline" onClick={goBack} disabled={saving} className="border-slate-200 text-slate-700 hover:bg-slate-50">
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={!canManage || saving || !groupName.trim() || !selectedYearId || selectedMemberIds.size === 0}
                className="bg-azure hover:bg-mint-ink text-white disabled:bg-slate-300 disabled:text-slate-500"
              >
                {saving ? "Saving..." : "Update"}
              </Button>
            </div>
          </div>
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={goBack} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
