"use client";

import { rotaryYearOf } from "@/lib/format";
import { SaBack, SaFormHeader } from "@/components/sa/SaModuleKit";
import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { createMassEmail, updateMassEmail, sendMassEmail, getMassEmailDetail, getClub, getSubGroups, getSubGroupClubMembers, getClubSubGroupAvailableYears, getMassEmailRecipientCount, getClubCreditBalance } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Input, Label, Textarea, Card, CardContent, CardHeader, CardTitle, Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import { useMassEmailSender } from "@/hooks/useMassEmailSender";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Save, Send, Loader2, X, Search } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";

import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import ComposeComms from "@/components/comms/ComposeComms";
import { SkeletonRows } from "@/components/row/AppKit";

interface SubGroupOption { id: number; groupName: string; memberCount: number; }
interface MemberOption { memberId: number; memberName: string; email: string; }

export default function ComposeMassEmailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const editId = searchParams.get("editId") ? Number(searchParams.get("editId")) : null;
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [recipientType, setRecipientType] = useState("1");
  const [selectedSubgroupIds, setSelectedSubgroupIds] = useState<Set<number>>(new Set());
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const senderEmail = useMassEmailSender();
  const [fromName, setFromName] = useState("");
  const [replyName, setReplyName] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const commsOn = useFeatureLoadedOn("communication"); // N5: allowance instead of credits, language versions
  const subGroupsOn = useFeatureLoadedOn("sub_groups"); // switched off: no Subgroup recipients, no sub-group calls
  const [templateKey, setTemplateKey] = useState("");

  // Lookups
  const [rotaryYears, setRotaryYears] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState("");
  const [subgroups, setSubgroups] = useState<SubGroupOption[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Recipient count
  const [recipientCount, setRecipientCount] = useState({ totalMembers: 0, membersWithEmail: 0 });

  // Credits
  const [creditBalance, setCreditBalance] = useState<any>(null);

  // Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load club info
  useEffect(() => {
    async function loadClub() {
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
      } catch { /* ignore */ }
    }
    loadClub();
  }, [clubId]);

  // Load only years that have subgroup data
  useEffect(() => {
    if (!subGroupsOn) return;
    async function loadYears() {
      try {
        const years = await getClubSubGroupAvailableYears(clubId);
        setRotaryYears(years.map((y: any) => ({ id: y.id, yearLabel: y.yearLabel, isCurrent: false })));
        if (years.length > 0) setSelectedYearId(String((years.find((y: { yearLabel: string }) => y.yearLabel === rotaryYearOf(new Date())) ?? years[0]).id));
      } catch {}
    }
    loadYears();
  }, [clubId, subGroupsOn]);

  // Load subgroups when year changes
  useEffect(() => {
    if (!selectedYearId) return;
    async function loadSubgroups() {
      try {
        const groups = await getSubGroups(clubId, Number(selectedYearId));
        setSubgroups(groups.map((g: any) => ({ id: g.id, groupName: g.groupName, memberCount: g.memberCount })));
      } catch { setSubgroups([]); }
    }
    loadSubgroups();
  }, [clubId, selectedYearId]);

  // Load members for manual selection
  useEffect(() => {
    if (recipientType !== "3") return;
    async function loadMembers() {
      setLoadingMembers(true);
      try {
        const res = await getSubGroupClubMembers(clubId);
        setMembers(res.map((m: any) => ({ memberId: m.memberId, memberName: m.memberName, email: m.email || "" })));
      } catch { /* ignore */ }
      setLoadingMembers(false);
    }
    loadMembers();
  }, [clubId, recipientType]);

  // Load edit data
  useEffect(() => {
    if (!editId) return;
    async function loadEmail() {
      try {
        const detail = await getMassEmailDetail(clubId, editId!);
        setRecipientType(String(detail.recipientType));
        if (detail.subgroupIds) setSelectedSubgroupIds(new Set(detail.subgroupIds));
        else if (detail.fkSubgroupId) setSelectedSubgroupIds(new Set([detail.fkSubgroupId]));
        if (detail.recipientType === 3 && detail.recipients) {
          setSelectedMemberIds(new Set(detail.recipients.map((r: any) => r.memberId)));
        }
        setFromName(detail.fromName || "");
        setReplyName(detail.replyName || "");
        setReplyEmail(detail.replyEmail || "");
        setSubject(detail.subject || "");
        setEmailBody(detail.emailBody || "");
        setTemplateKey(detail.templateKey || "");
      } catch (err: any) {
        setErrorMessage("Failed to load email details.");
      }
      setLoading(false);
    }
    loadEmail();
  }, [clubId, editId]);

  // Load recipient count
  const fetchRecipientCount = useCallback(async () => {
    try {
      const p: Record<string, any> = { recipientType: Number(recipientType) };
      if (recipientType === "2" && selectedSubgroupIds.size > 0) p.subgroupIds = Array.from(selectedSubgroupIds).join(",");
      if (recipientType === "3" && selectedMemberIds.size > 0) {
        p.memberIds = Array.from(selectedMemberIds).join(",");
      }
      const res = await getMassEmailRecipientCount(clubId, p);
      setRecipientCount(res);
    } catch { /* ignore */ }
  }, [clubId, recipientType, selectedSubgroupIds, selectedMemberIds]);

  useEffect(() => { fetchRecipientCount(); }, [fetchRecipientCount]);

  // Load credit balance
  useEffect(() => {
    async function loadBalance() {
      try {
        const res = await getClubCreditBalance(clubId);
        setCreditBalance(res);
      } catch { /* ignore */ }
    }
    loadBalance();
  }, [clubId]);

  const insufficientCredits = !commsOn && creditBalance && recipientCount.membersWithEmail > creditBalance.emailRemaining;

  const handleSave = async (asDraft: boolean) => {
    if (!fromName.trim() || !subject.trim()) {
      setErrorMessage("From Name and Subject are required.");
      return;
    }
    if (!emailBody.trim()) {
      setErrorMessage("Email Body is required.");
      return;
    }

    setSaving(true);
    try {
      const data = {
        recipientType: Number(recipientType),
        subgroupIds: recipientType === "2" ? Array.from(selectedSubgroupIds) : null,
        memberIds: recipientType === "3" ? Array.from(selectedMemberIds) : null,
        fromName: fromName.trim(),
        replyName: replyName.trim() || null,
        replyEmail: replyEmail.trim() || null,
        subject: subject.trim(),
        emailBody: emailBody,
        saveAsDraft: asDraft,
        templateKey: templateKey || null,
      };

      let createdId: number | null = null;
      if (editId) {
        await updateMassEmail(clubId, editId, data);
        createdId = editId;
      } else {
        const result = await createMassEmail(clubId, data);
        createdId = result.id;
      }

      if (!asDraft && createdId) {
        // Trigger send after saving
        try {
          await sendMassEmail(clubId, createdId);
          setSuccessMessage("Email is being sent.");
        } catch (sendErr: any) {
          setErrorMessage(sendErr?.response?.data?.message || "Email saved but failed to send. You can retry from the listing.");
          setSaving(false);
          return;
        }
      } else {
        setSuccessMessage(editId ? "Email updated successfully." : "Email saved as draft.");
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save email.");
    }
    setSaving(false);
  };

  const toggleMember = (memberId: number) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) next.delete(memberId);
      else next.add(memberId);
      return next;
    });
  };

  const filteredMembers = members.filter(
    (m) => !memberSearch || m.memberName.toLowerCase().includes(memberSearch.toLowerCase()) || m.email.toLowerCase().includes(memberSearch.toLowerCase())
  );

  if (loading) return <RotaryLoader />;

  return (
    <ProtectedRoute>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-5 pb-10">
        <SaFormHeader back={<SaBack href={`/clubs/${clubId}/mass-emails`} label="Back" />} title={editId ? "Edit Mass Email" : "Compose Mass Email"} lead={<>{clubName}</>} />

        <div className="grid items-start gap-5 lg:grid-cols-3">
        {/* Section 2: Email Details */}
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Email Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>From Name *</Label>
                <Input value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="e.g. Rotary Club of..." />
              </div>
              {senderEmail && <div className="flex flex-col gap-1.5">
                <Label>Sender Email</Label>
                <Input value={senderEmail} disabled className="bg-background-tertiary-default" />
              </div>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Reply Name</Label>
                <Input value={replyName} onChange={(e) => setReplyName(e.target.value)} placeholder="Optional" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Reply Email</Label>
                <Input type="email" value={replyEmail} onChange={(e) => setReplyEmail(e.target.value)} placeholder="Optional" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Subject *</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Email Body *</Label>
              <Textarea
                value={emailBody} onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Write your email content here..."
                rows={10}
              />
            </div>
            {commsOn && <ComposeComms scope="clubs" ownerId={clubId} templateKey={templateKey} onTemplateKey={setTemplateKey} needed={recipientCount.membersWithEmail} />}
          </CardContent>
        </Card>

        {/* Section 1: Recipients */}
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Recipients</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {[
                { value: "1", label: "All Members" },
                ...(subGroupsOn ? [{ value: "2", label: "Subgroup" }] : []),
                { value: "3", label: "Select Members" },
              ].map((opt) => (
                <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio" name="recipientType" value={opt.value}
                    checked={recipientType === opt.value}
                    onChange={() => { setRecipientType(opt.value); setSelectedSubgroupIds(new Set()); setSelectedMemberIds(new Set()); }}
                    className="size-4 accent-[var(--color-text-primary)]"
                  />
                  <span className="text-body-regular text-text-primary">{opt.label}</span>
                </label>
              ))}
            </div>

            {recipientType === "2" && (
              <div className="space-y-3">
              <Select label="Rotary year" value={selectedYearId} onValueChange={v => { setSelectedYearId(v); setSelectedSubgroupIds(new Set()); }}>
                <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
                <SelectContent>
                  {rotaryYears.map(y => <SelectItem key={y.id} value={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (Current)" : ""}`}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="max-h-72 divide-y divide-separator-border overflow-y-auto rounded-2lg border border-border-button-default">
                {subgroups.length === 0 ? (
                  <div className="text-center py-4 text-text-tertiary text-sm">No subgroups found for this year</div>
                ) : subgroups.map((sg) => (
                  <label key={sg.id} className="flex items-center gap-3 px-3 py-2 hover:bg-background-tertiary-default cursor-pointer">
                    <Checkbox
                      checked={selectedSubgroupIds.has(sg.id)}
                      onCheckedChange={() => {
                        setSelectedSubgroupIds(prev => {
                          const next = new Set(prev);
                          if (next.has(sg.id)) next.delete(sg.id); else next.add(sg.id);
                          return next;
                        });
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-body-medium text-text-primary">{sg.groupName}</p>
                      <p className="m-0 text-caption-1-regular text-text-tertiary">{sg.memberCount} members</p>
                    </div>
                  </label>
                ))}
              </div>
              </div>
            )}

            {recipientType === "3" && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-tertiary" />
                  <Input
                    value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search members..." className="pl-10"
                  />
                </div>
                {loadingMembers ? (
                  <SkeletonRows />
                ) : (
                  <div className="max-h-72 divide-y divide-separator-border overflow-y-auto rounded-2lg border border-border-button-default">
                    {filteredMembers.map((m) => (
                      <label key={m.memberId} className="flex items-center gap-3 px-3 py-2 hover:bg-background-tertiary-default cursor-pointer">
                        <Checkbox
                          checked={selectedMemberIds.has(m.memberId)}
                          onCheckedChange={() => toggleMember(m.memberId)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="m-0 truncate text-body-medium text-text-primary">{m.memberName}</p>
                          <p className="m-0 text-caption-1-regular text-text-tertiary truncate">{m.email || "No email"}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="m-0 rounded-2lg bg-background-secondary-default px-3 py-2 text-body-regular text-text-secondary">
              {recipientCount.totalMembers} member{recipientCount.totalMembers !== 1 ? "s" : ""} selected ({recipientCount.membersWithEmail} have email)
            </p>
          </CardContent>
        </Card>

        </div>

        {/* Section 3: Actions */}
        <Card>
          <CardContent className="pt-6">
            {insufficientCredits && (
              <div className="mb-4 rounded-2lg bg-status-orange-background p-3 text-body-regular text-status-orange-text">
                Insufficient email credits ({creditBalance?.emailRemaining || 0} available / {recipientCount.membersWithEmail} needed). You can save as draft.
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="outline" onClick={() => handleSave(true)} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Save as Draft
              </Button>
              <Button
                onClick={() => handleSave(false)}
                disabled={saving || insufficientCredits || recipientCount.membersWithEmail === 0}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                Send to {recipientCount.membersWithEmail} member{recipientCount.membersWithEmail !== 1 ? "s" : ""}
              </Button>
              <Button variant="ghost" className="text-text-error-primary" onClick={() => router.push(`/clubs/${clubId}/mass-emails`)}>
                <X className="h-4 w-4 mr-2" />
                Discard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <SuccessAlert
        open={!!successMessage}
        title="Success"
        description={successMessage || ""}
        onOk={() => { setSuccessMessage(null); router.push(`/clubs/${clubId}/mass-emails`); }}
      />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
