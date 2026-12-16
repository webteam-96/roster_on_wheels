"use client";

import { useEffect, useRef, useState, useCallback, Fragment, useMemo, startTransition } from "react";
import dynamic from "next/dynamic";
import "react-quill-new/dist/quill.snow.css";
import { getClubDuesMyDistrict, getClubDuesContent, updateClubDuesContent, getClubDuesClubs, approveClubDuesPayment, getClubDuesOfflineDetails, sendClubDuesTestEmail, sendClubDuesReminder, bulkClubDuesReminder, clubDuesAssetUrl, recordClubDuesOffline, getClubDuesOfflineAccounts, ClubDuesOfflineAccountOption } from "@/services/api";
import { getCurrencySymbol } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import RotaryLoader from "@/components/RotaryLoader";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, yearIdForLabel, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { Upload, X, RefreshCw, Bell, FileText, Send } from "@/components/icons";
import EmailTokenChips, { CLUB_DUES_RECEIPT_TOKENS, CLUB_DUES_REMINDER_TOKENS } from "@/components/club-dues/EmailTokenChips";

import { appLocale, currencySymbol } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase } from "@/lib/basePath";
import { offlinePending } from "@/lib/duesPending";
import { AgCard, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgHero, FilterInput, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
// forwardedRef-capable dynamic import so we can reach the Quill editor to insert tokens at the cursor.
const ReactQuill = dynamic(async () => {
  const { default: RQ } = await import("react-quill-new");
  const Comp = ({ forwardedRef, ...props }: any) => <RQ ref={forwardedRef} {...props} />;
  Comp.displayName = "ReactQuillWithRef";
  return Comp;
}, { ssr: false });

// Insert `token` at the Quill cursor (or append if the editor ref isn't ready / exposes no editor).
function insertQuillToken(ref: React.MutableRefObject<any>, setter: (fn: (v: string) => string) => void, token: string) {
  const q = ref.current?.getEditor?.();
  if (q) {
    const range = q.getSelection(true) || { index: q.getLength(), length: 0 };
    q.insertText(range.index, token, "user");
    q.setSelection(range.index + token.length, 0);
  } else {
    setter((v) => (v || "") + token);
  }
}

const MODES: Record<string, string> = { "1": "Cash", "2": "Cheque", "3": "NEFT", "4": "UPI", "5": "Other" };

// Figures the clubs table works out, lifted to the page so the lead card can show them.
interface DuesSummary { totalClubs: number; fullyPaid: number; pending: number; totalMembers: number; paidMembers: number; offlineAmount: number; onlineAmount: number; collectedAmount: number; pendingAmount: number; cur: string }
const STATUS_TONE: Record<string, AgTone> = { "Fully Paid": "good", Partial: "warn", Unpaid: "bad" };
const money = (cur: string, n: number) => `${cur}${Number(n).toLocaleString(appLocale())}`;

interface Campaign { id: number; districtNumber?: string; rotaryYear?: string; purpose?: string; isActive: boolean }
interface AccountBreakdown {
  fkRouteAccountId: number;
  accountLabel: string | null;
  amount: number;
  isPaid: boolean;
}
interface ClubRow {
  clubDuesClubId: number; fkClubId: number; clubName: string;
  isSyncedFromRotaryOrg: boolean;
  onlinePerMemberRate: number; offlinePerMemberRate: number;
  memberCount: number; paidCount: number; unpaidCount: number; amountPaid: number;
  onlineAmount: number; onlinePaid: number; onlineAccountBreakdown: AccountBreakdown[];
  offlineAmount: number; offlinePaid: number; offlineAccountBreakdown: AccountBreakdown[];
  totalPaid: number; paidOnline: boolean | null;
  status: string; hasPendingApproval: boolean; pendingPaymentId?: number;
}

export default function DistrictAdminClubDuesPage() {
  const quillModules = useRef({
    toolbar: {
      container: [
        ["bold", "italic", "underline"],
        [{ header: [1, 2, 3, false] }],
        [{ size: [] }],
        [{ color: [] }, { background: [] }],
        [{ list: "ordered" }, { list: "bullet" }],
        [{ align: [] }],
        ["link"],
        ["clean"],
      ],
    },
  }).current;

  const { selectedDistrictId, user, isSuperAdmin } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // A dues campaign carries its Rotary year as a LABEL ("2026-27"), not an id —
  // so resolve it the same way the server does before deciding.
  const { years } = useRotaryYears();
  const duesYearRights = useMemo(
    () => districtYearRights(user?.scopedRoles, selectedDistrictId ?? 0),
    [user?.scopedRoles, selectedDistrictId]);
  const editableYears = heldYearLabels(duesYearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  // The selected campaign's year decides. No campaign selected yet -> nothing to
  // edit, so treat as not-editable rather than defaulting to allowed.
  const selectedCampaign = campaigns.find((c) => c.id === selectedId);
  const canManage = isSuperAdmin || canEditYear(
    duesYearRights, yearIdForLabel(selectedCampaign?.rotaryYear, years), isSuperAdmin);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"clubs" | "content">("clubs");
  const [summary, setSummary] = useState<DuesSummary | null>(null);
  // Content is read once per campaign, so going back to the tab keeps unsaved edits and shows no skeleton.
  const contentFor = useRef<number | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A failed campaign load is shown in the page (with Try again), not as "no campaign" behind a dialog (OMS ROW2-2).
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Content-edit state
  const [loadingContent, setLoadingContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [emailLogoFile, setEmailLogoFile] = useState<File | null>(null);
  const [existingLogo, setExistingLogo] = useState("");
  const [existingBg, setExistingBg] = useState("");
  const [existingEmailLogo, setExistingEmailLogo] = useState("");
  const [emailCC, setEmailCC] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailReminderSubject, setEmailReminderSubject] = useState("");
  const [emailReminderBody, setEmailReminderBody] = useState("");
  const [reminderButtonText, setReminderButtonText] = useState("");
  const emailBodyRef = useRef<any>(null);
  const emailReminderBodyRef = useRef<any>(null);
  // Loaded from the campaign so the reminder test preview matches the "show bank" config.
  const [showBank, setShowBank] = useState(false);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  // Test-email send (inline feedback).
  const [testEmail, setTestEmail] = useState("");
  const [testBusy, setTestBusy] = useState<"reminder" | "receipt" | null>(null);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sendTest = async (type: "reminder" | "receipt") => {
    setTestMsg(null);
    if (!testEmail.trim() || !testEmail.includes("@")) { setTestMsg({ ok: false, text: "Enter a valid email address." }); return; }
    const districtId = selectedDistrictId || 0;
    if (!districtId) { setTestMsg({ ok: false, text: "No district selected." }); return; }
    setTestBusy(type);
    try {
      const res = await sendClubDuesTestEmail({
        email: testEmail.trim(), type, districtId, duesId: selectedId || 0,
        subject: type === "reminder" ? emailReminderSubject : emailSubject,
        body: type === "reminder" ? emailReminderBody : emailBody,
        buttonText: type === "reminder" ? reminderButtonText : undefined,
        showBank, bankName, accountNumber, ifsc,
        emailLogo: emailLogoFile, // just-picked (unsaved) header logo, embedded inline for a true preview
      });
      setTestMsg({ ok: true, text: res.message });
    } catch (e: any) { setTestMsg({ ok: false, text: e?.response?.data?.message || "Failed to send test email." }); }
    finally { setTestBusy(null); }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const list: Campaign[] = await getClubDuesMyDistrict(selectedDistrictId || undefined);
        setCampaigns(list);
        setSelectedId(list.length > 0 ? list[0].id : null);
      } catch (e: any) {
        setCampaigns([]);
        setSelectedId(null);
        // 4xx messages are written for people; a 500 body is server detail, so show plain words instead.
        const status = e?.response?.status ?? 0;
        setLoadError(status >= 400 && status < 500 && e?.response?.data?.message
          ? e.response.data.message
          : "District dues could not be loaded. Try again; if it keeps failing, tell your ROW support contact.");
      }
      finally { setLoading(false); }
    })();
  }, [selectedDistrictId, reloadKey]);

  const loadContent = useCallback(async (id: number) => {
    setLoadingContent(true);
    try {
      const d = await getClubDuesContent(id);
      setExistingLogo(d.purposeLogo || "");
      setExistingBg(d.backgroundImage || "");
      setExistingEmailLogo(d.emailHeaderLogo || "");
      setEmailCC(d.emailCC || "");
      setEmailSubject(d.emailSubject || "");
      setEmailBody(d.emailBody || "");
      setEmailReminderSubject(d.emailReminderSubject || "");
      setEmailReminderBody(d.emailReminderBody || "");
      setReminderButtonText(d.reminderButtonText || "");
      setShowBank(!!d.isShowBankInReceipt);
      setBankName(d.offlineBankName || "");
      setAccountNumber(d.offlineAccountNumber || "");
      setIfsc(d.offlineIfscCode || "");
      setLogoFile(null); setBgFile(null); setEmailLogoFile(null);
    } catch (e: any) { setError(e?.response?.data?.message || "Failed to load content."); }
    finally { setLoadingContent(false); }
  }, []);

  useEffect(() => {
    if (selectedId == null || tab !== "content" || contentFor.current === selectedId) return;
    contentFor.current = selectedId;
    loadContent(selectedId);
  }, [selectedId, tab, loadContent]);

  const save = async () => {
    if (selectedId == null) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("EmailCC", emailCC);
      fd.append("EmailSubject", emailSubject);
      fd.append("EmailBody", emailBody);
      fd.append("EmailReminderSubject", emailReminderSubject);
      fd.append("EmailReminderBody", emailReminderBody);
      fd.append("ReminderButtonText", reminderButtonText);
      if (logoFile) fd.append("logo", logoFile);
      if (bgFile) fd.append("bgImage", bgFile);
      if (emailLogoFile) fd.append("emailLogo", emailLogoFile);
      await updateClubDuesContent(selectedId, fd);
      setSuccess("Content updated.");
      await loadContent(selectedId); // re-fetch so the saved images show + file pickers reset
    } catch (e: any) { setError(e?.response?.data?.message || "Failed to save."); }
    finally { setSaving(false); }
  };

  const imageField = (label: string, file: File | null, setFile: (f: File | null) => void, existing: string) => (
    <div className="space-y-3 rounded-2lg bg-background-secondary-default p-4">
      <Label>{label}</Label>
      {file ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={URL.createObjectURL(file)} alt="" className="h-16 w-16 rounded-lg border border-separator-border object-contain" />
          <Button type="button" variant="ghost" size="icon" onClick={() => setFile(null)}><X className="h-4 w-4" /></Button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {existing && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={clubDuesAssetUrl(existing)} alt="" className="h-16 w-16 rounded-lg border border-separator-border bg-background-primary-default object-contain" />
          )}
          <Label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-separator-border bg-background-primary-default px-3 py-2 text-body-medium">
            <Upload className="h-4 w-4" />{existing ? "Replace" : "Upload"}
            <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.svg" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </Label>
        </div>
      )}
    </div>
  );

  if (loading) return <div className="flex justify-center py-20"><ListPageSkeleton /></div>;

  return (
    <div className="space-y-5">
      {!canManage && selectedId != null && (
        <ViewOnlyBadge
          yearLabel={selectedCampaign?.rotaryYear}
          editableYears={editableYears}
          className="mb-4"
        />
      )}

      <AgHero
        chips={<>
          {selectedCampaign && <HeroChip dot={selectedCampaign.isActive ? "#4ADE80" : undefined}>{selectedCampaign.isActive ? "Active" : "Inactive"}</HeroChip>}
          {selectedCampaign?.rotaryYear && <HeroChip>RY {selectedCampaign.rotaryYear}</HeroChip>}
          {selectedCampaign?.purpose && <HeroChip>{selectedCampaign.purpose}</HeroChip>}
        </>}
        title="District Dues"
        lead="Track which clubs have paid, approve offline payments, and edit the branding and email content for your district's dues."
      >
        <HeroTile label="Collected" value={summary ? money(summary.cur, summary.collectedAmount) : "\u2013"} sub={summary ? `${summary.paidMembers} of ${summary.totalMembers} members marked paid` : "No clubs loaded"} />
        <HeroTile label="Pending (Offline)" value={summary ? money(summary.cur, summary.pendingAmount) : "\u2013"} sub={summary?.pending ? `${summary.pending} offline awaiting approval` : "Nothing awaiting approval"} />
        <HeroTile label="Clubs fully paid" value={summary ? `${summary.fullyPaid} of ${summary.totalClubs}` : "\u2013"} sub="in this campaign" />
      </AgHero>

      {loadError ? (
        <Card role="alert"><CardContent className="space-y-3 p-8 text-center">
          <p className="text-status-rose-text">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="h-4 w-4" /> Try again
          </Button>
        </CardContent></Card>
      ) : campaigns.length === 0 ? (
        <AgCard>
          <AgSectionHead title="No dues campaign yet" hint="No district dues campaign exists for your district yet. Once one is set up, each club's billing, payments and approvals show here." />
        </AgCard>
      ) : (
        <>
          {campaigns.length > 1 && (
            <div className="max-w-sm space-y-2">
              <Label>Campaign</Label>
              <Select value={selectedId != null ? String(selectedId) : ""} onValueChange={(v) => setSelectedId(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.purpose || "District Dues"} · {c.rotaryYear}{c.isActive ? "" : " (inactive)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div role="tablist" aria-label="District dues" className="flex gap-1 border-b border-separator-border">
            {(["clubs", "content"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => startTransition(() => setTab(t))}
                className={`-mb-px border-b-2 px-4 py-2.5 text-body-medium ${tab === t ? "border-accent-500 text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary"}`}>
                {t === "clubs" ? "Clubs & Approvals" : "Content"}
              </button>
            ))}
          </div>

          {/* Both tabs stay mounted so switching back shows the last data without a skeleton. */}
          <div hidden={tab !== "clubs"}>
            <AgTabSwap>
              {selectedId != null && <ClubsSection duesId={selectedId} canManage={canManage} onSuccess={setSuccess} onError={setError} onSummary={setSummary} />}
            </AgTabSwap>
          </div>
          {tab === "content" && (loadingContent ? (
            <div className="flex justify-center py-16"><ListPageSkeleton /></div>
          ) : (
            <AgTabSwap id={tab}><div className="flex flex-col gap-4">
              <AgCard>
                <AgSectionHead title="Images" hint="The logo and background on the public pay page, and the logo at the top of every email." />
                <div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {imageField("Purpose logo", logoFile, setLogoFile, existingLogo)}
                    {imageField("Background image", bgFile, setBgFile, existingBg)}
                    {imageField("Email header logo", emailLogoFile, setEmailLogoFile, existingEmailLogo)}
                  </div>
                </div>
              </AgCard>

              <AgCard>
                <AgSectionHead title="Email content" hint="The receipt goes out after a payment; the reminder goes to unpaid clubs." />
                <div className="space-y-4">
                  <p className="m-0 text-caption-1-medium text-text-secondary">Click a chip to insert a value (e.g. club name, amount) into your text. It&apos;s filled in when the email is sent. If you don&apos;t add an amount/members value, a summary is appended for you.</p>
                  <div className="max-w-md space-y-2"><Label>Email CC</Label><Input value={emailCC} onChange={(e) => setEmailCC(e.target.value)} placeholder="cc@example.com, another@example.com" /></div>

                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <div className="min-w-0 space-y-3 rounded-2lg border border-separator-border p-4">
                    <p className="m-0 text-body-medium text-text-primary">Receipt (thank-you) email</p>
                    <div className="space-y-1">
                      <Label>Subject</Label>
                      <Input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Your District Dues receipt" />
                      <EmailTokenChips tokens={CLUB_DUES_RECEIPT_TOKENS} onInsert={(t) => setEmailSubject((v) => (v ? v + " " : "") + t)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Body</Label>
                      <ReactQuill forwardedRef={emailBodyRef} theme="snow" value={emailBody} onChange={setEmailBody} modules={quillModules} placeholder="Receipt email message (optional)" />
                      <EmailTokenChips tokens={CLUB_DUES_RECEIPT_TOKENS} onInsert={(t) => insertQuillToken(emailBodyRef, setEmailBody, t)} />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-3 rounded-2lg border border-separator-border p-4">
                    <p className="m-0 text-body-medium text-text-primary">Reminder email</p>
                    <div className="space-y-1">
                      <Label>Subject</Label>
                      <Input value={emailReminderSubject} onChange={(e) => setEmailReminderSubject(e.target.value)} placeholder="District Dues reminder" />
                      <EmailTokenChips tokens={CLUB_DUES_REMINDER_TOKENS} onInsert={(t) => setEmailReminderSubject((v) => (v ? v + " " : "") + t)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Body</Label>
                      <ReactQuill forwardedRef={emailReminderBodyRef} theme="snow" value={emailReminderBody} onChange={setEmailReminderBody} modules={quillModules} placeholder="Reminder email message (optional)" />
                      <EmailTokenChips tokens={CLUB_DUES_REMINDER_TOKENS} onInsert={(t) => insertQuillToken(emailReminderBodyRef, setEmailReminderBody, t)} />
                    </div>
                    <div className="space-y-1">
                      <Label>Pay button text</Label>
                      <Input value={reminderButtonText} onChange={(e) => setReminderButtonText(e.target.value)} placeholder="Pay Now/Record Offline Payment Here" />
                      <p className="m-0 text-caption-1-medium text-text-secondary">Text shown on the button in the reminder email. Leave blank to use the default.</p>
                    </div>
                  </div>
                  </div>

                  <div className="space-y-2 rounded-2lg bg-background-secondary-default p-4">
                    <p className="m-0 text-body-medium text-text-primary">Send a test email</p>
                    <p className="m-0 text-caption-1-medium text-text-secondary">Uses the text above with sample values.</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input type="email" className="max-w-xs" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
                      <Button type="button" variant="outline" size="sm" disabled={testBusy !== null || !canManage} onClick={() => sendTest("reminder")}>
                        {testBusy === "reminder" && <RotaryLoader size="sm" />}Test reminder
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={testBusy !== null || !canManage} onClick={() => sendTest("receipt")}>
                        {testBusy === "receipt" && <RotaryLoader size="sm" />}Test thank-you
                      </Button>
                    </div>
                    {testMsg && <p className={`m-0 text-caption-1-medium ${testMsg.ok ? "text-text-primary" : "text-status-rose-text"}`}>{testMsg.text}</p>}
                  </div>
                </div>
              </AgCard>

              <div className="flex justify-end">
                {canManage && (
                  <Button onClick={save} disabled={saving}>{saving && <RotaryLoader size="sm" />}Save changes</Button>
                )}
              </div>
            </div></AgTabSwap>
          ))}
        </>
      )}

      <SuccessAlert open={!!success} title="Success" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function ClubsSection({ duesId, canManage, onSuccess, onError, onSummary }: { duesId: number; canManage: boolean; onSuccess: (m: string) => void; onError: (m: string) => void; onSummary?: (s: DuesSummary | null) => void }) {
  const [rows, setRows] = useState<ClubRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [approveFor, setApproveFor] = useState<ClubRow | null>(null);
  const [offlineFor, setOfflineFor] = useState<ClubRow | null>(null);
  const [bulkBusy, setBulkBusy] = useState<"email" | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null); // `${clubId}-email`
  const [bulkConfirmChannel, setBulkConfirmChannel] = useState<"email" | null>(null);
  // Super Admin's per-dues email switch + currency (RIZones 2026-11-09, ROW form; no WhatsApp).
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [currency, setCurrency] = useState<string | null>(null);
  const cur = getCurrencySymbol(currency);
  useEffect(() => {
    getClubDuesContent(duesId).then((d: any) => {
      setNotifyEmail(d?.notifyEmail !== false);
      setCurrency(d?.currency || null);
    }).catch(() => {});
  }, [duesId]);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await getClubDuesClubs(duesId, { includeNonSynced: true })); }
    catch (e: any) { onError(e?.response?.data?.message || "Failed to load clubs."); }
    finally { setLoading(false); }
  }, [duesId, onError]);
  useEffect(() => { load(); }, [load]);

  const emailAll = async () => {
    setBulkBusy("email");
    try { await bulkClubDuesReminder(duesId); onSuccess("Email reminders sent to all unpaid clubs."); }
    catch (e: any) { onError(e?.response?.data?.message || "Failed to send email reminders."); }
    finally { setBulkBusy(null); }
  };
  const emailClub = async (r: ClubRow) => {
    setRowBusy(`${r.fkClubId}-email`);
    try { await sendClubDuesReminder(duesId, r.fkClubId); onSuccess(`Email reminder sent to ${r.clubName}.`); }
    catch (e: any) { onError(e?.response?.data?.message || "Failed to send reminder."); }
    finally { setRowBusy(null); }
  };

  // Online and Offline are independent tracks with independent rates, so there's no single honest
  // "Total Amount" anymore — show two parallel totals instead of inventing a blended figure.
  const summary = {
    totalClubs: rows.length,
    fullyPaid: rows.filter((r) => r.status === "Fully Paid").length,
    pending: rows.filter((r) => r.hasPendingApproval).length,
    totalMembers: rows.reduce((s, r) => s + r.memberCount, 0),
    paidMembers: rows.reduce((s, r) => s + r.paidCount, 0),
    offlineAmount: rows.reduce((s, r) => s + r.offlineAmount, 0),
    onlineAmount: rows.reduce((s, r) => s + r.onlineAmount, 0),
    collectedAmount: rows.reduce((s, r) => s + r.offlinePaid + r.onlinePaid, 0),
    pendingAmount: rows.reduce((s, r) => s + offlinePending(r), 0),
  };
  useEffect(() => { onSummary?.(rows.length ? { ...summary, cur } : null); }, [rows, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const nonSync = rows.filter((r) => !r.isSyncedFromRotaryOrg).length;
  const statusItems = [
    { id: "full", name: "Fully paid", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status === "Fully Paid").length },
    { id: "partial", name: "Partial", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status === "Partial").length },
    { id: "unpaid", name: "Unpaid", value: rows.filter((r) => r.isSyncedFromRotaryOrg && r.status === "Unpaid").length },
    { id: "nonsync", name: "Not synced", value: nonSync }, // each club counts once: non-synced clubs only here
  ].filter((i) => i.value > 0).map((i) => ({ ...i, display: String(i.value) }));
  const byStatus = statusFilter === "all"
    ? rows
    : statusFilter === "pending"
      ? rows.filter((r) => r.hasPendingApproval)
      : rows.filter((r) => r.status === statusFilter);
  const searched = search.trim()
    ? byStatus.filter((r) => r.clubName?.toLowerCase().includes(search.trim().toLowerCase()))
    : byStatus;
  // Non-sync clubs (not synced from Rotary.org — often zero-member) sink to the bottom; the sort is
  // stable so each group keeps its A-Z order from the backend.
  const filtered = [...searched].sort((a, b) => Number(b.isSyncedFromRotaryOrg) - Number(a.isSyncedFromRotaryOrg));
  // Column counts stay stable across filters — computed over all rows, not just the filtered set.
  const maxOfflineAccountCols = rows.reduce((m, r) => Math.max(m, r.offlineAccountBreakdown?.length || 0), 0);
  const maxOnlineAccountCols = rows.reduce((m, r) => Math.max(m, r.onlineAccountBreakdown?.length || 0), 0);

  if (loading) return <div className="flex justify-center py-16"><ListPageSkeleton /></div>;

  return (
    <div className="space-y-4">
      {rows.length > 0 && (
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
          <AgCard className="lg:col-span-7">
            <AgSectionHead title="Billing by track" hint="Online and offline are separate tracks with their own rates. A club pays on one of them." />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2lg bg-background-secondary-default p-4">
                <p className="m-0 text-body-medium text-text-secondary">Total via Offline</p>
                <p className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{money(cur, summary.offlineAmount)}</p>
                <p className="m-0 mt-1 text-caption-1-medium text-text-secondary">{summary.totalMembers} member{summary.totalMembers === 1 ? "" : "s"} to bill</p>
              </div>
              <div className="rounded-2lg bg-background-secondary-default p-4">
                <p className="m-0 text-body-medium text-text-secondary">Total via Online</p>
                <p className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{money(cur, summary.onlineAmount)}</p>
                <p className="m-0 mt-1 text-caption-1-medium text-text-secondary">same members at the online rate</p>
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-medium text-text-primary">Members marked paid</span>
                <span className="text-body-medium tabular-nums text-text-secondary">{summary.paidMembers} of {summary.totalMembers}</span>
              </div>
              <AgProgress value={summary.totalMembers ? (summary.paidMembers / summary.totalMembers) * 100 : 0} label="Members marked paid" />
            </div>
          </AgCard>
          <AgCard className="lg:col-span-5">
            <AgSectionHead title="Clubs by status" hint={`${summary.fullyPaid} of ${summary.totalClubs} clubs fully paid`} />
            <AgDonut items={statusItems} metric="Clubs" total={summary.totalClubs} />
          </AgCard>
        </div>
      )}

      <AgCard>
      <AgSectionHead title="Clubs" hint="Review offline payments, record a payment, or send a reminder." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterInput label="Search club" value={search} onChange={setSearch} />
        <FilterSelect label="Status" value={statusFilter} onChange={setStatusFilter} options={[
          { value: "all", label: "All statuses" },
          { value: "pending", label: "Pending approval" },
          { value: "Fully Paid", label: "Fully Paid" },
          { value: "Partial", label: "Partial" },
          { value: "Unpaid", label: "Unpaid" },
        ]} />
        <Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
        <Button variant="outline" size="sm" onClick={() => window.open(withBase(`/report/club-dues/${duesId}`), "_blank")} title="Open the public report for this campaign">
          <FileText className="mr-2 h-4 w-4" />Report
        </Button>
        <div className="flex-1" />
        {notifyEmail && (
          <Button size="sm" onClick={() => setBulkConfirmChannel("email")} disabled={bulkBusy !== null || !canManage}>
            {bulkBusy === "email" ? <RotaryLoader size="sm" /> : <Bell className="mr-2 h-4 w-4" />}Email all
          </Button>
        )}
      </div>
      <AlertModal
        open={!!bulkConfirmChannel}
        icon={Send}
        iconClassName="text-orange-600"
        title="Send Email Reminder to All Clubs"
        description="Send an email reminder to every unpaid club in this campaign? This cannot be undone."
        confirmLabel="Send"
        confirmClassName="bg-[#17458F] text-white hover:bg-[#17458F]"
        onConfirm={() => { setBulkConfirmChannel(null); emailAll(); }}
        cancelLabel="Cancel"
        onCancel={() => setBulkConfirmChannel(null)}
      />


          <AgTable label="Clubs and their dues">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Club</th>
                <th scope="col" className={`${agTh} text-center!`}>Total Members</th>
                <th scope="col" className={`${agTh} text-end!`}>Offline Amount</th>
                {Array.from({ length: maxOfflineAccountCols }, (_, i) => (
                  <Fragment key={`off-${i}`}>
                    <th scope="col" className={`${agTh} text-end!`}>Off. A/C {i + 1} Amount</th>
                    <th scope="col" className={`${agTh} text-center!`}>Off. A/C {i + 1} Status</th>
                  </Fragment>
                ))}
                <th scope="col" className={`${agTh} text-end!`}>Offline Paid</th>
                <th scope="col" className={`${agTh} text-end!`}>Online Amount</th>
                {Array.from({ length: maxOnlineAccountCols }, (_, i) => (
                  <Fragment key={`on-${i}`}>
                    <th scope="col" className={`${agTh} text-end!`}>On. A/C {i + 1} Amount</th>
                    <th scope="col" className={`${agTh} text-center!`}>On. A/C {i + 1} Status</th>
                  </Fragment>
                ))}
                <th scope="col" className={`${agTh} text-end!`}>Online Paid</th>
                <th scope="col" className={`${agTh} text-end!`}>Total Paid</th>
                <th scope="col" className={`${agTh} text-center!`}>Payment Type</th>
                <th scope="col" className={agTh}>Status</th>
                <th scope="col" className={agTh}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => !r.isSyncedFromRotaryOrg ? (
                // Non-sync club (no members synced from Rotary.org) — nothing to bill. Show one message
                // spanning Total Members → Action instead of the empty numeric/action columns.
                <tr key={r.clubDuesClubId} className="bg-background-secondary-default">
                  <td className={`${agTd} whitespace-nowrap`}>
                    {r.clubName}
                    <span className="ml-2" title="This club is not synced from Rotary.org"><AgPill tone="warn">Non-sync</AgPill></span>
                  </td>
                  <td colSpan={10 + maxOfflineAccountCols * 2 + maxOnlineAccountCols * 2} className={`${agTd} text-text-secondary`}>
                    This club is not synced from Rotary.org, so it has no members to bill: sync this club first to track its dues.
                  </td>
                </tr>
              ) : (
                <tr key={r.clubDuesClubId}>
                  <td className={`${agTd} min-w-[220px]`}>
                    {r.clubName}
                    {r.hasPendingApproval && <span className="ml-2"><AgPill tone="info">offline pending</AgPill></span>}
                  </td>
                  <td className={`${agTd} text-center tabular-nums`} title={`${r.paidCount} paid + ${r.unpaidCount} pending`}>{r.paidCount}+{r.unpaidCount}</td>
                  <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.paidOnline === true ? "-" : `${cur}${Number(r.offlineAmount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                  {Array.from({ length: maxOfflineAccountCols }, (_, i) => {
                    const acc = r.paidOnline === true ? undefined : r.offlineAccountBreakdown?.[i];
                    return (
                      <Fragment key={`off-${i}`}>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
                          {acc ? `${cur}${Number(acc.amount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "-"}
                        </td>
                        <td className={`${agTd} whitespace-nowrap text-center`} title={acc?.accountLabel || ""}>
                          {acc ? (
                            <AgPill tone={acc.isPaid ? "good" : "bad"}>{acc.isPaid ? "Paid" : "Unpaid"}</AgPill>
                          ) : "-"}
                        </td>
                      </Fragment>
                    );
                  })}
                  <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.paidOnline === true ? "-" : `${cur}${Number(r.offlinePaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                  <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.paidOnline === false ? "-" : `${cur}${Number(r.onlineAmount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                  {Array.from({ length: maxOnlineAccountCols }, (_, i) => {
                    const acc = r.paidOnline === false ? undefined : r.onlineAccountBreakdown?.[i];
                    return (
                      <Fragment key={`on-${i}`}>
                        <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>
                          {acc ? `${cur}${Number(acc.amount).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "-"}
                        </td>
                        <td className={`${agTd} whitespace-nowrap text-center`} title={acc?.accountLabel || ""}>
                          {acc ? (
                            <AgPill tone={acc.isPaid ? "good" : "bad"}>{acc.isPaid ? "Paid" : "Unpaid"}</AgPill>
                          ) : "-"}
                        </td>
                      </Fragment>
                    );
                  })}
                  <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{r.paidOnline === false ? "-" : `${cur}${Number(r.onlinePaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</td>
                  <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{cur}{Number(r.totalPaid).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className={`${agTd} text-center tabular-nums`}>{r.paidOnline == null ? "-" : r.paidOnline ? "Online" : "Offline"}</td>
                  <td className={`${agTd} whitespace-nowrap`}><AgPill tone={STATUS_TONE[r.status] ?? "neutral"}>{r.status}</AgPill></td>
                  <td className={agTd}>
                    <div className="flex items-center gap-1">
                      {r.hasPendingApproval && canManage && <Button size="sm" onClick={() => setApproveFor(r)}>Review</Button>}
                      {canManage && <Button size="sm" variant="outline" disabled={r.status === "Fully Paid"} onClick={() => setOfflineFor(r)}>Offline</Button>}
                      {notifyEmail && (
                        <Button size="sm" variant="ghost" title="Send email reminder" disabled={rowBusy === `${r.fkClubId}-email` || !canManage} onClick={() => emailClub(r)}>
                          {rowBusy === `${r.fkClubId}-email` ? <RotaryLoader size="sm" /> : <Bell className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={11 + maxOfflineAccountCols * 2 + maxOnlineAccountCols * 2} className={`${agTd} p-8 text-center text-text-secondary`}>No clubs match.</td></tr>}
            </tbody>
          </AgTable>
      </AgCard>

      {approveFor && approveFor.pendingPaymentId && (
        <ApproveDialog cur={cur} club={approveFor} onClose={() => setApproveFor(null)}
          onDone={(msg) => { setApproveFor(null); onSuccess(msg); load(); }} onError={onError} />
      )}

      {offlineFor && (
        <OfflineDialog cur={cur} duesId={duesId} club={offlineFor} onClose={() => setOfflineFor(null)}
          onDone={() => { setOfflineFor(null); onSuccess("Offline payment recorded."); load(); }} onError={onError} />
      )}
    </div>
  );
}

// District admin records an offline payment for a club — recorded as paid directly (the district is
// the authority on money it received). Mirrors the SuperAdmin clubs-page offline dialog.
function OfflineDialog({ cur, duesId, club, onClose, onDone, onError }: { cur: string; duesId: number; club: ClubRow; onClose: () => void; onDone: () => void; onError: (m: string) => void }) {
  const [transactionType, setType] = useState("1");
  const [transactionId, setTid] = useState("");
  const [remark, setRemark] = useState("");
  const [accounts, setAccounts] = useState<ClubDuesOfflineAccountOption[]>([]);
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getClubDuesOfflineAccounts(duesId, club.fkClubId).then(setAccounts).catch(() => {});
  }, [duesId, club.fkClubId]);

  const selectedAccount = accounts.find((a) => a.fkRouteAccountId === Number(accountId));

  const submit = async () => {
    if (accounts.length > 0 && !accountId) { onError("Select which account this payment went into."); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("FkClubId", String(club.fkClubId));
      if (accountId) fd.append("FkRouteAccountId", accountId);
      fd.append("TransactionType", transactionType);
      fd.append("TransactionId", transactionId);
      fd.append("Remark", remark);
      fd.append("SendReceiptEmail", "true");
      await recordClubDuesOffline(duesId, fd);
      onDone();
    } catch (e: any) { onError(e?.response?.data?.message || "Failed to record offline payment."); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-background rounded-lg shadow-lg w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold">Record offline payment: {club.clubName}</h3>
        {accounts.length > 0 && (
          <div className="space-y-1">
            <Label>Account</Label>
            <select className="w-full border border-input bg-background rounded-md h-9 px-2 text-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Which bank account did this go into?</option>
              {accounts.map((a) => <option key={a.fkRouteAccountId} value={a.fkRouteAccountId}>{a.accountLabel}</option>)}
            </select>
          </div>
        )}
        {(accounts.length === 0 || accountId) && (
          <p className="text-sm text-muted-foreground">
            Amount: <b>{cur}{Number(accounts.length === 0 ? club.unpaidCount * club.offlinePerMemberRate : selectedAccount?.amount ?? 0).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>. This marks the club as paid immediately.
          </p>
        )}
        <div className="space-y-1">
          <Label>Mode</Label>
          <select className="w-full border border-input bg-background rounded-md h-9 px-2 text-sm" value={transactionType} onChange={(e) => setType(e.target.value)}>
            <option value="1">Cash</option><option value="2">Cheque</option><option value="3">NEFT</option><option value="4">UPI</option><option value="5">Other</option>
          </select>
        </div>
        <div className="space-y-1"><Label>Transaction / reference</Label><Input value={transactionId} onChange={(e) => setTid(e.target.value)} /></div>
        <div className="space-y-1"><Label>Remark</Label><Input value={remark} onChange={(e) => setRemark(e.target.value)} /></div>
        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy && <RotaryLoader size="sm" />}Record as paid</Button>
        </div>
      </div>
    </div>
  );
}

function ApproveDialog({ cur, club, onClose, onDone, onError }: { cur: string; club: ClubRow; onClose: () => void; onDone: (m: string) => void; onError: (m: string) => void }) {
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState(false);
  const [details, setDetails] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (club.pendingPaymentId) getClubDuesOfflineDetails(club.pendingPaymentId).then(setDetails).catch(() => {});
  }, [club.pendingPaymentId]);

  const decide = async (isApproved: boolean) => {
    // A rejection must carry a reason; approval needs nothing. Validate here on the dialog.
    if (!isApproved && !reason.trim()) { setReasonErr(true); return; }
    setBusy(true);
    try {
      const res = await approveClubDuesPayment(club.pendingPaymentId!, { isApproved, rejectionReason: reason.trim() });
      onDone(res?.alreadyHandled ? res.message : isApproved ? "Payment approved." : "Payment rejected.");
    } catch (e: any) { onError(e?.response?.data?.message || "Failed."); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-background rounded-lg shadow-lg w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold">Review offline payment: {club.clubName}</h3>
        <div className="rounded-lg border p-3 space-y-1 text-sm">
          <div className="flex justify-between"><span>Members covered</span><b>{details?.memberCountCovered ?? club.unpaidCount}</b></div>
          <div className="flex justify-between"><span>Account</span><b>{details?.accountLabel || "-"}</b></div>
          <div className="flex justify-between"><span>Mode</span><b>{MODES[String(details?.transactionType)] || "–"}</b></div>
          {details?.transactionId && <div className="flex justify-between"><span>Reference</span><b>{details.transactionId}</b></div>}
          {details?.remark && <div className="flex justify-between"><span>Remark</span><span>{details.remark}</span></div>}
          <div className="flex justify-between border-t pt-1"><span>Amount</span><b>{cur}{Number(details?.amount ?? club.unpaidCount * club.offlinePerMemberRate).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></div>
        </div>
        <div className="space-y-1">
          <Label>Rejection reason <span className="text-muted-foreground">(required only to reject)</span></Label>
          <Input value={reason} onChange={(e) => { setReason(e.target.value); if (reasonErr) setReasonErr(false); }}
            className={reasonErr ? "border-red-500" : ""} placeholder="Why is this being rejected?" />
          {reasonErr && <p className="text-xs text-red-600">Please enter a reason to reject this payment.</p>}
        </div>
        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={() => decide(false)} disabled={busy}>Reject</Button>
          <Button onClick={() => decide(true)} disabled={busy}>{busy && <RotaryLoader size="sm" />}Approve</Button>
        </div>
      </div>
    </div>
  );
}
