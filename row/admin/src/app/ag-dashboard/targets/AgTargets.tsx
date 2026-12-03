"use client";

// AG Targets, BoardUI edition (2026-12-02). Same data and behaviour as the shared components/targets/TargetDashboard
// (also used by the district admin dashboard, so it stays as it is): getDistrictTargets, feature gate, AG group /
// status / search filters, drill-in per club, plus an export of the table. Controls are BoardUI (Select, SearchField,
// Button, ButtonLink, Chip, Avatar); progress bars keep the status colours and the year mark.

import { useMemo, useState } from "react";
import { RiArrowLeftLine, RiArrowRightLine, RiDownloadLine } from "@remixicon/react";
import { getDistrictTargets, type TargetClubRow, type TargetDashboardData, type TargetMetric, type TargetMetricKey, type TargetStatus } from "@/services/api";
import { useFeatureOn } from "@/components/FeatureGate";
import { useAgData } from "@/components/ag/useAgData";
import { fmtInt, fmtUsd } from "@/components/dashboard/formatters";
import { METRICS, STATUS, TARGETS_FEATURE, filterClubs, formatMetric } from "@/lib/targets";
import { errorText } from "@/components/targets/ClubTargets";
import { exportToCSV } from "@/utils/csvExport";
import { AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgClubColumns } from "@/components/ag/AgCharts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { cx } from "@/utils/cx";
import { HeroChip } from "../membership/agPageParts";

// Meetings are part of the attendance figure in the table; the drill-in shows them on their own.
const COLUMNS = METRICS.filter((m) => m.key !== "meetings");
const TONE: Record<TargetStatus, AgTone> = { green: "good", amber: "warn", red: "bad", none: "neutral" };
const BAR: Record<TargetStatus, string> = { green: "bg-[#16A34A]", amber: "bg-[#F59E0B]", red: "bg-[#DC2626]", none: "bg-text-tertiary" };

const amount = (key: TargetMetricKey, n: number) => (key === "foundation" ? fmtUsd(n) : key === "attendance" ? `${n}%` : fmtInt(n));

// Club column stays in view while the wide table scrolls sideways.
const stickyCol = "sticky left-0 z-1 bg-background-primary-default";

function StatusPill({ status }: { status: TargetStatus }) {
  return <AgPill tone={TONE[status]}>{STATUS[status].label}</AgPill>;
}

/** Share of the target reached in its status colour, with the year mark drawn across it. */
function TargetBar({ metric, elapsed, label, thin = false }: { metric: TargetMetric; elapsed?: number; label: string; thin?: boolean }) {
  const pct = Math.max(0, Math.min(100, metric.percent ?? 0));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
      className={cx("relative w-full rounded-full bg-background-tertiary-default", thin ? "h-1.5" : "h-2")}>
      <div className={cx("h-full rounded-full", BAR[metric.status])} style={{ width: `${pct}%` }} />
      {elapsed !== undefined && (
        <span aria-hidden className="absolute -bottom-1 -top-1 w-0.5 rounded-sm bg-text-primary" style={{ left: `${Math.min(100, elapsed)}%` }} />
      )}
    </div>
  );
}

function MetricCard({ metricKey, metric, meetings, elapsed }: { metricKey: TargetMetricKey; metric: TargetMetric; meetings: number; elapsed: number }) {
  const def = METRICS.find((m) => m.key === metricKey)!;
  const actual = formatMetric(metricKey, { ...metric, target: null }, meetings);
  return (
    <AgCard as="article" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2" title={def.hint}>
        <h3 className="m-0 text-body-semibold text-text-primary">{def.label}</h3>
        <StatusPill status={metric.status} />
      </div>
      <div>
        <div className="text-display-4-medium tabular-nums text-text-primary">{actual}</div>
        <div className="mt-1 text-body-regular text-text-secondary">of {amount(metricKey, metric.target ?? 0)}</div>
      </div>
      <TargetBar metric={metric} elapsed={elapsed} label={`${def.label}: ${metric.percent ?? 0}% of target`} />
      <div className="flex justify-between gap-2 text-caption-1-medium text-text-secondary">
        <span>{metric.percent ?? 0}% reached</span>
        <span>Year mark: {elapsed}%</span>
      </div>
    </AgCard>
  );
}

/** Figures with a target get the large card with the year mark; the rest share one card, so no tile is left alone on a row. */
function MetricBoard({ metrics, elapsed, clubs }: { metrics: TargetClubRow["metrics"]; elapsed: number; clubs?: TargetClubRow[] }) {
  const meetings = metrics.meetings.actual;
  const withTarget = METRICS.filter((m) => metrics[m.key].target !== null);
  const without = METRICS.filter((m) => metrics[m.key].target === null);
  return (
    <>
      {withTarget.length > 0 && (
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))]">
          {withTarget.map((m) => <MetricCard key={m.key} metricKey={m.key} metric={metrics[m.key]} meetings={meetings} elapsed={elapsed} />)}
        </div>
      )}
      {without.length > 0 && (
        <AgCard ariaLabel="Figures without a target">
          <h3 className="m-0 text-body-medium text-text-secondary">No target set</h3>
          <dl className="m-0 mt-3 grid gap-x-6 gap-y-4 grid-cols-[repeat(auto-fill,minmax(120px,1fr))]">
            {without.map((m) => (
              <div key={m.key} className="min-w-0" title={m.hint}>
                <dt className="text-body-2-medium text-text-secondary">{m.label}</dt>
                <dd className="m-0 mt-1 text-title-2-medium tabular-nums text-text-primary">{formatMetric(m.key, metrics[m.key], meetings)}</dd>
              </div>
            ))}
          </dl>
          {clubs && clubs.length > 1 && (
            <div className="mt-6 border-t border-separator-border pt-5">
              <h4 className="m-0 mb-4 text-body-medium text-text-secondary">By club</h4>
              <AgClubColumns
                clubs={clubs.map((c) => ({ id: c.clubId, name: c.clubName }))}
                metrics={without.map((m) => ({
                  label: m.label,
                  values: clubs.map((c) => c.metrics[m.key].actual),
                  fmt: (v) => formatMetric(m.key, { actual: v, target: null } as TargetMetric),
                }))}
              />
            </div>
          )}
        </AgCard>
      )}
    </>
  );
}

export default function AgTargets({ districtId, districtNumber, yearId, clubPageHref }: {
  districtId: number | null;
  districtNumber?: string;
  yearId: number | null;
  clubPageHref: (clubId: number) => string;
}) {
  const on = useFeatureOn(TARGETS_FEATURE);
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [openClub, setOpenClub] = useState<number | null>(null);

  const res = useAgData<TargetDashboardData>(
    on && districtId ? `ag-targets:${districtId}:${yearId}` : null,
    () => getDistrictTargets(districtId!, yearId),
  );
  const data = res.data;
  const error = res.error ? errorText(res.error) : null;

  const rows = useMemo(() => (data ? filterClubs(data.clubs, { group, status, search }) : []), [data, group, status, search]);

  if (!on) return null;
  const notice = (text: string) => <AgPage><AgCard><p className="m-0 text-body-medium text-text-secondary">{text}</p></AgCard></AgPage>;
  if (!districtId) return notice("Select a district first.");
  if (error) return <AgPage><AgError message={error} /></AgPage>;
  if (!data) return <AgPageSkeleton />;
  if (data.clubs.length === 0) return notice("No active clubs in this district yet, so there are no targets to show.");

  const elapsed = data.yearElapsedPercent;
  const club = openClub === null ? undefined : data.clubs.find((c) => c.clubId === openClub);
  const scope = data.wholeDistrict ? "District total" : data.clubs.length === 1 ? "Your club" : "Your clubs together";

  const exportRows = () => exportToCSV(
    rows.map((r) => ({
      club: r.clubName,
      status: STATUS[r.status].label,
      ag: r.agName ?? "-",
      ...Object.fromEntries(COLUMNS.map((m) => [m.key, formatMetric(m.key, r.metrics[m.key], r.metrics.meetings.actual)])),
    })),
    `targets_${data.yearLabel}`,
    [{ key: "club", label: "Club" }, { key: "status", label: "Status" }, { key: "ag", label: "Assistant Governor" },
      ...COLUMNS.map((m) => ({ key: m.key, label: m.label }))],
    { title: "Targets", subtitle: `RY ${data.yearLabel}${districtNumber ? `, District ${districtNumber}` : ""}` },
  );

  const groupOptions = [
    { id: "all", label: "All Assistant Governor groups" },
    ...data.agGroups.map((g) => ({ id: String(g.memberId), label: `${g.name} (${g.clubs})` })),
    { id: "none", label: "No Assistant Governor" },
  ];
  const statusOptions = [{ id: "all", label: "All statuses" }, ...(["red", "amber", "green", "none"] as const).map((s) => ({ id: s, label: STATUS[s].label }))];

  return (
    <AgPage>
      <AgCard dark className="p-7" ariaLabel="Targets overview">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <HeroChip dot="#F7A81B">RY {data.yearLabel}</HeroChip>
              {districtNumber && <HeroChip>District {districtNumber}</HeroChip>}
              <HeroChip>{scope}</HeroChip>
            </div>
            <h1 className="m-0 mt-5 text-display-3-medium text-white">Targets</h1>
            <p className="m-0 mt-2 max-w-[620px] text-body-regular text-accent-200">
              A figure is on track once it reaches at least the share of the year that has passed.
            </p>
            {data.wholeDistrict && (
              <p className="m-0 mt-1.5 max-w-[620px] text-body-2-medium text-accent-200">
                Totals use the district&apos;s own goal where Goal Setting has one, otherwise the sum of the club targets.
              </p>
            )}
          </div>
          <Button variant="secondary" leadingIcon={RiDownloadLine} onClick={exportRows} disabled={rows.length === 0}>Export targets</Button>
        </div>

        <div className="mt-6 rounded-2lg border border-white/10 bg-white/5 p-5">
          <div className="mb-3 text-body-semibold text-white">Today: {elapsed}% of the Rotary year</div>
          <div role="progressbar" aria-label="Share of the Rotary year passed" aria-valuenow={elapsed} aria-valuemin={0} aria-valuemax={100}
            className="relative h-3 rounded-full bg-white/10">
            <div className="h-full rounded-full bg-marigold" style={{ width: `${Math.min(100, elapsed)}%` }} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {([["#4ADE80", "On track: at or past the year mark"], ["#F7A81B", "Slightly behind: within a quarter"], ["#FF6B5A", "Behind: further back"]] as const).map(([c, t]) => (
              <HeroChip key={t} dot={c}>{t}</HeroChip>
            ))}
          </div>
        </div>
      </AgCard>

      {club ? (
        <AgCard ariaLabel={`Targets for ${club.clubName}`}>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={() => setOpenClub(null)}>Back to all clubs</Button>
            <ButtonLink href={clubPageHref(club.clubId)} variant="ghost" size="small" trailingIcon={RiArrowRightLine}>Open the club page</ButtonLink>
          </div>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <AgClubMark name={club.clubName} size={40} />
              <div>
                <h2 className="m-0 text-headline-semibold text-text-primary">{club.clubName}</h2>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">RY {data.yearLabel}{club.agName ? `, Assistant Governor ${club.agName}` : ""}</p>
              </div>
            </div>
            <StatusPill status={club.status} />
          </div>
          <div className="flex flex-col gap-4"><MetricBoard metrics={club.metrics} elapsed={elapsed} /></div>
        </AgCard>
      ) : (
        <>
          <section aria-label={`${scope}, RY ${data.yearLabel}`} className="flex flex-col gap-4">
            <MetricBoard metrics={data.totals} elapsed={elapsed} clubs={data.clubs} />
          </section>

          <AgCard>
            <AgSectionHead title="By club" hint={`${rows.length} of ${data.clubs.length} clubs`} action={
              <div className="flex flex-wrap items-center gap-2">
                {data.agGroups.length > 0 && (
                  <Select aria-label="Assistant Governor group" className="w-60" selectedKey={group} onSelectionChange={(k) => { if (k != null) setGroup(String(k)); }}>
                    {groupOptions.map((o) => <SelectItem key={o.id} id={o.id} textValue={o.label}>{o.label}</SelectItem>)}
                  </Select>
                )}
                <Select aria-label="Status" className="w-44" selectedKey={status} onSelectionChange={(k) => { if (k != null) setStatus(String(k)); }}>
                  {statusOptions.map((o) => <SelectItem key={o.id} id={o.id} textValue={o.label}>{o.label}</SelectItem>)}
                </Select>
                <SearchField aria-label="Search clubs" placeholder="Search clubs" value={search} onChange={setSearch} className="w-56" />
              </div>
            } />
            <AgTable label="Targets by club">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, stickyCol, "bg-background-secondary-default")}>Club</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={agTh}>Assistant Governor</th>
                  {COLUMNS.map((m) => <th key={m.key} scope="col" className={cx(agTh, "text-end!")} title={m.hint}>{m.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.clubId}>
                    <td className={cx(agTd, stickyCol, "whitespace-nowrap")}>
                      <button type="button" onClick={() => setOpenClub(r.clubId)}
                        className="inline-flex cursor-pointer items-center gap-3 rounded-sm text-start text-body-semibold text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                        <AgClubMark name={r.clubName} size={32} />
                        {r.clubName}
                      </button>
                    </td>
                    <td className={agTd}><StatusPill status={r.status} /></td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.agName ?? "-"}</td>
                    {COLUMNS.map((m) => {
                      const v = r.metrics[m.key];
                      const text = formatMetric(m.key, v, r.metrics.meetings.actual);
                      return (
                        <td key={m.key} className={cx(agTd, "whitespace-nowrap text-end tabular-nums")} title={STATUS[v.status].label}>
                          {v.target === null ? text : (
                            <div className="ms-auto w-max min-w-[120px]">
                              <div className="font-semibold">{text}</div>
                              <div className="mt-2"><TargetBar metric={v} thin label={`${r.clubName}, ${m.label}: ${v.percent ?? 0}% of target, ${STATUS[v.status].label}`} /></div>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={3 + COLUMNS.length} className={cx(agTd, "py-8 text-center text-text-secondary")}>No clubs match.</td></tr>
                )}
              </tbody>
            </AgTable>
          </AgCard>
        </>
      )}
    </AgPage>
  );
}
