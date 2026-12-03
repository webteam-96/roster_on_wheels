"use client";

import { useMemo, useState } from "react";
import {
  AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import { AG, AgCard, AgError, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SearchField } from "@/components/base/search-field/search-field";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Pagination } from "@/components/base/pagination/pagination";
import { appLocale } from "@/lib/appFormat";
import { cx } from "@/utils/cx";

// Club membership, AG design (owner 3 Dec: "too flat"): lead card, gender donut, growth chart, recent joiners with
// avatars and date tiles, then the directory. Same data as before (getClubAdminMembership via the cache).
const muted = cx(agTd, "whitespace-nowrap text-text-secondary");
const sticky = cx(agTh, "sticky top-0 z-10");
const axisTick = { fontSize: 12, fill: AG.muted };
const PAGE = 25;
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
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!membership) return [];
    const q = search.trim().toLowerCase();
    if (!q) return membership.members;
    return membership.members.filter((m) => m.name.toLowerCase().includes(q) || (m.email ?? "").toLowerCase().includes(q));
  }, [membership, search]);

  if (status === "loading" && !membership) return <AgPageSkeleton />;
  if (status === "error" && !membership) return <AgError message="Failed to load membership." />;
  if (!membership) return null;
  const data = membership;
  const net = data.newMembersThisYear - data.terminatedThisYear;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE, current * PAGE);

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

      <AgCard>
        <AgSectionHead
          title="Member Directory"
          hint={`${filtered.length} of ${data.members.length} members`}
          action={<SearchField aria-label="Search members" placeholder="Search members…" value={search} onChange={(v) => { setSearch(v); setPage(1); }} className="w-full sm:w-[280px]" />}
        />
        {/* Desktop and tablet: table. Phone: one card per member (design.md 8.3 ListPage). */}
        <div className="hidden md:block">
          <AgTable label="Member Directory">
            <thead>
              <tr>
                <th scope="col" className={sticky}>Name</th>
                <th scope="col" className={sticky}>Rotary ID</th>
                <th scope="col" className={sticky}>Email</th>
                <th scope="col" className={sticky}>Mobile</th>
                <th scope="col" className={sticky}>Gender</th>
                <th scope="col" className={cx(sticky, "text-end")}>Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.memberId}>
                  <td className={cx(agTd, "whitespace-nowrap")}>
                    <span className="flex items-center gap-2.5">
                      <Avatar size="sm" initials={initials(m.name).slice(0, 1)} aria-hidden />
                      <span className="text-body-semibold">{m.name}</span>
                    </span>
                  </td>
                  <td className={cx(muted, "tabular-nums")}>{m.rotaryId ?? "–"}</td>
                  <td className={muted}>{m.email ?? "–"}</td>
                  <td className={cx(muted, "tabular-nums")}>{m.mobile ?? "–"}</td>
                  <td className={muted}>{m.gender ?? "–"}</td>
                  <td className={cx(muted, "text-end tabular-nums")}>{fmtDate(m.joinedDate)}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        </div>
        <ul className="m-0 list-none p-0 md:hidden">
          {rows.map((m) => (
            <li key={m.memberId} className="flex items-start gap-3 border-t border-separator-border py-3 first:border-t-0">
              <Avatar size="md" initials={initials(m.name)} aria-hidden />
              <div className="min-w-0">
                <p className="m-0 text-body-semibold text-text-primary">{m.name}</p>
                <p className="m-0 mt-0.5 truncate text-body-regular text-text-secondary">{m.email ?? "–"}</p>
                <p className="m-0 text-body-regular text-text-secondary">{m.mobile ?? "–"} · Joined {fmtDate(m.joinedDate)}</p>
              </div>
            </li>
          ))}
        </ul>
        {filtered.length === 0 && (
          <p className="m-0 py-10 text-center text-body-regular text-text-secondary">No members match your search.</p>
        )}
        {totalPages > 1 && (
          <div className="mt-4 flex justify-end">
            <Pagination page={current} totalPages={totalPages} onChange={setPage} aria-label="Member directory pages" />
          </div>
        )}
      </AgCard>
    </div>
  );
}
