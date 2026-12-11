"use client";

import { moneyText } from "@/lib/money";
import { useEffect, useState, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import "react-quill-new/dist/quill.snow.css";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getDistricts, getClubs, getRazorpayRouteAccounts, getRotaryYears, createClubDues, updateClubDues, getClubDuesDetail, getClubDuesAllClubVendors, sendClubDuesTestEmail, clubDuesAssetUrl, RazorpayRouteAccount } from "@/services/api";
import { DistrictListItem } from "@/types/district";
import { ClubListItem } from "@/types/club";
import { RotaryYear } from "@/types/rotaryYear";
import { Button } from "@/components/ui/button";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox } from "@/app/settings/_ag/agUiCompat";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiArrowLeftLine, RiArrowRightLine, RiSave3Line } from "@remixicon/react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/settings/_ag/agUiCompat";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { ChevronsUpDown, Check, Plus, X, Upload } from "@/components/icons";
import { getCurrencySymbol, duesDefaultsForDistrict, currencyOptions } from "@/lib/currency";
import { getDuesDraft, saveDuesDraft, deleteDuesDraft, newDuesDraftId, formatDraftTime } from "@/lib/duesDraft";
import EmailTokenChips, { CLUB_DUES_RECEIPT_TOKENS, CLUB_DUES_REMINDER_TOKENS } from "@/components/club-dues/EmailTokenChips";

import { currencySymbol, defaultCurrency } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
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

const STEP_LABELS = ["Basic Info", "Payment & Split", "Club List", "Images & Email"];

// Vendor splits are Razorpay Route's model, off on ROW: a club's money will go to its own Stripe account.
const SPLITS_ON = false as boolean;

interface VendorRow { routeAccountId: string; value: string }

function CreateClubDuesInner() {
  const router = useRouter();
  const params = useSearchParams();
  const editId = params.get("edit");
  const { isSuperAdmin, user } = useAuth();
  // Browser draft (new dues only): ?draft=<id> continues a saved draft; otherwise a new id is made.
  const draftParam = params.get("draft");
  const draftIdRef = useRef<string>(draftParam || newDuesDraftId());
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const draftDistrictRef = useRef<string | null>(null); // restored district: keep its saved channels/currency

  const totalSteps = STEP_LABELS.length;
  const [currentStep, setCurrentStep] = useState(0);

  const [districts, setDistricts] = useState<DistrictListItem[]>([]);
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [routeAccounts, setRouteAccounts] = useState<RazorpayRouteAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  // Step 1 — Basic Info
  const [districtId, setDistrictId] = useState("");
  const [districtOpen, setDistrictOpen] = useState(false);
  const [rotaryYear, setRotaryYear] = useState("");
  const [purpose, setPurpose] = useState("");
  const [purposeDescription, setPurposeDescription] = useState("");

  // Step 2 — Payment & Split
  const [rate, setRate] = useState("");
  const [onlineSurcharge, setOnlineSurcharge] = useState("0"); // % added on top for ONLINE payments only
  const [modeOfPayment, setModeOfPayment] = useState("3"); // 1=Online, 2=Offline, 3=Both
  const [approverEmail, setApproverEmail] = useState("");
  const [showBankInReceipt, setShowBankInReceipt] = useState(false);
  const [amountType, setAmountType] = useState("2"); // 1=amount, 2=percentage
  const [vendorRows, setVendorRows] = useState<VendorRow[]>([{ routeAccountId: "", value: "" }]);
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");

  // Step 2 — Payment & Split (INDEPENDENT mode: RateModel=1). New campaigns are always independent;
  // legacy campaigns (edit mode, RateModel=0) keep using the combined fields above, untouched.
  const [rateModel, setRateModel] = useState<"0" | "1">("1");
  const [onlineRate, setOnlineRate] = useState("");
  const [offlineRate, setOfflineRate] = useState("");
  const [onlineVendorRows, setOnlineVendorRows] = useState<VendorRow[]>([{ routeAccountId: "", value: "" }]);
  const [offlineVendorRows, setOfflineVendorRows] = useState<VendorRow[]>([{ routeAccountId: "", value: "" }]);

  // Step 3 — Club List (per-club rate overrides)
  const [clubsList, setClubsList] = useState<ClubListItem[]>([]);
  const [clubsLoading, setClubsLoading] = useState(false);
  const [clubOverrides, setClubOverrides] = useState<Record<number, string>>({});
  const [clubSplits, setClubSplits] = useState<Record<number, Record<string, string>>>({});
  // Step 3 — INDEPENDENT mode per-club overrides (separate online/offline rate + split).
  const [clubOnlineOverrides, setClubOnlineOverrides] = useState<Record<number, string>>({});
  const [clubOfflineOverrides, setClubOfflineOverrides] = useState<Record<number, string>>({});
  const [clubOnlineSplits, setClubOnlineSplits] = useState<Record<number, Record<string, string>>>({});
  const [clubOfflineSplits, setClubOfflineSplits] = useState<Record<number, Record<string, string>>>({});

  // Step 4 — Images & Email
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
  const [googleSheetEmail, setGoogleSheetEmail] = useState("support@example.org");
  // Super Admin only (RIZones 2026-11-09, ROW form): whether this dues emails members, and the currency its
  // amounts show in. ROW has no WhatsApp.
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [currency, setCurrency] = useState<string>(defaultCurrency());
  // New campaign: pre-fill from the district's default currency.
  useEffect(() => {
    if (editId || !districtId || draftDistrictRef.current === districtId) return;
    const d = duesDefaultsForDistrict(districts.find((x) => String(x.id) === districtId)?.defaultCurrency);
    setNotifyEmail(d.notifyEmail); setCurrency(d.currency);
  }, [editId, districtId, districts]);
  const cur = getCurrencySymbol(currency);
  const emailBodyRef = useRef<any>(null);
  const emailReminderBodyRef = useRef<any>(null);

  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Test-email send (inline feedback so it never triggers the SuccessAlert's navigate-away).
  const [testEmail, setTestEmail] = useState("");
  const [testBusy, setTestBusy] = useState<"reminder" | "receipt" | null>(null);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sendTest = async (type: "reminder" | "receipt") => {
    setTestMsg(null);
    if (!testEmail.trim() || !testEmail.includes("@")) { setTestMsg({ ok: false, text: "Enter a valid email address." }); return; }
    if (!districtId) { setTestMsg({ ok: false, text: "Select a district (Basic Info step) first." }); return; }
    setTestBusy(type);
    try {
      const res = await sendClubDuesTestEmail({
        email: testEmail.trim(), type, districtId: Number(districtId), duesId: editId ? Number(editId) : 0,
        subject: type === "reminder" ? emailReminderSubject : emailSubject,
        body: type === "reminder" ? emailReminderBody : emailBody,
        buttonText: type === "reminder" ? reminderButtonText : undefined,
        showBank: showBankInReceipt, bankName, accountNumber, ifsc,
        emailLogo: emailLogoFile, // just-picked (unsaved) header logo, embedded inline for a true preview
      });
      setTestMsg({ ok: true, text: res.message });
    } catch (e: any) { setTestMsg({ ok: false, text: e?.response?.data?.message || "Failed to send test email." }); }
    finally { setTestBusy(null); }
  };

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

  const isOnline = modeOfPayment === "1" || modeOfPayment === "3";
  const isOffline = modeOfPayment === "2" || modeOfPayment === "3";

  const filledRows = vendorRows.filter((r) => r.routeAccountId && Number(r.value) > 0);
  const splitTotal = vendorRows.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const splitTarget = amountType === "2" ? 100 : Number(rate) || 0;
  const splitOk = filledRows.length === 0 || Math.abs(splitTotal - splitTarget) < 0.01;
  const selectedVendors = vendorRows.filter((r) => r.routeAccountId);  // vendor columns for the Club List

  const updateRow = (i: number, field: keyof VendorRow, value: string) =>
    setVendorRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const addRow = () => setVendorRows((rows) => [...rows, { routeAccountId: "", value: "" }]);
  const removeRow = (i: number) => setVendorRows((rows) => (rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows));
  const updateClubSplit = (clubId: number, accId: string, value: string) =>
    setClubSplits((prev) => {
      const cur = prev[clubId] ?? Object.fromEntries(selectedVendors.map((sv) => [sv.routeAccountId, sv.value]));
      return { ...prev, [clubId]: { ...cur, [accId]: value } };
    });

  // Per-club split balance: target − sum(splits). Target = 100 (percentage) or the club's rate (amount).
  const clubRate = (c: ClubListItem) => Number(clubOverrides[c.id] ?? rate) || 0;
  const clubSplitSum = (c: ClubListItem) =>
    selectedVendors.reduce((s, sv) => s + (Number(clubSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0), 0);
  const clubBalance = (c: ClubListItem) => (amountType === "2" ? 100 : clubRate(c)) - clubSplitSum(c);
  const clubBalanced = (c: ClubListItem) => Math.abs(clubBalance(c)) < 0.01;

  // ── INDEPENDENT mode (RateModel=1) — Online and Offline are fully separate tracks, each with its
  // own rate + split, mirroring the legacy helpers above one-for-one but parametrized per channel.
  const independent = rateModel === "1";
  const onlineFilledRows = onlineVendorRows.filter((r) => r.routeAccountId && Number(r.value) > 0);
  const onlineSplitTotal = onlineVendorRows.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const onlineSplitTarget = amountType === "2" ? 100 : Number(onlineRate) || 0;
  const onlineSplitOk = onlineFilledRows.length === 0 || Math.abs(onlineSplitTotal - onlineSplitTarget) < 0.01;
  const selectedOnlineVendors = onlineVendorRows.filter((r) => r.routeAccountId);

  const offlineFilledRows = offlineVendorRows.filter((r) => r.routeAccountId && Number(r.value) > 0);
  const offlineSplitTotal = offlineVendorRows.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const offlineSplitTarget = amountType === "2" ? 100 : Number(offlineRate) || 0;
  const offlineSplitOk = offlineFilledRows.length === 0 || Math.abs(offlineSplitTotal - offlineSplitTarget) < 0.01;
  const selectedOfflineVendors = offlineVendorRows.filter((r) => r.routeAccountId);

  const updateOnlineRow = (i: number, field: keyof VendorRow, value: string) =>
    setOnlineVendorRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const addOnlineRow = () => setOnlineVendorRows((rows) => [...rows, { routeAccountId: "", value: "" }]);
  const removeOnlineRow = (i: number) => setOnlineVendorRows((rows) => (rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows));

  const updateOfflineRow = (i: number, field: keyof VendorRow, value: string) =>
    setOfflineVendorRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  const addOfflineRow = () => setOfflineVendorRows((rows) => [...rows, { routeAccountId: "", value: "" }]);
  const removeOfflineRow = (i: number) => setOfflineVendorRows((rows) => (rows.length > 1 ? rows.filter((_, idx) => idx !== i) : rows));

  const updateClubOnlineSplit = (clubId: number, accId: string, value: string) =>
    setClubOnlineSplits((prev) => {
      const cur = prev[clubId] ?? Object.fromEntries(selectedOnlineVendors.map((sv) => [sv.routeAccountId, sv.value]));
      return { ...prev, [clubId]: { ...cur, [accId]: value } };
    });
  const updateClubOfflineSplit = (clubId: number, accId: string, value: string) =>
    setClubOfflineSplits((prev) => {
      const cur = prev[clubId] ?? Object.fromEntries(selectedOfflineVendors.map((sv) => [sv.routeAccountId, sv.value]));
      return { ...prev, [clubId]: { ...cur, [accId]: value } };
    });

  const clubOnlineRate = (c: ClubListItem) => Number(clubOnlineOverrides[c.id] ?? onlineRate) || 0;
  const clubOnlineSplitSum = (c: ClubListItem) =>
    selectedOnlineVendors.reduce((s, sv) => s + (Number(clubOnlineSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0), 0);
  const clubOnlineBalance = (c: ClubListItem) => (amountType === "2" ? 100 : clubOnlineRate(c)) - clubOnlineSplitSum(c);
  const clubOnlineBalanced = (c: ClubListItem) => Math.abs(clubOnlineBalance(c)) < 0.01;

  const clubOfflineRate = (c: ClubListItem) => Number(clubOfflineOverrides[c.id] ?? offlineRate) || 0;
  const clubOfflineSplitSum = (c: ClubListItem) =>
    selectedOfflineVendors.reduce((s, sv) => s + (Number(clubOfflineSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0), 0);
  const clubOfflineBalance = (c: ClubListItem) => (amountType === "2" ? 100 : clubOfflineRate(c)) - clubOfflineSplitSum(c);
  const clubOfflineBalanced = (c: ClubListItem) => Math.abs(clubOfflineBalance(c)) < 0.01;

  useEffect(() => {
    (async () => {
      try {
        const [d, y, k] = await Promise.all([getDistricts(1, 9999), getRotaryYears(), getRazorpayRouteAccounts(true)]);
        const sortedDistricts = [...d.items].sort((a, b) => {
          const na = parseInt(a.districtNumber ?? "", 10), nb = parseInt(b.districtNumber ?? "", 10);
          if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
          return (a.districtNumber ?? "").localeCompare(b.districtNumber ?? "");
        });
        setDistricts(sortedDistricts);
        setYears(y);
        setRouteAccounts(k.filter((x) => x.isActive && ["activated", "active"].includes((x.status || "").toLowerCase())));
        if (editId) {
          const det = await getClubDuesDetail(Number(editId));
          setDistrictId(String(det.fkDistrictId));
          setRotaryYear(det.rotaryYear || "");
          setPurpose(det.purpose || "");
          setPurposeDescription(det.purposeDescription || "");
          const rm = det.rateModel === 1 ? "1" : "0";
          setRateModel(rm);
          setRate(det.defaultPerMemberRate != null ? String(det.defaultPerMemberRate) : "");
          setOnlineSurcharge(det.onlineSurchargePercent != null ? String(det.onlineSurchargePercent) : "0");
          setOnlineRate(det.onlinePerMemberRate != null ? String(det.onlinePerMemberRate) : "");
          setOfflineRate(det.offlinePerMemberRate != null ? String(det.offlinePerMemberRate) : "");
          setModeOfPayment(det.modeOfPayment ? String(det.modeOfPayment) : "3");
          setApproverEmail(det.approverEmail || "");
          setShowBankInReceipt(!!det.isShowBankInReceipt);
          setBankName(det.offlineBankName || "");
          setAccountNumber(det.offlineAccountNumber || "");
          setIfsc(det.offlineIfscCode || "");
          setEmailCC(det.emailCC || "");
          setEmailSubject(det.emailSubject || "");
          setEmailBody(det.emailBody || "");
          setEmailReminderSubject(det.emailReminderSubject || "");
          setEmailReminderBody(det.emailReminderBody || "");
          setReminderButtonText(det.reminderButtonText || "");
          setGoogleSheetEmail(det.googleSheetEmail || "support@example.org");
          setNotifyEmail(det.notifyEmail !== false);
          setCurrency(det.currency || defaultCurrency());
          setExistingLogo(det.purposeLogo || "");
          setExistingBg(det.backgroundImage || "");
          setExistingEmailLogo(det.emailHeaderLogo || "");
          const at = det.amountType ? String(det.amountType) : "2";
          setAmountType(at);
          if (det.vendors && det.vendors.length > 0) {
            if (rm === "1") {
              const onlineV = det.vendors.filter((v: any) => v.isOnline !== false);
              const offlineV = det.vendors.filter((v: any) => v.isOnline === false);
              if (onlineV.length > 0) setOnlineVendorRows(onlineV.map((v: any) => ({
                routeAccountId: String(v.fkRouteAccountId),
                value: at === "1" ? String(v.splitAmount ?? "") : String(v.splitPercentage ?? ""),
              })));
              if (offlineV.length > 0) setOfflineVendorRows(offlineV.map((v: any) => ({
                routeAccountId: String(v.fkRouteAccountId),
                value: at === "1" ? String(v.splitAmount ?? "") : String(v.splitPercentage ?? ""),
              })));
            } else {
              setVendorRows(det.vendors.map((v: any) => ({
                routeAccountId: String(v.fkRouteAccountId),
                value: at === "1" ? String(v.splitAmount ?? "") : String(v.splitPercentage ?? ""),
              })));
            }
          }
        }
      } catch (e: any) {
        setError(e?.response?.data?.message || "Failed to load form data.");
      } finally {
        setReady(true);
      }
    })();
    /* eslint-disable-next-line */
  }, []);

  // Load the district's clubs when the Club List step is reached.
  useEffect(() => {
    if (currentStep === 2 && districtId && clubsList.length === 0) {
      (async () => {
        setClubsLoading(true);
        try {
          const res = await getClubs(1, 2000, undefined, Number(districtId));
          setClubsList(res.items);
          if (independent) {
            setClubOnlineOverrides((prev) => {
              const next = { ...prev };
              res.items.forEach((c) => { if (next[c.id] == null) next[c.id] = onlineRate; });
              return next;
            });
            setClubOfflineOverrides((prev) => {
              const next = { ...prev };
              res.items.forEach((c) => { if (next[c.id] == null) next[c.id] = offlineRate; });
              return next;
            });
          } else {
            setClubOverrides((prev) => {
              const next = { ...prev };
              res.items.forEach((c) => { if (next[c.id] == null) next[c.id] = rate; });
              return next;
            });
          }
          if (editId) {
            try {
              const cv: any[] = await getClubDuesAllClubVendors(Number(editId));
              if (independent) {
                const onlineMap: Record<number, Record<string, string>> = {};
                const offlineMap: Record<number, Record<string, string>> = {};
                cv.forEach((v) => {
                  const target = v.isOnline === false ? offlineMap : onlineMap;
                  if (!target[v.fkClubId]) target[v.fkClubId] = {};
                  target[v.fkClubId][String(v.fkRouteAccountId)] = amountType === "1" ? String(v.splitAmount ?? "") : String(v.splitPercentage ?? "");
                });
                setClubOnlineSplits(onlineMap);
                setClubOfflineSplits(offlineMap);
              } else {
                const map: Record<number, Record<string, string>> = {};
                cv.forEach((v) => {
                  if (!map[v.fkClubId]) map[v.fkClubId] = {};
                  map[v.fkClubId][String(v.fkRouteAccountId)] = amountType === "1" ? String(v.splitAmount ?? "") : String(v.splitPercentage ?? "");
                });
                setClubSplits(map);
              }
            } catch { /* ignore */ }
          }
        } catch { /* ignore */ } finally { setClubsLoading(false); }
      })();
    }
    /* eslint-disable-next-line */
  }, [currentStep, districtId]);

  // -- Browser draft: what is kept on every Next, and put back when the draft is continued --
  const draftSnapshot = () => ({
    districtId, rotaryYear, purpose, purposeDescription,
    rate, onlineSurcharge, modeOfPayment, approverEmail, showBankInReceipt, amountType, vendorRows,
    bankName, accountNumber, ifsc, rateModel, onlineRate, offlineRate, onlineVendorRows, offlineVendorRows,
    clubOverrides, clubSplits, clubOnlineOverrides, clubOfflineOverrides, clubOnlineSplits, clubOfflineSplits,
    emailCC, emailSubject, emailBody, emailReminderSubject, emailReminderBody, reminderButtonText, googleSheetEmail,
    notifyEmail, currency,
  });
  const saveDraft = (step: number) => {
    if (editId || !user?.memberId) return;
    const dist = districts.find((d) => String(d.id) === districtId)?.districtNumber;
    const title = [dist ? `District ${dist}` : "New District Dues", rotaryYear, purpose].filter(Boolean).join(" · ");
    saveDuesDraft({ id: draftIdRef.current, kind: "district", memberId: user.memberId, step, title, data: draftSnapshot() });
    setDraftSavedAt(new Date().toISOString());
    if (draftParam !== draftIdRef.current) router.replace(`/settings/club-dues/create?draft=${draftIdRef.current}`, { scroll: false });
  };
  const restoredRef = useRef(false);
  useEffect(() => {
    if (editId || restoredRef.current || !draftParam || !user?.memberId) return;
    restoredRef.current = true;
    const dr = getDuesDraft(draftParam, user.memberId);
    if (!dr) return;
    const d = dr.data || {};
    draftDistrictRef.current = d.districtId || null;
    if (d.districtId != null) setDistrictId(d.districtId);
    if (d.rotaryYear != null) setRotaryYear(d.rotaryYear);
    if (d.purpose != null) setPurpose(d.purpose);
    if (d.purposeDescription != null) setPurposeDescription(d.purposeDescription);
    if (d.rate != null) setRate(d.rate);
    if (d.onlineSurcharge != null) setOnlineSurcharge(d.onlineSurcharge);
    if (d.modeOfPayment) setModeOfPayment(d.modeOfPayment);
    if (d.approverEmail != null) setApproverEmail(d.approverEmail);
    if (d.showBankInReceipt != null) setShowBankInReceipt(d.showBankInReceipt);
    if (d.amountType) setAmountType(d.amountType);
    if (Array.isArray(d.vendorRows) && d.vendorRows.length) setVendorRows(d.vendorRows);
    if (d.bankName != null) setBankName(d.bankName);
    if (d.accountNumber != null) setAccountNumber(d.accountNumber);
    if (d.ifsc != null) setIfsc(d.ifsc);
    if (d.rateModel === "0" || d.rateModel === "1") setRateModel(d.rateModel);
    if (d.onlineRate != null) setOnlineRate(d.onlineRate);
    if (d.offlineRate != null) setOfflineRate(d.offlineRate);
    if (Array.isArray(d.onlineVendorRows) && d.onlineVendorRows.length) setOnlineVendorRows(d.onlineVendorRows);
    if (Array.isArray(d.offlineVendorRows) && d.offlineVendorRows.length) setOfflineVendorRows(d.offlineVendorRows);
    if (d.clubOverrides) setClubOverrides(d.clubOverrides);
    if (d.clubSplits) setClubSplits(d.clubSplits);
    if (d.clubOnlineOverrides) setClubOnlineOverrides(d.clubOnlineOverrides);
    if (d.clubOfflineOverrides) setClubOfflineOverrides(d.clubOfflineOverrides);
    if (d.clubOnlineSplits) setClubOnlineSplits(d.clubOnlineSplits);
    if (d.clubOfflineSplits) setClubOfflineSplits(d.clubOfflineSplits);
    if (d.emailCC != null) setEmailCC(d.emailCC);
    if (d.emailSubject != null) setEmailSubject(d.emailSubject);
    if (d.emailBody != null) setEmailBody(d.emailBody);
    if (d.emailReminderSubject != null) setEmailReminderSubject(d.emailReminderSubject);
    if (d.emailReminderBody != null) setEmailReminderBody(d.emailReminderBody);
    if (d.reminderButtonText != null) setReminderButtonText(d.reminderButtonText);
    if (d.googleSheetEmail != null) setGoogleSheetEmail(d.googleSheetEmail);
    if (d.notifyEmail != null) setNotifyEmail(d.notifyEmail);
    if (typeof d.currency === "string" && d.currency) setCurrency(d.currency);
    setCurrentStep(Number(dr.step) || 0);
    setDraftSavedAt(dr.savedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, draftParam, user?.memberId]);

  const validateStep = (step: number): string | null => {
    if (step === 0) {
      if (!districtId) return "Select a district.";
      if (!rotaryYear) return "Select the rotary year.";
    }
    if (step === 1) {
      if (independent) {
        if (isOffline && (!offlineRate || Number(offlineRate) <= 0)) return "Enter an offline per-member rate.";
        if (isOnline && (!onlineRate || Number(onlineRate) <= 0)) return "Enter an online per-member rate.";
        if (isOnline && onlineFilledRows.length > 0) {
          if (amountType === "2" && Math.abs(onlineSplitTotal - 100) > 0.01) return "Online percentage split must total exactly 100%.";
          if (amountType === "1" && Math.abs(onlineSplitTotal - Number(onlineRate)) > 0.01) return `Online amount split must total exactly the online rate (${cur}${onlineRate}).`;
        }
        if (isOffline && offlineFilledRows.length > 0) {
          if (amountType === "2" && Math.abs(offlineSplitTotal - 100) > 0.01) return "Offline percentage split must total exactly 100%.";
          if (amountType === "1" && Math.abs(offlineSplitTotal - Number(offlineRate)) > 0.01) return `Offline amount split must total exactly the offline rate (${cur}${offlineRate}).`;
        }
      } else {
        if (!rate || Number(rate) <= 0) return "Enter a per-member rate.";
        if (isOnline && filledRows.length > 0) {
          if (amountType === "2" && Math.abs(splitTotal - 100) > 0.01) return "Percentage split must total exactly 100%.";
          if (amountType === "1" && Math.abs(splitTotal - Number(rate)) > 0.01) return `Amount split must total exactly the per-member rate (${cur}${rate}).`;
        }
      }
    }
    if (step === 2) {
      if (independent) {
        if (selectedOnlineVendors.length > 0) {
          const bad = clubsList.find((c) => !clubOnlineBalanced(c));
          if (bad) return `"${bad.clubName}" online split is off by ${amountType === "2" ? `${clubOnlineBalance(bad)}%` : `${cur}${clubOnlineBalance(bad)}`}. Every club's online balance must be 0 before continuing.`;
        }
        if (selectedOfflineVendors.length > 0) {
          const bad = clubsList.find((c) => !clubOfflineBalanced(c));
          if (bad) return `"${bad.clubName}" offline split is off by ${amountType === "2" ? `${clubOfflineBalance(bad)}%` : `${cur}${clubOfflineBalance(bad)}`}. Every club's offline balance must be 0 before continuing.`;
        }
      } else if (selectedVendors.length > 0) {
        const bad = clubsList.find((c) => !clubBalanced(c));
        if (bad) return `"${bad.clubName}" split is off by ${amountType === "2" ? `${clubBalance(bad)}%` : `${cur}${clubBalance(bad)}`}. Every club's balance must be 0 (${amountType === "2" ? "splits total 100%" : "splits total the club rate"}) before continuing.`;
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(currentStep);
    if (err) { setError(err); return; }
    if (currentStep < totalSteps - 1) { setCurrentStep(currentStep + 1); saveDraft(currentStep + 1); }
    else submit();
  };
  const handleBack = () => { if (currentStep > 0) setCurrentStep(currentStep - 1); };

  const submit = async () => {
    saveDraft(currentStep); // keep everything typed even if the final save fails
    for (let s = 0; s < totalSteps; s++) { const err = validateStep(s); if (err) { setCurrentStep(s); setError(err); return; } }

    let vendorsPayload: any[] | null = null;
    let offlineVendorsPayload: any[] | null = null;
    let overrides: any[];

    if (independent) {
      if (isOnline && onlineFilledRows.length > 0) {
        const rateNum = Number(onlineRate) || 0;
        vendorsPayload = onlineFilledRows.map((r, i) => {
          const acc = routeAccounts.find((x) => x.id === Number(r.routeAccountId));
          const val = Number(r.value);
          return {
            fkRouteAccountId: Number(r.routeAccountId), accountId: acc?.accountId || "",
            splitPercentage: amountType === "2" ? val : (rateNum > 0 ? (val / rateNum) * 100 : 0),
            splitAmount: amountType === "1" ? val : 0, isDefault: i === 0,
          };
        });
      }
      if (isOffline && offlineFilledRows.length > 0) {
        const rateNum = Number(offlineRate) || 0;
        offlineVendorsPayload = offlineFilledRows.map((r, i) => {
          const acc = routeAccounts.find((x) => x.id === Number(r.routeAccountId));
          const val = Number(r.value);
          return {
            fkRouteAccountId: Number(r.routeAccountId), accountId: acc?.accountId || "",
            splitPercentage: amountType === "2" ? val : (rateNum > 0 ? (val / rateNum) * 100 : 0),
            splitAmount: amountType === "1" ? val : 0, isDefault: i === 0,
          };
        });
      }
      // Per-club overrides: send a club only if either rate differs from the campaign default OR it
      // has a custom vendor split, for either channel.
      overrides = clubsList.map((c) => {
        const onlineVal = clubOnlineOverrides[c.id] ?? onlineRate;
        const offlineVal = clubOfflineOverrides[c.id] ?? offlineRate;
        const onlineNum = Number(onlineVal) || 0;
        const offlineNum = Number(offlineVal) || 0;
        const onlineChanged = Number(onlineVal) !== Number(onlineRate);
        const offlineChanged = Number(offlineVal) !== Number(offlineRate);
        const hasOnlineSplit = clubOnlineSplits[c.id] != null;
        const hasOfflineSplit = clubOfflineSplits[c.id] != null;
        if (!onlineChanged && !offlineChanged && !hasOnlineSplit && !hasOfflineSplit) return null;
        const entry: any = { fkClubId: c.id, onlinePerMemberRate: onlineNum, offlinePerMemberRate: offlineNum };
        if (hasOnlineSplit) {
          entry.onlineVendors = selectedOnlineVendors.map((sv) => {
            const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
            const val = Number(clubOnlineSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0;
            return {
              fkRouteAccountId: Number(sv.routeAccountId), accountId: acc?.accountId || "",
              splitPercentage: amountType === "2" ? val : (onlineNum > 0 ? (val / onlineNum) * 100 : 0),
              splitAmount: amountType === "1" ? val : 0,
            };
          }).filter((v: any) => v.splitPercentage > 0 || v.splitAmount > 0);
        }
        if (hasOfflineSplit) {
          entry.offlineVendors = selectedOfflineVendors.map((sv) => {
            const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
            const val = Number(clubOfflineSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0;
            return {
              fkRouteAccountId: Number(sv.routeAccountId), accountId: acc?.accountId || "",
              splitPercentage: amountType === "2" ? val : (offlineNum > 0 ? (val / offlineNum) * 100 : 0),
              splitAmount: amountType === "1" ? val : 0,
            };
          }).filter((v: any) => v.splitPercentage > 0 || v.splitAmount > 0);
        }
        return entry;
      }).filter(Boolean) as any[];
    } else {
      if (isOnline && filledRows.length > 0) {
        const rateNum = Number(rate) || 0;
        vendorsPayload = filledRows.map((r, i) => {
          const acc = routeAccounts.find((x) => x.id === Number(r.routeAccountId));
          const val = Number(r.value);
          return {
            fkRouteAccountId: Number(r.routeAccountId),
            accountId: acc?.accountId || "",
            splitPercentage: amountType === "2" ? val : (rateNum > 0 ? (val / rateNum) * 100 : 0),
            splitAmount: amountType === "1" ? val : 0,
            isDefault: i === 0,
          };
        });
      }
      // Per-club overrides: send a club only if its rate differs from the campaign default OR it has a
      // custom vendor split. Amount-mode splits are converted to a % of the club's rate for the backend.
      overrides = clubsList
        .map((c) => {
          const rateVal = clubOverrides[c.id] ?? rate;
          const rateNum = Number(rateVal) || 0;
          const rateChanged = Number(rateVal) !== Number(rate);
          const hasSplit = clubSplits[c.id] != null;
          if (!rateChanged && !hasSplit) return null;
          const entry: any = { fkClubId: c.id, perMemberRate: rateNum };
          if (hasSplit) {
            entry.vendors = selectedVendors.map((sv) => {
              const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
              const val = Number(clubSplits[c.id]?.[sv.routeAccountId] ?? sv.value) || 0;
              return {
                fkRouteAccountId: Number(sv.routeAccountId),
                accountId: acc?.accountId || "",
                splitPercentage: amountType === "2" ? val : (rateNum > 0 ? (val / rateNum) * 100 : 0),
                splitAmount: amountType === "1" ? val : 0,
              };
            }).filter((v: any) => v.splitPercentage > 0 || v.splitAmount > 0);
          }
          return entry;
        })
        .filter(Boolean) as any[];
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("FkDistrictId", districtId);
      fd.append("RotaryYear", rotaryYear);
      fd.append("Purpose", purpose);
      fd.append("PurposeDescription", purposeDescription);
      fd.append("DefaultPerMemberRate", independent ? "0" : rate);
      fd.append("OnlineSurchargePercent", independent ? "0" : (onlineSurcharge || "0"));
      fd.append("RateModel", rateModel);
      fd.append("OnlinePerMemberRate", independent ? (onlineRate || "0") : "0");
      fd.append("OfflinePerMemberRate", independent ? (offlineRate || "0") : "0");
      fd.append("AmountType", amountType);
      fd.append("ModeOfPayment", modeOfPayment);
      fd.append("ApproverEmail", isOffline ? approverEmail : "");
      fd.append("IsShowBankInReceipt", isOffline && showBankInReceipt ? "true" : "false");
      fd.append("OfflineBankName", isOffline && showBankInReceipt ? bankName : "");
      fd.append("OfflineAccountNumber", isOffline && showBankInReceipt ? accountNumber : "");
      fd.append("OfflineIfscCode", isOffline && showBankInReceipt ? ifsc : "");
      fd.append("EmailCC", emailCC);
      fd.append("EmailSubject", emailSubject);
      fd.append("EmailBody", emailBody);
      fd.append("EmailReminderSubject", emailReminderSubject);
      fd.append("EmailReminderBody", emailReminderBody);
      fd.append("ReminderButtonText", reminderButtonText);
      fd.append("GoogleSheetEmail", googleSheetEmail);
      if (isSuperAdmin) {
        fd.append("NotifyEmail", notifyEmail ? "true" : "false");
        fd.append("Currency", currency);
      }
      if (vendorsPayload) fd.append("VendorsJson", JSON.stringify(vendorsPayload));
      if (offlineVendorsPayload) fd.append("OfflineVendorsJson", JSON.stringify(offlineVendorsPayload));
      if (overrides.length > 0) fd.append("ClubOverridesJson", JSON.stringify(overrides));
      if (logoFile) fd.append("logo", logoFile);
      if (bgFile) fd.append("bgImage", bgFile);
      if (emailLogoFile) fd.append("emailLogo", emailLogoFile);

      if (editId) { await updateClubDues(Number(editId), fd); setSuccess("Updated. Set per-club rates any time on the Clubs page."); }
      else { await createClubDues(fd); deleteDuesDraft(draftIdRef.current); setSuccess("Created. You can fine-tune per-club rates on the Clubs page."); }
    } catch (e: any) {
      const d = e?.response?.data;
      const fieldErrors = d && typeof d === "object" && d.errors && typeof d.errors === "object"
        ? Object.entries(d.errors).map(([k, v]) => `${k.replace(/^\$\.?/, "")}: ${Array.isArray(v) ? v.join(" ") : String(v)}`).join("\n")
        : "";
      setError((typeof d === "string" && d) || d?.message || (fieldErrors ? `${d?.title || "Some fields are not valid."}\n${fieldErrors}` : "") || d?.title || "Failed to save.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 1: Basic Info ──────────────────────────────────────
  const renderBasic = () => (
    <Card>
      <CardHeader><CardTitle>Basic information</CardTitle><CardDescription>Which district bills its clubs, for which Rotary year, and why.</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>District<span className="text-destructive ml-1">*</span></Label>
          <Popover open={districtOpen} onOpenChange={setDistrictOpen}>
            <PopoverTrigger asChild>
              <button type="button" role="combobox" aria-expanded={districtOpen} disabled={!!editId} className="flex h-9 w-full cursor-pointer items-center justify-between rounded-2lg bg-background-primary-default px-2.5 text-start text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default outline-none hover:ring-border-button-hover focus-visible:ring-2 focus-visible:ring-border-button-active disabled:cursor-not-allowed disabled:bg-input-disabled-background disabled:text-input-disabled-text">
                {districtId ? districts.find((d) => String(d.id) === districtId)?.districtNumber : <span className="text-text-tertiary">Select district</span>}
                <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 text-foreground-icon-secondary" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
              <Command>
                <CommandInput placeholder="Search district number…" />
                <CommandList>
                  <CommandEmpty>No district found.</CommandEmpty>
                  <CommandGroup>
                    {districts.map((d) => (
                      <CommandItem key={d.id} value={d.districtNumber} onSelect={() => { setDistrictId(String(d.id)); setDistrictOpen(false); }}>
                        <Check className={`mr-2 h-4 w-4 ${districtId === String(d.id) ? "opacity-100" : "opacity-0"}`} />
                        {d.districtNumber}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
        <div className="space-y-2">
          <Label>Rotary Year<span className="text-destructive ml-1">*</span></Label>
          <Select value={rotaryYear} onValueChange={setRotaryYear} disabled={!!editId}>
            <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
            <SelectContent>
              {years.map((y) => <SelectItem key={y.id} value={y.yearLabel}>{y.yearLabel}{y.isCurrent ? " (current)" : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Purpose</Label>
          <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Title / purpose of the dues" />
        </div>
        </div>
        <div className="space-y-2">
          <Label>Description</Label>
          <ReactQuill theme="snow" value={purposeDescription} onChange={setPurposeDescription} modules={quillModules}
            placeholder="Description (optional): bold / italic / sizes / colors / lists / links" />
        </div>
        {isSuperAdmin && (
          <div className="grid gap-4 border-t border-separator-border pt-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Email to clubs</Label>
              <label className="flex items-center gap-2 cursor-pointer text-body-regular text-text-primary">
                <Checkbox checked={notifyEmail} onCheckedChange={(c) => setNotifyEmail(c === true)} aria-label="Send reminders, receipts and notices by email" />Send reminders, receipts and notices by email
              </label>
            </div>
            <div className="space-y-2">
              <Label>Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {currencyOptions().map((o) => <SelectItem key={o.code} value={o.code}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // ── Step 2: Payment & Split ─────────────────────────────────
  const renderPayment = () => (independent ? renderPaymentIndependent() : renderPaymentLegacy());

  // Reusable vendor-split block (account picker + value + running total), shared by the independent
  // mode's Online and Offline sections.
  const renderVendorSection = (
    title: string,
    rows: VendorRow[],
    updateRow: (i: number, field: keyof VendorRow, value: string) => void,
    addRow: () => void,
    removeRow: (i: number) => void,
    filled: VendorRow[],
    total: number,
    ok: boolean,
    rateVal: string,
  ) => (
    <div>
      <h3 className="m-0 mb-2 text-body-medium text-text-primary">{title}</h3>
      <div className="space-y-3 rounded-2lg border border-separator-border p-3">
        {rows.map((row, i) => (
          <div key={i} className="flex gap-2 items-center">
            <Select value={row.routeAccountId} onValueChange={(v) => updateRow(i, "routeAccountId", v)}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Select account" /></SelectTrigger>
              <SelectContent>
                {routeAccounts
                  .filter((a) => String(a.id) === row.routeAccountId || !rows.some((rr, idx) => idx !== i && rr.routeAccountId === String(a.id)))
                  .map((a) => {
                  const bank = `••••${a.bankAccountLast4 || "----"} · Bank code ${a.bankIfsc || "N/A"}`;
                  return (
                    <SelectItem key={a.id} value={String(a.id)} className="py-2">
                      <div className="flex flex-col items-start gap-0.5 text-left leading-tight">
                        <span className="font-medium">{a.name}</span>
                        <span className="text-xs text-text-secondary">{bank}</span>
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <div className="w-28">
              <Input type="number" value={row.value} onChange={(e) => updateRow(i, "value", e.target.value)} placeholder={amountType === "2" ? "%" : cur} />
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(i)} disabled={rows.length === 1}><X className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="mr-1 h-4 w-4" />Add account</Button>
          {filled.length > 0 && (
            <span className={`text-sm ${ok ? "text-status-lime-text" : "text-status-rose-text"}`}>
              Total: {amountType === "2" ? `${total}% / 100%` : `${cur}${total} / ${cur}${rateVal || 0}`}
            </span>
          )}
        </div>
        <p className="text-xs text-text-secondary">
          {amountType === "2" ? "Percentages must total 100%." : `Amounts must total the per-member rate (${cur}${rateVal || 0}).`} Leave all empty to send the full amount to the main account.
        </p>
      </div>
    </div>
  );

  const renderPaymentIndependent = () => (
    <Card>
      <CardHeader><CardTitle>Payment</CardTitle><CardDescription>Online and Offline are fully independent: each has its own per-member rate. A club only needs one of them fully paid to be marked Paid.</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Mode of Payment</Label>
          <Select value={modeOfPayment} onValueChange={setModeOfPayment}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Online only</SelectItem>
              <SelectItem value="2">Offline only</SelectItem>
              <SelectItem value="3">Both</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Split by</Label>
          <div role="group" aria-label="Split by" className="flex h-9 overflow-hidden rounded-2lg border border-border-button-default text-body-medium">
            <button type="button" aria-pressed={amountType === "2"} onClick={() => setAmountType("2")} className={`flex-1 cursor-pointer px-3 disabled:opacity-60 ${amountType === "2" ? "bg-accent-950 text-white" : "bg-background-primary-default text-text-primary"}`}>Percentage</button>
            <button type="button" aria-pressed={amountType === "1"} onClick={() => setAmountType("1")} className={`flex-1 cursor-pointer border-s border-border-button-default px-3 disabled:opacity-60 ${amountType === "1" ? "bg-accent-950 text-white" : "bg-background-primary-default text-text-primary"}`}>Amount</button>
          </div>
        </div>
        </div>

        {isOffline && (
          <div className="space-y-4 rounded-2lg border border-separator-border p-4">
            <h3 className="m-0 text-body-medium text-text-primary">Offline payment</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Offline per-member Rate ({cur})<span className="text-destructive ml-1">*</span></Label>
              <Input type="number" min="0" step="0.01" value={offlineRate} onChange={(e) => setOfflineRate(moneyText(e.target.value))} placeholder="e.g. 100" />
            </div>
            {SPLITS_ON && renderVendorSection("Offline Split", offlineVendorRows, updateOfflineRow, addOfflineRow, removeOfflineRow, offlineFilledRows, offlineSplitTotal, offlineSplitOk, offlineRate)}
            <div className="space-y-2">
              <Label>Approver email: District Treasurer</Label>
              <Input type="email" value={approverEmail} onChange={(e) => setApproverEmail(e.target.value)} placeholder="treasurer@example.com" />
              <p className="text-xs text-text-secondary">Used only when a club submits an <b>offline</b> payment: the approve/reject email is sent here.</p>
            </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Checkbox id="showBankInd" checked={showBankInReceipt} onCheckedChange={(c) => setShowBankInReceipt(c === true)} />
              <Label htmlFor="showBankInd">Do you want to send Bank details in Receipt?</Label>
            </div>
            {showBankInReceipt && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2"><Label>Bank name</Label><Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. HDFC Bank" /></div>
                <div className="space-y-2"><Label>Account no.</Label><Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="e.g. 50100XXXXXX" /></div>
                <div className="space-y-2"><Label>Bank code</Label><Input value={ifsc} onChange={(e) => setIfsc(e.target.value)} placeholder="IFSC, SWIFT or routing number" /></div>
              </div>
            )}
          </div>
        )}

        {isOnline && (
          <div className="space-y-4 rounded-2lg border border-separator-border p-4">
            <h3 className="m-0 text-body-medium text-text-primary">Online payment</h3>
            <div className="space-y-2 sm:max-w-[calc(50%-0.5rem)]">
              <Label>Online per-member Rate ({cur})<span className="text-destructive ml-1">*</span></Label>
              <Input type="number" min="0" step="0.01" value={onlineRate} onChange={(e) => setOnlineRate(moneyText(e.target.value))} placeholder="e.g. 103" />
            </div>
            {SPLITS_ON && renderVendorSection("Online Split (Razorpay Route)", onlineVendorRows, updateOnlineRow, addOnlineRow, removeOnlineRow, onlineFilledRows, onlineSplitTotal, onlineSplitOk, onlineRate)}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderPaymentLegacy = () => (
    <Card>
      <CardHeader><CardTitle>Payment & Split</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-xl">
          <div className="space-y-2">
            <Label>Per-member Rate ({cur})<span className="text-destructive ml-1">*</span></Label>
            <Input type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(moneyText(e.target.value))} placeholder="e.g. 100" />
            <p className="text-xs text-text-secondary">Default for all clubs; override per club in the next step.</p>
          </div>
          <div className="space-y-2">
            <Label>Mode of Payment</Label>
            <Select value={modeOfPayment} onValueChange={setModeOfPayment}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Online only</SelectItem>
                <SelectItem value="2">Offline only</SelectItem>
                <SelectItem value="3">Both</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {isOnline && (
          <div className="space-y-2 max-w-xs">
            <Label>Online surcharge (%)</Label>
            <Input type="number" step="0.01" min="0" value={onlineSurcharge} onChange={(e) => setOnlineSurcharge(e.target.value)} placeholder="e.g. 2" />
            <p className="text-xs text-text-secondary">Added on top of the rate for <b>online</b> payments only (e.g. to cover the gateway fee). Offline pays the base rate. Editable anytime.</p>
          </div>
        )}

        {SPLITS_ON && isOnline && (
          <div>
            <h3 className="m-0 mb-2 text-body-medium text-text-primary">Online Split (Razorpay Route)</h3>
            <div className="space-y-3 rounded-2lg border border-separator-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Label>Split by</Label>
                <div role="group" aria-label="Split by" className="inline-flex rounded-md border overflow-hidden text-sm">
                  <button type="button" onClick={() => setAmountType("2")} aria-pressed={amountType === "2"} className={`cursor-pointer px-3 py-1 disabled:opacity-60 ${amountType === "2" ? "bg-accent-950 text-white" : "bg-background-primary-default"}`}>Percentage</button>
                  <button type="button" onClick={() => setAmountType("1")} aria-pressed={amountType === "1"} className={`cursor-pointer px-3 py-1 disabled:opacity-60 ${amountType === "1" ? "bg-accent-950 text-white" : "bg-background-primary-default"}`}>Amount</button>
                </div>
              </div>
              {vendorRows.map((row, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Select value={row.routeAccountId} onValueChange={(v) => updateRow(i, "routeAccountId", v)}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Select account" /></SelectTrigger>
                    <SelectContent>
                      {routeAccounts
                        .filter((a) => String(a.id) === row.routeAccountId || !vendorRows.some((rr, idx) => idx !== i && rr.routeAccountId === String(a.id)))
                        .map((a) => {
                        const bank = `••••${a.bankAccountLast4 || "----"} · Bank code ${a.bankIfsc || "N/A"}`;
                        return (
                          <SelectItem key={a.id} value={String(a.id)} className="py-2">
                            <div className="flex flex-col items-start gap-0.5 text-left leading-tight">
                              <span className="font-medium">{a.name}</span>
                              <span className="text-xs text-text-secondary">{bank}</span>
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <div className="w-28">
                    <Input type="number" value={row.value} onChange={(e) => updateRow(i, "value", e.target.value)} placeholder={amountType === "2" ? "%" : cur} />
                  </div>
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(i)} disabled={vendorRows.length === 1}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="mr-1 h-4 w-4" />Add account</Button>
                {filledRows.length > 0 && (
                  <span className={`text-sm ${splitOk ? "text-status-lime-text" : "text-status-rose-text"}`}>
                    Total: {amountType === "2" ? `${splitTotal}% / 100%` : `${cur}${splitTotal} / ${cur}${rate || 0}`}
                  </span>
                )}
              </div>
              <p className="text-xs text-text-secondary">
                {amountType === "2" ? "Percentages must total 100%." : `Amounts must total the per-member rate (${cur}${rate || 0}).`} Leave all empty to send the full amount to the main account.
              </p>
            </div>
          </div>
        )}

        {isOffline && (
          <div>
            <h3 className="m-0 mb-2 text-body-medium text-text-primary">Offline Payment</h3>
            <div className="space-y-4">
              <div className="space-y-2 max-w-md">
                <Label>Approver email: District Treasurer</Label>
                <Input type="email" value={approverEmail} onChange={(e) => setApproverEmail(e.target.value)} placeholder="treasurer@example.com" />
                <p className="text-xs text-text-secondary">Used only when a club submits an <b>offline</b> payment: the approve/reject email is sent here.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Checkbox id="showBank" checked={showBankInReceipt} onCheckedChange={(c) => setShowBankInReceipt(c === true)} />
                <Label htmlFor="showBank">Do you want to send Bank details in Receipt?</Label>
              </div>
              {showBankInReceipt && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2"><Label>Bank name</Label><Input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. HDFC Bank" /></div>
                  <div className="space-y-2"><Label>Account no.</Label><Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="e.g. 50100XXXXXX" /></div>
                  <div className="space-y-2"><Label>Bank code</Label><Input value={ifsc} onChange={(e) => setIfsc(e.target.value)} placeholder="IFSC, SWIFT or routing number" /></div>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // ── Step 3: Club List ───────────────────────────────────────
  const renderClubs = () => (independent ? renderClubsIndependent() : renderClubsLegacy());

  const renderClubsIndependent = () => (
    <Card>
      <CardHeader><CardTitle>Club List: per-club rate &amp; split</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-text-secondary mb-3">
          Every club in the district (synced &amp; non-synced) is included, defaulting to the campaign&apos;s Online/Offline rates and splits. Change any club to override just that one. You can also edit this later on the Clubs page.
        </p>
        {((selectedOnlineVendors.length > 0 && clubsList.some((c) => !clubOnlineBalanced(c))) ||
          (selectedOfflineVendors.length > 0 && clubsList.some((c) => !clubOfflineBalanced(c)))) && (
          <p className="mb-3 rounded-lg bg-status-rose-background p-2 text-body-regular text-status-rose-text">
            Some clubs&apos; splits don&apos;t balance (Balance ≠ 0). Fix the red rows: every Balance must be <b>0</b> before you can continue.
          </p>
        )}
        {clubsLoading ? (
          <div className="flex justify-center py-10"><RotaryLoader size="md" /></div>
        ) : (
          <div className="overflow-x-auto max-h-[440px] border rounded-md">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background-secondary-default text-start text-body-medium text-text-tertiary">
                <tr>
                  <th className="p-2">Club</th>
                  <th className="p-2 text-center">Members</th>
                  {isOffline && <th className="p-2 w-24">Offline Rate ({cur})</th>}
                  {isOffline && selectedOfflineVendors.map((sv, idx) => {
                    const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
                    return <th key={`off-${sv.routeAccountId}`} className="p-2 w-24 whitespace-nowrap">Off: {acc?.name || `A/C${idx + 1}`}<span className="text-text-secondary font-normal"> ({amountType === "2" ? "%" : cur})</span></th>;
                  })}
                  {isOffline && selectedOfflineVendors.length > 0 && <th className="p-2 w-24 text-right">Off. Balance</th>}
                  {isOnline && <th className="p-2 w-24">Online Rate ({cur})</th>}
                  {isOnline && selectedOnlineVendors.map((sv, idx) => {
                    const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
                    return <th key={`on-${sv.routeAccountId}`} className="p-2 w-24 whitespace-nowrap">On: {acc?.name || `A/C${idx + 1}`}<span className="text-text-secondary font-normal"> ({amountType === "2" ? "%" : cur})</span></th>;
                  })}
                  {isOnline && selectedOnlineVendors.length > 0 && <th className="p-2 w-24 text-right">On. Balance</th>}
                </tr>
              </thead>
              <tbody>
                {clubsList.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-2">{c.clubName}{!c.isSyncedFromRotaryOrg && <span className="ms-2 rounded bg-status-orange-background px-1.5 py-0.5 text-caption-1-regular text-status-orange-text">non-sync</span>}</td>
                    <td className="p-2 text-center">{c.totalMembers}</td>
                    {isOffline && <td className="p-2"><Input type="number" min="0" step="0.01" className="h-8" value={clubOfflineOverrides[c.id] ?? offlineRate} onChange={(e) => setClubOfflineOverrides((p) => ({ ...p, [c.id]: moneyText(e.target.value) }))} /></td>}
                    {isOffline && selectedOfflineVendors.map((sv) => (
                      <td key={`off-${sv.routeAccountId}`} className="p-2">
                        <Input type="number" className={`h-8 ${!clubOfflineBalanced(c) ? "ring-2! ring-status-rose-text!" : ""}`} value={clubOfflineSplits[c.id]?.[sv.routeAccountId] ?? sv.value}
                          onChange={(e) => updateClubOfflineSplit(c.id, sv.routeAccountId, e.target.value)} />
                      </td>
                    ))}
                    {isOffline && selectedOfflineVendors.length > 0 && (
                      <td className={`p-2 text-right font-semibold ${clubOfflineBalanced(c) ? "text-status-lime-text" : "text-status-rose-text"}`}>
                        {amountType === "2" ? `${clubOfflineBalance(c)}%` : `${cur}${clubOfflineBalance(c)}`}
                      </td>
                    )}
                    {isOnline && <td className="p-2"><Input type="number" min="0" step="0.01" className="h-8" value={clubOnlineOverrides[c.id] ?? onlineRate} onChange={(e) => setClubOnlineOverrides((p) => ({ ...p, [c.id]: moneyText(e.target.value) }))} /></td>}
                    {isOnline && selectedOnlineVendors.map((sv) => (
                      <td key={`on-${sv.routeAccountId}`} className="p-2">
                        <Input type="number" className={`h-8 ${!clubOnlineBalanced(c) ? "ring-2! ring-status-rose-text!" : ""}`} value={clubOnlineSplits[c.id]?.[sv.routeAccountId] ?? sv.value}
                          onChange={(e) => updateClubOnlineSplit(c.id, sv.routeAccountId, e.target.value)} />
                      </td>
                    ))}
                    {isOnline && selectedOnlineVendors.length > 0 && (
                      <td className={`p-2 text-right font-semibold ${clubOnlineBalanced(c) ? "text-status-lime-text" : "text-status-rose-text"}`}>
                        {amountType === "2" ? `${clubOnlineBalance(c)}%` : `${cur}${clubOnlineBalance(c)}`}
                      </td>
                    )}
                  </tr>
                ))}
                {clubsList.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-text-secondary">No clubs in this district.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderClubsLegacy = () => (
    <Card>
      <CardHeader><CardTitle>Club List: per-club rate{selectedVendors.length > 0 ? " & split" : ""}</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-text-secondary mb-3">
          Every club in the district (synced &amp; non-synced) is included, defaulting to {cur}{rate || 0}/member{selectedVendors.length > 0 ? " and the campaign split" : ""}. Change any club to override just that one: the split columns route that club&apos;s payment across the accounts you picked in Payment &amp; Split ({amountType === "2" ? "must total 100%" : `must total the club rate`}). You can also edit this later on the Clubs page.
        </p>
        {selectedVendors.length > 0 && clubsList.some((c) => !clubBalanced(c)) && (
          <p className="mb-3 rounded-lg bg-status-rose-background p-2 text-body-regular text-status-rose-text">
            Some clubs&apos; splits don&apos;t balance (Balance ≠ 0). Fix the red rows: every Balance must be <b>0</b> before you can continue.
          </p>
        )}
        {clubsLoading ? (
          <div className="flex justify-center py-10"><RotaryLoader size="md" /></div>
        ) : (
          <div className="overflow-x-auto max-h-[440px] border rounded-md">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background-secondary-default text-start text-body-medium text-text-tertiary">
                <tr>
                  <th className="p-2">Club</th>
                  <th className="p-2 text-center">Members</th>
                  <th className="p-2 w-24">Rate ({cur})</th>
                  {selectedVendors.map((sv, idx) => {
                    const acc = routeAccounts.find((x) => String(x.id) === sv.routeAccountId);
                    return <th key={sv.routeAccountId} className="p-2 w-24 whitespace-nowrap">{acc?.name || `A/C${idx + 1}`}<span className="text-text-secondary font-normal"> ({amountType === "2" ? "%" : cur})</span></th>;
                  })}
                  {selectedVendors.length > 0 && <th className="p-2 w-24 text-right">Balance</th>}
                </tr>
              </thead>
              <tbody>
                {clubsList.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-2">{c.clubName}{!c.isSyncedFromRotaryOrg && <span className="ms-2 rounded bg-status-orange-background px-1.5 py-0.5 text-caption-1-regular text-status-orange-text">non-sync</span>}</td>
                    <td className="p-2 text-center">{c.totalMembers}</td>
                    <td className="p-2"><Input type="number" min="0" step="0.01" className="h-8" value={clubOverrides[c.id] ?? rate} onChange={(e) => setClubOverrides((p) => ({ ...p, [c.id]: moneyText(e.target.value) }))} /></td>
                    {selectedVendors.map((sv) => (
                      <td key={sv.routeAccountId} className="p-2">
                        <Input type="number" className={`h-8 ${!clubBalanced(c) ? "ring-2! ring-status-rose-text!" : ""}`} value={clubSplits[c.id]?.[sv.routeAccountId] ?? sv.value}
                          onChange={(e) => updateClubSplit(c.id, sv.routeAccountId, e.target.value)} />
                      </td>
                    ))}
                    {selectedVendors.length > 0 && (
                      <td className={`p-2 text-right font-semibold ${clubBalanced(c) ? "text-status-lime-text" : "text-status-rose-text"}`}>
                        {amountType === "2" ? `${clubBalance(c)}%` : `${cur}${clubBalance(c)}`}
                      </td>
                    )}
                  </tr>
                ))}
                {clubsList.length === 0 && <tr><td colSpan={3 + selectedVendors.length + (selectedVendors.length > 0 ? 1 : 0)} className="p-6 text-center text-text-secondary">No clubs in this district.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );

  // ── Step 4: Images & Email ──────────────────────────────────
  const imageField = (label: string, file: File | null, setFile: (f: File | null) => void, existing: string) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      {file ? (
        <div className="flex items-center gap-3">
          <img src={URL.createObjectURL(file)} alt="" className="h-12 w-12 rounded border object-contain" />
          <Button type="button" variant="ghost" size="icon" onClick={() => setFile(null)}><X className="h-4 w-4" /></Button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {existing && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={clubDuesAssetUrl(existing)} alt="" className="h-12 w-12 rounded border object-contain bg-card" />
          )}
          <Label className="inline-flex items-center gap-2 cursor-pointer rounded-full border px-3 py-2 text-sm hover:bg-accent">
            <Upload className="h-4 w-4" />{existing ? "Replace" : "Upload"}
            <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.svg" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </Label>
        </div>
      )}
    </div>
  );

  const renderImagesEmail = () => (
    <>
    <Card>
      <CardHeader><CardTitle>Images</CardTitle><CardDescription>Shown on the pay page and in emails.</CardDescription></CardHeader>
      <CardContent className="space-y-6">
        <div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {imageField("Purpose logo", logoFile, setLogoFile, existingLogo)}
            {imageField("Background image", bgFile, setBgFile, existingBg)}
            {imageField("Email header logo", emailLogoFile, setEmailLogoFile, existingEmailLogo)}
          </div>
        </div>
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle>Email</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="text-xs text-text-secondary mb-3">Click a chip to insert a value (e.g. club name, amount) into your text. It&apos;s filled in automatically when the email is sent. If you don&apos;t add an amount/members value, a summary is appended for you.</p>
          <div className="space-y-4">
            <div className="space-y-2 sm:max-w-[calc(50%-0.5rem)]"><Label>Email CC</Label><Input value={emailCC} onChange={(e) => setEmailCC(e.target.value)} placeholder="cc@example.com, another@example.com" /></div>

            <div className="rounded-2lg border border-separator-border p-3 space-y-3">
              <p className="text-sm font-medium">Receipt (thank-you) email</p>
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

            <div className="rounded-2lg border border-separator-border p-3 space-y-3">
              <p className="text-sm font-medium">Reminder email</p>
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
                <p className="text-xs text-text-secondary">Text shown on the button in the reminder email. Leave blank to use the default.</p>
              </div>
              <div className="space-y-1">
                <Label>Google Sheet share email</Label>
                <Input type="email" value={googleSheetEmail} onChange={(e) => setGoogleSheetEmail(e.target.value)} placeholder="support@example.org" />
                <p className="text-xs text-text-secondary">A Google Sheet can be created for this campaign from the District Dues list: enter an email to share editor access.</p>
              </div>
            </div>

            <div className="rounded-2lg border border-dashed border-separator-border p-3 space-y-2">
              <p className="text-sm font-medium">Send a test email</p>
              <p className="text-xs text-text-secondary">Uses the text above with sample values.</p>
              <div className="flex flex-wrap items-center gap-2">
                <Input type="email" className="max-w-xs" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
                <Button type="button" variant="outline" size="sm" disabled={testBusy !== null} onClick={() => sendTest("reminder")}>
                  {testBusy === "reminder" && <RotaryLoader size="sm" />}Test reminder
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={testBusy !== null} onClick={() => sendTest("receipt")}>
                  {testBusy === "receipt" && <RotaryLoader size="sm" />}Test thank-you
                </Button>
              </div>
              {testMsg && <p className={`text-xs ${testMsg.ok ? "text-status-lime-text" : "text-status-rose-text"}`}>{testMsg.text}</p>}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
    </>
  );

  if (!isSuperAdmin) {
    return <ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="text-lg font-semibold">Access Denied</h3><p className="text-text-secondary">Only SuperAdmin can manage district dues.</p></div></ProtectedRoute>;
  }
  if (!ready) return <ProtectedRoute><div className="flex justify-center py-20"><ListPageSkeleton /></div></ProtectedRoute>;

  const isLastStep = currentStep === totalSteps - 1;
  const stepContent = [renderBasic, renderPayment, renderClubs, renderImagesEmail][currentStep];

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SuccessAlert open={!!success} title="Saved" description={success || ""} onOk={() => router.push("/settings/club-dues")} />
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />

        {/* Header */}
        <AgHero
          chips={<HeroChip>District dues · Step {currentStep + 1} of {totalSteps}</HeroChip>}
          title={editId ? "Edit District Dues" : "Create District Dues"}
          lead={<>
            Bill every club of a district per member, and track what each club has paid.
            {!editId && draftSavedAt && (
              <span className="mt-1 block text-caption-1-regular">
                Draft kept in this browser · {formatDraftTime(draftSavedAt)} · images must be picked again if you continue later
              </span>
            )}
          </>}
          action={<BButtonLink href="/settings/club-dues" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>All district dues</BButtonLink>}
        />

        <div className="grid items-start gap-6 lg:grid-cols-3">
          {/* Step Content */}
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
            {stepContent()}
          </div>

          <aside className="contents lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-6">
            <AgCard className="order-first lg:order-none">
              <AgSectionHead title="Steps" />
              <ol className="m-0 flex list-none flex-col gap-1 p-0">
                {STEP_LABELS.map((s, i) => (
                  <li key={i} aria-current={i === currentStep ? "step" : undefined} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 ${i === currentStep ? "bg-background-secondary-default" : ""}`}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-caption-1-semibold ${
                      i < currentStep ? "bg-accent-700 text-white" :
                      i === currentStep ? "bg-accent-950 text-white" :
                      "border border-border-button-default text-text-secondary"
                    }`}>
                      {i < currentStep ? <Check className="h-3.5 w-3.5" /> : i + 1}
                    </span>
                    <span className={`text-body-medium ${i === currentStep ? "text-text-primary" : "text-text-secondary"}`}>{s}</span>
                  </li>
                ))}
              </ol>
            </AgCard>

            <AgCard>
              <AgSectionHead title="Summary" hint="Fills in as you go" />
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-body-regular">
                <dt className="text-text-secondary">District</dt><dd className="m-0 text-end text-text-primary">{districts.find((d) => String(d.id) === districtId)?.districtNumber || "–"}</dd>
                <dt className="text-text-secondary">Rotary year</dt><dd className="m-0 text-end tabular-nums text-text-primary">{rotaryYear || "–"}</dd>
                <dt className="text-text-secondary">Purpose</dt><dd className="m-0 truncate text-end text-text-primary" title={purpose}>{purpose || "–"}</dd>
                <dt className="text-text-secondary">Payment</dt><dd className="m-0 text-end text-text-primary">{modeOfPayment === "1" ? "Online" : modeOfPayment === "2" ? "Offline" : "Online and offline"}</dd>
                {independent ? (<>
                  {modeOfPayment !== "1" && <><dt className="text-text-secondary">Offline rate</dt><dd className="m-0 text-end tabular-nums text-text-primary">{offlineRate ? `${cur}${offlineRate}` : "–"}</dd></>}
                  {modeOfPayment !== "2" && <><dt className="text-text-secondary">Online rate</dt><dd className="m-0 text-end tabular-nums text-text-primary">{onlineRate ? `${cur}${onlineRate}` : "–"}</dd></>}
                </>) : (
                  <><dt className="text-text-secondary">Per-member rate</dt><dd className="m-0 text-end tabular-nums text-text-primary">{rate ? `${cur}${rate}` : "–"}</dd></>
                )}
                <dt className="text-text-secondary">Clubs</dt><dd className="m-0 text-end tabular-nums text-text-primary">{clubsList.length ? fmtInt(clubsList.length) : "–"}</dd>
              </dl>
            </AgCard>

            {/* Navigation */}
            <AgCard className="flex flex-wrap items-center justify-between gap-2">
              <BButton variant="secondary" size="medium" leadingIcon={RiArrowLeftLine} onClick={handleBack} disabled={currentStep === 0}>Back</BButton>
              {isLastStep ? (
                <BButton size="medium" leadingIcon={loading ? undefined : RiSave3Line} onClick={submit} disabled={loading}>
                  {loading ? (editId ? "Updating..." : "Creating...") : (editId ? "Update District Dues" : "Create District Dues")}
                </BButton>
              ) : (
                <BButton size="medium" trailingIcon={RiArrowRightLine} onClick={handleNext}>Next</BButton>
              )}
            </AgCard>
          </aside>
        </div>
      </div>
    </ProtectedRoute>
  );
}

export default function CreateClubDuesPage() {
  return <Suspense fallback={null}><CreateClubDuesInner /></Suspense>;
}
