"use client";

/**
 * Club Admin · Communication → Mass Email → Compose (V2, inside the club-admin shell).
 * Same club-scoped recipient logic as the V1 compose, rebuilt in the V2 dashboard:
 * clubId from useAuth().selectedClubId, Back/Discard/Save return to ?returnTo=
 * (the Communication → Mass Email tab).
 */

import { rotaryYearOf } from "@/lib/format";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createMassEmail, updateMassEmail, sendMassEmail, getMassEmailDetail, getClub,
  getSubGroups, getSubGroupClubMembers, getClubSubGroupAvailableYears,
  getMassEmailRecipientCount, getClubCreditBalance,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { AgBento, AgCard, AgPage, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { RiArrowLeftLine, RiCloseLine, RiSave3Line, RiSendPlaneLine } from "@remixicon/react";
import { Busy } from "../../commsUi";
import RichTextEditor from "@/components/RichTextEditor";
import { useMassEmailSender } from "@/hooks/useMassEmailSender";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeatureOn } from "@/components/FeatureGate";
import ContactGroupPicker from "@/components/contacts/ContactGroupPicker";
import { CONTACTS_FEATURE } from "@/lib/contacts";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import ComposeComms from "@/components/comms/ComposeComms";
import { SkeletonRows } from "@/components/row/AppKit";
import ComposeTools, { uploadPendingAttachments } from "@/components/massEmail/ComposeTools";

interface SubGroupOption { id: number; groupName: string; memberCount: number; }
interface MemberOption { memberId: number; memberName: string; email: string; }

export default function ClubAdminComposeMassEmailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { selectedClubId, isSuperAdmin, isAdmin, user } = useAuth();
  const clubId = selectedClubId ?? 0;
  const editId = searchParams.get("editId") ? Number(searchParams.get("editId")) : null;
  const returnTo = searchParams.get("returnTo") || "/club-admin-dashboard/communication?tab=massemail";

  // A mass email carries no Rotary year, so writing one needs CURRENT-year
  // rights — the same rule the list uses. There is nothing to READ on a compose
  // screen, so someone without them goes back to the list rather than filling
  // in a form the server would refuse. The list hides Compose for the same
  // reason; this only catches a typed URL.
  //
  // ⚠️ Waits for currentYearId. Until the years arrive it is undefined, which
  // reads as "cannot edit" — bouncing on that would throw out an admin who is
  // entitled to be here, on nothing more than a slow request.
  const { currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(yearRights, currentYearId, isSuperAdmin);
  useEffect(() => {
    if (currentYearId !== undefined && !canManage) router.replace(returnTo);
  }, [canManage, currentYearId, returnTo, router]);

  const [clubName, setClubName] = useState("");
  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);

  const [recipientType, setRecipientType] = useState("1");
  const [selectedSubgroupIds, setSelectedSubgroupIds] = useState<Set<number>>(new Set());
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  // Recipient type 4: contact groups (non-members), while the contacts_growth feature is on.
  const contactsOn = useFeatureOn(CONTACTS_FEATURE);
  const [selectedContactGroupIds, setSelectedContactGroupIds] = useState<Set<number>>(new Set());
  const senderEmail = useMassEmailSender();
  const [fromName, setFromName] = useState("");
  const [replyName, setReplyName] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const commsOn = useFeatureLoadedOn("communication"); // N5: allowance instead of credits, language versions
  const subGroupsOn = useFeatureLoadedOn("sub_groups"); // switched off: no Subgroup recipients, no sub-group calls
  const [templateKey, setTemplateKey] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [rotaryYears, setRotaryYears] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState("");
  const [subgroups, setSubgroups] = useState<SubGroupOption[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [recipientCount, setRecipientCount] = useState({ totalMembers: 0, membersWithEmail: 0 });
  const [creditBalance, setCreditBalance] = useState<any>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => { if (clubId) getClub(clubId).then((c) => setClubName(c.clubName)).catch(() => {}); }, [clubId]);

  useEffect(() => {
    if (!clubId || !subGroupsOn) return;
    getClubSubGroupAvailableYears(clubId).then((years) => {
      setRotaryYears(years.map((y: any) => ({ id: y.id, yearLabel: y.yearLabel, isCurrent: false })));
      if (years.length > 0) setSelectedYearId(String((years.find((y: { yearLabel: string }) => y.yearLabel === rotaryYearOf(new Date())) ?? years[0]).id));
    }).catch(() => {});
  }, [clubId, subGroupsOn]);

  useEffect(() => {
    if (!selectedYearId || !clubId) return;
    getSubGroups(clubId, Number(selectedYearId))
      .then((groups) => setSubgroups(groups.map((g: any) => ({ id: g.id, groupName: g.groupName, memberCount: g.memberCount }))))
      .catch(() => setSubgroups([]));
  }, [clubId, selectedYearId]);

  useEffect(() => {
    if (recipientType !== "3" || !clubId) return;
    setLoadingMembers(true);
    getSubGroupClubMembers(clubId)
      .then((res) => setMembers(res.map((m: any) => ({ memberId: m.memberId, memberName: m.memberName, email: m.email || "" }))))
      .catch(() => {})
      .finally(() => setLoadingMembers(false));
  }, [clubId, recipientType]);

  useEffect(() => {
    if (!editId || !clubId) return;
    getMassEmailDetail(clubId, editId).then((detail) => {
      setRecipientType(String(detail.recipientType));
      if (detail.subgroupIds) setSelectedSubgroupIds(new Set(detail.subgroupIds));
      else if (detail.fkSubgroupId) setSelectedSubgroupIds(new Set([detail.fkSubgroupId]));
      if (detail.recipientType === 3 && detail.recipients) setSelectedMemberIds(new Set(detail.recipients.map((r: any) => r.memberId)));
      if (detail.recipientType === 4) setSelectedContactGroupIds(new Set(detail.contactGroupIds ?? []));
      setFromName(detail.fromName || ""); setReplyName(detail.replyName || ""); setReplyEmail(detail.replyEmail || "");
      setSubject(detail.subject || ""); setEmailBody(detail.emailBody || ""); setTemplateKey(detail.templateKey || "");
    }).catch(() => setErrorMessage("Failed to load email details.")).finally(() => setLoading(false));
  }, [clubId, editId]);

  const fetchRecipientCount = useCallback(async () => {
    if (!clubId) return;
    try {
      const p: Record<string, any> = { recipientType: Number(recipientType) };
      if (recipientType === "2" && selectedSubgroupIds.size > 0) p.subgroupIds = Array.from(selectedSubgroupIds).join(",");
      if (recipientType === "3" && selectedMemberIds.size > 0) p.memberIds = Array.from(selectedMemberIds).join(",");
      if (recipientType === "4" && selectedContactGroupIds.size > 0) p.contactGroupIds = Array.from(selectedContactGroupIds).join(",");
      setRecipientCount(await getMassEmailRecipientCount(clubId, p));
    } catch { /* ignore */ }
  }, [clubId, recipientType, selectedSubgroupIds, selectedMemberIds, selectedContactGroupIds]);
  useEffect(() => { fetchRecipientCount(); }, [fetchRecipientCount]);

  useEffect(() => { if (clubId) getClubCreditBalance(clubId).then(setCreditBalance).catch(() => {}); }, [clubId]);

  const insufficientCredits = !commsOn && creditBalance && recipientCount.membersWithEmail > creditBalance.emailRemaining;
  // Quill renders an empty document as "<p><br></p>" — strip tags to detect a
  // genuinely empty body so the "required" check isn't fooled by the markup.
  const bodyIsEmpty = !emailBody || emailBody.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, "").trim() === "";

  const handleSave = async (asDraft: boolean) => {
    if (!fromName.trim() || !subject.trim()) { setErrorMessage("From Name and Subject are required."); return; }
    if (bodyIsEmpty) { setErrorMessage("Email Body is required."); return; }
    setSaving(true);
    try {
      const data = {
        recipientType: Number(recipientType),
        subgroupIds: recipientType === "2" ? Array.from(selectedSubgroupIds) : null,
        memberIds: recipientType === "3" ? Array.from(selectedMemberIds) : null,
        contactGroupIds: recipientType === "4" ? Array.from(selectedContactGroupIds) : null,
        fromName: fromName.trim(), replyName: replyName.trim() || null, replyEmail: replyEmail.trim() || null,
        subject: subject.trim(), emailBody, saveAsDraft: asDraft, templateKey: templateKey || null,
      };
      let createdId: number | null = null;
      if (editId) { await updateMassEmail(clubId, editId, data); createdId = editId; }
      else { createdId = (await createMassEmail(clubId, data)).id; }
      if (createdId && pendingFiles.length > 0) {
        try { await uploadPendingAttachments("clubs", clubId, createdId, pendingFiles); setPendingFiles([]); }
        catch (upErr: any) { setErrorMessage(upErr?.response?.data?.message || "The email is saved, but a file could not be attached. Open the draft and attach it again."); setSaving(false); return; }
      }
      if (!asDraft && createdId) {
        try { await sendMassEmail(clubId, createdId); setSuccessMessage("Email is being sent."); }
        catch (sendErr: any) { setErrorMessage(sendErr?.response?.data?.message || "Email saved but failed to send. Retry from the list."); setSaving(false); return; }
      } else { setSuccessMessage(editId ? "Email updated successfully." : "Email saved as draft."); }
    } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to save email."); }
    setSaving(false);
  };

  const toggleMember = (memberId: number) => setSelectedMemberIds((prev) => {
    const next = new Set(prev); next.has(memberId) ? next.delete(memberId) : next.add(memberId); return next;
  });
  const filteredMembers = members.filter((m) => !memberSearch || m.memberName.toLowerCase().includes(memberSearch.toLowerCase()) || m.email.toLowerCase().includes(memberSearch.toLowerCase()));

  if (!clubId) return null;
  // The effect above is already sending them back; don't flash the form first.
  if (currentYearId !== undefined && !canManage) return null;
  if (loading) return <SkeletonRows />;

  return (
    <ProtectedRoute>
      <AgPage>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="secondary" iconOnly leadingIcon={RiArrowLeftLine} onClick={() => router.push(returnTo)} aria-label="Back" />
            <div className="min-w-0">
              <h1 className="m-0 text-title-2-semibold text-text-primary">{editId ? "Edit mass email" : "Compose mass email"}</h1>
              <p className="m-0 mt-0.5 text-body-regular text-text-secondary">{clubName ? `${clubName}. ` : ""}Pick who gets it, write it, then send or keep it as a draft.</p>
            </div>
          </div>
        </div>

        <AgBento>
          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:col-span-4 lg:self-start">
            <AgCard>
              <AgSectionHead title="Recipients" hint="Who this email goes to" />
              <div className="flex flex-col gap-4">
            {/* A Select, not a segmented control: four long options do not fit a 1/3 column or a phone. */}
            <Select
              label="Send to"
              className="w-full"
              selectedKey={recipientType}
              onSelectionChange={(k) => {
                if (k == null) return;
                setRecipientType(String(k)); setSelectedSubgroupIds(new Set()); setSelectedMemberIds(new Set()); setSelectedContactGroupIds(new Set());
              }}
            >
              {[{ value: "1", label: "All Members" }, ...(subGroupsOn ? [{ value: "2", label: "Subgroup" }] : []), { value: "3", label: "Select Members" },
                ...(contactsOn ? [{ value: "4", label: "Contact groups (non-members)" }] : [])].map((opt) => (
                <SelectItem key={opt.value} id={opt.value}>{opt.label}</SelectItem>
              ))}
            </Select>

            {recipientType === "2" && (
              <div className="flex flex-col gap-3">
                <Select
                  aria-label="Rotary year"
                  className="w-full"
                  selectedKey={selectedYearId || null}
                  onSelectionChange={(k) => { if (k == null) return; setSelectedYearId(String(k)); setSelectedSubgroupIds(new Set()); }}
                >
                  {rotaryYears.map((y) => <SelectItem key={y.id} id={String(y.id)}>{y.yearLabel}</SelectItem>)}
                </Select>
                <div className="max-h-60 overflow-y-auto rounded-2lg border border-separator-border divide-y divide-separator-border">
                  {subgroups.length === 0 ? (
                    <div className="py-4 text-center text-body-medium text-text-secondary">No subgroups found for this year</div>
                  ) : subgroups.map((sg) => (
                    <Checkbox
                      key={sg.id}
                      className="flex w-full px-3 py-2 hover:bg-background-secondary-default"
                      isSelected={selectedSubgroupIds.has(sg.id)}
                      onChange={() => setSelectedSubgroupIds((prev) => {
                        const next = new Set(prev); next.has(sg.id) ? next.delete(sg.id) : next.add(sg.id); return next; })}
                    >
                      <span className="block min-w-0"><span className="block text-body-medium">{sg.groupName}</span><span className="block text-caption-1-medium text-text-secondary">{sg.memberCount} members</span></span>
                    </Checkbox>
                  ))}
                </div>
              </div>
            )}

            {recipientType === "3" && (
              <div className="flex flex-col gap-3">
                <SearchField aria-label="Search members" value={memberSearch} onChange={setMemberSearch} placeholder="Search members..." />
                {loadingMembers ? (
                  <SkeletonRows />
                ) : (
                  <div className="max-h-60 overflow-y-auto rounded-2lg border border-separator-border divide-y divide-separator-border">
                    {filteredMembers.map((m) => (
                      <Checkbox
                        key={m.memberId}
                        className="flex w-full px-3 py-2 hover:bg-background-secondary-default"
                        isSelected={selectedMemberIds.has(m.memberId)}
                        onChange={() => toggleMember(m.memberId)}
                      >
                        <span className="block min-w-0"><span className="block truncate text-body-medium">{m.memberName}</span><span className="block truncate text-caption-1-medium text-text-secondary">{m.email || "No email"}</span></span>
                      </Checkbox>
                    ))}
                  </div>
                )}
              </div>
            )}

            {recipientType === "4" && (
              <ContactGroupPicker scope="clubs" ownerId={clubId} selected={selectedContactGroupIds} onChange={setSelectedContactGroupIds} />
            )}

              </div>
            </AgCard>

            <AgCard>
              <AgSectionHead title="Summary" />
              <dl className="m-0 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-body-medium text-text-secondary">Selected</dt>
                  <dd className="m-0 text-title-1-medium tabular-nums text-text-primary">{fmtInt(recipientCount.totalMembers)}</dd>
                  <dd className="m-0 text-caption-1-medium text-text-secondary">{recipientType === "4" ? "contacts" : "members"}</dd>
                </div>
                <div>
                  <dt className="text-body-medium text-text-secondary">Have email</dt>
                  <dd className="m-0 text-title-1-medium tabular-nums text-text-primary">{fmtInt(recipientCount.membersWithEmail)}</dd>
                  <dd className="m-0 text-caption-1-medium text-text-secondary">will receive it</dd>
                </div>
              </dl>
              {recipientCount.totalMembers > 0 && (
                <div className="mt-4 flex flex-col gap-1.5">
                  <AgProgress value={(recipientCount.membersWithEmail / recipientCount.totalMembers) * 100} label="Share of selected recipients with an email address" />
                  <p className="m-0 text-caption-1-medium text-text-secondary">
                    {Math.round((recipientCount.membersWithEmail / recipientCount.totalMembers) * 100)}% of the selection has an email address
                  </p>
                </div>
              )}
              {!commsOn && creditBalance && (
                <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-separator-border pt-4">
                  <span className="text-body-medium text-text-secondary">Email credits</span>
                  <span className="text-body-semibold tabular-nums text-text-primary">
                    {fmtInt(creditBalance.emailRemaining ?? 0)} left
                    <span className="ms-2 text-body-medium text-text-secondary">uses {fmtInt(recipientCount.membersWithEmail)}</span>
                  </span>
                </div>
              )}
            </AgCard>
          </div>

          <AgCard className="lg:col-span-8">
            <AgSectionHead title="Message" hint="Sender, subject and the email itself" />
            <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="From Name *" value={fromName} onChange={setFromName} placeholder="e.g. Rotary Club of..." />
              {senderEmail && <Input label="Sender Email" value={senderEmail} isDisabled />}
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Reply Name" value={replyName} onChange={setReplyName} placeholder="Optional" />
              <Input label="Reply Email" type="email" value={replyEmail} onChange={setReplyEmail} placeholder="Optional" />
            </div>
            <Input label="Subject *" value={subject} onChange={setSubject} placeholder="Email subject" />
            <div className="flex flex-col gap-1"><Label>Email Body *</Label><RichTextEditor value={emailBody} onChange={setEmailBody} placeholder="Write your email content here..." /></div>
            <ComposeTools scope="clubs" ownerId={clubId} emailId={editId} subject={subject} body={emailBody}
              onApply={(s, b) => { setSubject(s); setEmailBody(b); }} pendingFiles={pendingFiles} onPendingFiles={setPendingFiles} />
            {commsOn && <ComposeComms scope="clubs" ownerId={clubId} templateKey={templateKey} onTemplateKey={setTemplateKey} needed={recipientCount.membersWithEmail} />}
            </div>

            {insufficientCredits && (
              <div role="alert" className="mt-5 rounded-lg bg-status-orange-background p-3 text-body-medium text-status-orange-text">
                Insufficient email credits ({creditBalance?.emailRemaining || 0} available / {recipientCount.membersWithEmail} needed). You can save as draft.
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-separator-border pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end [&>button]:max-sm:w-full">
              <Button variant="ghost" className="text-text-destructive sm:me-auto" onClick={() => router.push(returnTo)} leadingIcon={RiCloseLine}>Discard</Button>
              <Button variant="secondary" onClick={() => handleSave(true)} disabled={saving} leadingIcon={saving ? Busy : RiSave3Line}>
                Save as Draft
              </Button>
              <Button onClick={() => handleSave(false)} disabled={saving || insufficientCredits || recipientCount.membersWithEmail === 0} leadingIcon={saving ? Busy : RiSendPlaneLine}>
                Send to {recipientCount.membersWithEmail} {recipientType === "4" ? "contact" : "member"}{recipientCount.membersWithEmail !== 1 ? "s" : ""}
              </Button>
            </div>
          </AgCard>
        </AgBento>
      </AgPage>

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => { setSuccessMessage(null); router.push(returnTo); }} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
    </ProtectedRoute>
  );
}
