"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { ClipboardCheck } from "@/components/icons";
import {
  Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt, fmtUsd, fmtUsdShort, fmtDate } from "@/components/dashboard/formatters";
import AlertModal from "@/components/AlertModal";
import { getClubPendingOfflineApprovals } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import SyncProjectsToRotaryOrgCard from "@/components/dashboard/SyncProjectsToRotaryOrgCard";
import { Chip } from "@/components/base/badges/chip";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { appLocale } from "@/lib/appFormat";
import { AgShareBar } from "@/components/ag/AgCharts";

// Club overview, BoardUI edition: same design as the AG dashboard (owner 3 Dec): navy lead card with figure tiles,
// donut, share bar, ranked award bars and date tiles. Same data and numbers as before.
const axisTick = { fontSize: 12, fill: AG.muted };
const GROWTH_SERIES = [
  { key: "male", name: "Male", color: AG.blueDark },
  { key: "female", name: "Female", color: AG.gold },
  { key: "honorary", name: "Honorary", color: AG.blue },
] as const;
const tooltipStyle = { fontSize: 12, borderRadius: 8, border: `1px solid ${AG.line}`, boxShadow: "none" };

export default function ClubAdminDashboardOverviewPage() {
  const { overview, status, yearId } = useClubAdminCache();
  const router = useRouter();
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const canManage = isSuperAdmin || isAdmin;
  const clubIdForPending = overview?.club?.clubId ?? 0;
  const [pendingApprovals, setPendingApprovals] = useState<Array<{ duesId: number; purpose: string; pendingCount: number }>>([]);
  const [pendingDialogOpen, setPendingDialogOpen] = useState(false);

  // Show a popup on first dashboard render if any membership_dues for this
  // club has at least one pending offline payment awaiting approval.
  useEffect(() => {
    if (!canManage || !clubIdForPending) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await getClubPendingOfflineApprovals(clubIdForPending);
        if (cancelled) return;
        if (Array.isArray(list) && list.length > 0) {
          setPendingApprovals(list);
          setPendingDialogOpen(true);
        }
      } catch { /* silently ignore: popup is a nudge */ }
    })();
    return () => { cancelled = true; };
  }, [clubIdForPending, canManage]);

  if (status === "loading" && !overview) return <AgPageSkeleton />;
  if (status === "error" && !overview) return <AgError message="Failed to load overview." />;
  if (!overview) return null;
  const data = overview;

  const trfPct = data.trfGoalInr > 0 ? Math.round((data.trfRaisedInr / data.trfGoalInr) * 100) : 0;
  const websiteWarning = data.club.clubWebsiteExpiry && new Date(data.club.clubWebsiteExpiry) < new Date();
  const totalPending = pendingApprovals.reduce((s, r) => s + (r.pendingCount || 0), 0);
  const firstPending = pendingApprovals[0];
  // The club's Rotary.org login belongs to its own admins (or a District Admin with all-clubs access): the API
  // refuses it to everyone else, a SuperAdmin included, so only they get the setup card.
  const adminsThisClub =
    (user?.scopedRoles ?? []).some((r) => (r.roleName === "Admin" || r.roleName === "Club Admin") && r.scope === "club" && r.clubId === data.club.clubId)
    || (user?.districtClubAccess ?? []).some((d) => d.number === data.club.districtNumber);

  // The API already leaves honorary OUT of totalMembers (user 2026-09-29), so subtracting them
  // here took them off twice - the tile read 117 for a club of 121 + 4 honorary.
  const websiteLabel = websiteWarning ? "Website overdue" : data.club.clubWebsiteActive ? "Website active" : "Website not configured";
  const websiteDot = websiteWarning ? "#F87171" : data.club.clubWebsiteActive ? "#4ADE80" : "#94A3B8";
  const dayMonth = (s: string | null) => {
    const d = s ? new Date(s) : null;
    return !d || Number.isNaN(d.getTime()) ? null : { day: d.getDate(), month: d.toLocaleDateString(appLocale(), { month: "short" }) };
  };
  const awards = [...data.citationChecklist].sort((a, b) => b.earned - a.earned);
  const onRecord = data.maleMembers + data.femaleMembers + data.honoraryMembers;
  // Only series with joiners, so every colour in the chart means something.
  const growthSeries = GROWTH_SERIES.filter((g) => data.memberGrowth.some((r) => Number(r[g.key]) > 0));

  return (
    <div className="flex flex-col gap-5">
      <AlertModal
        open={pendingDialogOpen}
        onOpenChange={setPendingDialogOpen}
        icon={ClipboardCheck}
        iconClassName="text-amber-500"
        title="Offline payment approvals pending"
        description={
          firstPending
            ? `${totalPending} offline payment${totalPending === 1 ? "" : "s"} waiting for your approval across ${pendingApprovals.length} dues record${pendingApprovals.length === 1 ? "" : "s"}.${firstPending.purpose ? ` Open "${firstPending.purpose}" now?` : " Open the first one now?"}`
            : ""
        }
        confirmLabel="OK, review now"
        confirmClassName="bg-amber-600 hover:bg-amber-700"
        onConfirm={() => {
          setPendingDialogOpen(false);
          // Land on the Club Admin Club Dues tab (new design). The user
          // picks which dues record + drills into Members from there.
          router.push(`/club-admin-dashboard/membership-dues${yearId ? `?yearId=${yearId}` : ""}`);
        }}
        cancelLabel="Cancel"
        onCancel={() => setPendingDialogOpen(false)}
      />

      {/* Lead card, same design as the AG dashboard (owner 3 Dec). Rotary.org Sync is club_master.IsRotaryOrgSyncEnabled. */}
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {data.club.yearLabel || "–"}</HeroChip>
          {data.club.districtNumber && <HeroChip>District {data.club.districtNumber}</HeroChip>}
          <HeroChip dot={websiteDot}>
            {websiteLabel}{data.club.clubWebsiteExpiry ? `, expires ${fmtDate(data.club.clubWebsiteExpiry)}` : ""}
          </HeroChip>
          <HeroChip dot={data.club.rotaryOrgSyncEnabled ? "#4ADE80" : AG.gold}>
            Rotary.org Sync {data.club.rotaryOrgSyncEnabled ? "enabled" : "disabled"}
          </HeroChip>
          <HeroChip>Email credits {fmtInt(data.club.emailCreditBalance ?? 0)}</HeroChip>
        </>}
        title={data.club.clubName || "Club Dashboard"}
        // Rotary.org sync as one line in the header (owner 10 Dec), not a card of its own.
        action={adminsThisClub ? <SyncProjectsToRotaryOrgCard compact clubId={data.club.clubId} /> : undefined}
        lead={<>Members, attendance, The Rotary Foundation and district awards for RY {data.club.yearLabel}.</>}
      >
        {/* One member tile (owner 10 Dec): the male / female / honorary split is the Membership card below. */}
        <HeroTile
          label="Active Members"
          value={fmtInt(data.totalMembers)}
          sub={`${fmtInt(data.totalMembers + data.honoraryMembers)} total with ${fmtInt(data.honoraryMembers)} honorary · +${data.newMembersThisYear} this RY`}
        />
        <HeroTile label="Avg Attendance" value={`${data.avgAttendance.toFixed(1)}%`} sub="From meeting records" />
        <HeroTile
          label="TRF Contribution"
          value={fmtUsdShort(data.trfRaisedInr)}
          sub={data.trfGoalInr ? (
            <span className="flex flex-col gap-2">
              <span>{trfPct}% of {fmtUsdShort(data.trfGoalInr)} goal</span>
              <AgProgress dark value={trfPct} label="TRF raised against goal" />
            </span>
          ) : "No goal set"}
        />
        <HeroTile label="Awards Score" value={fmtInt(data.districtCitationScore)} sub="District awards" />
      </AgHero>


      {/* Bento grid (owner 10 Dec): one 12-column grid, cards sized by weight.
          xl: Membership 8 + TRF 4 / Projects 4 + Awards 4 + Events 4. */}
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
        {/* One Membership card (owner 10 Dec): the split as figures, joiners by month as stacked columns. */}
        <AgCard className="lg:col-span-2 xl:col-span-8">
          <AgSectionHead title="Membership" hint={`RY ${data.club.yearLabel} · split counts members with a gender on record, plus honorary`} />
          <dl className="m-0 grid grid-cols-3 gap-3">
            {GROWTH_SERIES.map((g) => {
              const v = g.key === "male" ? data.maleMembers : g.key === "female" ? data.femaleMembers : data.honoraryMembers;
              return (
                <div key={g.key} className="rounded-2lg bg-background-secondary-default p-4">
                  <dt className="flex items-center gap-2 text-body-medium text-text-secondary">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: g.color }} />{g.name}
                  </dt>
                  <dd className="m-0 mt-1 flex items-baseline gap-2">
                    <span className="text-title-1-medium tabular-nums text-text-primary">{fmtInt(v)}</span>
                    {onRecord > 0 && <span className="text-body-medium tabular-nums text-text-secondary">{Math.round((v / onRecord) * 100)}%</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="m-0 mt-6 mb-2 text-body-semibold text-text-primary">New joiners by month</p>
          {growthSeries.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No one has joined this RY yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.memberGrowth} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={AG.line} />
                <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis tick={axisTick} width={28} allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: AG.line, opacity: 0.4 }} />
                {growthSeries.map((g, i) => (
                  <Bar key={g.key} stackId="g" dataKey={g.key} name={g.name} fill={g.color} barSize={22} isAnimationActive={false}
                    radius={i === growthSeries.length - 1 ? [4, 4, 0, 0] : 0} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </AgCard>
        <AgCard className="xl:col-span-4">
          <AgSectionHead title="TRF Breakdown" hint={`By fund type · RY ${data.club.yearLabel}`} />
          <AgShareBar
            metric="TRF raised"
            total={fmtUsd(data.trfRaisedInr)}
            items={[
              { id: "annual", name: "Annual Fund", value: Number(data.trfAnnualFund), display: fmtUsd(data.trfAnnualFund) },
              { id: "polio", name: "Polio Fund", value: Number(data.trfPolioFund), display: fmtUsd(data.trfPolioFund) },
              { id: "endowment", name: "Endowment", value: Number(data.trfEndowment), display: fmtUsd(data.trfEndowment) },
            ]}
          />
          <dl className="m-0 mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2lg bg-background-secondary-default p-4">
              <dt className="text-body-medium text-text-secondary">Major Donors</dt>
              <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{fmtInt(data.trfMajorDonors)}</dd>
            </div>
            <div className="rounded-2lg bg-background-secondary-default p-4">
              <dt className="text-body-medium text-text-secondary">Contributors</dt>
              <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{fmtInt(data.phfContributors)}</dd>
            </div>
          </dl>
        </AgCard>
        <AgCard className="xl:col-span-4">
          <AgSectionHead
            title="Total Projects"
            hint="By module this RY"
            action={<span className="text-headline-semibold tabular-nums text-accent-950">{fmtInt(data.serviceProjects)}</span>}
          />
          {/* Figures only, no chart (owner 10 Dec). */}
          {data.avenues.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No project data yet.</p>
          ) : (
            <dl className="m-0 grid grid-cols-2 gap-3">
              {data.avenues.map((a) => (
                <div key={a.avenue} className="min-w-0 rounded-2lg bg-background-secondary-default p-4">
                  <dt className="truncate text-body-medium text-text-secondary" title={a.avenue}>{a.avenue}</dt>
                  <dd className="m-0 mt-1 text-title-1-medium tabular-nums text-text-primary">{fmtInt(a.completed)}</dd>
                </div>
              ))}
            </dl>
          )}
        </AgCard>
        <AgCard className="xl:col-span-4">
          <AgSectionHead
            title="District Awards"
            hint="Points by category, highest first"
            action={<span className="text-headline-semibold tabular-nums text-accent-950">{fmtInt(data.districtCitationScore)} pts</span>}
          />
          {awards.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">
              No category breakdown recorded yet{data.districtCitationScore > 0 ? `, so the total score of ${fmtInt(data.districtCitationScore)} cannot be split by category.` : "."}
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
              {awards.map((c) => (
                <li key={c.criterion} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-body-medium text-text-primary" title={c.criterion}>{c.criterion}</span>
                    <span className="shrink-0 text-body-semibold tabular-nums text-text-primary">
                      {fmtInt(c.earned)}{c.maxPoints > 0 && <span className="text-body-medium text-text-secondary"> / {fmtInt(c.maxPoints)}</span>}
                    </span>
                  </div>
                  {c.maxPoints > 0 && <AgProgress value={(c.earned / c.maxPoints) * 100} label={`${c.criterion}: ${c.earned} of ${c.maxPoints} points`} />}
                </li>
              ))}
            </ul>
          )}
        </AgCard>
        <AgCard className="flex flex-col lg:col-span-2 xl:col-span-4">
          <AgSectionHead title="Upcoming Events" hint="Next 8" />
          {data.upcomingEvents.length === 0 ? (
            <p className="m-0 py-8 text-center text-body-regular text-text-secondary">No upcoming events</p>
          ) : (
            <ul className="m-0 max-h-80 list-none overflow-y-auto p-0">
              {data.upcomingEvents.map((ev, i) => {
                const dm = dayMonth(ev.date);
                return (
                  <li key={i} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                    <span className="inline-flex w-12 shrink-0 flex-col items-center rounded-2lg bg-background-secondary-default py-1">
                      {dm ? (
                        <>
                          <span className="text-body-semibold leading-none text-text-primary">{dm.day}</span>
                          <span className="mt-0.5 text-caption-1-medium text-text-secondary">{dm.month}</span>
                        </>
                      ) : <span className="text-caption-1-medium text-text-secondary">–</span>}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-body-medium text-text-primary">{ev.title}</p>
                      <p className="m-0 truncate text-body-2-medium text-text-secondary">{fmtDate(ev.date)}{ev.location ? ` · ${ev.location}` : ""}</p>
                    </div>
                    <Chip variant="caption" color="neutral" className="shrink-0">{ev.type}</Chip>
                  </li>
                );
              })}
            </ul>
          )}
        </AgCard>
      </div>
    </div>
  );
}
