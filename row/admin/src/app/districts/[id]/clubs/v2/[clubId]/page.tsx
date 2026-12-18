"use client";

/**
 * Club Detail (from district) — V2 (dashboard palette)
 * ---------------------------------------------------------------------------
 * 1:1 port of `src/app/districts/[id]/clubs/[clubId]/page.tsx` with new
 * visual chrome mirroring
 * `src/app/district-admin-dashboard/membership/page.tsx`.
 *
 * Palette:
 *   Navy #17458f, Hover #1b2c42, Gold #F7A81B, Slate text.
 *
 * URL params:
 *   ?returnTo=... — Back button target; falls back to V2 listing (module
 *                   view) so the flow stays inside V2.
 */

import { useState, useEffect, useCallback } from "react";
import { useFeature } from "@/contexts/BrandContext";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getClubInfoForDistrict, getClubMembers, getClubMemberDetail, getBoardOfDirectors, getBoardYearsByClub, getUpcomingEvents, getNewsletters, getClubProjectsView, getClubProjectsAvailableYears, getPhotoUrl, getCurrentRotaryYear } from "@/services/api";
import { ClubMemberItem } from "@/types/club";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Users, Newspaper, CalendarDays, FolderKanban, Building2, MapPin, Clock, Calendar, Globe, Phone, Mail, Briefcase, Award, ChevronDown, ChevronUp, FileText, ExternalLink } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import SendStatusBadges from "@/components/SendStatusBadges";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProjectDetailModal from "@/components/ProjectDetailModal";
import { formatMoney } from "@/lib/currency";

import { appLocale } from "@/lib/appFormat";
import { AgCard, AgPage, AgPageSkeleton } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BUIButton } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { Chip } from "@/components/base/badges/chip";
import { fmtInt } from "@/components/dashboard/formatters";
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

export default function ClubDetailViewV2Page() {
  const params = useParams();
  const showBloodGroup = useFeature("member.bloodGroup");
  const searchParams = useSearchParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const clubId = Number(params.clubId);

  const returnTo = searchParams.get("returnTo");
  const fallbackBack = `/districts/${districtId}/clubs/v2?view=module`;
  const goBack = () => router.push(returnTo || fallbackBack);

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
  const [detailProjectId, setDetailProjectId] = useState<number | null>(null);
  const [projectModuleFilter, setProjectModuleFilter] = useState<string>("community_service");
  const [loadingProjects, setLoadingProjects] = useState(false);

  useEffect(() => {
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
            const cur = yrs.find((y: any) => y.isCurrent) || yrs[0];
            setBodYearId(String(cur.yearId || cur.id));
            fetchBod(cur.yearId || cur.id);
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
      Promise.all([
        getCurrentRotaryYear().then(yr => getNewsletters(clubId, yr.id, 1, 20)).catch(() => ({ items: [] })),
        getUpcomingEvents(clubId, 1, 20).catch(() => ({ items: [] })),
      ]).then(([nl, ev]) => {
        setNewsletters(nl.items || []);
        setEvents(ev.items || []);
      }).finally(() => setLoadingComm(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "projects" && projectYears.length === 0) {
      setLoadingProjects(true);
      getClubProjectsAvailableYears(districtId, clubId).then((yrs: any[]) => {
        setProjectYears(yrs);
        if (yrs.length > 0) {
          const cur = yrs.find((y: any) => y.isCurrent) || yrs[0];
          setProjectYearId(String(cur.id));
        }
      }).catch(() => {}).finally(() => setLoadingProjects(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (projectYearId) {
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

  if (loading) return (
    <ProtectedRoute>
      <AgPageSkeleton />
    </ProtectedRoute>
  );

  if (!club) return (
    <ProtectedRoute>
      <EmptyCard title="Club not found" text="This club does not exist or is no longer in this district." action={<BUIButton variant="secondary" size="small" leadingIcon={ArrowLeft} onClick={goBack}>Back to clubs</BUIButton>} />
    </ProtectedRoute>
  );

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<>
            <HeroChip dot={club.isActive ? "#4ADE80" : "#FECDD3"}>{club.isActive ? "Active" : "Inactive"}</HeroChip>
            <HeroChip>District {club.districtNumber}</HeroChip>
            {club.zoneName && <HeroChip>{club.zoneName}</HeroChip>}
          </>}
          title={club.clubName}
          lead={[[club.city, club.state].filter(Boolean).join(", "), club.meetingAddress].filter(Boolean).join(". ") || "Club profile, Rotarians, communication and projects."}
          action={<BUIButton variant="secondary" size="small" leadingIcon={ArrowLeft} onClick={goBack}>Back</BUIButton>}
        >
          <HeroTile label="Rotarians" value={fmtInt(club.totalMembers ?? 0)} sub="on the club roll" />
          <HeroTile label="Rotary ID" value={club.clubRotaryId || "–"} sub={club.clubCharterDate ? `chartered ${formatDate(club.clubCharterDate)}` : "charter date not set"} />
          <HeroTile label="Meets" value={club.meetingDay || "–"} sub={club.meetingFromTime ? `${formatTime(club.meetingFromTime)}${club.meetingToTime ? ` to ${formatTime(club.meetingToTime)}` : ""}` : "time not set"} />
        </AgHero>

        {(club.clubWebsite || club.pincode || club.clubLogoPath) && (
          <AgCard className="flex flex-wrap items-center gap-5">
            {club.clubLogoPath && <img src={getPhotoUrl(club.clubLogoPath)} alt={club.clubName} className="size-14 rounded-xl border border-border-button-default object-cover" />}
            <dl className="m-0 grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
              <div><dt className="text-body-medium text-text-secondary">Location</dt><dd className="m-0 mt-0.5 text-body-medium text-text-primary">{[club.city, club.state].filter(Boolean).join(", ") || "–"}{club.pincode ? ` ${club.pincode}` : ""}</dd></div>
              <div className="min-w-0"><dt className="text-body-medium text-text-secondary">Website</dt><dd className="m-0 mt-0.5 truncate text-body-medium">{club.clubWebsite ? <a href={club.clubWebsite.startsWith("http") ? club.clubWebsite : `https://${club.clubWebsite}`} target="_blank" rel="noopener noreferrer" className="text-accent-700 underline">{club.clubWebsite}</a> : "–"}</dd></div>
              <div><dt className="text-body-medium text-text-secondary">Charter</dt><dd className="m-0 mt-0.5 text-body-medium text-text-primary">{club.clubCharterDate ? formatDate(club.clubCharterDate) : "–"}</dd></div>
            </dl>
          </AgCard>
        )}

        {/* ── Tabs ───────────────────────────────────────────────────── */}
        <AgCard className="p-3 sm:p-4">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList
              className="h-auto flex-wrap gap-1 p-1.5 rounded-full bg-muted"
            >
              <TabsTrigger
                value="members"
                className="text-sm font-semibold px-3.5 py-1.5 rounded-full"
              >
                <Users className="h-4 w-4 mr-2" />Rotarians &amp; BOD
              </TabsTrigger>
              <TabsTrigger
                value="communication"
                className="text-sm font-semibold px-3.5 py-1.5 rounded-full"
              >
                <Newspaper className="h-4 w-4 mr-2" />Communication
              </TabsTrigger>
              <TabsTrigger
                value="projects"
                className="text-sm font-semibold px-3.5 py-1.5 rounded-full"
              >
                <FolderKanban className="h-4 w-4 mr-2" />Projects
              </TabsTrigger>
            </TabsList>

            {/* ── Members Tab ─────────────────────────────────────────── */}
            <TabsContent value="members" className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-2lg border border-border-button-default bg-background-primary-default p-3">
                <div className="flex overflow-hidden rounded-md border border-border-button-default bg-background-primary-default">
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`rounded-none ${
                      memberFilter === "rotarians"
                        ? "bg-background-secondary-default text-text-primary"
                        : "text-text-secondary hover:bg-background-primary-hover"
                    }`}
                    onClick={() => setMemberFilter("rotarians")}
                  >
                    All Rotarians
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`rounded-none ${
                      memberFilter === "bod"
                        ? "bg-background-secondary-default text-text-primary"
                        : "text-text-secondary hover:bg-background-primary-hover"
                    }`}
                    onClick={() => setMemberFilter("bod")}
                  >
                    Board of Directors
                  </Button>
                </div>
                {memberFilter === "bod" && bodYears.length > 0 && (
                  <Select value={bodYearId} onValueChange={setBodYearId}>
                    <SelectTrigger aria-label="Rotary year" className="w-44">
                      <SelectValue placeholder="Year" />
                    </SelectTrigger>
                    <SelectContent>
                      {bodYears.map((y: any) => (
                        <SelectItem key={y.yearId || y.id} value={String(y.yearId || y.id)}>
                          {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {loadingMembers && (
                <ListSkeleton rows={5} />
              )}

              {/* Rotarians List */}
              {memberFilter === "rotarians" && !loadingMembers && (
                <>
                  {members.length === 0 && (
                    <EmptyCard title="No Rotarians on the roll" text="Members appear here once the club adds them or they are imported from Rotary.org." />
                  )}
                  {members.length > 0 && <div className="divide-y divide-separator-border overflow-hidden rounded-2lg border border-border-button-default bg-background-primary-default">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className={`cursor-pointer ${expandedMemberId === m.id ? "bg-background-secondary-default" : ""}`}
                      onClick={() => toggleMemberDetail(m.id)}
                    >
                      <div className="p-3">
                        <div className="flex items-center gap-3">
                          {m.profilePhotoPath ? (
                            <img
                              src={getPhotoUrl(m.profilePhotoPath)}
                              alt={m.memberName}
                              className="w-10 h-10 rounded-full object-cover ring-1 ring-border-button-default"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-background-secondary-default flex items-center justify-center text-sm font-bold text-text-secondary">
                              {m.memberName?.charAt(0)}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="m-0 truncate text-body-medium text-text-primary">{m.memberName}</p>
                              {m.roles && m.roles.length > 0 && m.roles.map((r) => (
                                <Chip key={r} variant="caption" color="blue">{r}</Chip>
                              ))}
                            </div>
                            <p className="text-xs text-text-secondary">{m.primaryMobileNumber || "No mobile"}</p>
                          </div>
                          {expandedMemberId === m.id
                            ? <ChevronUp className="h-4 w-4 text-text-tertiary" />
                            : <ChevronDown className="h-4 w-4 text-text-tertiary" />}
                        </div>

                        {/* Expanded Detail */}
                        {expandedMemberId === m.id && (
                          <div
                            className="mt-3 pt-3 border-t border-separator-border space-y-2 text-sm"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {loadingDetail === m.id ? (
                              <div className="flex justify-center py-4"><RotaryLoader size="sm" /></div>
                            ) : memberDetails[m.id] ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {memberDetails[m.id].emailId && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <Mail className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>{memberDetails[m.id].emailId}</span>
                                  </div>
                                )}
                                {memberDetails[m.id].businessName && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <Briefcase className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span className="font-medium">{memberDetails[m.id].businessName}</span>
                                  </div>
                                )}
                                {memberDetails[m.id].designation && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <Award className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>{memberDetails[m.id].designation}</span>
                                  </div>
                                )}
                                {memberDetails[m.id].classificationProfession && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <FolderKanban className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>{memberDetails[m.id].classificationProfession}</span>
                                  </div>
                                )}
                                {memberDetails[m.id].rotaryId && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <Award className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>Rotary ID: {memberDetails[m.id].rotaryId}</span>
                                  </div>
                                )}
                                {showBloodGroup && memberDetails[m.id].bloodGroup && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <span className="text-text-secondary">Blood:</span> {memberDetails[m.id].bloodGroup}
                                  </div>
                                )}
                                {memberDetails[m.id].businessPhone && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <Phone className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>{memberDetails[m.id].businessPhone}</span>
                                  </div>
                                )}
                                {memberDetails[m.id].businessCity && (
                                  <div className="flex items-center gap-2 text-text-primary">
                                    <MapPin className="h-3.5 w-3.5 text-text-tertiary" />
                                    <span>
                                      {[memberDetails[m.id].businessCity, memberDetails[m.id].businessState]
                                        .filter(Boolean).join(", ")}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-text-secondary text-center py-2">No additional details.</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {memberTotal > 50 && members.length >= 50 && (
                    <div className="text-center pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-border-button-default text-text-primary hover:bg-background-primary-hover"
                        onClick={() => {
                          setMemberPage((p) => p + 1);
                          fetchMembers(memberPage + 1);
                        }}
                      >
                        Load more...
                      </Button>
                    </div>
                  )}
                  </div>}
                </>
              )}

              {/* BOD List */}
              {memberFilter === "bod" && (
                <div className="space-y-2">
                  {bodMembers.length === 0 && (
                    <div className="text-center py-12 text-text-secondary">
                      No board of directors found for this year.
                    </div>
                  )}
                  {bodMembers.map((b: any) => (
                    <div
                      key={b.id}
                      className="rounded-2lg border border-border-button-default bg-card hover: transition-all p-3 flex items-center gap-3"
                    >
                      {b.profilePhotoPath ? (
                        <img
                          src={getPhotoUrl(b.profilePhotoPath)}
                          alt={b.memberName}
                          className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-background-secondary-default flex items-center justify-center text-sm font-bold text-text-secondary">
                          {b.memberName?.charAt(0)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-text-primary">{b.memberName}</p>
                        <Badge
                          variant="outline"
                          className="text-[14px] mt-0.5 border-border-button-default bg-background-secondary-default text-text-primary"
                        >
                          {b.designationName}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* ── Communication Tab ───────────────────────────────────── */}
            <TabsContent value="communication" className="mt-4 space-y-6">
              {loadingComm && (
                <ListSkeleton rows={5} />
              )}

              {!loadingComm && (
                <>
                  {/* Events */}
                  <div>
                    <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-text-primary">
                      <CalendarDays className="h-5 w-5 text-ink" />Upcoming Events
                    </h3>
                    {events.length === 0 ? (
                      <p className="text-text-secondary text-sm py-4">No upcoming events.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {events.map((ev: any) => (
                          <div
                            key={ev.id}
                            className="rounded-2lg border border-border-button-default bg-card hover: transition-all overflow-hidden"
                          >
                            <div className="flex gap-3">
                              {ev.imagePath && (
                                <img
                                  src={getPhotoUrl(ev.imagePath)}
                                  alt={ev.title}
                                  className="w-24 h-24 object-cover shrink-0"
                                />
                              )}
                              <div className="p-3 flex-1 min-w-0">
                                <p className="font-semibold text-sm truncate text-text-primary">{ev.title}</p>
                                <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1">
                                  <CalendarDays className="h-3 w-3" />{formatDate(ev.eventDate)}
                                </div>
                                {ev.eventVenue && (
                                  <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-0.5">
                                    <MapPin className="h-3 w-3" />
                                    <span className="truncate">{ev.eventVenue}</span>
                                  </div>
                                )}
                                <Badge
                                  variant="outline"
                                  className={`text-[14px] mt-1.5 font-medium ${
                                    ev.status === "Published"
                                      ? "border-status-lime-background bg-status-lime-background text-status-lime-text"
                                      : ev.status === "Expired"
                                      ? "border-status-rose-background bg-status-rose-background text-status-rose-text"
                                      : "border-border-button-default bg-background-secondary-default text-text-primary"
                                  }`}
                                >
                                  {ev.status}
                                </Badge>
                                <SendStatusBadges item={ev} />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Newsletters */}
                  <div>
                    <h3 className="text-base font-semibold mb-3 flex items-center gap-2 text-text-primary">
                      <Newspaper className="h-5 w-5 text-ink" />Newsletters
                    </h3>
                    {newsletters.length === 0 ? (
                      <p className="text-text-secondary text-sm py-4">No newsletters.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {newsletters.map((nl: any) => (
                          <div
                            key={nl.id}
                            className="rounded-2lg border border-border-button-default bg-card hover: transition-all p-4"
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-xl bg-azure/10 flex items-center justify-center shrink-0">
                                {nl.attachmentType === "file"
                                  ? <FileText className="h-5 w-5 text-ink" />
                                  : <ExternalLink className="h-5 w-5 text-ink" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-sm truncate text-text-primary">{nl.title}</p>
                                <p className="text-xs text-text-secondary mt-0.5">{formatDate(nl.publishDateTime)}</p>
                                <Badge
                                  variant="outline"
                                  className={`text-[14px] mt-1.5 font-medium ${
                                    nl.status === "Published"
                                      ? "border-status-lime-background bg-status-lime-background text-status-lime-text"
                                      : nl.status === "Expired"
                                      ? "border-status-rose-background bg-status-rose-background text-status-rose-text"
                                      : "border-border-button-default bg-background-secondary-default text-text-primary"
                                  }`}
                                >
                                  {nl.status}
                                </Badge>
                              </div>
                            </div>
                            {nl.attachmentType === "file" && nl.filePath && (
                              <a
                                href={getPhotoUrl(nl.filePath)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-ink underline mt-2 inline-block"
                              >
                                View PDF
                              </a>
                            )}
                            {nl.attachmentType === "link" && nl.linkUrl && (
                              <a
                                href={nl.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-ink underline mt-2 inline-block"
                              >
                                Open Link
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </TabsContent>

            {/* ── Projects Tab ────────────────────────────────────────── */}
            <TabsContent value="projects" className="mt-4 space-y-4">
              <div className="flex items-center gap-4 flex-wrap">
                {projectYears.length > 0 && (
                  <Select value={projectYearId} onValueChange={setProjectYearId}>
                    <SelectTrigger className="w-48 border-border-button-default bg-card focus:border-azure focus:ring-azure/20">
                      <SelectValue placeholder="Select year" />
                    </SelectTrigger>
                    <SelectContent>
                      {projectYears.map((y: any) => (
                        <SelectItem key={y.id} value={String(y.id)}>
                          {y.yearLabel}{y.isCurrent ? " (Current)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Select value={projectModuleFilter} onValueChange={setProjectModuleFilter}>
                  <SelectTrigger className="w-56 border-border-button-default bg-card focus:border-azure focus:ring-azure/20">
                    <SelectValue placeholder="Avenue of Service" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="community_service">Community Service</SelectItem>
                    <SelectItem value="vocational_service">Vocational Service</SelectItem>
                    <SelectItem value="international_service">International Service</SelectItem>
                    <SelectItem value="new_generation_service">New Generation Service</SelectItem>
                    <SelectItem value="public_image_initiative">Public Image Initiative</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {loadingProjects && (
                <ListSkeleton rows={5} />
              )}

              {!loadingProjects && projects.length === 0 && (
                <div className="text-center py-12 text-text-secondary">
                  <FolderKanban className="h-12 w-12 mx-auto mb-4 text-text-tertiary" />
                  <p>No projects found for this year.</p>
                </div>
              )}

              {!loadingProjects && projects.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {projects.map((p: any) => (
                    <div
                      key={p.id}
                      onClick={() => setDetailProjectId(p.id)}
                      className="rounded-2lg border border-border-button-default bg-card hover: hover:border-border-button-default transition-all overflow-hidden cursor-pointer"
                    >
                      {p.primaryPhoto && (
                        <img
                          src={getPhotoUrl(p.primaryPhoto)}
                          alt={p.title}
                          className="w-full h-36 object-cover"
                        />
                      )}
                      <div className="p-4 space-y-2">
                        <p className="font-semibold text-sm text-text-primary">{p.title}</p>
                        <div className="flex flex-wrap gap-1">
                          {p.moduleName && (
                            <Badge
                              variant="outline"
                              className="text-[14px] border-border-button-default bg-background-secondary-default text-text-primary"
                            >
                              {p.moduleName}
                            </Badge>
                          )}
                          {(p.areaOfFocusName || p.otherAreaOfFocus) && (
                            <Badge
                              variant="outline"
                              className="text-[14px] border-azure/20 bg-azure/5 text-ink"
                            >
                              {p.areaOfFocusName || p.otherAreaOfFocus}
                            </Badge>
                          )}
                        </div>
                        {p.projectDate && (
                          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                            <CalendarDays className="h-3 w-3" />{formatDate(p.projectDate)}
                          </div>
                        )}
                        {p.location && (
                          <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                            <MapPin className="h-3 w-3" />
                            <span className="truncate">{p.location}</span>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-3 text-xs text-text-secondary pt-1">
                          {p.directBeneficiaries > 0 && (
                            <span><strong className="text-text-primary">{p.directBeneficiaries}</strong> Beneficiaries</span>
                          )}
                          {p.manHours > 0 && (
                            <span><strong className="text-text-primary">{p.manHours}</strong> Man Hours</span>
                          )}
                          {p.rotariansInvolved > 0 && (
                            <span><strong className="text-text-primary">{p.rotariansInvolved}</strong> Rotarians</span>
                          )}
                          {p.projectCost > 0 && (
                            <span>
                              <strong className="text-text-primary">
                                {formatMoney(p.projectCost, p.currency)}
                              </strong>
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <p className="text-xs text-text-secondary line-clamp-2">{p.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </AgCard>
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
