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
import { useSearchParams, useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { SubGroupMember, SubGroupDetail } from "@/types/subGroup";
import {
  getDistrictSubGroupDetail,
  updateDistrictSubGroup,
  getDistrictSubGroupMembers,
    getRotaryYears,
} from "@/services/api";
import { RotaryYear } from "@/types/rotaryYear";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgPage } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { SubGroupFormBody, SubGroupFormSkeleton, SubGroupPageHeader } from "../../SubGroupFormBody";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";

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
      {!loading && !canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <AgPage>
        <SubGroupPageHeader title="Edit sub group" lead="Rename the group, change its Rotary year or update who belongs in it." onBack={goBack} />
        {loading ? <SubGroupFormSkeleton /> : (
          <SubGroupFormBody
            groupName={groupName} setGroupName={setGroupName} years={years}
            selectedYearId={selectedYearId} setSelectedYearId={setSelectedYearId}
            loadingMembers={false} availableMembers={availableMembers} selectedMembers={selectedMembers}
            selectedMemberIds={selectedMemberIds} memberSearchQuery={memberSearchQuery} setMemberSearchQuery={setMemberSearchQuery}
            toggleMember={toggleMember} removeMember={removeMember} selectAllAvailable={selectAllAvailable}
            requiredNote={<RequiredNote missing={[!groupName.trim() && "Group Name", !selectedYearId && "Rotary Year", selectedMemberIds.size === 0 && "Members"]} />}
            actions={<>
              <Button variant="secondary" onClick={goBack} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={!canManage || saving || !groupName.trim() || !selectedYearId || selectedMemberIds.size === 0}>{saving ? "Saving..." : "Update sub group"}</Button>
            </>}
          />
        )}

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={goBack} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
