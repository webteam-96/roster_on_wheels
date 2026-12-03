"use client";

/**
 * V2 — Mass Email compose / edit under the District Admin dashboard shell.
 * ---------------------------------------------------------------------------
 * Additive port of the V1 compose
 *   (src/app/districts/[id]/mass-emails/compose/page.tsx)
 * with V2 conventions:
 *   - districtId from useAuth().selectedDistrictId (no /districts/[id] param).
 *   - Reads ?editId= (edit a draft) and ?returnTo= (+ ?yearId= passthrough).
 *   - Save Draft / Save & Send / Cancel all land on returnTo || the Mass Email
 *     listing, with ?yearId= preserved.
 *   - Body is the shared RichTextEditor (react-quill-new) — full toolbar with
 *     font/size, bold/italic/underline, colour, alignment, lists, link and image.
 *     The image button inlines a base64 data-URI (no upload endpoint); Brevo sends
 *     the editor HTML as-is via htmlContent.
 *   - Design palette: navy #17458f, gold #F7A81B, slate borders/text.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createDistrictMassEmail, updateDistrictMassEmail, sendDistrictMassEmail,
  getDistrictMassEmailDetail, getDistrict, getDistrictClubs, getDistrictSubGroups,
  getDistrictSubGroupAvailableYears, getDistrictMassEmailRecipientCount,
  getDistrictCreditBalance, getRotaryYears, getMassEmailSenderInfo,
} from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYearless } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import ComposeComms from "@/components/comms/ComposeComms";
import ComposeTools, { uploadPendingAttachments } from "@/components/massEmail/ComposeTools";
import { RiArrowLeftLine, RiSave3Line, RiSendPlaneLine } from "@remixicon/react";
import { AgCard, AgKpi, AgPage, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { Button as BButton } from "@/components/base/buttons/button";
import { Checkbox as BCheckbox } from "@/components/base/checkbox/checkbox";
import { Input as BInput } from "@/components/base/input/input";
import { Label as BLabel } from "@/components/base/input/label";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { cx } from "@/utils/cx";
import RichTextEditor from "@/components/RichTextEditor";
import { useFeatureOn } from "@/components/FeatureGate";
import ContactGroupPicker from "@/components/contacts/ContactGroupPicker";
import { CONTACTS_FEATURE } from "@/lib/contacts";

import { appLocale } from "@/lib/appFormat";
const BASE = "/district-admin-dashboard/quick-links/mass-email";

function withSearch(base: string, extra: Record<string, string | null | undefined>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

interface ClubOption { id: number; clubName: string; }
interface SubGroupOption { id: number; groupName: string; memberCount: number; }

export default function DistrictAdminMassEmailComposePage() {
  const { selectedDistrictId, isSuperAdmin, isAdmin, user } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const yearId = searchParams.get("yearId");
  const editId = searchParams.get("editId") ? Number(searchParams.get("editId")) : null;

  const goBack = () => router.push(withSearch(returnTo || BASE, { yearId }));

  // A mass email carries no Rotary year, so writing one needs CURRENT-year
  // rights. There is nothing to READ on a compose screen, so someone without
  // them goes back to the listing rather than filling in a form the server
  // would refuse. The listing hides the Compose button for the same reason —
  // this only catches a typed URL.
  const { currentYearId: dCurrentYearId } = useRotaryYears();
  const rights = useMemo(() => districtYearRights(user?.scopedRoles, districtId), [user?.scopedRoles, districtId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(rights, dCurrentYearId, isSuperAdmin);

  // ⚠️ Waits for dCurrentYearId. Until the years arrive it is undefined, which
  // reads as "cannot edit" — bouncing on that would throw out an admin who is
  // perfectly entitled to be here, on nothing more than a slow request.
  const backTo = withSearch(returnTo || BASE, { yearId });
  useEffect(() => {
    if (dCurrentYearId !== undefined && !canManage) router.replace(backTo);
  }, [canManage, dCurrentYearId, backTo, router]);

  const [districtName, setDistrictName] = useState("");
  const [loading, setLoading] = useState(!!editId);
  const [saving, setSaving] = useState(false);

  // Recipients
  const [recipientType, setRecipientType] = useState("1"); // 1=All, 2=Clubs, 3=Subgroups
  const [selectedClubIds, setSelectedClubIds] = useState<Set<number>>(new Set());
  const [selectedSubgroupIds, setSelectedSubgroupIds] = useState<Set<number>>(new Set());
  // Recipient type 4: the district's contact groups (non-members), while the contacts_growth feature is on.
  const contactsOn = useFeatureOn(CONTACTS_FEATURE);
  const [selectedContactGroupIds, setSelectedContactGroupIds] = useState<Set<number>>(new Set());

  // Email fields
  const [fromName, setFromName] = useState("");
  const [replyName, setReplyName] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const commsOn = useFeatureLoadedOn("communication"); // N5: allowance instead of credits, language versions
  const subGroupsOn = useFeatureLoadedOn("sub_groups"); // switched off: no Subgroup recipients, no sub-group calls
  const [templateKey, setTemplateKey] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  // Lookups
  const [clubs, setClubs] = useState<ClubOption[]>([]);
  const [rotaryYears, setRotaryYears] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState("");
  const [subgroups, setSubgroups] = useState<SubGroupOption[]>([]);

  const [recipientCount, setRecipientCount] = useState({ totalMembers: 0, membersWithEmail: 0 });
  // Email credit balance — Send is blocked when membersWithEmail exceeds emailRemaining.
  // Save Draft still works because the backend only deducts credits at send-time.
  const [emailRemaining, setEmailRemaining] = useState<number | null>(null);
  // Sender email fetched from API so the compose UI always shows the exact
  // From-address Brevo will use (configured server-side, not hardcoded).
  const [senderEmail, setSenderEmail] = useState<string>("support@example.org");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!districtId) return;
    getDistrict(districtId).then((d) => setDistrictName(`District ${d.districtNumber}`)).catch(() => {});
  }, [districtId]);

  useEffect(() => {
    if (!districtId) return;
    getDistrictClubs(districtId).then((res) => setClubs(res.map((c: any) => ({ id: c.id, clubName: c.clubName })))).catch(() => {});
  }, [districtId]);

  useEffect(() => {
    if (!districtId || !subGroupsOn) return;
    // Load subgroup-available years for the dropdown, and default the
    // selection to the CURRENT rotary year (found via getRotaryYears) if
    // that year exists in the available list — otherwise fall back to the
    // first available year. This means when the admin picks the "Subgroups"
    // radio, the current-year subgroups appear straight away.
    async function load() {
      try {
        const [years, allYears] = await Promise.all([
          getDistrictSubGroupAvailableYears(districtId),
          getRotaryYears().catch(() => []),
        ]);
        setRotaryYears(years.map((y: any) => ({ id: y.id, yearLabel: y.yearLabel })));
        if (years.length > 0) {
          const currentYear = allYears.find((y: any) => y.isCurrent);
          const currentInAvailable = currentYear && years.some((y: any) => y.id === currentYear.id);
          setSelectedYearId(String(currentInAvailable ? currentYear.id : years[0].id));
        }
      } catch {}
    }
    load();
  }, [districtId, subGroupsOn]);

  // Fetch district email credit balance so we can validate before
  // sending. Server-side check exists too (throws "Insufficient Email
  // credits…"); this just makes the UX obvious rather than surprising the
  // admin at Send-time.
  useEffect(() => {
    if (!districtId) return;
    getDistrictCreditBalance(districtId)
      .then((b: any) => setEmailRemaining(Number(b.emailRemaining ?? 0)))
      .catch(() => setEmailRemaining(null));
  }, [districtId]);

  useEffect(() => {
    getMassEmailSenderInfo()
      .then((r) => { if (r?.senderEmail) setSenderEmail(r.senderEmail); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!districtId || !selectedYearId) return;
    async function load() {
      try {
        const groups = await getDistrictSubGroups(districtId, Number(selectedYearId));
        setSubgroups(groups.map((g: any) => ({ id: g.id, groupName: g.groupName, memberCount: g.memberCount || 0 })));
      } catch { setSubgroups([]); }
    }
    load();
  }, [districtId, selectedYearId]);

  useEffect(() => {
    if (!districtId || !editId) return;
    async function loadEmail() {
      try {
        const detail = await getDistrictMassEmailDetail(districtId, editId!);
        setRecipientType(String(detail.recipientType));
        if (detail.clubIds) setSelectedClubIds(new Set(detail.clubIds));
        if (detail.subgroupIds) setSelectedSubgroupIds(new Set(detail.subgroupIds));
        else if (detail.fkSubgroupId) setSelectedSubgroupIds(new Set([detail.fkSubgroupId]));
        if (detail.recipientType === 4) setSelectedContactGroupIds(new Set(detail.contactGroupIds ?? []));
        setFromName(detail.fromName || "");
        setReplyName(detail.replyName || "");
        setReplyEmail(detail.replyEmail || "");
        setSubject(detail.subject || "");
        setEmailBody(detail.emailBody || "");
        setTemplateKey(detail.templateKey || "");
      } catch { setErrorMessage("Failed to load email details."); }
      setLoading(false);
    }
    loadEmail();
  }, [districtId, editId]);

  const fetchRecipientCount = useCallback(async () => {
    if (!districtId) return;
    try {
      const p: Record<string, any> = { recipientType: Number(recipientType) };
      if (recipientType === "2" && selectedClubIds.size > 0) p.clubIds = Array.from(selectedClubIds).join(",");
      if (recipientType === "3" && selectedSubgroupIds.size > 0) p.subgroupIds = Array.from(selectedSubgroupIds).join(",");
      if (recipientType === "4" && selectedContactGroupIds.size > 0) p.contactGroupIds = Array.from(selectedContactGroupIds).join(",");
      const res = await getDistrictMassEmailRecipientCount(districtId, p);
      setRecipientCount(res);
    } catch {}
  }, [districtId, recipientType, selectedClubIds, selectedSubgroupIds, selectedContactGroupIds]);

  useEffect(() => { fetchRecipientCount(); }, [fetchRecipientCount]);

  // Insufficient when we're actually going to send AND we know the balance
  // AND the number of email-having members exceeds what's left in the wallet.
  // Save Draft always allowed — no credits deducted.
  const insufficientCredits =
    !commsOn && emailRemaining !== null && recipientCount.membersWithEmail > emailRemaining;

  const handleSave = async (asDraft: boolean) => {
    if (!fromName.trim() || !subject.trim()) { setErrorMessage("From Name and Subject are required."); return; }
    if (!emailBody.trim() || emailBody === "<p><br></p>") { setErrorMessage("Email Body is required."); return; }
    if (!asDraft) {
      if (recipientCount.membersWithEmail === 0) {
        setErrorMessage("No recipients with an email address in the current selection.");
        return;
      }
      if (insufficientCredits) {
        setErrorMessage(
          `Insufficient email credits. Need ${recipientCount.membersWithEmail} credit(s), only ${emailRemaining} available. Please top up the wallet or narrow the recipient list.`
        );
        return;
      }
    }

    setSaving(true);
    try {
      const data = {
        recipientType: Number(recipientType),
        clubIds: recipientType === "2" ? Array.from(selectedClubIds) : null,
        subgroupIds: recipientType === "3" ? Array.from(selectedSubgroupIds) : null,
        contactGroupIds: recipientType === "4" ? Array.from(selectedContactGroupIds) : null,
        fromName: fromName.trim(),
        replyName: replyName.trim() || null,
        replyEmail: replyEmail.trim() || null,
        subject: subject.trim(),
        emailBody,
        saveAsDraft: asDraft,
        templateKey: templateKey || null,
      };

      let createdId: number | null = null;
      if (editId) {
        await updateDistrictMassEmail(districtId, editId, data);
        createdId = editId;
      } else {
        const result = await createDistrictMassEmail(districtId, data);
        createdId = result.id;
      }

      if (createdId && pendingFiles.length > 0) {
        try { await uploadPendingAttachments("districts", districtId, createdId, pendingFiles); setPendingFiles([]); }
        catch (upErr: any) { setErrorMessage(upErr?.response?.data?.message || "The email is saved, but a file could not be attached. Open the draft and attach it again."); setSaving(false); return; }
      }

      if (!asDraft && createdId) {
        try {
          await sendDistrictMassEmail(districtId, createdId);
          setSuccessMessage("Email is being sent.");
        } catch (sendErr: any) {
          setErrorMessage(sendErr?.response?.data?.message || "Email saved but failed to send.");
          setSaving(false);
          return;
        }
      } else {
        setSuccessMessage(editId ? "Email updated." : "Email saved as draft.");
      }

      setTimeout(goBack, 1200);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to save email.");
    }
    setSaving(false);
  };

  const toggleClub = (id: number) => setSelectedClubIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleSubgroup = (id: number) => setSelectedSubgroupIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (!districtId) return null;
  // The effect above is already sending them back; don't flash the form first.
  if (dCurrentYearId !== undefined && !canManage) return null;
  if (loading) return (
    <AgPage>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
        <Skeleton className="h-[560px] rounded-2lg lg:col-span-8" />
        <Skeleton className="h-[360px] rounded-2lg lg:col-span-4" />
      </div>
    </AgPage>
  );

  const recipientOptions = [
    { value: "1", label: "All members", hint: "Every member of the district with an email" },
    { value: "2", label: "Clubs", hint: "Members of the clubs you tick" },
    ...(subGroupsOn ? [{ value: "3", label: "Sub groups", hint: "Members of the sub groups you tick" }] : []),
    ...(contactsOn ? [{ value: "4", label: "Contact groups", hint: "Non-members in your contact groups" }] : []),
  ];
  const sendBlockedReason = insufficientCredits
    ? `Insufficient email credits. Need ${recipientCount.membersWithEmail} but only ${emailRemaining} available.`
    : recipientCount.membersWithEmail === 0 ? "No recipients with an email address." : undefined;

  return (
    <ProtectedRoute>
      <AgPage>
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 text-title-1-medium text-text-primary">{editId ? "Edit mass email" : "Compose mass email"}</h1>
            <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">{districtName ? `${districtName}: ` : ""}Write the email, choose who gets it, then save it as a draft or send it.</p>
          </div>
          <BButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={goBack}>Back</BButton>
        </header>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <AgCard className="min-w-0 lg:col-span-8">
            <AgSectionHead title="Email" hint="Sent from the address below. Replies go to the reply email when you give one." />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <BInput label="From name" isRequired value={fromName} onChange={setFromName} placeholder="For example Rotary District 3141" />
              <BInput label="Sender email" value={senderEmail} isDisabled />
              <BInput label="Reply name" value={replyName} onChange={setReplyName} placeholder="Optional" />
              <BInput label="Reply email" type="email" value={replyEmail} onChange={setReplyEmail} placeholder="Optional" />
              <BInput className="sm:col-span-2" label="Subject" isRequired value={subject} onChange={setSubject} placeholder="Email subject" />
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <BLabel isRequired>Email body</BLabel>
                <RichTextEditor value={emailBody} onChange={setEmailBody} placeholder="Write your email content here..." />
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-4 border-t border-separator-border pt-4">
              <ComposeTools scope="districts" ownerId={districtId} emailId={editId} subject={subject} body={emailBody}
                onApply={(s, b) => { setSubject(s); setEmailBody(b); }} pendingFiles={pendingFiles} onPendingFiles={setPendingFiles} />
              {commsOn && <ComposeComms scope="districts" ownerId={districtId} templateKey={templateKey} onTemplateKey={setTemplateKey} needed={recipientCount.membersWithEmail} />}
            </div>
          </AgCard>

          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:col-span-4">
            <AgCard>
              <AgSectionHead title="Recipients" />
              <div role="radiogroup" aria-label="Recipients" className="flex flex-col gap-2">
                {recipientOptions.map((opt) => (
                  <label key={opt.value} className={cx("flex cursor-pointer items-start gap-3 rounded-2lg border px-3 py-2.5",
                    recipientType === opt.value ? "border-border-button-active bg-background-secondary-default" : "border-separator-border")}>
                    <input type="radio" name="recipientType" value={opt.value} checked={recipientType === opt.value}
                      onChange={() => { setRecipientType(opt.value); setSelectedClubIds(new Set()); setSelectedSubgroupIds(new Set()); setSelectedContactGroupIds(new Set()); }}
                      className="mt-1 accent-azure" />
                    <span className="min-w-0">
                      <span className="block text-body-medium text-text-primary">{opt.label}</span>
                      <span className="block text-caption-1-regular text-text-secondary">{opt.hint}</span>
                    </span>
                  </label>
                ))}
              </div>

              {recipientType === "2" && (
                <div className="mt-4">
                  <p className="m-0 mb-2 text-caption-1-medium text-text-secondary">{selectedClubIds.size} of {clubs.length} clubs ticked</p>
                  <ul className="m-0 max-h-64 list-none overflow-y-auto rounded-2lg border border-separator-border p-0">
                    {clubs.length === 0 ? <li className="p-4 text-center text-body-regular text-text-secondary">No clubs found</li> : clubs.map((c) => (
                      <li key={c.id} className="border-t border-separator-border first:border-t-0">
                        <BCheckbox className="flex w-full px-3 py-2 hover:bg-background-secondary-default" isSelected={selectedClubIds.has(c.id)} onChange={() => toggleClub(c.id)}>
                          <span className="text-body-regular text-text-primary">{c.clubName}</span>
                        </BCheckbox>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {recipientType === "3" && (
                <div className="mt-4 flex flex-col gap-3">
                  <FieldSelect label="Rotary year" value={selectedYearId} onChange={(v) => { setSelectedYearId(v); setSelectedSubgroupIds(new Set()); }}
                    options={rotaryYears.map((y) => ({ value: String(y.id), label: y.yearLabel }))} />
                  <ul className="m-0 max-h-64 list-none overflow-y-auto rounded-2lg border border-separator-border p-0">
                    {subgroups.length === 0 ? <li className="p-4 text-center text-body-regular text-text-secondary">No sub groups for this year</li> : subgroups.map((sg) => (
                      <li key={sg.id} className="border-t border-separator-border first:border-t-0">
                        <BCheckbox className="flex w-full px-3 py-2 hover:bg-background-secondary-default" isSelected={selectedSubgroupIds.has(sg.id)} onChange={() => toggleSubgroup(sg.id)}>
                          <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                            <span className="truncate text-body-regular text-text-primary">{sg.groupName}</span>
                            <span className="shrink-0 text-caption-1-regular tabular-nums text-text-tertiary">{sg.memberCount} members</span>
                          </span>
                        </BCheckbox>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {recipientType === "4" && (
                <div className="mt-4"><ContactGroupPicker scope="districts" ownerId={districtId} selected={selectedContactGroupIds} onChange={setSelectedContactGroupIds} /></div>
              )}
            </AgCard>

            <AgCard>
              <AgSectionHead title="Delivery" />
              <div className="grid grid-cols-2 gap-4">
                <AgKpi label="Recipients" value={recipientCount.membersWithEmail.toLocaleString(appLocale())} sub="with an email" />
                {/* With the communication module on, the monthly allowance (shown under the editor) applies, not credits. */}
                {emailRemaining !== null && !commsOn && (
                  <AgKpi label="Credits left" value={emailRemaining.toLocaleString(appLocale())}
                    sub={<span className={insufficientCredits ? "text-text-error-primary" : undefined}>
                      {insufficientCredits ? `Need ${recipientCount.membersWithEmail - emailRemaining} more to send` : `${(emailRemaining - recipientCount.membersWithEmail).toLocaleString(appLocale())} after send`}
                    </span>} />
                )}
              </div>
              {emailRemaining !== null && !commsOn && emailRemaining > 0 && (
                <div className="mt-4">
                  <AgProgress label="Credits this email uses" tone={insufficientCredits ? "gold" : "blue"} value={(recipientCount.membersWithEmail / emailRemaining) * 100} />
                </div>
              )}
            </AgCard>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-12">
            <BButton variant="secondary" onClick={goBack}>Cancel</BButton>
            <BButton variant="secondary" leadingIcon={RiSave3Line} onClick={() => handleSave(true)} disabled={saving}>{saving ? "Saving..." : "Save draft"}</BButton>
            <span title={sendBlockedReason}>
              <BButton leadingIcon={RiSendPlaneLine} onClick={() => handleSave(false)} disabled={saving || insufficientCredits || recipientCount.membersWithEmail === 0}>Save and send</BButton>
            </span>
          </div>
        </div>
      </AgPage>
    </ProtectedRoute>
  );
}
