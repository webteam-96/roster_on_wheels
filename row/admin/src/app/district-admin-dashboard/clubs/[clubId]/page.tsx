"use client";

/**
 * District Admin Dashboard — Club Detail
 * ---------------------------------------------------------------------------
 * Mirrors `src/app/districts/[id]/clubs/v2/[clubId]/page.tsx` inside the DA
 * dashboard shell. Key differences:
 *   - districtId comes from `useAuth().selectedDistrictId` (NOT useParams)
 *   - clubId still read from `useParams()`
 *   - Back button fallback is `/district-admin-dashboard/membership`
 *
 * Design (3 Dec): AG design. Navy AgHero, club details card, then tabs whose content crossfades (AgTabSwap).
 */

import { startTransition, useState, useEffect, useCallback, type ReactNode } from "react";
import { useFeature } from "@/contexts/BrandContext";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import {
  getClubInfoForDistrict, getClubMembers, getClubMemberDetail,
  getBoardOfDirectors, getBoardYearsByClub,
  getUpcomingEvents, getNewsletters, getClubProjectsView,
  getClubProjectsAvailableYears, getPhotoUrl, getCurrentRotaryYear,
} from "@/services/api";
import { ClubMemberItem } from "@/types/club";
import { Button as UiButton } from "@/components/base/buttons/button";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { AgCard, AgPage, AgPageSkeleton, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, ClubAvatar, FilterSelect, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ArrowLeft, ChevronDown, ChevronUp, FileText, ExternalLink } from "@/components/icons";
import SendStatusBadges from "@/components/SendStatusBadges";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProjectDetailModal from "@/components/ProjectDetailModal";
import { formatMoney } from "@/lib/currency";

import { appLocale } from "@/lib/appFormat";
function formatTime(t: string | null) {
  if (!t) return "";
  return t.substring(0, 5);
}
function formatDate(d: string | null) {
  if (!d) return "";
  try {
    return new Date(d).toLocaleDateString(appLocale(), {
      day: "2-digit", month: "short", year: "numeric",
    });
  } catch { return d; }
}

export default function DistrictAdminClubDetailPage() {
  const params = useParams();
  const showBloodGroup = useFeature("member.bloodGroup");
  const searchParams = useSearchParams();
  const router = useRouter();

  const { selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const clubId = Number(params.clubId);

  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/district-admin-dashboard/membership`;
  const goBack = () => router.push(returnTo || fallbackBack);

  // Global year filter from the DA dashboard top bar (?yearId=). When
  // present, it seeds the BOD-tab year select and the Projects-tab year
  // select so switching year on the top bar filters this detail page too.
  const urlYearId = searchParams.get("yearId");

  const [club, setClub] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("members");

  // Members tab
  const [members, setMembers] = useState<ClubMemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberFilter, setMemberFilter] = useState<"rotarians" | "bod">("rotarians");
  const [bodMembers, setBodMembers] = useState<any[]>([]);
  const [bodYears, setBodYears] = useState<any[]>([]);
  const [bodYearId, setBodYearId] = useState<string>("");
  const [expandedMemberId, setExpandedMemberId] = useState<number | null>(null);
  const [memberDetails, setMemberDetails] = useState<Record<number, any>>({});
  const [loadingDetail, setLoadingDetail] = useState<number | null>(null);
  const [memberPage, setMemberPage] = useState(1);
  const [memberTotal, setMemberTotal] = useState(0);

  // Communication tab
  const [newsletters, setNewsletters] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loadingComm, setLoadingComm] = useState(false);

  // Projects tab
  const [projects, setProjects] = useState<any[]>([]);
  const [projectYears, setProjectYears] = useState<any[]>([]);
  const [projectYearId, setProjectYearId] = useState<string>("");
  const [projectModuleFilter, setProjectModuleFilter] = useState<string>("community_service");
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [detailProjectId, setDetailProjectId] = useState<number | null>(null);

  useEffect(() => {
    if (!districtId || !clubId) return;
    async function fetchClub() {
      setLoading(true);
      try {
        const data = await getClubInfoForDistrict(districtId, clubId);
        setClub(data);
      } catch {}
      finally { setLoading(false); }
    }
    fetchClub();
  }, [districtId, clubId]);

  const fetchMembers = useCallback(async (page: number = 1) => {
    setLoadingMembers(true);
    try {
      const result = await getClubMembers(clubId, page, 50);
      setMembers(result.items || []);
      setMemberTotal(result.totalCount || 0);
    } catch {}
    finally { setLoadingMembers(false); }
  }, [clubId]);

  const fetchBod = useCallback(async (yearId: number) => {
    try {
      const data = await getBoardOfDirectors(clubId, yearId);
      setBodMembers(Array.isArray(data) ? data : []);
    } catch {}
  }, [clubId]);

  useEffect(() => {
    if (activeTab === "members") {
      if (memberFilter === "rotarians" && members.length === 0) fetchMembers();
      if (memberFilter === "bod" && bodYears.length === 0) {
        getBoardYearsByClub(clubId).then((yrs: any[]) => {
          setBodYears(yrs);
          if (yrs.length > 0) {
            // Prefer the top-bar year (?yearId=) if it's in the list, else
            // current, else first-with-data.
            const fromUrl = urlYearId
              ? yrs.find((y: any) => String(y.yearId || y.id) === urlYearId)
              : null;
            const cur = fromUrl || yrs.find((y: any) => y.isCurrent) || yrs[0];
            const picked = Number(cur.yearId || cur.id);
            setBodYearId(String(picked));
            fetchBod(picked);
          }
        }).catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, memberFilter]);

  useEffect(() => {
    if (bodYearId && memberFilter === "bod") fetchBod(Number(bodYearId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodYearId]);

  useEffect(() => {
    if (activeTab === "communication" && newsletters.length === 0 && events.length === 0) {
      setLoadingComm(true);
      // Newsletter fetch uses the top-bar year (?yearId=) when provided,
      // else falls back to the current Rotary year.
      const newslettersP = urlYearId
        ? getNewsletters(clubId, Number(urlYearId), 1, 20).catch(() => ({ items: [] }))
        : getCurrentRotaryYear().then(yr => getNewsletters(clubId, yr.id, 1, 20)).catch(() => ({ items: [] }));
      Promise.all([
        newslettersP,
        getUpcomingEvents(clubId, 1, 20).catch(() => ({ items: [] })),
      ]).then(([nl, ev]) => {
        setNewsletters(nl.items || []);
        setEvents(ev.items || []);
      }).finally(() => setLoadingComm(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "projects" && projectYears.length === 0 && districtId) {
      setLoadingProjects(true);
      getClubProjectsAvailableYears(districtId, clubId).then((yrs: any[]) => {
        setProjectYears(yrs);
        if (yrs.length > 0) {
          // Prefer the top-bar year (?yearId=) if it's in the list, else
          // current, else first-with-data.
          const fromUrl = urlYearId
            ? yrs.find((y: any) => String(y.id) === urlYearId)
            : null;
          const cur = fromUrl || yrs.find((y: any) => y.isCurrent) || yrs[0];
          setProjectYearId(String(cur.id));
        }
      }).catch(() => {}).finally(() => setLoadingProjects(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, districtId]);

  useEffect(() => {
    if (projectYearId && districtId) {
      setLoadingProjects(true);
      getClubProjectsView(districtId, clubId, Number(projectYearId), projectModuleFilter)
        .then((data: any[]) => setProjects(data))
        .catch(() => {})
        .finally(() => setLoadingProjects(false));
    }
  }, [projectYearId, projectModuleFilter, districtId, clubId]);

  const toggleMemberDetail = async (memberId: number) => {
    if (expandedMemberId === memberId) { setExpandedMemberId(null); return; }
    setExpandedMemberId(memberId);
    if (!memberDetails[memberId]) {
      setLoadingDetail(memberId);
      try {
        const detail = await getClubMemberDetail(districtId, clubId, memberId);
        setMemberDetails(prev => ({ ...prev, [memberId]: detail }));
      } catch {}
      finally { setLoadingDetail(null); }
    }
  };

  if (!districtId) return null;

  if (loading) return (
    <ProtectedRoute>
      <AgPageSkeleton />
    </ProtectedRoute>
  );

  if (!club) return (
    <ProtectedRoute>
      <AgCard className="flex flex-col items-center gap-3 py-14 text-center">
        <p className="m-0 text-headline-semibold text-text-primary">Club not found</p>
        <p className="m-0 max-w-[420px] text-body-regular text-text-secondary">This club is not in the selected district, or it was removed. Go back to the club list and pick another.</p>
        <UiButton variant="secondary" size="small" onClick={goBack}>Back to clubs</UiButton>
      </AgCard>
    </ProtectedRoute>
  );

  const meetTime = [formatTime(club.meetingFromTime), formatTime(club.meetingToTime)].filter(Boolean).join(" to ");
  const place = [club.city, club.state].filter(Boolean).join(", ") + (club.pincode ? ` ${club.pincode}` : "");
  const site: string | null = club.clubWebsite || null;
  const details: { k: string; v: ReactNode }[] = [
    { k: "Rotary ID", v: club.clubRotaryId },
    club.meetingDay && { k: "Meets", v: [club.meetingDay, meetTime].filter(Boolean).join(", ") },
    club.meetingAddress && { k: "Venue", v: club.meetingAddress },
    place.trim() && { k: "City", v: place },
    club.clubCharterDate && { k: "Chartered", v: formatDate(club.clubCharterDate) },
    site && {
      k: "Website",
      v: <a href={site.startsWith("http") ? site : `https://${site}`} target="_blank" rel="noopener noreferrer" className="break-all text-text-primary underline underline-offset-2">{site}</a>,
    },
  ].filter(Boolean) as { k: string; v: ReactNode }[];
  const statusChip = (s: string) => <AgPill tone={s === "Published" ? "good" : s === "Expired" ? "bad" : "neutral"}>{s}</AgPill>;
  const initials = (n?: string) => (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>
            <HeroChip dot={club.isActive ? "#5EEAD4" : undefined}>{club.isActive ? "Active" : "Inactive"}</HeroChip>
            {club.districtNumber && <HeroChip>District {club.districtNumber}</HeroChip>}
            {club.zoneName && <HeroChip>{club.zoneName}</HeroChip>}
          </>}
          title={club.clubName}
          lead={club.meetingDay ? `Meets on ${club.meetingDay}${meetTime ? `, ${meetTime}` : ""}${club.meetingAddress ? ` at ${club.meetingAddress}` : ""}.` : "Club profile, members, communication and projects."}
          action={
            <button type="button" onClick={goBack} className="inline-flex h-9 items-center gap-1.5 rounded-2lg border border-white/20 px-3 text-body-medium text-white hover:bg-white/10">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back
            </button>
          }
        >
          <HeroTile label="Rotarians" value={club.totalMembers ?? 0} sub="Members on the roll" />
          <HeroTile label="Meets" value={club.meetingDay || "Not set"} sub={meetTime || "Meeting day"} />
          <HeroTile label="Chartered" value={club.clubCharterDate ? formatDate(club.clubCharterDate) : "Not set"} sub="Charter date" />
        </AgHero>

        <AgCard>
          <div className="flex flex-col gap-6 md:flex-row md:items-start">
            {club.clubLogoPath ? (
              <img src={getPhotoUrl(club.clubLogoPath)} alt={club.clubName} className="size-20 shrink-0 rounded-2lg border border-separator-border object-cover" />
            ) : (
              <ClubAvatar name={club.clubName} index={0} size={64} />
            )}
            <dl className="m-0 grid flex-1 grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {details.map((d) => (
                <div key={d.k} className="min-w-0">
                  <dt className="text-caption-1-medium text-text-secondary">{d.k}</dt>
                  <dd className="m-0 mt-0.5 wrap-break-word text-body-medium text-text-primary">{d.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </AgCard>

        <Tabs selectedKey={activeTab} onSelectionChange={(k) => startTransition(() => setActiveTab(String(k)))}>
          <div className="overflow-x-auto">
            <TabList aria-label="Club sections" className="w-max min-w-full">
              <Tab id="members">Rotarians and board</Tab>
              <Tab id="communication">Communication</Tab>
              <Tab id="projects">Projects</Tab>
            </TabList>
          </div>

          {/* AgTabSwap sits inside each panel: React Aria Tabs ignores panels wrapped in another component. */}
          <TabPanel id="members" className="pt-6">
            <AgTabSwap id="members">
              <AgCard padded={false}>
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
                  <div>
                    <h2 className="m-0 text-headline-semibold text-text-primary">{memberFilter === "bod" ? "Board of directors" : "Rotarians"}</h2>
                    <p className="m-0 mt-1 text-body-regular text-text-secondary">
                      {memberFilter === "bod" ? "The board for the year in the top bar" : `${memberTotal || members.length} on the roll. Open a member for contact and business details.`}
                    </p>
                  </div>
                  <SegmentedControl aria-label="Show" selectedKeys={[memberFilter]}
                    onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setMemberFilter(k as "rotarians" | "bod")); }}>
                    <SegmentedControlItem id="rotarians">All Rotarians</SegmentedControlItem>
                    <SegmentedControlItem id="bod">Board of Directors</SegmentedControlItem>
                  </SegmentedControl>
                </div>

                {loadingMembers && memberFilter === "rotarians" && (
                  <div className="flex flex-col gap-2 px-6 pb-6">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-2lg" />)}</div>
                )}

                {memberFilter === "rotarians" && !loadingMembers && (
                  members.length === 0 ? (
                    <p className="m-0 border-t border-separator-border px-6 py-10 text-center text-body-regular text-text-secondary">No Rotarians on this club&apos;s roll yet.</p>
                  ) : (
                    <ul className="m-0 list-none p-0">
                      {members.map((m) => {
                        const open = expandedMemberId === m.id;
                        const d = memberDetails[m.id];
                        return (
                          <li key={m.id} className="border-t border-separator-border">
                            <button type="button" aria-expanded={open} onClick={() => toggleMemberDetail(m.id)}
                              className="flex w-full cursor-pointer items-center gap-3 px-6 py-3 text-start hover:bg-background-secondary-default">
                              <Avatar size="lg" src={m.profilePhotoPath ? getPhotoUrl(m.profilePhotoPath) : undefined} alt="" initials={initials(m.memberName)} />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span className="truncate text-body-semibold text-text-primary">{m.memberName}</span>
                                  {/* Role chips only from sm up: on phones they wrapped one per line. */}
                                  <span className="hidden flex-wrap gap-1.5 sm:flex">{m.roles?.map((r) => <Chip key={r} variant="subtle" color="neutral">{r}</Chip>)}</span>
                                </span>
                                <span className="block text-caption-1-medium tabular-nums text-text-secondary">{m.primaryMobileNumber || "No mobile"}</span>
                              </span>
                              {open ? <ChevronUp className="h-4 w-4 text-text-tertiary" aria-hidden /> : <ChevronDown className="h-4 w-4 text-text-tertiary" aria-hidden />}
                            </button>
                            {open && (
                              <div className="bg-background-secondary-default px-6 py-4">
                                {loadingDetail === m.id ? (
                                  <Skeleton className="h-12 rounded-2lg" />
                                ) : d ? (
                                  <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {([
                                      ["Email", d.emailId],
                                      ["Business", d.businessName],
                                      ["Designation", d.designation],
                                      ["Classification", d.classificationProfession],
                                      ["Rotary ID", d.rotaryId],
                                      ["Blood group", showBloodGroup ? d.bloodGroup : null],
                                      ["Business phone", d.businessPhone],
                                      ["Business city", d.businessCity ? [d.businessCity, d.businessState].filter(Boolean).join(", ") : null],
                                    ] as [string, string | null | undefined][]).filter(([, v]) => v).map(([k, v]) => (
                                      <div key={k} className="min-w-0">
                                        <dt className="text-caption-1-medium text-text-secondary">{k}</dt>
                                        <dd className="m-0 wrap-break-word text-body-medium text-text-primary">{v}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                ) : (
                                  <p className="m-0 text-body-regular text-text-secondary">No additional details.</p>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )
                )}
                {memberFilter === "rotarians" && !loadingMembers && memberTotal > 50 && members.length >= 50 && (
                  <div className="flex justify-center border-t border-separator-border px-6 py-4">
                    <UiButton variant="secondary" size="small" onClick={() => { setMemberPage((p) => p + 1); fetchMembers(memberPage + 1); }}>
                      Load more
                    </UiButton>
                  </div>
                )}

                {memberFilter === "bod" && (
                  bodMembers.length === 0 ? (
                    <p className="m-0 border-t border-separator-border px-6 py-10 text-center text-body-regular text-text-secondary">No board of directors recorded for this year.</p>
                  ) : (
                    <ul className="m-0 grid list-none grid-cols-1 gap-3 border-t border-separator-border p-6 sm:grid-cols-2 xl:grid-cols-3">
                      {bodMembers.map((b: any) => (
                        <li key={b.id} className="flex min-w-0 items-center gap-3 rounded-2lg border border-separator-border p-3">
                          <Avatar size="lg" src={b.profilePhotoPath ? getPhotoUrl(b.profilePhotoPath) : undefined} alt="" initials={initials(b.memberName)} />
                          <span className="min-w-0">
                            <span className="block truncate text-body-semibold text-text-primary">{b.memberName}</span>
                            <span className="block truncate text-caption-1-medium text-text-secondary">{b.designationName}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </AgCard>
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="communication" className="pt-6">
            <AgTabSwap id="communication">
              {loadingComm ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <Skeleton className="h-[260px] rounded-2lg lg:col-span-7" />
                  <Skeleton className="h-[260px] rounded-2lg lg:col-span-5" />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <AgCard className="lg:col-span-7">
                    <AgSectionHead title="Upcoming events" hint={events.length ? `${events.length} on the club's calendar` : "What the club has planned next"} />
                    {events.length === 0 ? (
                      <p className="m-0 text-body-regular text-text-secondary">No upcoming events. Events the club publishes appear here with their date and venue.</p>
                    ) : (
                      <ul className="m-0 flex list-none flex-col p-0">
                        {events.map((ev: any) => {
                          const dt = ev.eventDate ? new Date(ev.eventDate) : null;
                          const ok = dt && !isNaN(dt.getTime());
                          return (
                            <li key={ev.id} className="flex items-center gap-4 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                              <span className="flex w-14 shrink-0 flex-col items-center rounded-2lg border border-separator-border py-1.5">
                                <span className="text-caption-1-medium uppercase text-text-secondary">{ok ? dt!.toLocaleDateString(appLocale(), { month: "short" }) : "TBC"}</span>
                                <span className="text-title-2-medium tabular-nums text-text-primary">{ok ? dt!.getDate() : ""}</span>
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-body-semibold text-text-primary">{ev.title}</span>
                                {ev.eventVenue && <span className="block truncate text-caption-1-medium text-text-secondary">{ev.eventVenue}</span>}
                                <SendStatusBadges item={ev} />
                              </span>
                              {ev.status && statusChip(ev.status)}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </AgCard>
                  <AgCard className="lg:col-span-5">
                    <AgSectionHead title="Newsletters" hint="Bulletins for the selected year" />
                    {newsletters.length === 0 ? (
                      <p className="m-0 text-body-regular text-text-secondary">No newsletters for this year. Bulletins the club publishes are listed here with a link to read them.</p>
                    ) : (
                      <ul className="m-0 flex list-none flex-col p-0">
                        {newsletters.map((nl: any) => {
                          const href = nl.attachmentType === "file" && nl.filePath ? getPhotoUrl(nl.filePath) : nl.attachmentType === "link" && nl.linkUrl ? nl.linkUrl : null;
                          return (
                            <li key={nl.id} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                              {nl.attachmentType === "file" ? <FileText className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden /> : <ExternalLink className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden />}
                              <span className="min-w-0 flex-1">
                                {href ? (
                                  <a href={href} target="_blank" rel="noopener noreferrer" className="block truncate text-body-semibold text-text-primary underline-offset-2 hover:underline">{nl.title}</a>
                                ) : (
                                  <span className="block truncate text-body-semibold text-text-primary">{nl.title}</span>
                                )}
                                <span className="block text-caption-1-medium text-text-secondary">
                                  {formatDate(nl.publishDateTime)}{href ? (nl.attachmentType === "file" ? ", PDF" : ", link") : ""}
                                </span>
                              </span>
                              {nl.status && statusChip(nl.status)}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </AgCard>
                </div>
              )}
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="projects" className="pt-6">
            <AgTabSwap id="projects">
              <AgCard>
                <AgSectionHead
                  title="Projects"
                  hint={loadingProjects ? "Loading projects" : `${projects.length} project${projects.length === 1 ? "" : "s"} for the year in the top bar`}
                  action={
                    // Projects year Select removed: the top-bar year drives the filter.
                    <FilterSelect label="Avenue of Service" value={projectModuleFilter} onChange={setProjectModuleFilter} options={[
                      { value: "all", label: "All avenues" },
                      { value: "community_service", label: "Community Service" },
                      { value: "vocational_service", label: "Vocational Service" },
                      { value: "international_service", label: "International Service" },
                      { value: "new_generation_service", label: "New Generation Service" },
                      { value: "public_image_initiative", label: "Public Image Initiative" },
                    ]} />
                  }
                />
                {loadingProjects ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[180px] rounded-2lg" />)}</div>
                ) : projects.length === 0 ? (
                  <div className="rounded-2lg border border-dashed border-border-button-default px-5 py-10 text-center">
                    <p className="m-0 text-body-semibold text-text-primary">No projects for this year</p>
                    <p className="m-0 mx-auto mt-1 max-w-[460px] text-body-regular text-text-secondary">Projects the club records under this avenue show here with beneficiaries, hours and cost. Try All avenues or another year in the top bar.</p>
                  </div>
                ) : (
                  <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
                    {projects.map((p: any) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setDetailProjectId(p.id)}
                          className="flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2lg border border-separator-border text-start hover:border-border-button-default hover:bg-background-secondary-default">
                          {p.primaryPhoto && <img src={getPhotoUrl(p.primaryPhoto)} alt="" className="h-36 w-full object-cover" />}
                          <span className="flex flex-1 flex-col gap-2 p-4">
                            <span className="text-body-semibold text-text-primary">{p.title}</span>
                            <span className="flex flex-wrap gap-1.5">
                              {p.moduleName && <Chip variant="subtle" color="neutral">{p.moduleName}</Chip>}
                              {(p.areaOfFocusName || p.otherAreaOfFocus) && <Chip variant="subtle" color="blue">{p.areaOfFocusName || p.otherAreaOfFocus}</Chip>}
                            </span>
                            {(p.projectDate || p.location) && (
                              <span className="truncate text-caption-1-medium text-text-secondary">{[formatDate(p.projectDate), p.location].filter(Boolean).join(", ")}</span>
                            )}
                            {p.description && <span className="line-clamp-2 text-body-2-medium text-text-secondary">{p.description}</span>}
                            <span className="mt-auto grid grid-cols-2 gap-2 border-t border-separator-border pt-3 sm:grid-cols-4">
                              {[
                                ["Beneficiaries", p.directBeneficiaries > 0 ? p.directBeneficiaries : null],
                                ["Hours", p.manHours > 0 ? p.manHours : null],
                                ["Rotarians", p.rotariansInvolved > 0 ? p.rotariansInvolved : null],
                                ["Cost", p.projectCost > 0 ? formatMoney(p.projectCost, p.currency) : null],
                              ].filter(([, v]) => v != null).map(([k, v]) => (
                                <span key={k as string} className="min-w-0">
                                  <span className="block truncate text-body-semibold tabular-nums text-text-primary">{v}</span>
                                  <span className="block text-caption-1-medium text-text-secondary">{k}</span>
                                </span>
                              ))}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </AgCard>
            </AgTabSwap>
          </TabPanel>
        </Tabs>
      </AgPage>
      <ProjectDetailModal
        clubId={clubId}
        yearId={Number(projectYearId) || 0}
        projectId={detailProjectId}
        onClose={() => setDetailProjectId(null)}
      />
    </ProtectedRoute>
  );
}
