"use client";

/**
 * Board of Directors v2 — Edit Board Director.
 *
 * Extracted from the v1 inline EditBoardMemberDialog in
 * `app/clubs/[id]/board-of-directors/page.tsx`. Every field, every API call,
 * every validation rule is preserved verbatim. Only the visual presentation
 * differs (V2FormShell wrapper, dot-accented section headers, sticky save bar).
 *
 * v2 reads ONLY `?returnTo=` — no `returnUrl`, no `backUrl`.
 */

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { User, Search, UserCircle, Award, Calendar, UserPlus, Info } from "@/components/icons";
import {
  getClub,
  getBoardDirector,
  getDesignations,
  getRotaryYears,
  getBoardDirectorRules,
  updateBoardDirector,
  searchBoardMembers,
  getPhotoUrl,
} from "@/services/api";
import { Designation } from "@/types/boardDirector";
import { ClubMemberSearchResult } from "@/types/pastPresident";
import { RotaryYear } from "@/types/rotaryYear";
import V2FormShell, { useV2ReturnTo } from "@/components/v2/V2FormShell";
import ClubAdminShell from "@/components/v2/ClubAdminShell";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useSyncClubIdFromUrl } from "@/hooks/useSyncClubIdFromUrl";
import { ListPageSkeleton } from "@/components/row/AppKit";

import { V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
function FieldLabel({
  children, hint, required = false,
}: { children: React.ReactNode; hint?: string; dot: string; required?: boolean }) {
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
  number, icon: Icon, title, children, allowOverflow = false,
}: { number: number; icon: React.ElementType; title: string; dot: string; children: React.ReactNode; allowOverflow?: boolean }) {
  // NOTE: When `allowOverflow` is true, we drop `overflow-hidden` on the outer
  // wrapper so an absolutely-positioned popover (e.g. member-search dropdown)
  // can escape the card. We compensate by rounding the header's top corners
  // explicitly so the gradient still hugs the rounded card.
  return (
    <div className={`rounded-2lg border border-border-button-default bg-background-primary-default mb-4 ${allowOverflow ? "" : "overflow-hidden"}`}>
      <div className={`flex items-center gap-3 px-6 py-4 border-b border-separator-border ${allowOverflow ? "rounded-t-xl" : ""}`}>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-medium text-text-secondary tabular-nums">{number}</span>
        <Icon className="size-4 shrink-0 text-text-tertiary" aria-hidden />
        <h3 className="text-headline-semibold text-text-primary">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

export default function BoardOfDirectorsV2EditPage() {
  useSyncClubIdFromUrl();
  const params = useParams();
  const clubId = Number(params.id);
  const directorId = Number(params.directorId);
  const { navigateAfterSave } = useV2ReturnTo(`/clubs/${clubId}/board-of-directors/v2`);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [designations, setDesignations] = useState<Designation[]>([]);
  const [allYears, setAllYears] = useState<RotaryYear[]>([]);
  // OMS ROW-51: the test district may also add non-members for the current year.
  const [nonMemberCurrentYear, setNonMemberCurrentYear] = useState(false);
  useEffect(() => {
    getBoardDirectorRules(clubId).then((r) => setNonMemberCurrentYear(!!r.nonMemberCurrentYear)).catch(() => {});
  }, [clubId]);

  // Form fields
  const [personType, setPersonType] = useState<"member" | "nonmember">("member");
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [selectedMemberName, setSelectedMemberName] = useState("");
  const [selectedMemberPhoto, setSelectedMemberPhoto] = useState<string | null>(null);
  const [nonMemberName, setNonMemberName] = useState("");
  const [nonMemberMobile, setNonMemberMobile] = useState("");
  const [nonMemberEmail, setNonMemberEmail] = useState("");
  const [selectedDesignationId, setSelectedDesignationId] = useState<string>("");
  const [customDesignation, setCustomDesignation] = useState("");
  const [selectedYearId, setSelectedYearId] = useState<string>("");

  // "Other" designation => a free-text designation name is required.
  const isOtherDesignation =
    designations.find((d) => String(d.id) === selectedDesignationId)?.designationName === "Other";

  // Member search
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<ClubMemberSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [club, des, yrs, record] = await Promise.all([
          getClub(clubId),
          getDesignations(),
          getRotaryYears(),
          getBoardDirector(clubId, directorId),
        ]);
        if (cancelled) return;
        setClubName(club.clubName);
        setDesignations(des);
        setAllYears(yrs);
        // Pre-populate from existing record — member vs non-member.
        setPersonType(record.isMember ? "member" : "nonmember");
        setSelectedMemberId(record.memberId);
        setSelectedMemberName(record.memberName);
        setSelectedMemberPhoto(record.profilePhotoPath);
        setNonMemberName(record.nonMemberName || "");
        setNonMemberMobile(record.nonMemberMobile || "");
        setNonMemberEmail(record.nonMemberEmail || "");
        setSelectedDesignationId(String(record.designationId));
        setCustomDesignation(record.customDesignation || "");
        setSelectedYearId(String(record.yearId));
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        if (!cancelled) setErrorMessage(e?.response?.data?.message || "Failed to load board director.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => { cancelled = true; };
  }, [clubId, directorId]);

  // Member search with debounce — matches the v1 dialog behaviour exactly.
  useEffect(() => {
    if (!memberSearch.trim()) {
      setMemberResults([]);
      setShowResults(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await searchBoardMembers(clubId, memberSearch);
        setMemberResults(results);
        setShowResults(true);
      } catch { /* ignore */ }
      finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [memberSearch, clubId]);

  // Non-member entries are allowed ONLY for past rotary years (endDate < today).
  const selectedYear = allYears.find((y) => String(y.id) === selectedYearId);
  const pastYearSelected = !!selectedYear && (new Date(selectedYear.endDate) < new Date()
    || (nonMemberCurrentYear && new Date(selectedYear.startDate) <= new Date()));

  // If the user switches to a current/future year while in non-member mode, snap back to member.
  useEffect(() => {
    if (personType === "nonmember" && !pastYearSelected) setPersonType("member");
  }, [personType, pastYearSelected]);

  const handleSelectMember = (member: ClubMemberSearchResult) => {
    setSelectedMemberId(member.id);
    setSelectedMemberName(member.memberName);
    setSelectedMemberPhoto(member.profilePhotoPath);
    setMemberSearch("");
    setShowResults(false);
    setMemberResults([]);
  };

  const handleSave = async () => {
    if (!selectedDesignationId) { setErrorMessage("Please select a designation."); return; }
    if (isOtherDesignation && !customDesignation.trim()) { setErrorMessage("Please enter the designation name for \"Other\"."); return; }
    if (!selectedYearId) { setErrorMessage("Please select a rotary year."); return; }

    const isNonMember = personType === "nonmember";
    if (isNonMember) {
      if (!pastYearSelected) { setErrorMessage("Non-member board members can only be added for past rotary years."); return; }
      if (!nonMemberName.trim() || !nonMemberMobile.trim() || !nonMemberEmail.trim()) {
        setErrorMessage("Non-member entries require Name, Mobile, and Email."); return;
      }
    } else {
      if (!selectedMemberId) { setErrorMessage("Please select a member."); return; }
    }

    setSaving(true);
    try {
      await updateBoardDirector(clubId, directorId, {
        memberId: isNonMember ? null : selectedMemberId,
        nonMemberName: isNonMember ? nonMemberName.trim() : null,
        nonMemberMobile: isNonMember ? nonMemberMobile.trim() : null,
        nonMemberEmail: isNonMember ? nonMemberEmail.trim() : null,
        designationId: Number(selectedDesignationId),
        customDesignation: isOtherDesignation ? customDesignation.trim() : null,
        yearId: Number(selectedYearId),
      });
      setSuccessMessage("Board director updated successfully.");
      setShowSuccessDialog(true);
    } catch (err: unknown) {
      // API may return 400 with { message } for CP/CS uniqueness or other rules.
      const anyErr = err as { response?: { data?: { message?: string } | string }; message?: string };
      const apiMsg =
        (typeof anyErr.response?.data === "object" && anyErr.response?.data?.message) ||
        (typeof anyErr.response?.data === "string" ? anyErr.response.data : undefined) ||
        anyErr.message ||
        "Failed to save.";
      setErrorMessage(apiMsg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-20">
          <ListPageSkeleton />
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ClubAdminShell
        pageTitle="Edit Board Member"
        activeNavHref="/club-admin-dashboard/board-of-directors"
      >
      <V2FormShell
        title="Edit Board Director"
        subtitle={clubName}
        defaultBack={`/clubs/${clubId}/board-of-directors/v2`}
        saving={saving}
        saveLabel="Update Board Director"
        onSave={handleSave}
      >
        {/* 1. Member / Non-Member */}
        {/* allowOverflow: lets the absolute search-results popover escape
            the card's rounded clip so the dropdown is visible. */}
        <SectionCard number={1} icon={UserCircle} title="Board Member" dot="bg-accent-700" allowOverflow>
          {/* Person-type toggle — "Non-member" is only selectable for PAST rotary years. */}
          <div role="group" aria-label="Person type" className="inline-flex rounded-lg border border-separator-border p-0.5 bg-background-secondary-default mb-3">
            <button
              type="button"
              aria-pressed={personType === "member"}
              onClick={() => setPersonType("member")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${personType === "member" ? "bg-background-primary-default text-status-blue-text " : "text-text-secondary hover:text-text-primary"}`}
            >
              Existing member
            </button>
            <button
              type="button"
              disabled={!pastYearSelected}
              aria-pressed={personType === "nonmember"}
              onClick={() => { if (pastYearSelected) setPersonType("nonmember"); }}
              title={!pastYearSelected ? "Select a past Rotary year below to add a non-member" : undefined}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                personType === "nonmember"
                  ? "bg-background-primary-default text-status-blue-text "
                  : pastYearSelected
                    ? "text-text-secondary hover:text-text-primary"
                    : "text-text-tertiary cursor-not-allowed"
              }`}
            >
              Non-member
            </button>
          </div>
          {!pastYearSelected && (
            <div className="flex items-start gap-2 mb-3 text-[14px] text-text-secondary">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-text-tertiary" />
              <span>Non-member entries are for past years only. Choose a past Rotary year below to enable them.</span>
            </div>
          )}

          {personType === "nonmember" ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[14px] font-medium text-text-secondary">
                <UserPlus className="h-3.5 w-3.5 text-text-tertiary" />
                Enter the details of a person who is not in the system. All three fields are required.
              </div>
              <div>
                <FieldLabel dot="bg-accent-700" required>Name</FieldLabel>
                <input
                  type="text"
                  placeholder="Full name"
                  value={nonMemberName}
                  onChange={(e) => setNonMemberName(e.target.value)}
                  maxLength={200}
                  className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              <div>
                <FieldLabel dot="bg-accent-700" required>Mobile Number</FieldLabel>
                <input
                  type="tel"
                  placeholder="Mobile number"
                  value={nonMemberMobile}
                  onChange={(e) => setNonMemberMobile(e.target.value)}
                  maxLength={20}
                  className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
              <div>
                <FieldLabel dot="bg-accent-700" required>Email</FieldLabel>
                <input
                  type="email"
                  placeholder="Email address"
                  value={nonMemberEmail}
                  onChange={(e) => setNonMemberEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
            </div>
          ) : (
          <>
          <FieldLabel dot="bg-accent-700" required>Club Member</FieldLabel>
          {selectedMemberId ? (
            <div className="flex items-center gap-3 p-3 border border-separator-border rounded-lg bg-status-blue-background/50">
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                {selectedMemberPhoto ? (
                  <Image src={getPhotoUrl(selectedMemberPhoto)} alt={selectedMemberName} fill className="object-cover" unoptimized />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-status-blue-background text-status-blue-text">
                    <User className="h-5 w-5" />
                  </div>
                )}
              </div>
              <span className="font-medium text-sm flex-1 text-text-primary">{selectedMemberName}</span>
              <button
                type="button"
                onClick={() => { setSelectedMemberId(null); setSelectedMemberName(""); setSelectedMemberPhoto(null); }}
                className="text-xs font-medium px-2.5 py-1 rounded border border-separator-border text-text-primary hover:bg-background-secondary-default"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary" />
              <input
                type="text"
                placeholder="Search club members…"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                autoFocus
              />
              {searchLoading && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <RotaryLoader size="sm" />
                </div>
              )}
              {showResults && memberResults.length > 0 && (
                <div className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto rounded-md border border-separator-border bg-background-primary-default ">
                  {memberResults.map((m) => {
                    const photoUrl = getPhotoUrl(m.profilePhotoPath);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2 hover:bg-background-secondary-default text-left transition-colors"
                        onClick={() => handleSelectMember(m)}
                      >
                        <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-background-tertiary-default">
                          {photoUrl ? (
                            <Image src={photoUrl} alt={m.memberName} fill className="object-cover" unoptimized />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-status-blue-background text-status-blue-text">
                              <User className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <span className="text-sm font-medium text-text-primary">{m.memberName}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {showResults && memberResults.length === 0 && memberSearch.trim() && !searchLoading && (
                <div className="absolute z-50 mt-1 w-full rounded-md border border-separator-border bg-background-primary-default p-3 text-sm text-text-secondary ">
                  No members found
                </div>
              )}
            </div>
          )}
          </>
          )}
        </SectionCard>

        {/* 2. Designation */}
        <SectionCard number={2} icon={Award} title="Designation" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>Designation</FieldLabel>
          <V2Select
            value={selectedDesignationId}
            onChange={(e) => setSelectedDesignationId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
          >
            <option value="">Select a designation</option>
            {designations.map((d) => (
              <option key={d.id} value={String(d.id)}>{d.designationName}</option>
            ))}
          </V2Select>
          {isOtherDesignation && (
            <div className="mt-3">
              <FieldLabel dot="bg-accent-700" required>Designation name</FieldLabel>
              <input
                type="text"
                placeholder="Enter the designation name"
                value={customDesignation}
                maxLength={150}
                onChange={(e) => setCustomDesignation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
          )}
        </SectionCard>

        {/* 3. Rotary Year */}
        <SectionCard number={3} icon={Calendar} title="Rotary Year" dot="bg-accent-700">
          <FieldLabel dot="bg-accent-700" required>Rotary Year</FieldLabel>
          <V2Select
            value={selectedYearId}
            onChange={(e) => setSelectedYearId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-separator-border rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring bg-background-primary-default"
          >
            <option value="">Select a year</option>
            {allYears.map((y) => (
              <option key={y.id} value={String(y.id)}>
                {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
              </option>
            ))}
          </V2Select>
        </SectionCard>

        <SuccessAlert
          open={showSuccessDialog}
          title="Saved"
          description={successMessage || "Board director updated successfully."}
          onOk={() => { setShowSuccessDialog(false); setSuccessMessage(null); navigateAfterSave(); }}
        />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </V2FormShell>
      </ClubAdminShell>
    </ProtectedRoute>
  );
}
