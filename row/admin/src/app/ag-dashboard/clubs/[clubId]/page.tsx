"use client";

// AG club detail, BoardUI edition (2026-12-02): navy lead card (Avatar, Chips, figure tiles), BoardUI chart card for
// monthly activity, a share bar for TRF by fund and a token-styled list of recent projects. Data as before.
// Owner 9 Dec: also this club's membership movement, attendance, monthly reports (E-Governance) and projects by avenue,
// taken from the AG group endpoints My Clubs already loaded (same cache keys), so no new API.
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  RiBriefcase4Line, RiExternalLinkLine, RiHandHeartLine,
} from "@remixicon/react";
import { getAgDashboardClubDetail, getAgDashboardEGovernance, getAgDashboardMembership, getAgDashboardProjects } from "@/services/api";
import type { AgClubDetailResponse, AgCmrMonth, AgEGovernanceResponse, AgMembershipResponse, AgProjectsResponse } from "@/types/agDashboard";
import { useAuth } from "@/contexts/AuthContext";
import { useComingSoonModules } from "@/hooks/useComingSoonModules";
import { AgShareBar } from "@/components/ag/AgCharts";
import { monthsDue } from "@/components/ag/monthsDue";
import { fmtInt, fmtInr, fmtUsd } from "@/components/dashboard/formatters";
import { useAgYearId } from "@/hooks/useAgYearId";
import { formatMoney } from "@/lib/currency";
import { appLocale } from "@/lib/appFormat";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { cx } from "@/utils/cx";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgDonut } from "@/components/ag/AgCharts";
import { useAgData } from "@/components/ag/useAgData";
import { OrdersChartCard } from "@/components/application/dashboard/orders-chart-card";
import { ButtonLink } from "@/components/base/buttons/button";
import { HeroChip, HeroTile } from "../../membership/agPageParts";

type IconType = typeof RiBriefcase4Line;

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const CMR_CELL: Record<AgCmrMonth["status"] | "missing", { label: string; className: string }> = {
  submitted: { label: "Sent", className: "bg-[#DCFCE7] text-[#166534]" },
  late: { label: "Late", className: "bg-[#FFE0A0] text-[#8A5B08]" },
  pending: { label: "Draft", className: "bg-[#FFE0A0] text-[#8A5B08]" },
  missing: { label: "Due", className: "bg-[#FEE2E2] text-[#9F1239]" },
  not_started: { label: "None", className: "bg-background-secondary-default text-text-tertiary" },
};

/** Section title with a BoardUI icon tile. */
function CardHead({ icon: Icon, title, hint, action }: { icon: IconType; title: string; hint: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-700">
          <Icon className="size-[18px]" />
        </span>
        <div>
          <h2 className="m-0 text-headline-semibold text-text-primary">{title}</h2>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">{hint}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

export default function AgClubDetailPage() {
  const params = useParams();
  const clubIdRaw = params?.clubId;
  const clubId = typeof clubIdRaw === "string" ? parseInt(clubIdRaw, 10) : NaN;
  const { yearId, ready } = useAgYearId();
  const { selectedDistrictId, isSuperAdmin } = useAuth();
  const { byKey } = useComingSoonModules();
  const showMembers = isSuperAdmin || !byKey.directory?.isComingSoon;
  const showProjects = isSuperAdmin || !byKey.community_service?.isComingSoon;
  const scope = `${yearId}:${selectedDistrictId}`;
  const memRes = useAgData<AgMembershipResponse>(ready && showMembers ? `ag-membership:${scope}` : null, () => getAgDashboardMembership(yearId, null, selectedDistrictId));
  const egovRes = useAgData<AgEGovernanceResponse>(ready ? `ag-egov:${scope}` : null, () => getAgDashboardEGovernance(yearId, null, selectedDistrictId));
  const projRes = useAgData<AgProjectsResponse>(ready && showProjects ? `ag-projects:${scope}` : null, () => getAgDashboardProjects(yearId, null, selectedDistrictId));

  const badId = Number.isNaN(clubId);
  const res = useAgData<AgClubDetailResponse>(
    badId || !ready ? null : `ag-club:${clubId}:${yearId}`,
    () => getAgDashboardClubDetail(clubId, yearId),
  );
  const { data, loading } = res;
  const e = res.error as { response?: { data?: { message?: string } } } | null;
  const error = badId ? "Invalid club id." : e ? e.response?.data?.message || "Failed to load club detail." : null;

  // Plain breadcrumb, not a button (owner 2 Dec).
  const crumbLink = "rounded-sm text-body-medium text-text-secondary outline-none hover:text-text-primary hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring";
  const back = (name?: string) => (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-body-medium">
      <Link href="/ag-dashboard/clubs" className={crumbLink}>My Clubs</Link>
      {name && <><span aria-hidden className="text-text-tertiary">/</span><span aria-current="page" className="truncate text-text-primary">{name}</span></>}
    </nav>
  );

  if (loading || (!ready && !badId)) return <AgPageSkeleton />;
  if (error || !data) {
    return (
      <AgPage>
        <div className="self-start">{back()}</div>
        {error && <AgError message={error} />}
      </AgPage>
    );
  }

  const { summary, monthly, trf } = data;
  const mem = memRes.data?.clubs.find((c) => c.clubId === clubId);
  const cmr = egovRes.data?.clubs.find((c) => c.clubId === clubId);
  const due = monthsDue(memRes.data?.ag.yearLabel ?? egovRes.data?.ag.yearLabel);
  const projects = projRes.data?.projects.filter((p) => p.clubId === clubId) ?? [];
  const avenueMap = new Map<string, number>();
  projects.forEach((p) => { const a = (p.avenue ?? "").trim() || "Other"; avenueMap.set(a, (avenueMap.get(a) ?? 0) + 1); });
  const avenues = [...avenueMap.entries()].sort((a, b) => b[1] - a[1]);
  // The detail call returns only the latest few; the AG project list has all of this club's (owner 9 Dec: the project
  // list left My Clubs, so the club page lists them all).
  const recentProjects = projRes.data ? [...projects].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")) : data.recentProjects;
  const websiteUrl = summary.clubWebsiteStatus === "active" ? clubWebsiteUrl(summary.clubWebsiteSubdomain) : null;
  const funds = [
    { name: "Annual Fund", value: trf.annualInr },
    { name: "PolioPlus", value: trf.polioInr },
    { name: "Endowment", value: trf.endowment },
    { name: "Other funds", value: trf.others },
  ];
  const fundTotal = funds.reduce((s, f) => s + f.value, 0);
  const dayMonth = (s: string | null) => {
    const d = s ? new Date(s) : null;
    if (!d || Number.isNaN(d.getTime())) return null;
    return { day: d.getDate(), month: d.toLocaleDateString(appLocale(), { month: "short" }) };
  };

  return (
    <AgPage>
      {back(summary.clubName)}

      {/* Lead card */}
      <AgCard dark className="p-7" ariaLabel={summary.clubName}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              {summary.projectRank > 0 && <HeroChip dot="#F7A81B">District rank {summary.projectRank}</HeroChip>}
              {summary.districtNumber && <HeroChip>District {summary.districtNumber}</HeroChip>}
              <HeroChip>{summary.isSyncedFromRotaryOrg ? "Synced" : "Not synced"}</HeroChip>
              {!summary.presidentName && <HeroChip dot="#F7A81B">President not assigned</HeroChip>}
            </div>
            <h1 className="m-0 mt-5 flex items-center gap-4 text-display-3-medium text-white">
              <AgClubMark name={summary.clubName} lead size={56} />
              <span className="min-w-0 wrap-break-word">{summary.clubName}</span>
            </h1>
            <p className="m-0 mt-2 max-w-[620px] text-body-regular text-accent-200">
              President {summary.presidentName || "not assigned"} · Secretary {summary.secretaryName || "not assigned"}
            </p>
          </div>
          {websiteUrl && (
            <ButtonLink href={websiteUrl} target="_blank" rel="noopener noreferrer" variant="secondary" leadingIcon={RiExternalLinkLine}>
              Club website
            </ButtonLink>
          )}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          <HeroTile label="Members" value={fmtInt(mem?.members ?? summary.members)} />
          {mem && <HeroTile label="Attendance" value={mem.attendancePercent == null ? "No meetings" : `${mem.attendancePercent}%`} />}
          {cmr && <HeroTile label="Monthly reports" value={`${cmr.submitted} of ${due}`} />}
          <HeroTile label="Projects" value={fmtInt(projRes.data ? projects.length : summary.totalProjects)} />
          <HeroTile label="Club service" value={fmtInt(summary.clubService)} />
          {/* The USD sub-line only when it says something the total does not (AG web test bug 15: a USD district showed it twice). */}
          <HeroTile label="TRF total" value={fmtInr(summary.trfTotalInr)}
            sub={summary.trfTotalUsd > 0 && fmtUsd(summary.trfTotalUsd) !== fmtInr(summary.trfTotalInr) ? fmtUsd(summary.trfTotalUsd) : undefined} />
        </div>
      </AgCard>

      <AgBento>
        {monthly.length === 0 ? (
          <AgCard className="lg:col-span-7">
            <AgSectionHead title="Monthly activity" hint="Projects and club service by month" />
            <p className="m-0 text-body-regular text-text-secondary">No monthly data for this year yet.</p>
          </AgCard>
        ) : (
          <OrdersChartCard
            className="lg:col-span-7"
            title="Projects this year"
            followHover={false}
            labels={{ current: "Projects", previous: "Club service" }}
            data={monthly.map((m) => ({ label: m.month, current: m.projects, previous: m.clubService }))}
          />
        )}

        <AgCard className="lg:col-span-5">
          <CardHead icon={RiHandHeartLine} title="TRF by fund" hint={fundTotal > 0 ? `Across ${funds.length} funds` : "This Rotary year"} />
          {fundTotal <= 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No TRF contributions recorded.</p>
          ) : (
            <AgDonut
              metric="TRF"
              total={fmtInr(trf.totalInr)}
              items={funds.map((f) => ({ id: f.name, name: f.name, value: f.value, display: fmtInr(f.value) }))}
            />
          )}
        </AgCard>
      </AgBento>

      {(cmr || avenues.length > 0) && (
        <AgBento>
          {cmr && (
            <AgCard className={avenues.length > 0 ? "lg:col-span-7" : "lg:col-span-12"}>
              <AgSectionHead title="Monthly reports" hint="Club monthly reports sent to the district this Rotary year"
                action={<AgPill tone={cmr.submitted >= due ? "good" : "warn"}>{cmr.submitted >= due ? "Up to date" : `${due - cmr.submitted} behind`}</AgPill>} />
              <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0 sm:grid-cols-6">
                {cmr.months.map((m) => {
                  const cell = m.status === "not_started" && m.month <= due ? CMR_CELL.missing : CMR_CELL[m.status] ?? CMR_CELL.not_started;
                  return (
                    <li key={m.month} className={cx("flex flex-col items-center gap-0.5 rounded-lg px-2 py-2.5", cell.className)}
                      title={m.submittedDate ? `Sent ${m.submittedDate}` : undefined}>
                      <span className="text-caption-1-medium opacity-80">{MONTHS[m.month - 1]}</span>
                      <span className="text-body-2-semibold">{cell.label}</span>
                    </li>
                  );
                })}
              </ol>
            </AgCard>
          )}
          {avenues.length > 0 && (
            <AgCard className={cmr ? "lg:col-span-5" : "lg:col-span-12"}>
              <AgSectionHead title="Projects by avenue" hint="Avenue of Service, this year" />
              <AgShareBar metric="Projects" total={fmtInt(projects.length)}
                items={avenues.map(([name, v]) => ({ id: name, name, value: v, display: fmtInt(v) }))} />
            </AgCard>
          )}
        </AgBento>
      )}

      <AgCard>
        <CardHead
          icon={RiBriefcase4Line}
          title="Projects"
          hint={recentProjects.length ? `${recentProjects.length} this Rotary year, newest first` : "This Rotary year"}
        />
        {recentProjects.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">No projects yet.</p>
        ) : (
          <AgTable label="Recent projects">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Date</th>
                <th scope="col" className={agTh}>Project</th>
                <th scope="col" className={agTh}>Avenue</th>
                <th scope="col" className={cx(agTh, "text-end")}>Beneficiaries</th>
                <th scope="col" className={cx(agTh, "text-end")}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {recentProjects.map((p) => {
                const dm = dayMonth(p.date);
                return (
                  <tr key={`${p.yearId}-${p.projectId}`}>
                    <td className={cx(agTd, "w-20")}>
                      <span className="inline-flex w-12 flex-col items-center rounded-2lg bg-background-secondary-default py-1">
                        {dm ? (
                          <>
                            <span className="text-body-semibold leading-none text-text-primary">{dm.day}</span>
                            <span className="mt-0.5 text-caption-1-medium text-text-secondary">{dm.month}</span>
                          </>
                        ) : (
                          <span className="text-caption-1-medium text-text-tertiary">-</span>
                        )}
                      </span>
                    </td>
                    <th scope="row" className={cx(agTd, "max-w-[360px] text-start font-normal")}>
                      <span className="block truncate text-body-semibold text-text-primary" title={p.title}>{p.title}</span>
                    </th>
                    <td className={cx(agTd, "whitespace-nowrap")}>
                      {p.avenue ? <Chip variant="subtle" color="blue">{p.avenue}</Chip> : <span className="text-text-tertiary">Not set</span>}
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>
                      {p.beneficiaries > 0 ? fmtInt(p.beneficiaries) : <span className="text-text-tertiary">-</span>}
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-end font-semibold tabular-nums")}>
                      {p.cost > 0 ? formatMoney(p.cost, p.currency) : <span className="font-normal text-text-tertiary">-</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {recentProjects.length > 1 && (
              <tfoot>
                <tr className="bg-background-secondary-default">
                  <td className={agTd} colSpan={3}><span className="text-body-medium text-text-secondary">Total ({recentProjects.length} projects)</span></td>
                  <td className={cx(agTd, "text-end font-semibold tabular-nums")}>{fmtInt(recentProjects.reduce((s, p) => s + p.beneficiaries, 0))}</td>
                  <td className={cx(agTd, "text-end font-semibold tabular-nums")}>
                    {/* one currency only; mixed currencies cannot be summed */}
                    {new Set(recentProjects.map((p) => p.currency)).size === 1
                      ? formatMoney(recentProjects.reduce((s, p) => s + p.cost, 0), recentProjects[0].currency)
                      : <span className="font-normal text-text-tertiary">Mixed currencies</span>}
                  </td>
                </tr>
              </tfoot>
            )}
          </AgTable>
        )}
      </AgCard>
    </AgPage>
  );
}
