"use client";

import { useFeatureOn } from "@/components/FeatureGate";
import { DISTRICT_AWARDS_TAB_VISIBLE } from "@/lib/districtAwardsFlag";
import { startTransition, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
// Live module views rendered inline (embedded) so each tab opens its module's
// data in-place instead of navigating away — same UX as the Communication tab.
// These are named exports from sibling `view.tsx` files (the route `page.tsx`
// default exports stay prop-less so Next's PageProps check passes).
import { ClubMonthlyReportV2View } from "@/app/clubs/[id]/club-monthly-report/v2/view";
import { OcvGovV2View } from "@/app/clubs/[id]/ocv-gov/v2/view";
import { OcvCategoryV2View } from "@/app/clubs/[id]/ocv-gov/v2/[categoryCode]/view";
import { AttendanceV2View } from "@/app/clubs/[id]/attendance/v2/view";
import { ClubCitationV2View } from "@/app/clubs/[id]/citation/v2/view";
import { ClubReportV2PageImpl } from "@/app/clubs/[id]/club-report/v2/view";
import { DashboardRotaryNetworkView } from "@/app/club-admin-dashboard/dashboard/rotary-network/view";
import { AgCard, AgPageSkeleton } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Tab, TabList, Tabs } from "@/components/base/tabs/tabs";

// Tabs render their module inline (embedded) rather than navigating away.
// Default tab = Club Monthly Report.
// "dues" surfaces the SAME OCV/GOV "Dues" category (document/receipt uploads)
// as its own top-level tab for quicker access — it still also lives inside the
// OCV / GOV tab's category grid; both point at the identical OcvCategoryV2View.
type EGovTab = "cmr" | "ocv" | "dues" | "attendance" | "awards" | "network" | "reports";

const EGOV_TABS: { key: EGovTab; label: string }[] = [
  { key: "cmr",        label: "Club Monthly Report" },
  { key: "ocv",        label: "OCV / GOV" },
  { key: "dues",       label: "Dues" },
  { key: "attendance", label: "Attendance" },
  { key: "awards",     label: "District Awards" },
  { key: "network",    label: "Rotary Network" },
  { key: "reports",    label: "Reports" },
];

function isEGovTab(v: string | null): v is EGovTab {
  if (v === "awards" && !DISTRICT_AWARDS_TAB_VISIBLE) return false;   // hidden tab: an old ?tab=awards link opens the default
  return v === "cmr" || v === "ocv" || v === "dues" || v === "attendance" || v === "awards" || v === "network" || v === "reports";
}

export default function ClubAdminEGovernancePage() {
  const { eGovernance, overview, status, refresh, yearId } = useClubAdminCache();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // ROW module switches (components/FeatureGate): skipped or switched-off modules lose their tab
  const tabOn = useEGovTabsOn();
  // Active tab from URL ?tab= — default "cmr" (Club Monthly Report).
  const initialTab: EGovTab = (() => {
    const t = searchParams?.get("tab");
    return isEGovTab(t) && tabOn[t] ? t : tabOn.cmr ? "cmr" : "attendance";
  })();
  const [activeTab, setActiveTab] = useState<EGovTab>(initialTab);
  // Tabs opened once stay mounted (hidden), so going back to one shows it at once instead of reloading it (owner 3 Dec).
  const [visited, setVisited] = useState<EGovTab[]>([initialTab]);

  const handleTabChange = (next: EGovTab) => {
    startTransition(() => {
      setActiveTab(next);
      setVisited((v) => (v.includes(next) ? v : [...v, next]));
    });
    const params = new URLSearchParams(Array.from(searchParams?.entries() ?? []));
    if (next === "cmr") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const clubId = eGovernance?.club.clubId ?? overview?.club.clubId ?? null;

  // ── Loading / error guards ─────────────────────────────────────────────
  if (status === "loading" && !eGovernance && !overview) {
    return <AgPageSkeleton />;
  }
  if (!eGovernance && !overview) {
    return (
      <AgCard className="flex items-center gap-3" ariaLabel="Error">
        <Chip variant="bold" color="rose">Error</Chip>
        <p role="alert" className="m-0 flex-1 text-body-medium text-text-primary">Failed to load e-governance data.</p>
        <Button variant="secondary" size="small" onClick={() => refresh()}>Retry</Button>
      </AgCard>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* AG lead card (owner 3 Dec): the year's reporting figures from the e-governance cache. */}
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {(eGovernance ?? overview)!.club.yearLabel || "–"}</HeroChip>
          {eGovernance && <HeroChip dot={eGovernance.cmrPending > 0 ? "#F7A81B" : "#4ADE80"}>{eGovernance.cmrPending > 0 ? `${fmtInt(eGovernance.cmrPending)} reports pending` : "Reports up to date"}</HeroChip>}
        </>}
        title="E-Governance & Reporting"
        lead="Club monthly reports, OCV / GOV documents, dues, attendance and the reports the district asks for."
      >
        {eGovernance && <>
          <HeroTile label="Meetings Held" value={fmtInt(eGovernance.meetingsHeld)} sub="This Rotary year" />
          <HeroTile label="Avg Attendance" value={`${eGovernance.avgAttendance.toFixed(1)}%`} sub="From meeting records" />
          <HeroTile label="Reports Submitted" value={fmtInt(eGovernance.cmrSubmitted)} sub="Club monthly reports" />
          <HeroTile label="Reports Pending" value={fmtInt(eGovernance.cmrPending)} sub="Not yet sent to district" />
        </>}
      </AgHero>

      {/* ── Tab strip — tabs swap the section inline (no navigation). ── */}
      <EGovTabBar active={activeTab} onChange={handleTabChange} />

      {/* ══ Each tab renders its live v2 module inline (embedded) ══ */}
      {clubId != null && (
        <>
          {/* CMR, OCV and Reports follow the GLOBAL dashboard year (no own year dropdown).
              Attendance and Awards keep their own module-wise year filter. */}
          <AgTabSwap>
            {visited.map((t) => (
              <div key={t} hidden={t !== activeTab}>
                {t === "cmr"        && <ClubMonthlyReportV2View clubId={clubId} embedded yearId={yearId} />}
                {t === "ocv"        && <OcvGovV2View            clubId={clubId} embedded yearId={yearId} />}
                {t === "dues"       && <OcvCategoryV2View       clubId={clubId} embedded yearId={yearId} categoryCode="dues" />}
                {t === "attendance" && <AttendanceV2View        clubId={clubId} embedded />}
                {t === "awards"     && <ClubCitationV2View      clubId={clubId} embedded />}
                {t === "network"    && <DashboardRotaryNetworkView embedded />}
                {t === "reports"    && <ClubReportV2PageImpl clubId={clubId} embedded yearId={yearId} />}
              </div>
            ))}
          </AgTabSwap>
        </>
      )}
    </div>
  );
}

// ── Tab strip: BoardUI underline tabs; each tab swaps the section below inline ──
function useEGovTabsOn(): Record<EGovTab, boolean> {
  const cmr = useFeatureOn("club_monthly_report");
  const ocv = useFeatureOn("ocv");
  // Dues is the OCV / GOV "dues" category, so it switches with OCV
  return { cmr, ocv, dues: ocv, attendance: true, awards: DISTRICT_AWARDS_TAB_VISIBLE, network: true, reports: true };
}

function EGovTabBar({ active, onChange }: { active: EGovTab; onChange: (k: EGovTab) => void }) {
  const tabOn = useEGovTabsOn();
  return (
    <div className="min-w-0 overflow-x-auto">
      <Tabs selectedKey={active} onSelectionChange={(k) => onChange(k as EGovTab)}>
        <TabList aria-label="E-Governance sections" className="w-max">
          {EGOV_TABS.filter((t) => tabOn[t.key]).map((t) => <Tab key={t.key} id={t.key}>{t.label}</Tab>)}
        </TabList>
      </Tabs>
    </div>
  );
}
