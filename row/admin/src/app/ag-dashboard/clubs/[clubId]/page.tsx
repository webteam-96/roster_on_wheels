"use client";

// AG club detail, BoardUI edition (2026-12-02): navy lead card (Avatar, Chips, figure tiles), BoardUI chart card for
// monthly activity, a share bar for TRF by fund and a token-styled list of recent projects. Data as before.
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  RiArrowRightLine, RiBriefcase4Line, RiExternalLinkLine, RiHandHeartLine,
} from "@remixicon/react";
import { getAgDashboardClubDetail } from "@/services/api";
import type { AgClubDetailResponse } from "@/types/agDashboard";
import { fmtInt, fmtInr, fmtUsd } from "@/components/dashboard/formatters";
import { useAgYearId } from "@/hooks/useAgYearId";
import { formatMoney } from "@/lib/currency";
import { appLocale } from "@/lib/appFormat";
import { clubWebsiteUrl } from "@/lib/clubWebsite";
import { AgBento, AgCard, AgError, AgPage, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { cx } from "@/utils/cx";
import { AgClubMark } from "@/components/ag/AgClubMark";
import { AgDonut } from "@/components/ag/AgCharts";
import { useAgData } from "@/components/ag/useAgData";
import { OrdersChartCard } from "@/components/application/dashboard/orders-chart-card";
import { ButtonLink } from "@/components/base/buttons/button";
import { HeroChip, HeroTile } from "../../membership/agPageParts";

type IconType = typeof RiBriefcase4Line;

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

  const { summary, monthly, trf, recentProjects } = data;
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
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <HeroTile label="Members" value={fmtInt(summary.members)} />
          <HeroTile label="Club service" value={fmtInt(summary.clubService)} />
          <HeroTile label="Projects" value={fmtInt(summary.totalProjects)} />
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

      <AgCard>
        <CardHead
          icon={RiBriefcase4Line}
          title="Recent projects"
          hint={recentProjects.length ? `${recentProjects.length} most recent` : "This Rotary year"}
          action={<ButtonLink href="/ag-dashboard/projects" variant="ghost" size="small" trailingIcon={RiArrowRightLine}>All projects</ButtonLink>}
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
