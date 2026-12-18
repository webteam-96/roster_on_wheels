"use client";

import { useState, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { DistrictDashboard, ModuleComingSoonInfo } from "@/types/module";
import { getDistrictDashboard, getDistrictCreditBalance, getModulesComingSoon, getDistrictWebsiteStatus, getDistrict, getDistrictClubs, type WebsiteStatusInfo } from "@/services/api";
import type { ClubListItem } from "@/types/club";
import type { District } from "@/types/district";
import WebsiteStatusPill from "@/components/WebsiteStatusPill";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { AG, AgCard, AgError, AgPage, AgPageSkeleton, AgPill, AgSectionHead, AgBento } from "@/components/ag/AgUi";
import { AgDonut, AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink } from "@/components/base/buttons/button";

export default function DistrictDashboardPage() {
  const params = useParams();
  const districtId = Number(params.id);
  const router = useRouter();
  const { user, isSuperAdmin, isAdmin, isAG } = useAuth();
  const [data, setData] = useState<DistrictDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingModule, setNavigatingModule] = useState<string | null>(null);
  const [creditBalance, setCreditBalance] = useState<{ emailRemaining: number } | null>(null);
  const [websiteStatus, setWebsiteStatus] = useState<WebsiteStatusInfo | null>(null);
  const [comingSoonList, setComingSoonList] = useState<ModuleComingSoonInfo[]>([]);
  const [district, setDistrict] = useState<District | null>(null);
  const [clubs, setClubs] = useState<ClubListItem[] | null>(null);
  // SuperAdmin always bypasses Coming Soon. Other roles see the placeholder for any module flagged in module_master.
  const comingSoonModules = isSuperAdmin
    ? []
    : comingSoonList.filter((m) => m.isComingSoon).map((m) => m.moduleKey);
  const comingSoonDates: Record<string, string | null> = isSuperAdmin
    ? {}
    : Object.fromEntries(comingSoonList.filter((m) => m.isComingSoon).map((m) => [m.moduleKey, m.comingSoonDate]));

  useEffect(() => {
    async function fetchCredits() {
      try {
        const balance = await getDistrictCreditBalance(districtId);
        setCreditBalance(balance);
      } catch {
        // silently ignore — endpoint forbids non-SA/non-DA users
      }
      try {
        setWebsiteStatus(await getDistrictWebsiteStatus(districtId));
      } catch {
        // silently ignore
      }
    }
    fetchCredits();
    // Header facts and club charts; a failure here leaves the modules usable.
    getDistrict(districtId).then(setDistrict).catch(() => {});
    getDistrictClubs(districtId).then(setClubs).catch(() => setClubs([]));
  }, [districtId]);

  useEffect(() => {
    async function fetchDashboard() {
      try {
        const [result, csList] = await Promise.all([getDistrictDashboard(districtId), getModulesComingSoon().catch(() => [])]);
        setData(result);
        setComingSoonList(csList);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    }
    fetchDashboard();
  }, [districtId]);

  // District-admin-only with single district: no back button (they'd loop)
  const isDistrictAdminOnly = isAdmin && !isSuperAdmin && !isAG;
  // ?returnTo=/some/path overrides the default — used by Settings → Global Search
  // and any other entry point that wants the back button to return to its own page.
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const dashboardBackHref = returnTo ?? "/";

  const handleModuleClick = (moduleKey: string, routeUrl: string | null) => {
    if (navigatingModule) return;
    // External URL (module hosted on another site)
    if (routeUrl && routeUrl.startsWith("http")) {
      const url = routeUrl.replace("{memberId}", String(user?.memberId || ""));
      window.location.href = url;
      return;
    }
    // Internal navigation
    setNavigatingModule(moduleKey);
    if (moduleKey === "directory") router.push(`/districts/${districtId}/members`);
    else if (moduleKey === "clubs") router.push(`/districts/${districtId}/clubs?view=module`);
    else if (moduleKey === "upcoming_events") router.push(`/districts/${districtId}/upcoming-events`);
    else if (moduleKey === "announcements") router.push(`/districts/${districtId}/announcements`);
    else if (moduleKey === "newsletters") router.push(`/districts/${districtId}/newsletters`);
    else if (moduleKey === "documents") router.push(`/districts/${districtId}/documents`);
    else if (moduleKey === "greetings") router.push(`/districts/${districtId}/greetings`);
    else if (moduleKey === "weblinks" || moduleKey === "web_links") router.push(`/districts/${districtId}/weblinks`);
    else if (moduleKey === "sub_groups") router.push(`/districts/${districtId}/sub-groups`);
    else if (moduleKey === "mass_email") router.push(`/districts/${districtId}/mass-emails`);
    // The v2 screens have the photo crop step and the View icon (ROW-67); its shell admits only district and super admins.
    else if (moduleKey === "district_projects") router.push(`/districts/${districtId}/projects${isSuperAdmin || isAdmin ? "/v2" : ""}`);
    else if (moduleKey === "district_events") router.push(`/districts/${districtId}/district-events`);
    else if (moduleKey === "website_data") router.push(`/districts/${districtId}/website-data`);
    else if (moduleKey === "district_committee") router.push(`/districts/${districtId}/district-committee`);
    else if (moduleKey === "club_monthly_report") router.push(`/districts/${districtId}/club-monthly-report`);
    else if (moduleKey === "ag") router.push(`/districts/${districtId}/ag`);
    else if (moduleKey === "online_event_link") router.push(`/districts/${districtId}/event-payment-links`);
    else if (moduleKey === "citation" || moduleKey === "district_citation") router.push(`/districts/${districtId}/citation`);
    else if (moduleKey === "reports" || moduleKey === "district_report") router.push(`/districts/${districtId}/district-report`);
    else setNavigatingModule(null);
  };

  const clubStats = useMemo(() => summariseClubs(clubs ?? []), [clubs]);
  const districtNumber = data?.districtNumber ?? district?.districtNumber;

  return (
    <ProtectedRoute>
      <AgPage>
        {(loading && !data) && <AgPageSkeleton />}
        {error && <AgError message={error} />}

        {!error && data && (
          <>
            <AgHero
              chips={<>
                <HeroChip dot={district?.isActive === false ? "#FECDD3" : "#4ADE80"}>{district?.isActive === false ? "Inactive" : "Active"}</HeroChip>
                {district?.zoneName && <HeroChip>{district.zoneName}</HeroChip>}
                {district?.country && <HeroChip>{district.country}</HeroChip>}
              </>}
              title={`District ${districtNumber}`}
              lead="Clubs, members and the modules this district runs."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {creditBalance && (
                    <AgPill tone={creditBalance.emailRemaining > 0 ? "info" : "bad"}>Email credits: {creditBalance.emailRemaining}</AgPill>
                  )}
                  <WebsiteStatusPill status={websiteStatus} kind="district" />
                  {isSuperAdmin && <ButtonLink href={dashboardBackHref} variant="secondary" size="small">Back</ButtonLink>}
                </div>
              }
            >
              <HeroTile label="Clubs" value={fmt(clubStats.total)} sub={`${fmt(clubStats.active)} active`} />
              <HeroTile label="Members" value={fmt(clubStats.members)} sub={`${fmt(clubStats.honorary)} honorary`} />
              <HeroTile label="Average club size" value={clubStats.total ? (clubStats.members / clubStats.total).toFixed(1) : "0"} sub="members per club" />
              <HeroTile label="Club websites" value={fmt(clubStats.web.active)} sub={`of ${fmt(clubStats.total)} clubs live`} />
            </AgHero>

            {clubs && clubs.length > 0 ? (
              <AgBento>
                <AgCard className="lg:col-span-8">
                  <AgSectionHead
                    title="Members by club"
                    hint={`The ${Math.min(TOP, clubStats.ranked.length)} largest clubs of ${fmt(clubStats.total)}`}
                    action={<ButtonLink href={`/districts/${districtId}/clubs?view=module`} variant="secondary" size="small">All clubs</ButtonLink>}
                  />
                  <RankedBars rows={clubStats.ranked.slice(0, TOP)} />
                </AgCard>
                <AgCard className="lg:col-span-4">
                  <AgSectionHead title="Clubs by size" hint="Members per club, in bands" />
                  <AgDonut items={clubStats.bands} metric="clubs" total={fmt(clubStats.total)} />
                </AgCard>
                <AgCard className="lg:col-span-7">
                  <AgSectionHead title="Meeting days" hint="Clubs meeting on each weekday" />
                  <DayColumns days={clubStats.days} />
                </AgCard>
                <AgCard className="lg:col-span-5">
                  <AgSectionHead title="Club websites" hint="Website records across the clubs" />
                  <AgShareBar items={clubStats.webItems} metric="clubs" total={fmt(clubStats.total)} />
                </AgCard>
              </AgBento>
            ) : clubs && (
              <AgCard>
                <AgSectionHead title="No clubs yet" hint="Club charts appear here once clubs are added to this district." />
                <ButtonLink href={`/districts/${districtId}/clubs?view=module`} variant="primary" size="small">Open clubs</ButtonLink>
              </AgCard>
            )}

            {data.moduleGroups.length === 0 ? (
              <AgCard>
                <AgSectionHead title="No modules assigned" hint="Contact Super Admin to assign modules to this district." />
              </AgCard>
            ) : (
              <AgCard>
                <AgSectionHead title="Modules" hint="Open a module to manage it for this district" />
                <div className="flex flex-col gap-6">
                  {data.moduleGroups.map((group) => (
                    <div key={group.categoryId}>
                      <h3 className="m-0 mb-3 text-body-semibold text-text-secondary">{group.categoryName}</h3>
                      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                        {group.modules.map((mod) => {
                          const soon = comingSoonModules.includes(mod.moduleKey);
                          const busy = navigatingModule === mod.moduleKey;
                          return (
                            <button
                              key={mod.moduleId}
                              type="button"
                              disabled={soon || (!!navigatingModule && !busy)}
                              aria-busy={busy}
                              onClick={() => handleModuleClick(mod.moduleKey, mod.routeUrl)}
                              className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border-button-default bg-background-primary-default px-4 py-3 text-start outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-default disabled:opacity-60"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-body-medium text-text-primary">{mod.moduleName}</span>
                                {soon && <span className="block text-caption-1-medium text-text-secondary">Coming soon{comingSoonDates[mod.moduleKey] ? `: ${new Date(comingSoonDates[mod.moduleKey]!).toLocaleDateString()}` : ""}</span>}
                              </span>
                              {busy && <span className="text-caption-1-medium text-text-secondary">Opening</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </AgCard>
            )}
          </>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}

const TOP = 10;
const fmt = (n: number) => n.toLocaleString();
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const BANDS: { name: string; max: number }[] = [
  { name: "Up to 15", max: 15 }, { name: "16 to 30", max: 30 }, { name: "31 to 50", max: 50 }, { name: "Over 50", max: Infinity },
];

function summariseClubs(clubs: ClubListItem[]) {
  const ranked = [...clubs].sort((a, b) => b.totalMembers - a.totalMembers).map((c) => ({ id: c.id, name: c.clubName, value: c.totalMembers }));
  const bands = BANDS.map((b, i) => ({ id: b.name, name: b.name, value: 0, display: "0", lo: i === 0 ? 0 : BANDS[i - 1].max + 1 }));
  const days = WEEKDAYS.map((d) => ({ day: d, count: 0 }));
  let unknownDay = 0;
  const web = { active: 0, expired: 0, none: 0 };
  const now = Date.now();
  for (const c of clubs) {
    bands[BANDS.findIndex((b) => c.totalMembers <= b.max)].value++;
    const d = days.find((x) => c.meetingDay && x.day.toLowerCase() === c.meetingDay.trim().toLowerCase());
    if (d) d.count++; else unknownDay++;
    if (!c.websiteSubdomain) web.none++;
    else if (c.websiteEndDate && new Date(c.websiteEndDate).getTime() < now) web.expired++;
    else web.active++;
  }
  bands.forEach((b) => { b.display = fmt(b.value); });
  const webItems = [
    { id: "live", name: "Live", value: web.active, display: fmt(web.active) },
    { id: "none", name: "No website", value: web.none, display: fmt(web.none) },
    { id: "expired", name: "Expired", value: web.expired, display: fmt(web.expired) },
  ];
  return {
    total: clubs.length,
    active: clubs.filter((c) => c.isActive).length,
    members: clubs.reduce((s, c) => s + c.totalMembers, 0),
    honorary: clubs.reduce((s, c) => s + (c.honoraryMembers ?? 0), 0),
    ranked, bands, days, unknownDay, web, webItems,
  };
}

/** Horizontal ranked bars, one per club, value printed at the end. */
function RankedBars({ rows }: { rows: { id: number; name: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
      {rows.map((r, i) => (
        <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,16rem)_1fr_auto]">
          <span className="truncate text-body-medium text-text-primary" title={r.name}>{r.name}</span>
          <span className="order-last col-span-2 h-3 rounded-full bg-background-tertiary-default sm:order-none sm:col-span-1">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: i === 0 ? AG.navy : AG.blue }} />
          </span>
          <span className="text-end text-body-semibold tabular-nums text-text-primary">{fmt(r.value)} <span className="text-body-regular text-text-secondary">{r.value === 1 ? "member" : "members"}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** Seven columns, Monday to Sunday, height = clubs meeting that day. */
function DayColumns({ days }: { days: { day: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div role="img" aria-label={`Clubs per meeting day: ${days.map((d) => `${d.day} ${d.count}`).join(", ")}`} className="grid h-48 grid-cols-7 items-end gap-2 sm:gap-4">
      {days.map((d) => (
        <div key={d.day} className="flex h-full flex-col items-center justify-end gap-1.5">
          <span className="text-body-semibold tabular-nums text-text-primary">{d.count}</span>
          <span className="w-full rounded-t-md" style={{ height: `${(d.count / max) * 75}%`, minHeight: 3, background: d.count === max ? AG.gold : AG.blue }} />
          <span className="text-caption-1-medium text-text-secondary">{d.day.slice(0, 3)}</span>
        </div>
      ))}
    </div>
  );
}
