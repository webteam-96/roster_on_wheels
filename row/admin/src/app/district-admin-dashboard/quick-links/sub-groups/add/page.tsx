"use client";
import RequiredNote from "@/components/form/RequiredNote";

/**
 * Sub Groups — Add form (District Admin dashboard V2).
 * ---------------------------------------------------------------------------
 * Additive port of the V1 add dialog
 *   (src/app/districts/[id]/sub-groups/page.tsx — Add/Edit dialog)
 * as a dedicated route under the DA dashboard shell.
 *
 *   - districtId from useAuth().selectedDistrictId; yearId from ?yearId=.
 *   - NO year Select — the group is created against the top-bar year.
 *   - Save / Cancel / Back honour ?returnTo=, else the Quick Links Sub Groups
 *     listing (with yearId preserved).
 *   - Navy #17458f / gold #F7A81B / slate palette.
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { SubGroupMember } from "@/types/subGroup";
import {
  createDistrictSubGroup,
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
import { SubGroupFormBody, SubGroupPageHeader } from "../SubGroupFormBody";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

export default function DistrictAdminAddSubGroupPage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");

  const fallback = withSearch("/district-admin-dashboard/quick-links/sub-groups", { yearId });
  const goBack = () => router.push(returnTo || fallback);

  const [groupName, setGroupName] = useState("");
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>(yearId ?? "");
  const [allMembers, setAllMembers] = useState<SubGroupMember[]>([]);
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // A sub-group belongs to the Rotary year picked in the form, so the gate has
  // to follow the PICKER, not the current year: switching the dropdown to a year
  // this admin holds must re-enable Create.
  // ⚠️ selectedYearId is a string. Number("") is 0, and canEditYear treats a
  // falsy year as "cannot" — which is right here, since no year is chosen yet.
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, Number(selectedYearId) || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const loadMembers = useCallback(async () => {
    if (!districtId) return;
    setLoadingMembers(true);
    try {
      const m: SubGroupMember[] = await getDistrictSubGroupMembers(districtId);
      setAllMembers(m);
    } catch { setErrorMessage("Failed to load members."); }
    finally { setLoadingMembers(false); }
  }, [districtId]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  useEffect(() => {
    (async () => {
      try {
        const y = await getRotaryYears();
        setYears(y);
        if (!selectedYearId) {
          const cur = y.find((r) => r.isCurrent);
          if (cur) setSelectedYearId(String(cur.id));
        }
      } catch {
        // silent — Year select just stays empty; save-time guard will show a message.
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // LEFT (Available): keep one row PER member-club membership so if a member
  // is in N clubs they appear N times — user can see & search each club.
  // Token-based search: "john smit" matches "John Smith"; extra spaces
  // collapsed; club name is searchable too.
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

  // RIGHT (Selected): dedupe by memberId — one row per person, with all
  // their club names joined, so selecting any one club row promotes just
  // one entry to the Selected list.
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
      await createDistrictSubGroup(districtId, {
        yearId: Number(selectedYearId),
        groupName: groupName.trim(),
        memberIds: Array.from(selectedMemberIds),
      });
      setSuccessMessage("Sub group created successfully.");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save sub group.");
      setSaving(false);
    }
  };

  if (!districtId) return null;

  return (
    <ProtectedRoute>
      {!canManage && (
        <ViewOnlyBadge editableYears={editableYears} className="mb-4" />
      )}

      <AgPage>
        <SubGroupPageHeader title="Add sub group" lead="Name the group, pick its Rotary year and tick the members who belong in it." onBack={goBack} />
        <SubGroupFormBody
            groupName={groupName} setGroupName={setGroupName} years={years}
            selectedYearId={selectedYearId} setSelectedYearId={setSelectedYearId}
            loadingMembers={loadingMembers} availableMembers={availableMembers} selectedMembers={selectedMembers}
            selectedMemberIds={selectedMemberIds} memberSearchQuery={memberSearchQuery} setMemberSearchQuery={setMemberSearchQuery}
            toggleMember={toggleMember} removeMember={removeMember} selectAllAvailable={selectAllAvailable}
            requiredNote={<RequiredNote missing={[!groupName.trim() && "Group Name", !selectedYearId && "Rotary Year", selectedMemberIds.size === 0 && "Members"]} />}
            actions={<>
              <Button variant="secondary" onClick={goBack} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave} disabled={!canManage || saving || !groupName.trim() || !selectedYearId || selectedMemberIds.size === 0}>{saving ? "Saving..." : "Create sub group"}</Button>
            </>}
          />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={goBack} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
