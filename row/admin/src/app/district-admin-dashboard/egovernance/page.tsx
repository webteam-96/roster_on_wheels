"use client";

/**
 * District Admin Dashboard ▸ E-Governance & Reporting (AG design, 3 Dec)
 *
 * Navy lead card with the CMR headline figures, then tabs (Club Monthly Report · District Awards · Rotary Network ·
 * Reports). The page and tab bar stay still; only the panel content crossfades (AgTabSwap inside each TabPanel).
 *
 *   CMR tab : month-by-month list (submitted of total, bar, status pill; a month opens the club-wise page
 *             /districts/[id]/club-monthly-report/[yearId]/[month]) beside a donut of where the reports stand.
 *   Reports : downloadable district reports + DistrictReportContent (shared).
 *
 * Data comes from useDistrictAdminCache (selected district + active RY). Behaviour is unchanged from Wave 13D.
 */

import { DISTRICT_AWARDS_TAB_VISIBLE } from "@/lib/districtAwardsFlag";
import { ChevronRight, Loader2, Download, FileText, Mail, Settings } from "@/components/icons";
import { startTransition, useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import DistrictAwardsModule from "@/app/district-admin-dashboard/_goal-forms/DistrictAwardsModule";
import DistrictReportContent from "@/components/dashboard/DistrictReportContent";
import { DistrictRotaryNetworkView } from "@/app/district-admin-dashboard/rotary-network/view";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgProgress, AgSectionHead, type AgTone } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useFeatureOn } from "@/components/FeatureGate";
import { getDistrictCmrEmailSettings, saveDistrictCmrEmailSettings } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { districtYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SkeletonRows } from "@/components/row/AppKit";

/* ------------------------------------------------------------------ types */
/* Wave 13A1 additive contract — treated as optional so the page degrades
   gracefully against the older legacy shape still on the server.            */

type CmrStatus = "submitted" | "late" | "pending" | "notStarted";

interface ApiKpiBlock {
  monthlyReports?: number;
  avgCitationScore?: number;
}

interface ApiCmrMonthlyRow {
  month: string;
  submitted: number;
  total: number;
  onTime: number;
  late: number;
  pending: number;
  notStarted: number;
}

interface ApiCmrPerClubRow {
  clubId: number;
  clubName: string;
  monthlyStatuses: CmrStatus[]; // length 12 (Jul … Jun)
}

interface ApiCmrTab {
  totalClubs?: number;
  submitted?: number;
  onTimePercent?: number;
  pending?: number;
  monthlyBreakdown?: ApiCmrMonthlyRow[];
  perClubGrid?: ApiCmrPerClubRow[];
}

interface ApiCitationCategoryBreakdown {
  category: string;
  points: number;
}

interface ApiCitationRow {
  clubId: number;
  clubName: string;
  totalPoints: number;
  categories?: ApiCitationCategoryBreakdown[];
}

interface ApiReportRow {
  id: string | number;
  title: string;
  description?: string;
  downloadUrl?: string;
  generatedAt?: string;
}

/* The cached object from the API may or may not carry these new fields. */
type EGovernancePayload = {
  district: {
    districtId: number;
    districtNumber: string;
    yearLabel: string;
    totalClubs: number;
  };
  // legacy fields (always present today)
  totalCmrSubmitted?: number;
  totalCmrPending?: number;
  avgAttendance?: number;
  totalMeetings?: number;
  clubsWithFullCmrCompliance?: number;
  clubsWithMissingCmr?: number;
  clubCompliance?: Array<{
    clubId: number;
    clubName: string;
    cmrsSubmitted: number;
    cmrsPending: number;
    avgAttendance: number;
    meetingsHeld: number;
  }>;
  // wave 13A1 additive (optional)
  kpis?: ApiKpiBlock;
  cmrTab?: ApiCmrTab;
  // Top-level per-month CMR breakdown from the API (label = full month name).
  cmrMonthBreakdown?: Array<{
    month: number;
    calendarMonth: number;
    label: string;
    submitted: number;
    onTime: number;
    late: number;
    pending: number;
    notStarted: number;
  }>;
  cmrTotalClubs?: number;
  // Top-level per-club grid from the API — months ordered Jul…Jun, status one of
  // submitted | pending | not_started | late.
  cmrPerClubGrid?: Array<{
    clubId: number;
    clubName: string;
    months: Array<{ month: number; status: string; submittedDate?: string | null }>;
  }>;
  districtCitation?: ApiCitationRow[];
  reports?: ApiReportRow[];
};

/* ----------------------------------------------------------------- helpers */
const MONTH_ORDER = [
  "July", "August", "September", "October", "November", "December",
  "January", "February", "March", "April", "May", "June",
];

/** Headline CMR figures: wave-13A1 fields first, the legacy clubCompliance summary as fallback. */
function cmrHeadline(data: EGovernancePayload) {
  const totalClubs = data.cmrTab?.totalClubs ?? data.district.totalClubs ?? data.clubCompliance?.length ?? 0;
  // Owner 9 Dec: the banner said 4 pending / 56% while the ring said 19 pending of 24 due; count both from the months due.
  const months = cmrMonths(data, totalClubs);
  if (months.length) {
    const t = cmrTotals(months);
    const submitted = t.onTime + t.late;
    return { totalClubs, submitted, pending: t.due - submitted, onTimePercent: t.due > 0 ? Math.round((submitted / t.due) * 100) : 0 };
  }
  const submitted = data.cmrTab?.submitted ?? data.totalCmrSubmitted ?? 0;
  const pending = data.cmrTab?.pending ?? data.totalCmrPending ?? 0;
  const onTimePercent = data.cmrTab?.onTimePercent ?? (submitted + pending > 0 ? Math.round((submitted / (submitted + pending)) * 100) : 0);
  return { totalClubs, submitted, pending, onTimePercent };
}

type EgTab = "cmr" | "citation" | "network" | "reports";

/* ------------------------------------------------------------- main page */
export default function DistrictAdminEGovernancePage() {
  const { eGovernance, status, yearId } = useDistrictAdminCache();
  const searchParams = useSearchParams();
  // Tab can be deep-linked via ?tab=citation (also accepts club_points which
  // maps onto the citation sub-tab — used by the V2 club page's Back URL).
  const tabParam = searchParams.get("tab");
  // ROW module switches (components/FeatureGate): skipped or switched-off modules lose their tab
  const on = {
    cmr: useFeatureOn("club_monthly_report"),
  };
  const initialTab: EgTab =
    (tabParam === "citation" || tabParam === "club_points") && DISTRICT_AWARDS_TAB_VISIBLE ? "citation"
    : tabParam === "network" ? "network"
    : tabParam === "reports" ? "reports"
    : on.cmr ? "cmr" : DISTRICT_AWARDS_TAB_VISIBLE ? "citation" : "network";
  const [activeTab, setActiveTab] = useState<EgTab>(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);

  if (status === "loading" && !eGovernance) return <AgPageSkeleton />;
  if (status === "error" && !eGovernance) return <AgError message="Failed to load e-governance." />;
  if (!eGovernance) return null;

  const data = eGovernance as unknown as EGovernancePayload;
  const districtId = data.district.districtId;
  const head = cmrHeadline(data);

  return (
    <AgPage>
      <AgHero
        chips={<>
          {data.district.yearLabel && <HeroChip dot="#5EEAD4">RY {data.district.yearLabel}</HeroChip>}
          {data.district.districtNumber && <HeroChip>District {data.district.districtNumber}</HeroChip>}
          <HeroChip>{fmtInt(head.totalClubs)} club{head.totalClubs === 1 ? "" : "s"}</HeroChip>
        </>}
        title="E-Governance"
        lead="Club monthly reports, district awards, the Rotary network and the district's reports, in one place."
      >
        <HeroTile label="Clubs" value={fmtInt(head.totalClubs)} sub="Expected to report each month" />
        {on.cmr && <>
          <HeroTile label="Reports submitted" value={fmtInt(head.submitted)} sub="Club monthly reports this year" />
          <HeroTile label="Submission rate" value={`${head.onTimePercent}%`} sub="Submitted of all due" />
          <HeroTile label="Reports pending" value={fmtInt(head.pending)} sub={head.pending > 0 ? "Still to come in" : "Nothing outstanding"} />
        </>}
      </AgHero>

      <Tabs selectedKey={activeTab} onSelectionChange={(k) => startTransition(() => setActiveTab(String(k) as EgTab))}>
        <div className="overflow-x-auto">
          <TabList aria-label="E-Governance sections" className="w-max min-w-full">
            {on.cmr ? <Tab id="cmr">Club Monthly Report</Tab> : null}
            {DISTRICT_AWARDS_TAB_VISIBLE ? <Tab id="citation">District Awards</Tab> : null}
            <Tab id="network">Rotary Network</Tab>
            <Tab id="reports">Reports</Tab>
          </TabList>
        </div>
        {/* AgTabSwap sits inside each panel: React Aria Tabs ignores panels wrapped in another component. */}
        {on.cmr && (
          <TabPanel id="cmr" className="pt-6">
            <AgTabSwap id="cmr"><CmrTab data={data} districtId={districtId} /></AgTabSwap>
          </TabPanel>
        )}
        {DISTRICT_AWARDS_TAB_VISIBLE && (
          <TabPanel id="citation" className="pt-6">
            <AgTabSwap id="citation"><DistrictAwardsModule districtId={districtId} /></AgTabSwap>
          </TabPanel>
        )}
        <TabPanel id="network" className="pt-6">
          <AgTabSwap id="network"><DistrictRotaryNetworkView embedded /></AgTabSwap>
        </TabPanel>
        <TabPanel id="reports" className="pt-6">
          <AgTabSwap id="reports"><ReportsTab rows={data.reports} districtId={districtId} yearId={yearId} /></AgTabSwap>
        </TabPanel>
      </Tabs>
    </AgPage>
  );
}

/** The months due so far (Jul first), from the API breakdown or the per-club grid. Banner and month list both use it. */
function cmrMonths(data: EGovernancePayload, totalClubs: number): ApiCmrMonthlyRow[] {
  const grid = data.cmrTab?.perClubGrid ?? [];
  const apiMonths = data.cmrMonthBreakdown ?? [];
  let full: ApiCmrMonthlyRow[];
  if (apiMonths.length) {
    // Preferred source — the API's per-month breakdown (label = full month name).
    const byLabel = new Map(apiMonths.map((m) => [m.label, m] as const));
    full = MONTH_ORDER.map((name) => {
      const m = byLabel.get(name);
      return m
        ? { month: name, submitted: m.submitted, total: data.cmrTotalClubs ?? totalClubs, onTime: m.onTime, late: m.late, pending: m.pending, notStarted: m.notStarted }
        : { month: name, submitted: 0, total: totalClubs, onTime: 0, late: 0, pending: totalClubs, notStarted: 0 };
    });
  } else if (data.cmrTab?.monthlyBreakdown?.length) {
    // Re-order to Jul…Jun for consistency.
    const byMonth = new Map(
      data.cmrTab.monthlyBreakdown.map((m) => [m.month, m] as const),
    );
    full = MONTH_ORDER.map(
      (m) =>
        byMonth.get(m) ?? {
          month: m,
          submitted: 0,
          total: totalClubs,
          onTime: 0,
          late: 0,
          pending: totalClubs,
          notStarted: 0,
        },
    );
  } else if (grid.length) {
    // Derive the by-month summary from the per-club monthly statuses (the same
    // source the Per-Club Breakdown uses) when the backend omits monthlyBreakdown.
    full = MONTH_ORDER.map((name, i) => {
      let onTime = 0, late = 0, pending = 0, notStarted = 0;
      for (const club of grid) {
        const s = club.monthlyStatuses?.[i];
        if (s === "submitted") onTime++;
        else if (s === "late") late++;
        else if (s === "pending") pending++;
        else notStarted++;
      }
      return { month: name, submitted: onTime + late, total: grid.length, onTime, late, pending, notStarted };
    });
  } else {
    return [];
  }
  // Month visibility by rotary year (July=index 0 … June=index 11):
  //   • Past (completed) year  → all 12 months
  //   • Current (ongoing) year → up to the current month only
  //   • Future (not started)   → no months (the year hasn't begun yet)
  const ym = /(\d{4})/.exec(data.district?.yearLabel || "");
  const startYear = ym ? Number(ym[1]) : null;
  let cap = 12;
  if (startYear != null) {
    const endYear = startYear + 1;
    const now = new Date();
    const y = now.getFullYear();
    const mo = now.getMonth() + 1; // 1-12
    // Rotary year runs 1 Jul (startYear) … 30 Jun (endYear).
    const notStartedYet = y < startYear || (y === startYear && mo < 7);
    const withinYear =
      (y > startYear || (y === startYear && mo >= 7)) &&
      (y < endYear || (y === endYear && mo <= 6));
    if (notStartedYet) cap = 0;                              // future year → show nothing
    else if (withinYear) cap = (mo >= 7 ? mo - 7 : mo + 5) + 1; // current year → up to current month
    // else: completed past year → all 12
  }
  return full.slice(0, cap);
}

/** Every report due so far: the banner and the "Where reports stand" ring count the same thing. */
function cmrTotals(months: ApiCmrMonthlyRow[]) {
  const t = months.reduce(
    (a, m) => ({ onTime: a.onTime + m.onTime, late: a.late + m.late, pending: a.pending + m.pending, notStarted: a.notStarted + m.notStarted }),
    { onTime: 0, late: 0, pending: 0, notStarted: 0 },
  );
  return { ...t, due: t.onTime + t.late + t.pending + t.notStarted };
}

/* ================================================================== CMR */
function CmrTab({
  data,
  districtId,
}: {
  data: EGovernancePayload;
  districtId: number;
}) {
  const { totalClubs } = cmrHeadline(data);
  /* Try to derive a 12-month breakdown from the new API. Otherwise we hide
     the section behind a Pending chip. */
  const monthlyBreakdown = useMemo(() => cmrMonths(data, totalClubs), [data, totalClubs]);

  // Where every report due so far stands, summed over the months on screen.
  const t = cmrTotals(monthlyBreakdown);
  const due = t.due;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-8">
        {/* Its header carries the CMR submission-email settings gear */}
        <MonthlySummary rows={monthlyBreakdown} totalClubs={totalClubs} districtId={districtId} />
      </div>
      <AgCard className="lg:col-span-4">
        <AgSectionHead title="Where reports stand" hint={monthlyBreakdown.length ? `Every report due from July to ${monthlyBreakdown[monthlyBreakdown.length - 1].month}` : "Reports due so far this year"} />
        {due === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">No reports are due yet. The split appears once the first month of the year has passed.</p>
        ) : (
          <AgDonut
            metric="reports due"
            total={fmtInt(due)}
            items={[
              { id: "on", name: "On time", value: t.onTime, display: fmtInt(t.onTime) },
              { id: "pending", name: "Pending", value: t.pending, display: fmtInt(t.pending) },
              { id: "ns", name: "Not started", value: t.notStarted, display: fmtInt(t.notStarted) },
              { id: "late", name: "Late", value: t.late, display: fmtInt(t.late) },
            ]}
          />
        )}
      </AgCard>
    </div>
  );
}

/* ----------------------------------- CMR submission-email settings (district) */
// A small gear icon (rendered in the "District Summary — By Month" header) opens
// this popup where the district admin controls, per district + year, what happens
// when ANY club in the district uploads its Club Monthly Report to the district:
//   • Yes/No — email the District Governor (default Yes).
//   • Extra CC emails (comma-separated) — always copied on the submission email.
function CmrEmailSettingsButton({ districtId }: { districtId: number }) {
  const searchParams = useSearchParams();
  const yearId = Number(searchParams.get("yearId") || 0);

  // These settings are stored per district AND YEAR, so the year on screen is
  // what decides — not the current year. The server checks the same thing
  // (DistrictCmrEmailSettingsController.Save -> DistrictYearAsync).
  // ⚠️ The settings stay READABLE in a year the admin cannot edit; only Save
  // goes, and the fields turn read-only. Seeing who gets copied on a past
  // year's submissions is exactly the kind of thing an admin needs to look up.
  const { user, isSuperAdmin, isAdmin } = useAuth();
  const { years: rotaryYears } = useRotaryYears();
  const rights = useMemo(
    () => districtYearRights(user?.scopedRoles, districtId),
    [user?.scopedRoles, districtId],
  );
  const canManage = (isSuperAdmin || isAdmin) && canEditYear(rights, yearId || undefined, isSuperAdmin);
  const editableYears = heldYearLabels(rights, rotaryYears.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [sendToDG, setSendToDG] = useState(true);
  const [ccEmails, setCcEmails] = useState("");

  // Load current settings each time the popup is opened.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setSavedMsg(null);
    if (!districtId || !yearId) { setLoading(false); return; }
    setLoading(true);
    getDistrictCmrEmailSettings(districtId, yearId)
      .then((s) => {
        if (!alive) return;
        setSendToDG(s.sendToDistrictGovernor);
        setCcEmails(s.ccEmails || "");
      })
      .catch(() => { /* defaults (Yes / empty) stand */ })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, districtId, yearId]);

  const save = async () => {
    if (!districtId || !yearId) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await saveDistrictCmrEmailSettings(districtId, yearId, {
        sendToDistrictGovernor: sendToDG,
        ccEmails: ccEmails.trim(),
      });
      setSavedMsg("Saved");
      setTimeout(() => { setSavedMsg(null); setOpen(false); }, 1000);
    } catch {
      setSavedMsg("Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          title="Club Monthly Report: Submission Email settings"
          aria-label="Submission email settings"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border-button-default text-text-secondary hover:bg-background-secondary-default"
        >
          <Settings className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4 text-slate-500" />
            Club Monthly Report: Submission Email
          </DialogTitle>
          <DialogDescription className="text-[14px]">
            Applies to every club in this district for the selected year, when a club uploads its CMR to the district.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {loading ? (
            <SkeletonRows />
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Send email to District Governor?
                </label>
                <div className="flex items-center gap-5">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="cmr-dg-email"
                      checked={sendToDG}
                      disabled={!canManage}
                      onChange={() => setSendToDG(true)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                    Yes
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="cmr-dg-email"
                      checked={!sendToDG}
                      disabled={!canManage}
                      onChange={() => setSendToDG(false)}
                      className="h-4 w-4 accent-rose-600"
                    />
                    No
                  </label>
                </div>
                <p className="text-[14px] text-slate-500 mt-1">
                  {sendToDG
                    ? "The District Governor is included on the submission email."
                    : "The District Governor is NOT emailed. Club President, Secretary and Assistant Governor still receive it."}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Extra CC emails (comma-separated)
                </label>
                <input
                  type="text"
                  value={ccEmails}
                  disabled={!canManage}
                  onChange={(e) => setCcEmails(e.target.value)}
                  placeholder="e.g. secretary@example.org, chair@example.org"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-[12px] focus-visible:outline-solid focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1B2C42]"
                />
                <p className="text-[14px] text-slate-500 mt-1">
                  These addresses are always copied on the submission email (whether or not the District Governor is emailed).
                </p>
              </div>

              <div className="flex items-center gap-3 pt-1">
                {!canManage && (
                  <p className="text-[14px] text-amber-700">
                    View only: you administer{" "}
                    {editableYears.length ? editableYears.join(", ") : "other Rotary years"}.
                  </p>
                )}
                {canManage && (
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-full bg-[#17458F] text-white hover:bg-[#17458F] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save
                </button>
                )}
                {savedMsg && (
                  <span className={`text-xs ${savedMsg === "Saved" ? "text-emerald-600" : "text-rose-600"}`}>
                    {savedMsg}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------- monthly summary list */
function MonthlySummary({
  rows,
  totalClubs,
  districtId,
}: {
  rows: ApiCmrMonthlyRow[];
  totalClubs: number;
  districtId: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId");
  const cmrEmailOn = useFeatureOn("cmr_email_settings");
  // Month name → calendar month number (Jul=7 … Jun=6).
  const MONTH_TO_NUM: Record<string, number> = {
    July: 7, August: 8, September: 9, October: 10, November: 11, December: 12,
    January: 1, February: 2, March: 3, April: 4, May: 5, June: 6,
  };
  const openMonth = (monthName: string) => {
    const num = MONTH_TO_NUM[monthName];
    if (!yearId || !num) return;
    const ret = encodeURIComponent(`/district-admin-dashboard/egovernance?tab=cmr&yearId=${yearId}`);
    router.push(`/districts/${districtId}/club-monthly-report/${yearId}/${num}?returnTo=${ret}`);
  };

  return (
    <AgCard padded={false}>
      <div className="px-6 pt-6">
        <AgSectionHead
          title="Month by month"
          hint="Clubs that sent their monthly report. Open a month for the club-wise detail."
          action={cmrEmailOn ? <CmrEmailSettingsButton districtId={districtId} /> : undefined}
        />
      </div>
      {rows.length === 0 ? (
        <div className="mx-6 mb-6 rounded-2lg border border-dashed border-border-button-default px-5 py-8 text-center">
          <p className="m-0 text-body-semibold text-text-primary">No months to show yet</p>
          <p className="m-0 mx-auto mt-1 max-w-[440px] text-body-regular text-text-secondary">
            Months appear here as the Rotary year runs. Each one shows how many clubs sent their Club Monthly Report.
          </p>
        </div>
      ) : (
        <ul className="m-0 list-none p-0">
          {rows.map((m) => {
            const totalForMonth = m.total || totalClubs || 0;
            const pct = totalForMonth > 0 ? (m.submitted / totalForMonth) * 100 : 0;
            const tone: AgTone = pct >= 100 ? "good" : pct >= 40 ? "warn" : "bad";
            const word = pct >= 100 ? "All in" : m.submitted === 0 ? "None yet" : "Partial";
            return (
              <li key={m.month} className="border-t border-separator-border">
                <button
                  type="button"
                  onClick={() => openMonth(m.month)}
                  title={`View ${m.month} club-wise detail`}
                  className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-6 py-3.5 text-start hover:bg-background-secondary-default focus-visible:outline-2 focus-visible:outline-border-focus-ring sm:grid-cols-[120px_1fr_96px_88px_20px]"
                >
                  <span className="flex items-center gap-2 text-body-semibold text-text-primary">
                    <FileText size={16} className="shrink-0 text-text-tertiary" aria-hidden />
                    {m.month}
                  </span>
                  <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                    <AgProgress value={pct} label={`${m.month}: ${m.submitted} of ${totalForMonth} submitted`} />
                  </span>
                  <span className="text-end text-body-medium tabular-nums text-text-primary">
                    {fmtInt(m.submitted)}<span className="text-text-secondary"> of {fmtInt(totalForMonth)}</span>
                  </span>
                  <span className="hidden sm:block"><AgPill tone={tone}>{word}</AgPill></span>
                  <ChevronRight size={16} className="hidden text-text-tertiary sm:block" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </AgCard>
  );
}

/* ============================================================== Reports */
function ReportsTab({ rows, districtId }: { rows: ApiReportRow[] | undefined; districtId: number; yearId?: number | null }) {
  return (
    <div className="flex flex-col gap-4">
      {(rows ?? []).length > 0 && (
        <AgCard>
          <AgSectionHead title="Ready to download" hint="Reports the district has generated" />
          <ul className="m-0 list-none p-0">
            {(rows ?? []).map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0">
                <FileText size={16} className="shrink-0 text-text-tertiary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-body-medium text-text-primary">{r.title}</p>
                  {(r.description || r.generatedAt) && (
                    <p className="m-0 truncate text-caption-1-medium text-text-secondary">
                      {[r.description, r.generatedAt].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
                {r.downloadUrl ? (
                  <a
                    href={r.downloadUrl}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-button-default px-3 text-body-medium text-text-primary hover:bg-background-secondary-default"
                  >
                    <Download size={14} aria-hidden /> Download
                  </a>
                ) : (
                  <AgPill tone="warn">Unavailable</AgPill>
                )}
              </li>
            ))}
          </ul>
        </AgCard>
      )}
      {/* Full Reports tab: Members / Clubs / District subsections (shared with other logins). */}
      <AgCard>
        <DistrictReportContent districtId={districtId} showCommunicationLogs />
      </AgCard>
    </div>
  );
}
