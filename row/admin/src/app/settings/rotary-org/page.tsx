"use client";


import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Select as AgSelect, SelectItem as AgSelectItem } from "@/components/base/select/select";
import { useEffect, useState } from "react";
import { RiDownload2Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { cx } from "@/utils/cx";
import { getRotaryOrgSyncSummary, downloadClubSyncReport, getDuplicateCount, getClubSyncDistricts } from "@/services/api";

import { appLocale } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
import HeroTabs from "@/components/ag/HeroTabs";
import { ROTARY_ORG_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
export default function RotaryOrgPage() {
  const { isSuperAdmin } = useAuth();
  const [summary, setSummary] = useState<{
    syncClubs: number; nonSyncClubs: number; totalMembers: number;
    countryBreakdown?: { country: string; syncClubs: number; nonSyncClubs: number }[];
  } | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [dupCount, setDupCount] = useState<{ total: number; mobile: number; email: number; both: number } | null>(null);
  const [syncDistricts, setSyncDistricts] = useState<{ id: number; districtNumber: string; zoneName: string | null }[]>([]);
  const [selectedSyncDistrict, setSelectedSyncDistrict] = useState<string>("all"); // "all" or a district id

  useEffect(() => {
    if (!isSuperAdmin) return;
    (async () => {
      try {
        setSummary(await getRotaryOrgSyncSummary());
      } catch {
        /* leave counts blank on failure — the cards still work as navigation */
      } finally {
        setLoadingSummary(false);
      }
    })();
    getDuplicateCount().then(setDupCount).catch(() => { /* count is best-effort */ });
    getClubSyncDistricts().then(setSyncDistricts).catch(() => { /* dropdown is best-effort */ });
  }, [isSuperAdmin]);

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      if (selectedSyncDistrict === "all") {
        await downloadClubSyncReport();
      } else {
        const d = syncDistricts.find((x) => String(x.id) === selectedSyncDistrict);
        await downloadClubSyncReport(Number(selectedSyncDistrict), d?.districtNumber);
      }
    } catch {
      setDownloadError("Failed to download report.");
    } finally {
      setDownloading(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access this page.</p>
        </div>
      </ProtectedRoute>
    );
  }

  const fmt = (n: number | undefined) => (n == null ? "–" : n.toLocaleString(appLocale()));
  const pending = (n: number | undefined) => (loadingSummary ? "–" : fmt(n));
  const countries = summary?.countryBreakdown ?? [];

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={ROTARY_ORG_TABS} label="Rotary.org sync" />}
          swapKey="overview"
          title="Rotary.org Manual Sync"
          lead="Side-by-side comparison and manual sync: auto sync runs daily, this is for one-off corrections"
        >
          <HeroTile label="Synced clubs" value={pending(summary?.syncClubs)} />
          <HeroTile label="Not synced" value={pending(summary?.nonSyncClubs)} />
          <HeroTile label="Total members" value={pending(summary?.totalMembers)} />
          <HeroTile label="Duplicates to review" value={dupCount ? fmt(dupCount.total) : "–"} sub={dupCount ? `Mobile ${dupCount.mobile} · Email ${dupCount.email} · Both ${dupCount.both}` : undefined} />
        </AgHero>


        {/* Club Sync by country: the 10 with the most clubs (test districts and Zone 0 left out, as in the totals). */}
        <AgCard>
          <AgSectionHead title="Club Sync by Country" action={
            <div className="flex flex-wrap items-center gap-2">
              {/* District scope for the Excel download: "All Districts" or one district. */}
              <AgSelect aria-label="District for the club sync report" size="sm" className="w-44" selectedKey={selectedSyncDistrict} onSelectionChange={(k) => { if (k != null) setSelectedSyncDistrict(String(k)); }}>
                {[<AgSelectItem key="all" id="all">All Districts</AgSelectItem>, ...syncDistricts.map((d) => <AgSelectItem key={d.id} id={String(d.id)}>{String(d.districtNumber)}</AgSelectItem>)]}
              </AgSelect>
              <Button variant="secondary" size="small" leadingIcon={RiDownload2Line} onClick={handleDownload} disabled={downloading}>
                {downloading ? "Preparing…" : "Download Excel"}
              </Button>
            </div>
          } />
          {downloadError && <p role="alert" className="m-0 mb-3 text-body-medium text-text-error-primary">{downloadError}</p>}
          {loadingSummary ? <SkeletonRows /> : (
            <AgTable label="Synced and non-synced clubs by country">
              <thead>
                <tr>
                  <th className={agTh}>Country</th>
                  <th className={cx(agTh, "text-end")}>Synced clubs</th>
                  <th className={cx(agTh, "text-end")}>Not synced</th>
                  <th className={cx(agTh, "w-1/3")}>Synced share</th>
                </tr>
              </thead>
              <tbody>
                {countries.length === 0 && (
                  <tr><td colSpan={4} className={cx(agTd, "text-center text-text-secondary")}>No country figures yet.</td></tr>
                )}
                {countries.map((row) => <CountryRow key={row.country} name={row.country} synced={row.syncClubs} notSynced={row.nonSyncClubs} fmt={fmt} />)}
              </tbody>
              {countries.length > 0 && (
                <tfoot className="bg-background-secondary-default font-semibold">
                  <CountryRow name="Total" synced={summary?.syncClubs ?? 0} notSynced={summary?.nonSyncClubs ?? 0} fmt={fmt} />
                </tfoot>
              )}
            </AgTable>
          )}
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}

function CountryRow({ name, synced, notSynced, fmt }: { name: string; synced: number; notSynced: number; fmt: (n: number) => string }) {
  const total = synced + notSynced;
  const share = total > 0 ? (synced / total) * 100 : 0;
  const pct = synced > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`; // a few synced clubs never read as 0%
  return (
    <tr>
      <td className={agTd}>{name}</td>
      <td className={cx(agTd, "text-end tabular-nums", synced > 0 && "text-go-success-600")}>{fmt(synced)}</td>
      <td className={cx(agTd, "text-end tabular-nums")}>{fmt(notSynced)}</td>
      <td className={agTd}>
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-background-tertiary-default" aria-hidden>
            <div className="h-full rounded-full bg-go-success-600" style={{ width: `${share}%` }} />
          </div>
          <span className="w-10 text-end text-caption-1-medium tabular-nums text-text-secondary">{pct}</span>
        </div>
      </td>
    </tr>
  );
}
