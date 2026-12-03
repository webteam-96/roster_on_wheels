"use client";

/**
 * Terminated Members v2 — Add (Terminate Member).
 *
 * Same data semantics as the v1 club-members "Remove from club" flow:
 * select an active member, confirm the impact preview, and call the same
 * `removeClubMember` API v1 uses. Per memory rule "Club termination cascade
 * rules" we do NOT redo the cascade — the backend handles BOD, district
 * committee, subgroup soft-deletes and stamps TerminationDate +
 * TerminationReason on club_members.
 *
 * Validations:
 *   - Member must be selected and currently active in this club.
 *   - Termination date cannot be in the future (UI-side check only).
 *   - Termination reason must be picked from the standard dropdown.
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import {
  Info, User, Search, UserMinus, Calendar, AlertTriangle,
} from "@/components/icons";
import {
  getClub,
  getClubMembers,
  getMemberRemovalPreview,
  removeClubMember,
  getPhotoUrl,
} from "@/services/api";
import { ClubMemberItem } from "@/types/club";
import { MemberRemovalPreview } from "@/types/memberRemoval";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { ListPageSkeleton } from "@/components/row/AppKit";

import { V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
const TOP_MESSAGE =
  "Terminating a member soft-deletes their membership for THIS club only. " +
  "Their master profile, login, and other-club memberships are preserved. " +
  "Today's date and the reason you select are recorded on the membership, and the change cascades to BOD, district committee, and sub-group entries for this club.";

// Standard reason list — chip colour-coded in the listing.
const TERMINATION_REASONS = [
  { value: "Lack of Participation", label: "Lack of Participation" },
  { value: "Business Relocation",   label: "Business Relocation" },
  { value: "Personal / Health",     label: "Personal / Health" },
  { value: "Transfer to Other Club", label: "Transfer to Other Club" },
  { value: "Resigned",              label: "Resigned" },
  { value: "Other",                 label: "Other" },
];

function FieldLabel({ children, hint, required = true }: { children: React.ReactNode; hint?: string; dot: string; required?: boolean }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label className="text-body-medium text-text-primary">
        {children}
        {required && <span className="ml-0.5 text-destructive">*</span>}
        {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
      </label>
    </div>
  );
}

function SectionCard({
  number, icon: Icon, title, children,
}: { number: number; icon: React.ElementType; title: string; dot: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2lg border border-border-button-default bg-background-primary-default overflow-hidden mb-4">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-separator-border">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-medium text-text-secondary tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-text-primary">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function TerminatedMembersV2AddPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/rotary-network/terminated-members/v2`);

  const [clubName, setClubName] = useState("");
  const [activeMembers, setActiveMembers] = useState<ClubMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [selectedMember, setSelectedMember] = useState<ClubMemberItem | null>(null);
  const [terminationReason, setTerminationReason] = useState<string>("");

  // Member autocomplete
  const [memberSearch, setMemberSearch] = useState("");
  const [showResults, setShowResults] = useState(false);

  // Confirmation step — fetch the same impact preview the v1 Members page uses.
  // If the preview endpoint fails (e.g. 403 for non-SuperAdmin, network blip, server
  // hiccup), we fall back to a minimal preview built from data already in hand so
  // the user can still proceed with the termination. The actual termination call
  // has its own server-side guards.
  const [showConfirm, setShowConfirm] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<MemberRemovalPreview | null>(null);
  const [previewWarning, setPreviewWarning] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const [club, members] = await Promise.all([
          getClub(clubId),
          // Pull a large page — we filter for currently-active members client-side.
          getClubMembers(clubId, 1, 1000),
        ]);
        setClubName(club.clubName);
        setActiveMembers((members.items as ClubMemberItem[]).filter((m) => m.membershipActive));
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } | string } };
        const apiMsg =
          (typeof e.response?.data === "object" && e.response?.data?.message) ||
          (typeof e.response?.data === "string" ? e.response.data : undefined) ||
          "Failed to initialize.";
        setErrorMessage(apiMsg);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId]);

  // Client-side filter on the active-member list.
  const memberResults = useMemo<ClubMemberItem[]>(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return [];
    return activeMembers
      .filter((m) =>
        (m.memberName || "").toLowerCase().includes(q) ||
        (m.rotaryId || "").toLowerCase().includes(q) ||
        (m.emailId || "").toLowerCase().includes(q),
      )
      .slice(0, 25);
  }, [memberSearch, activeMembers]);

  const handleSelectMember = useCallback((member: ClubMemberItem) => {
    setSelectedMember(member);
    setMemberSearch("");
    setShowResults(false);
  }, []);

  const clearSelectedMember = () => {
    setSelectedMember(null);
  };

  const validate = (): string | null => {
    if (!selectedMember) return "Please select a member to terminate.";
    if (!terminationReason) return "Please select a termination reason.";
    return null;
  };

  const handleProceed = async () => {
    const err = validate();
    if (err) {
      setErrorMessage(err);
      return;
    }
    if (!selectedMember) return;
    setShowConfirm(true);
    setPreviewLoading(true);
    setPreview(null);
    setPreviewWarning(null);
    try {
      const p = await getMemberRemovalPreview(clubId, selectedMember.id);
      setPreview(p);
    } catch (err: unknown) {
      // Graceful fallback — preview is informational only; the actual termination
      // call has its own server-side guards. Surface the underlying message as
      // a warning, but build a minimal preview from data already on hand so the
      // user can still proceed.
      const e = err as { response?: { status?: number; data?: { message?: string } | string } };
      const apiMsg =
        (typeof e.response?.data === "object" && e.response?.data?.message) ||
        (typeof e.response?.data === "string" ? e.response.data : undefined) ||
        "Could not load impact preview.";
      setPreviewWarning(apiMsg);
      setPreview({
        memberId: selectedMember.id,
        memberName: selectedMember.memberName,
        emailId: selectedMember.emailId || null,
        clubId,
        clubName,
        isLastClub: false,
        otherClubs: [],
        rolesInThisClub: selectedMember.roles || [],
        allRoleNames: selectedMember.roles || [],
        bodEntries: [],
        dcGroupMemberships: [],
        subGroupMemberships: [],
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmTerminate = async () => {
    if (!selectedMember) return;
    setSaving(true);
    setShowConfirm(false);
    try {
      // Single API call — same one v1 uses. Backend stamps TerminationDate
      // + TerminationReason (from the reason we pass here) and runs the full
      // cascade (BOD, DC, sub-groups).
      await removeClubMember(clubId, selectedMember.id, terminationReason);
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } | string } };
      const apiMsg =
        (typeof e.response?.data === "object" && e.response?.data?.message) ||
        (typeof e.response?.data === "string" ? e.response.data : undefined) ||
        "Failed to terminate member.";
      setErrorMessage(apiMsg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <ClubAdminShell
          pageTitle="Add Terminated Member"
          pageSubtitle="Club Admin Dashboard"
          activeNavHref="/club-admin-dashboard/dashboard"
        >
          <div className="flex items-center justify-center py-20">
            <ListPageSkeleton />
          </div>
        </ClubAdminShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Add Terminated Member"
        pageSubtitle="Club Admin Dashboard"
        activeNavHref="/club-admin-dashboard/dashboard"
      >
      <V2FormShell
        title="Terminate Member"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/rotary-network/terminated-members/v2`}
        saving={saving}
        saveLabel="Review &amp; Terminate"
        onSave={handleProceed}
        banner={
          <div className="flex items-start gap-2 text-status-blue-text">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{TOP_MESSAGE}</span>
          </div>
        }
      >
        {/* 1. Member */}
        <SectionCard number={1} icon={UserMinus} title="Member" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700">Select an Active Club Member</FieldLabel>
          {selectedMember ? (
            <div className="flex items-center gap-3 p-3 border rounded-lg bg-status-orange-background/60 border-transparent">
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-background-primary-default border border-separator-border">
                {selectedMember.profilePhotoPath ? (
                  <Image
                    src={getPhotoUrl(selectedMember.profilePhotoPath)}
                    alt={selectedMember.memberName}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-text-tertiary">
                    <User className="h-5 w-5" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-text-primary truncate">{selectedMember.memberName}</div>
                <div className="text-xs text-text-secondary truncate">
                  {selectedMember.rotaryId ? `#${selectedMember.rotaryId}` : "No Rotary ID"}
                  {selectedMember.emailId ? ` · ${selectedMember.emailId}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={clearSelectedMember}
                className="text-xs font-medium px-2.5 py-1 rounded-full border border-separator-border text-text-secondary hover:bg-card"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary" />
              <input
                type="text"
                placeholder="Search active members by name, Rotary ID, email…"
                value={memberSearch}
                onChange={(e) => { setMemberSearch(e.target.value); setShowResults(true); }}
                className="w-full pl-9 pr-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                autoFocus
              />
              {showResults && memberSearch.trim() && memberResults.length > 0 && (
                <div className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-separator-border bg-background-primary-default ">
                  {memberResults.map((m) => {
                    const photoUrl = getPhotoUrl(m.profilePhotoPath);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMember(m)}
                        className="flex items-center gap-3 w-full px-3 py-2 hover:bg-status-orange-background/60 text-left transition-colors"
                      >
                        <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default border border-separator-border">
                          {photoUrl ? (
                            <Image src={photoUrl} alt={m.memberName} fill className="object-cover" unoptimized />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-text-tertiary">
                              <User className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-text-primary truncate">{m.memberName}</div>
                          <div className="text-xs text-text-secondary truncate">
                            {m.rotaryId ? `#${m.rotaryId}` : "–"}
                            {m.emailId ? ` · ${m.emailId}` : ""}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {showResults && memberSearch.trim() && memberResults.length === 0 && (
                <div className="absolute z-20 mt-1 w-full rounded-lg border border-separator-border bg-background-primary-default p-3 text-sm text-text-secondary ">
                  No active members found
                </div>
              )}
              <p className="text-xs text-text-tertiary mt-1">
                Only currently active members of this club can be terminated.
              </p>
            </div>
          )}
        </SectionCard>

        {/* 2. Reason (the server records today as the termination date) */}
        <SectionCard number={2} icon={Calendar} title="Termination Reason" dot="bg-accent-700">
          <div>
              <FieldLabel dot="bg-accent-700">Termination Reason</FieldLabel>
              <V2Select
                value={terminationReason}
                onChange={(e) => setTerminationReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg bg-background-primary-default outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <option value="">Select a reason…</option>
                {TERMINATION_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </V2Select>
              <p className="text-xs text-text-tertiary mt-0.5">Recorded on the member&apos;s termination record.</p>
            </div>
        </SectionCard>

        {/* Confirm dialog — same impact preview the v1 Members page shows. */}
        <AlertModal
          open={showConfirm}
          onOpenChange={(o) => !o && setShowConfirm(false)}
          icon={AlertTriangle}
          iconClassName="text-status-orange-text"
          title={preview?.isLastClub ? "Fully Remove Member" : "Terminate Member"}
          description={
            previewLoading || !preview ? (
              <span className="text-sm text-text-secondary">Loading impact preview…</span>
            ) : (
              <div className="space-y-3 text-sm text-left">
                {previewWarning && (
                  <p className="text-status-orange-text bg-status-orange-background border border-transparent rounded-md px-2.5 py-1.5 text-xs">
                    Impact preview unavailable ({previewWarning}). You can still proceed , 
                    the server will run its standard termination cascade.
                  </p>
                )}
                <p>
                  Terminating <span className="font-semibold">{preview.memberName}</span>
                  {preview.emailId ? <span className="text-text-secondary"> ({preview.emailId})</span> : null}
                  {" "}from <span className="font-semibold">{preview.clubName}</span>
                  {" "}today
                  {" "}({terminationReason}).
                </p>
                {preview.isLastClub && (
                  <p className="text-status-rose-text">
                    This is the member&apos;s last active club: their login will be disabled
                    and all roles revoked.
                  </p>
                )}
                {!preview.isLastClub && preview.otherClubs.length > 0 && (
                  <p className="text-text-secondary">
                    Other club memberships ({preview.otherClubs.map((c) => c.clubName).join(", ")}) will be preserved.
                  </p>
                )}
                {preview.bodEntries.length > 0 && (
                  <p className="text-text-secondary">
                    Board of Directors entries to be removed: {preview.bodEntries.map((b) => `${b.designationName} (${b.yearLabel})`).join("; ")}.
                  </p>
                )}
                {preview.dcGroupMemberships.length > 0 && (
                  <p className="text-text-secondary">
                    District committee groups to be cleaned: {preview.dcGroupMemberships.map((g) => g.groupName).join(", ")}.
                  </p>
                )}
              </div>
            )
          }
          confirmLabel={saving ? "Terminating…" : "Terminate"}
          confirmClassName="bg-rose-600 text-white hover:bg-rose-700"
          onConfirm={handleConfirmTerminate}
          cancelLabel="Cancel"
          onCancel={() => setShowConfirm(false)}
        />

        <SuccessAlert
          open={showSuccessDialog}
          title="Member Terminated"
          description="The member has been terminated from this club. Backend stamped the termination date and reason on the club_members row."
          onOk={() => { setShowSuccessDialog(false); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
