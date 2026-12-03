"use client";


import { AgCard } from "@/components/ag/AgUi";
import { Select as AgSelect, SelectItem as AgSelectItem } from "@/components/base/select/select";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/app/settings/_ag/agUiCompat";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Download, Loader2 } from "@/components/icons";
import { getRotaryOrgSyncSummary, downloadClubSyncReport, getDuplicateCount, getClubSyncDistricts } from "@/services/api";

import { appLocale } from "@/lib/appFormat";
import { SkeletonRows } from "@/components/row/AppKit";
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

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/settings" aria-label="Back" title="Back"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="m-0 text-title-1-medium text-text-primary">Rotary.org Manual Sync</h1>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Side-by-side comparison and manual sync: auto sync runs daily, this is for one-off corrections</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-5xl">
          {/* Club Sync */}
          <AgCard padded={false} className="h-full">
            <CardContent className="p-6 flex flex-col items-start text-start gap-3">
              <Link href="/settings/rotary-org/clubs" className="flex flex-col items-center gap-3 cursor-pointer">
                <h2 className="m-0 text-headline-semibold text-text-primary">Club Sync</h2>
                <p className="text-sm text-text-secondary">Compare and manually sync clubs between ROW and Rotary.org by district</p>
              </Link>

              {/* Counts */}
              <div className="flex items-center justify-start gap-2 w-full mt-1">
                <div className="flex-1 rounded-2lg border border-separator-border px-3 py-2">
                  <div className="text-caption-1-medium text-text-secondary">Synced clubs</div>
                  <div className="text-title-3-medium text-text-primary tabular-nums">
                    {loadingSummary ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : fmt(summary?.syncClubs)}
                  </div>
                </div>
                <div className="flex-1 rounded-2lg border border-separator-border px-3 py-2">
                  <div className="text-caption-1-medium text-text-secondary">Not synced</div>
                  <div className="text-title-3-medium text-text-primary tabular-nums">
                    {loadingSummary ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : fmt(summary?.nonSyncClubs)}
                  </div>
                </div>
              </div>

              {/* District scope for the download — "All Districts" or a single one. */}
              <AgSelect aria-label="District for the club sync report" size="sm" className="w-full mt-1" selectedKey={selectedSyncDistrict} onSelectionChange={(k) => { if (k != null) setSelectedSyncDistrict(String(k)); }}>
                {[<AgSelectItem key="all" id="all">All Districts</AgSelectItem>, ...syncDistricts.map((d) => <AgSelectItem key={d.id} id={String(d.id)}>{String(d.districtNumber)}</AgSelectItem>)]}
              </AgSelect>
              <Button variant="outline" size="sm" onClick={handleDownload} disabled={downloading} className="mt-1">
                {downloading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
                {downloading ? "Preparing…" : "Download Excel Report"}
              </Button>
              {downloadError && <p className="text-xs text-destructive">{downloadError}</p>}
            </CardContent>
          </AgCard>

          {/* Member Sync */}
          <AgCard padded={false} className="h-full">
            <CardContent className="p-6 flex flex-col items-start text-start gap-3">
              <Link href="/settings/rotary-org/members" className="flex flex-col items-center gap-3 cursor-pointer">
                <h2 className="m-0 text-headline-semibold text-text-primary">Member Sync</h2>
                <p className="text-sm text-text-secondary">Compare and manually sync members between ROW and Rotary.org by club</p>
              </Link>

              <div className="w-full mt-1">
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
                  <div className="text-xs text-blue-700">Total Members</div>
                  <div className="text-lg font-bold text-blue-800">
                    {loadingSummary ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : fmt(summary?.totalMembers)}
                  </div>
                </div>
              </div>
            </CardContent>
          </AgCard>

          {/* Duplicate Mobile / Email — grouped with Member Sync since it resolves member mobile/email
              collisions. Merge true duplicates or "keep both" for shared contacts. */}
          <Link href="/settings/rotary-org/duplicates" className="block h-full">
            <AgCard padded={false} className="h-full cursor-pointer">
              <CardContent className="p-6 flex flex-col items-start text-start gap-3">
                <h2 className="m-0 text-headline-semibold text-text-primary">Duplicate Mobile / Email</h2>
                <p className="text-sm text-text-secondary">Members sharing a mobile or email (one holds it as primary, the other as secondary): compare side-by-side, then merge or keep both.</p>
                {dupCount && (
                  <div className="flex flex-wrap items-center justify-start gap-2 mt-1">
                    <span className="rounded-full bg-status-rose-background border border-separator-border text-status-rose-text text-xs font-semibold px-2.5 py-0.5">{dupCount.total.toLocaleString(appLocale())} to review</span>
                    <span className="rounded-full bg-background-secondary-default border border-separator-border text-text-secondary text-xs px-2.5 py-0.5">Mobile {dupCount.mobile}</span>
                    <span className="rounded-full bg-background-secondary-default border border-separator-border text-text-secondary text-xs px-2.5 py-0.5">Email {dupCount.email}</span>
                    <span className="rounded-full bg-background-secondary-default border border-separator-border text-text-secondary text-xs px-2.5 py-0.5">Both {dupCount.both}</span>
                  </div>
                )}
              </CardContent>
            </AgCard>
          </Link>
        </div>

        {/* Club Sync by country: the 10 with the most clubs, then the rest (same exclusions as the totals above). */}
        <AgCard padded={false} className="max-w-3xl">
          <CardContent className="p-6">
            <h3 className="text-base font-semibold text-primary mb-1">Club Sync by Country</h3>
            <p className="text-xs text-text-secondary mb-4">Synced vs non-synced clubs in the 10 countries with the most clubs (test districts and Zone 0 left out).</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#EDF4FB] text-[13px] text-[#64748B]">
                  <tr className="border-b text-left text-text-secondary">
                    <th className="py-2 pr-4 font-medium">Country</th>
                    <th className="py-2 px-4 font-medium text-right">Synced Clubs</th>
                    <th className="py-2 pl-4 font-medium text-right">Non-Sync Clubs</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingSummary ? (
                    <tr><td colSpan={3} className="px-4 py-3"><SkeletonRows /></td></tr>
                  ) : (summary?.countryBreakdown ?? []).map((row) => (
                    <tr key={row.country} className="border-b">
                      <td className="py-2 pr-4 font-medium">{row.country}</td>
                      <td className="py-2 px-4 text-right font-semibold text-status-lime-text">{fmt(row.syncClubs)}</td>
                      <td className="py-2 pl-4 text-right font-semibold text-status-orange-text">{fmt(row.nonSyncClubs)}</td>
                    </tr>
                  ))}
                </tbody>
                {!loadingSummary && (
                  <tfoot>
                    <tr className="border-t-2 border-separator-border bg-background-secondary-default">
                      <td className="py-2 pr-4 font-bold">Total</td>
                      <td className="py-2 px-4 text-right font-bold text-green-800">{fmt(summary?.syncClubs)}</td>
                      <td className="py-2 pl-4 text-right font-bold text-status-orange-text">{fmt(summary?.nonSyncClubs)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </CardContent>
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
