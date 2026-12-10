"use client";

/**
 * District Admin Dashboard › Service Hours (flagged module "service_hours"): approved service hours, volunteer sheet
 * hours and contributions per club for a Rotary year, with an Excel export. Clubs approve their members' entries.
 */

import { useEffect, useState } from "react";
import { RiDownload2Line } from "@remixicon/react";
import ErrorAlert from "@/components/ErrorAlert";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { moneyLine, reportFileName, saveBlob } from "@/lib/serviceHours";
import { exportServiceReport, getDistrictServiceReport } from "@/services/api";
import type { ServiceReport } from "@/types/serviceHours";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, ClubAvatar, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";

const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function DistrictServiceHoursPage() {
  const { selectedDistrictId: districtId } = useAuth();
  const fmt = useFormat();
  const [report, setReport] = useState<ServiceReport | null>(null);
  const [yearId, setYearId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!districtId) return;
    setReport(null);
    setFailed(false);
    getDistrictServiceReport(districtId, yearId)
      .then(setReport)
      .catch((err) => { setFailed(true); setError(message(err, "Could not load the service report.")); });
  }, [districtId, yearId]);

  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;
  const money = (list: ServiceReport["totals"]["cash"]) => moneyLine(list, (a, c) => fmt.money(a, c));

  const download = async () => {
    if (!report) return;
    setDownloading(true);
    try {
      saveBlob(await exportServiceReport("districts", districtId, report.yearId), reportFileName(report.scopeName, report.yearLabel));
    } catch (err) {
      setError(message(err, "Could not download the report."));
    } finally {
      setDownloading(false);
    }
  };

  if (!report) return failed
    ? <AgError message="The service report could not be loaded. Reload the page to try again." />
    : <div aria-busy="true"><AgPageSkeleton /></div>;

  const t = report.totals;
  const maxHours = Math.max(1, ...report.byClub.map((c) => c.hours + c.volunteerHours));
  const split = [
    { id: "logged", name: "Logged and approved", value: t.hours, display: fmt.number(t.hours) },
    { id: "sheet", name: "Volunteer sheets", value: t.volunteerHours, display: fmt.number(t.volunteerHours) },
  ];

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>RY {report.yearLabel}</HeroChip>
          <HeroChip>{report.scopeName}</HeroChip>
          <HeroChip>{fmt.number(report.byClub.length)} clubs reporting</HeroChip>
        </>}
        title="Service hours"
        lead="Hours members logged and their clubs approved, hours recorded on volunteer sheets, and cash and in-kind contributions, per club."
        action={
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-36">
              <Select aria-label="Rotary year" selectedKey={String(report.yearId)}
                onSelectionChange={(k) => { if (k != null) setYearId(Number(k)); }}>
                {report.years.map((y) => <SelectItem key={y.id} id={String(y.id)}>{y.label}</SelectItem>)}
              </Select>
            </div>
            <Button variant="secondary" onClick={download} disabled={downloading} leadingIcon={RiDownload2Line}>
              {downloading ? "Preparing..." : "Excel"}
            </Button>
          </div>
        }
      >
        <HeroTile label="Approved hours" value={fmt.number(t.hours)} sub="Logged by members, approved by clubs" />
        <HeroTile label="Volunteer sheet hours" value={fmt.number(t.volunteerHours)} sub="Recorded on sheets" />
        <HeroTile label="Members who served" value={fmt.number(t.members)} sub={`${fmt.number(t.pendingEntries)} entries waiting for club review`} />
        <HeroTile label="Contributions" value={money(t.cash) || "None"} sub={`In kind: ${money(t.inKind) || "none"}`} />
      </AgHero>

      {report.byClub.length === 0 ? (
        <AgBento>
          <AgCard className="lg:col-span-8">
            <AgSectionHead title="Nothing reported yet" hint={`RY ${report.yearLabel}`} />
            <p className="m-0 max-w-xl text-body-regular text-text-secondary">
              No club has approved service hours or contributions in {report.yearLabel} yet. Members log hours in the app
              and their club admin approves them under Service Hours; volunteer sheets add hours from projects. Approved
              figures appear here per club, with an Excel export.
            </p>
          </AgCard>
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="Waiting for club review" />
            <p className="m-0 text-display-3-medium tabular-nums text-text-primary">{fmt.number(t.pendingEntries)}</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">entries logged by members that their clubs have not approved yet</p>
          </AgCard>
        </AgBento>
      ) : (
        <>
          <AgBento>
            <AgCard className="lg:col-span-8">
              <AgSectionHead title="Hours by club" hint="Approved hours plus volunteer sheet hours" />
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {[...report.byClub].sort((a, b) => (b.hours + b.volunteerHours) - (a.hours + a.volunteerHours)).map((c, i) => (
                  <li key={c.clubId} className="flex items-center gap-3">
                    <ClubAvatar name={c.clubName} index={i} size={28} />
                    <span className="w-44 shrink-0 truncate text-body-medium text-text-primary max-sm:w-28">{c.clubName}</span>
                    <span className="flex h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-background-secondary-default">
                      <span className="h-full bg-accent-500" style={{ width: `${(c.hours / maxHours) * 100}%` }} />
                      <span className="h-full bg-accent-200" style={{ width: `${(c.volunteerHours / maxHours) * 100}%` }} />
                    </span>
                    <span className="w-16 shrink-0 text-end text-body-medium tabular-nums text-text-primary">{fmt.number(c.hours + c.volunteerHours)}</span>
                  </li>
                ))}
              </ul>
            </AgCard>
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="Where hours come from" />
              {t.hours + t.volunteerHours > 0
                ? <AgDonut items={split} metric="hours" total={fmt.number(t.hours + t.volunteerHours)} />
                : <p className="m-0 text-body-regular text-text-secondary">No hours yet, only contributions.</p>}
            </AgCard>
          </AgBento>
          <AgTable label="Service hours per club">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Club</th>
                <th scope="col" className={`${agTh} text-end`}>Logged hours</th>
                <th scope="col" className={`${agTh} text-end`}>Volunteer sheet hours</th>
                <th scope="col" className={`${agTh} text-end`}>Members</th>
                <th scope="col" className={agTh}>Cash</th>
                <th scope="col" className={agTh}>In kind</th>
              </tr>
            </thead>
            <tbody>
              {report.byClub.map((c, i) => (
                <tr key={c.clubId}>
                  <td className={agTd}><span className="flex items-center gap-2.5 whitespace-nowrap"><ClubAvatar name={c.clubName} index={i} size={28} />{c.clubName}</span></td>
                  <td className={`${agTd} text-end tabular-nums`}>{fmt.number(c.hours)}</td>
                  <td className={`${agTd} text-end tabular-nums`}>{fmt.number(c.volunteerHours)}</td>
                  <td className={`${agTd} text-end tabular-nums`}>{fmt.number(c.members)}</td>
                  <td className={agTd}>{money(c.cash) || "–"}</td>
                  <td className={agTd}>{money(c.inKind) || "–"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </>
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
