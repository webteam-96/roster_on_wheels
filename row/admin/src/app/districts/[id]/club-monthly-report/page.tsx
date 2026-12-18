"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getDistrictReportYears, getDistrictReportMonths, getDistrict } from "@/services/api";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Select, SelectItem } from "@/components/base/select/select";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";

export default function DistrictClubMonthlyReportPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();

  const [districtName, setDistrictName] = useState("");
  const [years, setYears] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [months, setMonths] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMonths, setLoadingMonths] = useState(false);
  const [navigatingMonth, setNavigatingMonth] = useState<number | null>(null);

  useEffect(() => {
    async function fetchInitial() {
      setLoading(true);
      try {
        const [d, yrs] = await Promise.all([getDistrict(districtId), getDistrictReportYears(districtId)]);
        setDistrictName(`District ${d.districtNumber}`);
        setYears(yrs);
        if (yrs.length > 0) {
          const cur = yrs.find((y: any) => y.isCurrent) || yrs[0];
          setSelectedYearId(String(cur.id));
        }
      } catch {}
      finally { setLoading(false); }
    }
    fetchInitial();
  }, [districtId]);

  const fetchMonths = useCallback(async (yearId: number) => {
    setLoadingMonths(true);
    try {
      const data = await getDistrictReportMonths(districtId, yearId);
      setMonths(Array.isArray(data) ? data : []);
    } catch { setMonths([]); }
    finally { setLoadingMonths(false); }
  }, [districtId]);

  useEffect(() => {
    if (selectedYearId) fetchMonths(Number(selectedYearId));
    else setMonths([]);
  }, [selectedYearId, fetchMonths]);

  const yearLabel = years.find((y: any) => String(y.id) === selectedYearId)?.yearLabel;
  const totalSubmitted = months.reduce((t, m: any) => t + (m.submittedCount || 0), 0);
  const totalDue = months.reduce((t, m: any) => t + (m.totalClubs || 0), 0);
  const clubs = months.length ? Math.max(...months.map((m: any) => m.totalClubs || 0)) : 0;
  const latest = months.length ? months[months.length - 1] : null;
  const openMonth = (m: any) => {
    setNavigatingMonth(m.month);
    router.push(`/districts/${districtId}/club-monthly-report/${selectedYearId}/${m.month}`);
  };

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>{districtName || "District"}</HeroChip>{yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}</>}
          title="Club monthly reports"
          lead="How many clubs filed their monthly report (CMR) each month. Open a month for the club by club list."
          action={
            <div className="flex flex-wrap items-end gap-2">
              <ButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</ButtonLink>
              {!loading && years.length > 0 && (
                <Select aria-label="Rotary year" size="sm" className="w-44" selectedKey={selectedYearId || null} onSelectionChange={(k) => { if (k != null) setSelectedYearId(String(k)); }}>
                  {years.map((y: any) => <SelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (Current)" : ""}`}</SelectItem>)}
                </Select>
              )}
            </div>
          }
        >
          <HeroTile label="Clubs" value={loading || loadingMonths ? "..." : fmtInt(clubs)} sub="expected to report" />
          <HeroTile label="Reports filed" value={loading || loadingMonths ? "..." : fmtInt(totalSubmitted)} sub={`of ${fmtInt(totalDue)} due so far`} />
          <HeroTile label="Filing rate" value={loading || loadingMonths ? "..." : `${totalDue ? Math.round((totalSubmitted / totalDue) * 100) : 0}%`} sub={`across ${months.length} months`} />
          <HeroTile label="Latest month" value={latest ? `${latest.submittedCount}/${latest.totalClubs}` : "–"} sub={latest ? latest.monthName : "no months yet"} />
        </AgHero>

        {(loading || loadingMonths) && <ListSkeleton />}

        {!loading && !loadingMonths && years.length === 0 && (
          <EmptyCard title="No report years yet" text="Monthly reports show here once the district has a Rotary year with club reports." />
        )}

        {!loading && !loadingMonths && months.length === 0 && selectedYearId && (
          <EmptyCard title="No months for this year" text="No club has a monthly report period in this Rotary year yet. Pick another year, or check back after the first month closes." />
        )}

        {!loading && !loadingMonths && months.length > 0 && (
          <AgCard>
            <AgSectionHead title="Month by month" hint="Reports filed against clubs due, per month" />
            <AgTable label="Monthly report filing by month">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Month</th>
                  <th scope="col" className={cx(agTh, "w-[40%]")}>Filed</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Submitted</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Pending</th>
                  <th scope="col" className={cx(agTh, "text-end")}><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {months.map((m: any) => {
                  const pct = m.totalClubs > 0 ? Math.round((m.submittedCount / m.totalClubs) * 100) : 0;
                  return (
                    <tr key={m.month}>
                      <td className={cx(agTd, "whitespace-nowrap font-medium")}>{m.monthName}</td>
                      <td className={agTd}>
                        <div className="flex items-center gap-3">
                          <AgProgress value={pct} label={`${m.monthName}: ${pct}% filed`} tone={pct === 100 ? "navy" : "blue"} />
                          <span className="w-10 shrink-0 text-end text-body-medium tabular-nums text-text-secondary">{pct}%</span>
                        </div>
                      </td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{m.submittedCount}</td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{m.notSubmittedCount > 0 ? <Chip variant="caption" color="rose">{m.notSubmittedCount}</Chip> : <Chip variant="caption" color="lime">0</Chip>}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <Button variant="secondary" size="small" disabled={navigatingMonth === m.month} onClick={() => openMonth(m)}>{navigatingMonth === m.month ? "Opening" : "Clubs"}</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          </AgCard>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
