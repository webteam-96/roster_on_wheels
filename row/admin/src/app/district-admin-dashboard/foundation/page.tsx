"use client";

/**
 * District Admin · Foundation
 * --------------------------------------------------------------------------
 * Landing page for the Foundation section. Shows the CONSTANT
 * DistrictFoundationTabBar (District Projects / District Events) followed by
 * the active section's listing. The active tab is URL-driven (?tab=) so the
 * same tab bar can live on the standalone add/edit pages and highlight
 * correctly there too.
 */

import { useSearchParams } from "next/navigation";
import { useDistrictAdminCache } from "@/contexts/DistrictAdminDashboardCacheContext";
import DistrictFoundationTabBar from "@/components/dashboard/DistrictFoundationTabBar";
import { DistrictProjectsSection, DistrictEventsSection } from "./sections";
import { fmtDate, fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { appLocale } from "@/lib/appFormat";

export default function DistrictAdminFoundationPage() {
  const { foundation, status } = useDistrictAdminCache();
  const searchParams = useSearchParams();

  /* ───────────── loading / error / no-data ───────────── */
  if (status === "loading" && !foundation) return <AgPageSkeleton />;
  if (status === "error" && !foundation) return <AgError message="Failed to load foundation." />;
  if (!foundation) return null;

  const district = foundation.district;
  const districtId = district.districtId;
  // Global rotary year picked in the topbar. Sections use ONLY this value —
  // they don't render their own year dropdown. 0 = not-yet-resolved (fetch
  // skipped until the topbar plants the current year in the URL).
  const currentYearIdParam = searchParams?.get("yearId") ?? "";
  const activeYearId = Number(currentYearIdParam) || 0;

  // Which section is showing — driven by ?tab= so the constant tab bar (here
  // AND on the add/edit pages) stays in sync. Default = projects.
  const activeTab = searchParams?.get("tab") === "events" ? "events" : "projects";

  // returnTo preserves BOTH the active tab and the topbar year so add/edit/
  // delete/back on the v2 pages land back on the correct tab + year.
  const returnTo =
    `/district-admin-dashboard/foundation?tab=${activeTab}` +
    (currentYearIdParam ? `&yearId=${currentYearIdParam}` : "");

  const avenues = foundation.districtProjectTargets ?? [];
  const clubProjects = avenues.reduce((n, a) => n + (a.completed ?? 0), 0);
  const topAvenue = Math.max(1, ...avenues.map((a) => a.completed ?? 0));
  const events = foundation.districtEvents ?? [];
  const upcoming = events.filter((e) => e.status === "Upcoming").length;
  const dayMonth = (s?: string | null) => {
    const d = s ? new Date(s) : null;
    return !d || Number.isNaN(d.getTime()) ? null : { day: d.getDate(), month: d.toLocaleDateString(appLocale(), { month: "short" }) };
  };

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {district.yearLabel || "–"}</HeroChip>
          {district.districtNumber && <HeroChip>District {district.districtNumber}</HeroChip>}
          <HeroChip>{activeTab === "events" ? "District Events" : "District Projects"}</HeroChip>
        </>}
        title="Projects & Events"
        lead="The district's own projects and events, alongside the service work its clubs have recorded this Rotary year."
      >
        <HeroTile label="Club Projects" value={fmtInt(clubProjects)} sub={`Across ${fmtInt(avenues.length)} avenues`} />
        <HeroTile label="Clubs" value={fmtInt(district.totalClubs ?? 0)} sub="Recording service work" />
        <HeroTile label="District Events" value={fmtInt(events.length)} sub={`${fmtInt(upcoming)} upcoming`} />
      </AgHero>

      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
        <AgCard>
          <AgSectionHead title="Club projects by avenue" hint="Completed this RY, all clubs" />
          {avenues.length === 0 || clubProjects === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No club projects recorded yet this year. They appear here as clubs add them.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {[...avenues].sort((a, b) => (b.completed ?? 0) - (a.completed ?? 0)).map((a) => (
                <li key={a.typeKey} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-3 text-body-medium">
                    <span className="truncate text-text-primary">{a.typeLabel}</span>
                    <span className="tabular-nums text-text-primary">{fmtInt(a.completed ?? 0)}</span>
                  </div>
                  <AgProgress value={((a.completed ?? 0) / topAvenue) * 100} label={`${a.typeLabel}: ${a.completed ?? 0} projects`} />
                </li>
              ))}
            </ul>
          )}
        </AgCard>
        <AgCard>
          <AgSectionHead title="District events" hint="Newest first" />
          {events.length === 0 ? (
            <div className="flex flex-col gap-1 rounded-2lg bg-background-secondary-default p-6">
              <p className="m-0 text-headline-semibold text-text-primary">No district events yet</p>
              <p className="m-0 text-body-regular text-text-secondary">Open the District Events tab below and add one; it shows here with its date and venue.</p>
            </div>
          ) : (
            <ul className="m-0 max-h-[340px] list-none overflow-y-auto p-0">
              {events.slice(0, 8).map((ev) => {
                const dm = dayMonth(ev.eventDate);
                return (
                  <li key={ev.id} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                    <span className="inline-flex w-12 shrink-0 flex-col items-center rounded-2lg bg-background-secondary-default py-1">
                      {dm ? (<>
                        <span className="text-body-semibold leading-none text-text-primary">{dm.day}</span>
                        <span className="mt-0.5 text-caption-1-medium text-text-secondary">{dm.month}</span>
                      </>) : <span className="text-caption-1-medium text-text-secondary">–</span>}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-body-medium text-text-primary">{ev.title}</p>
                      <p className="m-0 truncate text-body-2-medium text-text-secondary">{fmtDate(ev.eventDate ?? null)}{ev.venue ? ` · ${ev.venue}` : ""}</p>
                    </div>
                    <Chip variant="caption" color={ev.status === "Upcoming" ? "blue" : "neutral"} className="shrink-0">{ev.status}</Chip>
                  </li>
                );
              })}
            </ul>
          )}
        </AgCard>
      </div>

      <DistrictFoundationTabBar />

      <div className="-mt-1">
        {activeTab === "projects" ? (
          <DistrictProjectsSection districtId={districtId} yearId={activeYearId} returnTo={returnTo} />
        ) : (
          <DistrictEventsSection districtId={districtId} yearId={activeYearId} returnTo={returnTo} />
        )}
      </div>
    </div>
  );
}
