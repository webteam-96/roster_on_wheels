"use client";

import { RecordLoading, FormHead, FormFoot } from "../../../recordParts";

import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { useState, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClub, getAttendance, updateAttendance, getClubMembersForAttendance } from "@/services/api";
import { ClubMemberSimple } from "@/types/attendance";
import { Button, Input, Label, Textarea } from "@/components/sa/SaUi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { FileText, Send, Plus, X, Pencil, Search } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";

import { sanitizeText } from "@/lib/textInput";
import MeetingModeFields from "@/components/attendance/MeetingModeFields";
import { meetingPayload, validateMeeting, type MeetingMode } from "@/lib/meeting";

function Req({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <Label className="text-body-medium text-text-primary">
      {children}<span className="text-text-error-primary ml-0.5">*</span>
      {hint && <span className="text-text-tertiary font-normal ml-1">{hint}</span>}
    </Label>
  );
}

function Section({ title, children }: { icon?: React.ElementType; title: string; children: React.ReactNode; number?: number }) {
  return (
    <AgCard>
      <AgSectionHead title={title} />
      {children}
    </AgCard>
  );
}

type AnnItem = { tempId: string; annName: string };
type AnnetItem = { tempId: string; annetName: string };
type VisitorItem = { tempId: string; visitorName: string; invitedBy: string };
type RotarianItem = { tempId: string; rotarianName: string; clubName: string };
type DelegateItem = { tempId: string; rotarianName: string; districtDesignation: string; clubName: string };

function genId() {
  return Math.random().toString(36).substring(2, 10);
}

export default function AttendanceEditPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const attendanceId = Number(params.attendanceId);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Section 1: Event Details
  const [eventName, setEventName] = useState("");
  const [description, setDescription] = useState("");
  const [eventDateTime, setEventDateTime] = useState("");
  const [meetingMode, setMeetingMode] = useState<MeetingMode>("in_person");
  const [meetingLink, setMeetingLink] = useState("");

  // Track original event date to allow existing past dates
  const [originalEventDateTime, setOriginalEventDateTime] = useState("");

  // Section 2: Attendance sub-records
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [anns, setAnns] = useState<AnnItem[]>([]);
  const [annets, setAnnets] = useState<AnnetItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorItem[]>([]);
  const [rotarians, setRotarians] = useState<RotarianItem[]>([]);
  const [delegates, setDelegates] = useState<DelegateItem[]>([]);

  // Dialog open states
  const [membersDialogOpen, setMembersDialogOpen] = useState(false);
  const [annsDialogOpen, setAnnsDialogOpen] = useState(false);
  const [annetsDialogOpen, setAnnetsDialogOpen] = useState(false);
  const [visitorsDialogOpen, setVisitorsDialogOpen] = useState(false);
  const [rotariansDialogOpen, setRotariansDialogOpen] = useState(false);
  const [delegatesDialogOpen, setDelegatesDialogOpen] = useState(false);

  // Members data
  const [clubMembers, setClubMembers] = useState<ClubMemberSimple[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      // A URL without a numeric club and attendance id has no record: do not ask the API for it.
      if (!Number.isInteger(clubId) || !Number.isInteger(attendanceId)) {
        setErrorMessage("Attendance record not found.");
        setLoading(false);
        return;
      }
      try {
        const [club, detail] = await Promise.all([
          getClub(clubId),
          getAttendance(clubId, attendanceId),
        ]);
        setClubName(club.clubName);

        // Pre-populate event details
        setEventName(detail.eventName || "");
        setDescription(detail.description || "");

        // Format eventDateTime as YYYY-MM-DDTHH:mm for datetime-local input
        setMeetingMode((detail.meetingMode as MeetingMode) ?? "in_person");
        setMeetingLink(detail.meetingLink ?? "");
        if (detail.eventLocal) {
          setEventDateTime(detail.eventLocal);
          setOriginalEventDateTime(detail.eventLocal);
        } else if (detail.eventDateTime) {
          const dt = new Date(detail.eventDateTime);
          const yyyy = dt.getFullYear();
          const mm = String(dt.getMonth() + 1).padStart(2, "0");
          const dd = String(dt.getDate()).padStart(2, "0");
          const hh = String(dt.getHours()).padStart(2, "0");
          const min = String(dt.getMinutes()).padStart(2, "0");
          const formatted = `${yyyy}-${mm}-${dd}T${hh}:${min}`;
          setEventDateTime(formatted);
          setOriginalEventDateTime(formatted);
        }

        // Pre-populate sub-records
        setSelectedMemberIds(detail.members.map((m) => m.memberId));
        setAnns(detail.anns.map((a) => ({ tempId: String(a.id), annName: a.annName })));
        setAnnets(detail.annets.map((a) => ({ tempId: String(a.id), annetName: a.annetName })));
        setVisitors(detail.visitors.map((v) => ({ tempId: String(v.id), visitorName: v.visitorName, invitedBy: v.invitedBy || "" })));
        setRotarians(detail.rotarians.map((r) => ({ tempId: String(r.id), rotarianName: r.rotarianName, clubName: r.clubName || "" })));
        setDelegates(detail.delegates.map((d) => ({ tempId: String(d.id), rotarianName: d.rotarianName, districtDesignation: d.districtDesignation || "", clubName: d.clubName || "" })));
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load attendance.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, attendanceId]);

  // Fetch members when members dialog opens
  useEffect(() => {
    if (membersDialogOpen && clubMembers.length === 0) {
      setMembersLoading(true);
      getClubMembersForAttendance(clubId)
        .then((data) => setClubMembers(data))
        .catch(() => setErrorMessage("Failed to load club members."))
        .finally(() => setMembersLoading(false));
    }
  }, [membersDialogOpen, clubId, clubMembers.length]);

  const filteredMembers = useMemo(() => {
    if (!memberSearch.trim()) return clubMembers;
    const q = memberSearch.toLowerCase();
    return clubMembers.filter((m) => m.memberName.toLowerCase().includes(q));
  }, [clubMembers, memberSearch]);

  // Clean rather than reject: text pasted from a web page or Word carries curly quotes and
  // dashes, and silently dropping the whole change made a paste look like it did nothing.
  const handleEventNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEventName(sanitizeText(e.target.value));
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDescription(sanitizeText(e.target.value));
  };

  // Member selection helpers
  const toggleMember = (id: number) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllMembers = () => {
    if (selectedMemberIds.length === clubMembers.length) {
      setSelectedMemberIds([]);
    } else {
      setSelectedMemberIds(clubMembers.map((m) => m.id));
    }
  };

  // Save handler
  const handleSave = async () => {
    if (!eventName.trim()) { setErrorMessage("Event Name is required."); return; }
    if (eventName.trim().length > 500) { setErrorMessage("Event Name must be 500 characters or less."); return; }
    if (!description.trim()) { setErrorMessage("Description is required."); return; }
    if (description.trim().length > 10000) { setErrorMessage("Description must be 10000 characters or less."); return; }
    if (!eventDateTime) { setErrorMessage("Event Date & Time is required."); return; }
    const meetingError = validateMeeting(meetingMode, meetingLink);
    if (meetingError) { setErrorMessage(meetingError); return; }

    setSaving(true);
    try {
      await updateAttendance(clubId, attendanceId, {
        eventName: eventName.trim(),
        description: description.trim(),
        eventDateTime: eventDateTime + ":00",
        ...meetingPayload(meetingMode, meetingLink),
        memberIds: selectedMemberIds,
        anns: anns.map((a) => ({ annName: a.annName })),
        annets: annets.map((a) => ({ annetName: a.annetName })),
        visitors: visitors.map((v) => ({ visitorName: v.visitorName, invitedBy: v.invitedBy || null })),
        rotarians: rotarians.map((r) => ({ rotarianName: r.rotarianName, clubName: r.clubName || null })),
        delegates: delegates.map((d) => ({
          rotarianName: d.rotarianName,
          districtDesignation: d.districtDesignation || null,
          clubName: d.clubName || null,
        })),
      });
      setSuccessMessage("Attendance updated successfully.");
      setTimeout(() => router.push(`/clubs/${clubId}/attendance`), 2000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to update attendance.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <RecordLoading />
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto flex max-w-5xl flex-col gap-5 pb-10">
                <FormHead back={`/clubs/${clubId}/attendance`} title={"Edit Attendance"} lead={<>{clubName}</>} />
        {/* Section 1: Event Details */}
        <Section icon={FileText} title="Event Details" number={1}>
          <div className="grid grid-cols-1 gap-4">
            <div className="flex flex-col gap-1.5">
              <Req hint="(max 500 chars)">Event Name</Req>
              <Input value={eventName} onChange={handleEventNameChange} placeholder="Event name" maxLength={500} />
              <p className="m-0 text-end text-caption-1-regular tabular-nums text-text-tertiary">{eventName.length}/500</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Req hint="(max 10000 chars)">Description</Req>
              <Textarea value={description} onChange={handleDescriptionChange} placeholder="Describe the event..." rows={4} maxLength={10000} />
              <p className="m-0 text-end text-caption-1-regular tabular-nums text-text-tertiary">{description.length}/10000</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Req>Event Date & Time</Req>
              <Input type="datetime-local" value={eventDateTime} onChange={(e) => setEventDateTime(e.target.value)} />
            </div>
            <MeetingModeFields mode={meetingMode} link={meetingLink} onModeChange={setMeetingMode} onLinkChange={setMeetingLink} />
          </div>
        </Section>

        {/* Section 2: Attendance */}
        <Section title="Who attended">
          <ul className="m-0 flex list-none flex-col p-0">
            {([
              ["Members", "Club members marked present", selectedMemberIds.length, () => setMembersDialogOpen(true)],
              ["Anns", "Spouses and partners of members", anns.length, () => setAnnsDialogOpen(true)],
              ["Annets", "Children of members", annets.length, () => setAnnetsDialogOpen(true)],
              ["Visitors", "Guests who are not Rotarians", visitors.length, () => setVisitorsDialogOpen(true)],
              ["Rotarians (other club)", "Rotarians visiting from other clubs", rotarians.length, () => setRotariansDialogOpen(true)],
              ["District delegates", "District officers who attended", delegates.length, () => setDelegatesDialogOpen(true)],
            ] as const).map(([label, hint, count, open]) => (
              <li key={label} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-body-medium text-text-primary">{label}</p>
                  <p className="m-0 text-caption-1-regular text-text-tertiary">{hint}</p>
                </div>
                <span className="min-w-8 text-end text-headline-semibold tabular-nums text-text-primary">{count}</span>
                <Button variant="outline" size="sm" onClick={open}>{count ? "Edit list" : "Add"}</Button>
              </li>
            ))}
          </ul>
        </Section>

        {/* Save Button */}
        <FormFoot cancel={`/clubs/${clubId}/attendance`}>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <RotaryLoader size="sm" /> : <><Send className="mr-2 h-4 w-4" />Update Attendance</>}
          </Button>
        </FormFoot>

        {/* ═══════════════════════════════════════════ */}
        {/* DIALOGS                                     */}
        {/* ═══════════════════════════════════════════ */}

        {/* Members Dialog */}
        <MembersDialog
          open={membersDialogOpen}
          onOpenChange={setMembersDialogOpen}
          loading={membersLoading}
          members={filteredMembers}
          allMembers={clubMembers}
          selectedIds={selectedMemberIds}
          search={memberSearch}
          onSearchChange={setMemberSearch}
          onToggle={toggleMember}
          onToggleAll={toggleAllMembers}
        />

        {/* Anns Dialog */}
        <SimpleListDialog
          open={annsDialogOpen}
          onOpenChange={setAnnsDialogOpen}
          title="Manage Anns"
          placeholder="Ann name"
          items={anns}
          nameKey="annName"
          onAdd={(name) => setAnns((prev) => [...prev, { tempId: genId(), annName: name }])}
          onUpdate={(tempId, name) => setAnns((prev) => prev.map((a) => a.tempId === tempId ? { ...a, annName: name } : a))}
          onRemove={(tempId) => setAnns((prev) => prev.filter((a) => a.tempId !== tempId))}
        />

        {/* Annets Dialog */}
        <SimpleListDialog
          open={annetsDialogOpen}
          onOpenChange={setAnnetsDialogOpen}
          title="Manage Annets"
          placeholder="Annet name"
          items={annets}
          nameKey="annetName"
          onAdd={(name) => setAnnets((prev) => [...prev, { tempId: genId(), annetName: name }])}
          onUpdate={(tempId, name) => setAnnets((prev) => prev.map((a) => a.tempId === tempId ? { ...a, annetName: name } : a))}
          onRemove={(tempId) => setAnnets((prev) => prev.filter((a) => a.tempId !== tempId))}
        />

        {/* Visitors Dialog */}
        <VisitorsDialog
          open={visitorsDialogOpen}
          onOpenChange={setVisitorsDialogOpen}
          items={visitors}
          onAdd={(name, invitedBy) => setVisitors((prev) => [...prev, { tempId: genId(), visitorName: name, invitedBy }])}
          onUpdate={(tempId, name, invitedBy) => setVisitors((prev) => prev.map((v) => v.tempId === tempId ? { ...v, visitorName: name, invitedBy } : v))}
          onRemove={(tempId) => setVisitors((prev) => prev.filter((v) => v.tempId !== tempId))}
        />

        {/* Rotarians Dialog */}
        <RotariansDialog
          open={rotariansDialogOpen}
          onOpenChange={setRotariansDialogOpen}
          items={rotarians}
          onAdd={(name, club) => setRotarians((prev) => [...prev, { tempId: genId(), rotarianName: name, clubName: club }])}
          onUpdate={(tempId, name, club) => setRotarians((prev) => prev.map((r) => r.tempId === tempId ? { ...r, rotarianName: name, clubName: club } : r))}
          onRemove={(tempId) => setRotarians((prev) => prev.filter((r) => r.tempId !== tempId))}
        />

        {/* Delegates Dialog */}
        <DelegatesDialog
          open={delegatesDialogOpen}
          onOpenChange={setDelegatesDialogOpen}
          items={delegates}
          onAdd={(name, designation, club) => setDelegates((prev) => [...prev, { tempId: genId(), rotarianName: name, districtDesignation: designation, clubName: club }])}
          onUpdate={(tempId, name, designation, club) => setDelegates((prev) => prev.map((d) => d.tempId === tempId ? { ...d, rotarianName: name, districtDesignation: designation, clubName: club } : d))}
          onRemove={(tempId) => setDelegates((prev) => prev.filter((d) => d.tempId !== tempId))}
        />

        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => router.push(`/clubs/${clubId}/attendance`)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}

/* ═══════════════════════════════════════════════════════ */
/* Members Dialog                                         */
/* ═══════════════════════════════════════════════════════ */

function MembersDialog({
  open, onOpenChange, loading, members, allMembers, selectedIds, search, onSearchChange, onToggle, onToggleAll,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  loading: boolean;
  members: ClubMemberSimple[];
  allMembers: ClubMemberSimple[];
  selectedIds: number[];
  search: string;
  onSearchChange: (v: string) => void;
  onToggle: (id: number) => void;
  onToggleAll: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select Members</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-8"><RotaryLoader size="md" /></div>
        ) : (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
              <Input
                placeholder="Search members..."
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="pl-9"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-1">
              <input
                type="checkbox"
                checked={allMembers.length > 0 && selectedIds.length === allMembers.length}
                onChange={onToggleAll}
                className="size-4 shrink-0 cursor-pointer rounded accent-button-primary"
              />
              <span className="text-body-medium text-text-primary">Select all ({selectedIds.length}/{allMembers.length})</span>
            </label>
            <div className="max-h-72 flex-1 overflow-y-auto rounded-2lg border border-separator-border">
              {members.map((m) => (
                <label key={m.id} className="flex cursor-pointer items-center gap-3 border-t border-separator-border px-3 py-2.5 first:border-t-0 hover:bg-background-primary-hover">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(m.id)}
                    onChange={() => onToggle(m.id)}
                    className="size-4 shrink-0 cursor-pointer rounded accent-button-primary"
                  />
                  <span className="text-body-regular text-text-primary">{m.memberName}</span>
                </label>
              ))}
              {members.length === 0 && (
                <p className="text-sm text-text-tertiary text-center py-4">No members found.</p>
              )}
            </div>
          </>
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════════════ */
/* Simple List Dialog (Anns / Annets)                     */
/* ═══════════════════════════════════════════════════════ */

function SimpleListDialog<T extends { tempId: string }>({
  open, onOpenChange, title, placeholder, items, nameKey, onAdd, onUpdate, onRemove,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  placeholder: string;
  items: T[];
  nameKey: string;
  onAdd: (name: string) => void;
  onUpdate: (tempId: string, name: string) => void;
  onRemove: (tempId: string) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const handleAdd = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setInputValue("");
  };

  const startEdit = (item: T) => {
    setEditingId(item.tempId);
    setEditValue((item as Record<string, string>)[nameKey]);
  };

  const saveEdit = (tempId: string) => {
    const trimmed = editValue.trim();
    if (trimmed) onUpdate(tempId, trimmed);
    setEditingId(null);
    setEditValue("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder={placeholder}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
            className="flex-1"
          />
          <Button onClick={handleAdd} size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
        <div className="max-h-72 flex-1 overflow-y-auto rounded-2lg border border-separator-border">
          {items.map((item) => (
            <div key={item.tempId} className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-background-tertiary-default">
              {editingId === item.tempId ? (
                <>
                  <Input
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") saveEdit(item.tempId); }}
                    className="flex-1 h-8"
                    autoFocus
                  />
                  <Button variant="ghost" size="sm" onClick={() => saveEdit(item.tempId)}>Save</Button>
                </>
              ) : (
                <>
                  <span className="text-sm flex-1">{(item as Record<string, string>)[nameKey]}</span>
                  <button aria-label="Edit" onClick={() => startEdit(item)} className="p-1 rounded hover:bg-background-tertiary-default text-text-tertiary hover:text-text-primary">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button aria-label="Remove" onClick={() => onRemove(item.tempId)} className="p-1 rounded hover:bg-destructive/10 text-text-tertiary hover:text-text-error-primary">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-sm text-text-tertiary text-center py-4">No items added yet.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════════════ */
/* Visitors Dialog                                        */
/* ═══════════════════════════════════════════════════════ */

function VisitorsDialog({
  open, onOpenChange, items, onAdd, onUpdate, onRemove,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: VisitorItem[];
  onAdd: (name: string, invitedBy: string) => void;
  onUpdate: (tempId: string, name: string, invitedBy: string) => void;
  onRemove: (tempId: string) => void;
}) {
  const [nameVal, setNameVal] = useState("");
  const [invitedByVal, setInvitedByVal] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editInvitedBy, setEditInvitedBy] = useState("");

  const handleAdd = () => {
    if (!nameVal.trim()) return;
    onAdd(nameVal.trim(), invitedByVal.trim());
    setNameVal("");
    setInvitedByVal("");
  };

  const startEdit = (item: VisitorItem) => {
    setEditingId(item.tempId);
    setEditName(item.visitorName);
    setEditInvitedBy(item.invitedBy);
  };

  const saveEdit = (tempId: string) => {
    if (editName.trim()) onUpdate(tempId, editName.trim(), editInvitedBy.trim());
    setEditingId(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Visitors</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Visitor Name" value={nameVal} onChange={(e) => setNameVal(e.target.value)} className="flex-1" />
          <Input placeholder="Invited By" value={invitedByVal} onChange={(e) => setInvitedByVal(e.target.value)} className="flex-1" />
          <Button onClick={handleAdd} size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
        <div className="max-h-72 flex-1 overflow-y-auto rounded-2lg border border-separator-border">
          {items.map((item) => (
            <div key={item.tempId} className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-background-tertiary-default">
              {editingId === item.tempId ? (
                <>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="flex-1 h-8" autoFocus />
                  <Input value={editInvitedBy} onChange={(e) => setEditInvitedBy(e.target.value)} className="flex-1 h-8" />
                  <Button variant="ghost" size="sm" onClick={() => saveEdit(item.tempId)}>Save</Button>
                </>
              ) : (
                <>
                  <span className="text-sm flex-1">{item.visitorName}</span>
                  <span className="text-xs text-text-tertiary flex-1">{item.invitedBy && `Invited by: ${item.invitedBy}`}</span>
                  <button aria-label="Edit" onClick={() => startEdit(item)} className="p-1 rounded hover:bg-background-tertiary-default text-text-tertiary hover:text-text-primary">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button aria-label="Remove" onClick={() => onRemove(item.tempId)} className="p-1 rounded hover:bg-destructive/10 text-text-tertiary hover:text-text-error-primary">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-sm text-text-tertiary text-center py-4">No visitors added yet.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════════════ */
/* Rotarians (Other Club) Dialog                          */
/* ═══════════════════════════════════════════════════════ */

function RotariansDialog({
  open, onOpenChange, items, onAdd, onUpdate, onRemove,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: RotarianItem[];
  onAdd: (name: string, club: string) => void;
  onUpdate: (tempId: string, name: string, club: string) => void;
  onRemove: (tempId: string) => void;
}) {
  const [nameVal, setNameVal] = useState("");
  const [clubVal, setClubVal] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editClub, setEditClub] = useState("");

  const handleAdd = () => {
    if (!nameVal.trim()) return;
    onAdd(nameVal.trim(), clubVal.trim());
    setNameVal("");
    setClubVal("");
  };

  const startEdit = (item: RotarianItem) => {
    setEditingId(item.tempId);
    setEditName(item.rotarianName);
    setEditClub(item.clubName);
  };

  const saveEdit = (tempId: string) => {
    if (editName.trim()) onUpdate(tempId, editName.trim(), editClub.trim());
    setEditingId(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Rotarians (Other Club)</DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Rotarian Name" value={nameVal} onChange={(e) => setNameVal(e.target.value)} className="flex-1" />
          <Input placeholder="Club Name" value={clubVal} onChange={(e) => setClubVal(e.target.value)} className="flex-1" />
          <Button onClick={handleAdd} size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
        <div className="max-h-72 flex-1 overflow-y-auto rounded-2lg border border-separator-border">
          {items.map((item) => (
            <div key={item.tempId} className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-background-tertiary-default">
              {editingId === item.tempId ? (
                <>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="flex-1 h-8" autoFocus />
                  <Input value={editClub} onChange={(e) => setEditClub(e.target.value)} className="flex-1 h-8" />
                  <Button variant="ghost" size="sm" onClick={() => saveEdit(item.tempId)}>Save</Button>
                </>
              ) : (
                <>
                  <span className="text-sm flex-1">{item.rotarianName}</span>
                  <span className="text-xs text-text-tertiary flex-1">{item.clubName && `Club: ${item.clubName}`}</span>
                  <button aria-label="Edit" onClick={() => startEdit(item)} className="p-1 rounded hover:bg-background-tertiary-default text-text-tertiary hover:text-text-primary">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button aria-label="Remove" onClick={() => onRemove(item.tempId)} className="p-1 rounded hover:bg-destructive/10 text-text-tertiary hover:text-text-error-primary">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-sm text-text-tertiary text-center py-4">No rotarians added yet.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════════════════════════════════════════════ */
/* District Delegates Dialog                              */
/* ═══════════════════════════════════════════════════════ */

function DelegatesDialog({
  open, onOpenChange, items, onAdd, onUpdate, onRemove,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: DelegateItem[];
  onAdd: (name: string, designation: string, club: string) => void;
  onUpdate: (tempId: string, name: string, designation: string, club: string) => void;
  onRemove: (tempId: string) => void;
}) {
  const [nameVal, setNameVal] = useState("");
  const [designationVal, setDesignationVal] = useState("");
  const [clubVal, setClubVal] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editClub, setEditClub] = useState("");

  const handleAdd = () => {
    if (!nameVal.trim()) return;
    onAdd(nameVal.trim(), designationVal.trim(), clubVal.trim());
    setNameVal("");
    setDesignationVal("");
    setClubVal("");
  };

  const startEdit = (item: DelegateItem) => {
    setEditingId(item.tempId);
    setEditName(item.rotarianName);
    setEditDesignation(item.districtDesignation);
    setEditClub(item.clubName);
  };

  const saveEdit = (tempId: string) => {
    if (editName.trim()) onUpdate(tempId, editName.trim(), editDesignation.trim(), editClub.trim());
    setEditingId(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Manage District Delegates</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2 flex-wrap">
          <Input placeholder="Rotarian Name" value={nameVal} onChange={(e) => setNameVal(e.target.value)} className="flex-1 min-w-[120px]" />
          <Input placeholder="District Designation" value={designationVal} onChange={(e) => setDesignationVal(e.target.value)} className="flex-1 min-w-[120px]" />
          <Input placeholder="Club Name" value={clubVal} onChange={(e) => setClubVal(e.target.value)} className="flex-1 min-w-[120px]" />
          <Button onClick={handleAdd} size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
        <div className="max-h-72 flex-1 overflow-y-auto rounded-2lg border border-separator-border">
          {items.map((item) => (
            <div key={item.tempId} className="flex items-center gap-2 py-1.5 px-2 rounded hover:bg-background-tertiary-default">
              {editingId === item.tempId ? (
                <div className="flex gap-2 flex-1 flex-wrap">
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="flex-1 h-8 min-w-[100px]" autoFocus />
                  <Input value={editDesignation} onChange={(e) => setEditDesignation(e.target.value)} className="flex-1 h-8 min-w-[100px]" />
                  <Input value={editClub} onChange={(e) => setEditClub(e.target.value)} className="flex-1 h-8 min-w-[100px]" />
                  <Button variant="ghost" size="sm" onClick={() => saveEdit(item.tempId)}>Save</Button>
                </div>
              ) : (
                <>
                  <span className="text-sm flex-1">{item.rotarianName}</span>
                  <span className="text-xs text-text-tertiary">{item.districtDesignation && `${item.districtDesignation}`}</span>
                  <span className="text-xs text-text-tertiary">{item.clubName && `(${item.clubName})`}</span>
                  <button aria-label="Edit" onClick={() => startEdit(item)} className="p-1 rounded hover:bg-background-tertiary-default text-text-tertiary hover:text-text-primary">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button aria-label="Remove" onClick={() => onRemove(item.tempId)} className="p-1 rounded hover:bg-destructive/10 text-text-tertiary hover:text-text-error-primary">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <p className="text-sm text-text-tertiary text-center py-4">No delegates added yet.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
