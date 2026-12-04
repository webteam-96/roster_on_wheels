"use client";

import {
  AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt } from "@/components/dashboard/formatters";
import { AG, AgCard, AgError, AgPageSkeleton, AgSectionHead } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { appLocale } from "@/lib/appFormat";
import { MemberDirectory } from "./MemberDirectory";

// Club membership, AG design (owner 3 Dec: "too flat"): lead card, gender donut, growth chart, recent joiners with
// avatars and date tiles, then the directory. Same data as before (getClubAdminMembership via the cache).
const axisTick = { fontSize: 12, fill: AG.muted };
const GROWTH_SERIES = [
  { key: "male", name: "Male", color: AG.blueDark },
  { key: "female", name: "Female", color: AG.gold },
  { key: "honorary", name: "Honorary", color: AG.blue },
] as const;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const dayMonth = (s: string | null) => {
  const d = s ? new Date(s) : null;
  return !d || Number.isNaN(d.getTime()) ? null : { day: d.getDate(), month: d.toLocaleDateString(appLocale(), { month: "short" }) };
};

export default function ClubAdminMembershipPage() {
  const { membership, status } = useClubAdminCache();

  if (status === "loading" && !membership) return <AgPageSkeleton />;
  if (status === "error" && !membership) return <AgError message="Failed to load membership." />;
  if (!membership) return null;
  const data = membership;
  const net = data.newMembersThisYear - data.terminatedThisYear;

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {data.club.yearLabel || "–"}</HeroChip>
          <HeroChip>{fmtInt(data.members.length)} in the directory</HeroChip>
        </>}
        title="Membership"
        lead={<>Who is in {data.club.clubName}, who joined this Rotary year and how the club is growing month by month.</>}
      >
        <HeroTile label="Active Members" value={fmtInt(data.totalMembers)} sub="Honorary not counted" />
        <HeroTile label="Joined this RY" value={fmtInt(data.newMembersThisYear)} sub="New members" />
        <HeroTile label="Left this RY" value={fmtInt(data.terminatedThisYear)} sub="Terminated or resigned" />
        <HeroTile label="Net Change" value={`${net > 0 ? "+" : ""}${fmtInt(net)}`} sub="Joined minus left" />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Monthly Growth" hint={`New joiners by month · RY ${data.club.yearLabel}`} />
          {data.monthlyTrend.length === 0 ? (
            <p className="m-0 py-16 text-center text-body-regular text-text-secondary">No joiners recorded for this year yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data.monthlyTrend}>
                <CartesianGrid vertical={false} stroke={AG.line} />
                <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis tick={axisTick} width={28} allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${AG.line}`, boxShadow: "none" }} />
                {/* Stacked, and only the series that have joiners, so every legend entry is a visible band. */}
                {GROWTH_SERIES.filter((g) => data.monthlyTrend.some((r) => Number(r[g.key]) > 0)).map((g) => (
                  <Area key={g.key} type="monotone" stackId="g" dataKey={g.key} name={g.name} stroke={g.color} fill={g.color} fillOpacity={0.15} strokeWidth={2} isAnimationActive={false} />
                ))}
                {GROWTH_SERIES.filter((g) => data.monthlyTrend.some((r) => Number(r[g.key]) > 0)).length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </AgCard>

        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Club Make-up" hint="Members with a gender on record, plus honorary" />
          <AgDonut
            metric="on record"
            total={fmtInt(data.maleMembers + data.femaleMembers + data.honoraryMembers)}
            items={[
              { id: "male", name: "Male", value: data.maleMembers, display: fmtInt(data.maleMembers) },
              { id: "female", name: "Female", value: data.femaleMembers, display: fmtInt(data.femaleMembers) },
              { id: "honorary", name: "Honorary", value: data.honoraryMembers, display: fmtInt(data.honoraryMembers) },
            ]}
          />
        </AgCard>
      </div>

      <AgCard>
        <AgSectionHead
          title="Recent Joiners"
          hint="Joined this Rotary year"
          action={<Chip variant="subtle" color="gray">Joined <span className="ms-1 tabular-nums">{fmtInt(data.recentJoiners.length)}</span></Chip>}
        />
        {data.recentJoiners.length === 0 ? (
          <p className="m-0 py-8 text-center text-body-regular text-text-secondary">No one has joined this Rotary year yet.</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-x-8 p-0 md:grid-cols-2">
            {data.recentJoiners.map((m) => {
              const dm = dayMonth(m.joinedDate);
              return (
                <li key={m.memberId} className="flex min-w-0 items-center gap-3 border-t border-separator-border py-3 first:border-t-0 md:[&:nth-child(2)]:border-t-0">
                  <span className="inline-flex w-12 shrink-0 flex-col items-center rounded-2lg bg-background-secondary-default py-1">
                    {dm ? (
                      <>
                        <span className="text-body-semibold leading-none text-text-primary">{dm.day}</span>
                        <span className="mt-0.5 text-caption-1-medium text-text-secondary">{dm.month}</span>
                      </>
                    ) : <span className="text-caption-1-medium text-text-secondary">–</span>}
                  </span>
                  <Avatar size="md" color="blue" initials={initials(m.name)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-body-semibold text-text-primary">{m.name}</p>
                    <p className="m-0 truncate text-body-2-medium text-text-secondary">{[m.email, m.mobile].filter(Boolean).join(" · ") || "No contact details"}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AgCard>

      {/* One member list (side menu change, 4 Dec): the directory with its admin actions, formerly Dashboard > Directory. */}
      <MemberDirectory embedded />
    </div>
  );
}
