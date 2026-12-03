"use client";

import { useState, useEffect, useCallback } from "react";
import { useFeature } from "@/contexts/BrandContext";
import { useParams } from "next/navigation";
import { getClubInfoForDistrict, getClubMembers, getClubMemberDetail, getBoardOfDirectors, getBoardYearsByClub, getUpcomingEvents, getNewsletters, getClubProjectsView, getClubProjectsAvailableYears, getPhotoUrl, getCurrentRotaryYear } from "@/services/api";
import { ClubMemberItem } from "@/types/club";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Users, Newspaper, FolderKanban, ChevronDown, ChevronUp, FileText, ExternalLink } from "@/components/icons";
import SendStatusBadges from "@/components/SendStatusBadges";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProjectDetailModal from "@/components/ProjectDetailModal";
import { formatMoney } from "@/lib/currency";

import { appLocale } from "@/lib/appFormat";
import { AgPage, AgCard, AgSectionHead } from "@/components/ag/AgUi";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
function formatTime(t: string | null) {
  if (!t) return "";
  return t.substring(0, 5);
}
const statusColor = (st: string): ChipColor => (st === "Published" ? "lime" : st === "Expired" ? "rose" : "neutral");
const AVENUES: [string, string][] = [["all", "All avenues"], ["community_service", "Community Service"], ["vocational_service", "Vocational Service"], ["international_service", "International Service"], ["new_generation_service", "New Generation Service"], ["public_image_initiative", "Public Image Initiative"]];
function formatDate(d: string | null) {
  if (!d) return "";
  try { return new Date(d).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" }); } catch { return d; }
}

export default function ClubDetailViewPage() {
  const params = useParams();
  const showBloodGroup = useFeature("member.bloodGroup");
  const districtId = Number(params.id);
  const clubId = Number(params.clubId);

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
  const [detailProjectId, setDetailProjectId] = useState<number | null>(null);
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

  // Fetch members
  const fetchMembers = useCallback(async (page: number = 1) => {
    setLoadingMembers(true);
    try {
      const result = await getClubMembers(clubId, page, 50);
      setMembers(result.items || []);
      setMemberTotal(result.totalCount || 0);
    } catch {}
    finally { setLoadingMembers(false); }
  }, [clubId]);

  // Fetch BOD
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
  }, [activeTab, memberFilter]);

  useEffect(() => {
    if (bodYearId && memberFilter === "bod") fetchBod(Number(bodYearId));
  }, [bodYearId]);

  // Fetch communication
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
  }, [activeTab]);

  // Fetch projects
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
  }, [activeTab]);

  useEffect(() => {
    if (projectYearId) {
      setLoadingProjects(true);
      getClubProjectsView(districtId, clubId, Number(projectYearId), projectModuleFilter)
        .then((data: any[]) => setProjects(data))
        .catch(() => {})
        .finally(() => setLoadingProjects(false));
    }
  }, [projectYearId, projectModuleFilter]);

  // Expand member detail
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
      <AgPage><ListSkeleton /></AgPage>
    </ProtectedRoute>
  );

  if (!club) return (
    <ProtectedRoute>
      <AgPage><EmptyCard title="Club not found" text="It may have been removed from this district." action={<AgButtonLink href={`/districts/${districtId}/clubs?view=module`} size="small">Back to clubs</AgButtonLink>} /></AgPage>
    </ProtectedRoute>
  );

  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          chips={<><HeroChip>District {club.districtNumber}</HeroChip>{club.zoneName && <HeroChip>{club.zoneName}</HeroChip>}<HeroChip dot={club.isActive ? "#4ADE80" : "#FECDD3"}>{club.isActive ? "Active" : "Inactive"}</HeroChip></>}
          title={club.clubName}
          lead={[club.meetingDay && `Meets ${club.meetingDay}${club.meetingFromTime ? `, ${formatTime(club.meetingFromTime)}${club.meetingToTime ? ` - ${formatTime(club.meetingToTime)}` : ""}` : ""}`, [club.city, club.state].filter(Boolean).join(", ")].filter(Boolean).join(". ") || "Club profile, members, communication and projects."}
          action={<AgButtonLink href={`/districts/${districtId}/clubs?view=module`} variant="secondary" size="small">Back</AgButtonLink>}
        >
          <HeroTile label="Rotarians" value={String(club.totalMembers ?? 0)} sub="members on the roll" />
          <HeroTile label="Rotary ID" value={club.clubRotaryId || "–"} sub="club number" />
          <HeroTile label="Chartered" value={club.clubCharterDate ? formatDate(club.clubCharterDate) : "–"} sub="charter date" />
        </AgHero>

        {(club.meetingAddress || club.clubWebsite || club.pincode || club.clubLogoPath) && (
          <AgCard>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {club.clubLogoPath && <img src={getPhotoUrl(club.clubLogoPath)} alt={club.clubName} className="h-16 w-16 shrink-0 rounded-xl border border-separator-border object-cover" />}
              <dl className="m-0 grid flex-1 gap-x-6 gap-y-3 text-body-medium sm:grid-cols-3">
                {club.meetingAddress && <div className="sm:col-span-2"><dt className="text-text-tertiary">Venue</dt><dd className="m-0 text-text-primary">{club.meetingAddress}</dd></div>}
                {(club.city || club.state) && <div><dt className="text-text-tertiary">City</dt><dd className="m-0 text-text-primary">{[club.city, club.state].filter(Boolean).join(", ")}{club.pincode ? ` - ${club.pincode}` : ""}</dd></div>}
                {club.clubWebsite && <div><dt className="text-text-tertiary">Website</dt><dd className="m-0 truncate"><a href={club.clubWebsite.startsWith("http") ? club.clubWebsite : `https://${club.clubWebsite}`} target="_blank" rel="noopener noreferrer" className="text-accent-700 underline">{club.clubWebsite}</a></dd></div>}
              </dl>
            </div>
          </AgCard>
        )}

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-2lg border border-border-button-default bg-background-primary-default p-1">
            <TabsTrigger value="members" className="px-3 py-2 data-[state=active]:bg-background-secondary-default data-[state=active]:text-text-primary"><Users className="h-4 w-4 mr-2" />Rotarians & BOD</TabsTrigger>
            <TabsTrigger value="communication" className="px-3 py-2 data-[state=active]:bg-background-secondary-default data-[state=active]:text-text-primary"><Newspaper className="h-4 w-4 mr-2" />Communication</TabsTrigger>
            <TabsTrigger value="projects" className="px-3 py-2 data-[state=active]:bg-background-secondary-default data-[state=active]:text-text-primary"><FolderKanban className="h-4 w-4 mr-2" />Projects</TabsTrigger>
          </TabsList>

          {/* ── Members Tab ── */}
          <TabsContent value="members" className="mt-4">
            <AgTabSwap>
            <AgCard padded={false}>
              <div className="flex flex-col gap-3 px-4 pt-5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <h2 className="m-0 text-headline-semibold text-text-primary">{memberFilter === "rotarians" ? "Rotarians" : "Board of directors"}</h2>
                  <p className="m-0 mt-1 text-body-regular text-text-secondary">{memberFilter === "rotarians" ? `${memberTotal || members.length} members. Open a row for contact and business details.` : "The board for the selected Rotary year."}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl aria-label="Show" selectedKeys={[memberFilter]} onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "rotarians" || k === "bod") setMemberFilter(k); }}>
                    <SegmentedControlItem id="rotarians">All Rotarians</SegmentedControlItem>
                    <SegmentedControlItem id="bod">Board of Directors</SegmentedControlItem>
                  </SegmentedControl>
                  {memberFilter === "bod" && bodYears.length > 0 && (
                    <BSelect aria-label="Year" size="sm" className="w-40" selectedKey={bodYearId || null} onSelectionChange={(k) => k != null && setBodYearId(String(k))}>
                      {bodYears.map((y: any) => <BSelectItem key={y.yearId || y.id} id={String(y.yearId || y.id)}>{`${y.yearLabel}${y.isCurrent ? " (current)" : ""}`}</BSelectItem>)}
                    </BSelect>
                  )}
                </div>
              </div>

              {loadingMembers && memberFilter === "rotarians" && <div className="p-4 sm:p-6"><ListSkeleton rows={4} /></div>}

              {/* Rotarians list */}
              {memberFilter === "rotarians" && !loadingMembers && (
                members.length === 0 ? (
                  <p className="m-0 mt-4 border-t border-separator-border px-4 py-10 text-center text-body-regular text-text-secondary sm:px-6">No Rotarians on this club&apos;s roll yet.</p>
                ) : (
                  <ul className="m-0 mt-4 list-none divide-y divide-separator-border border-t border-separator-border p-0">
                    {members.map((m) => {
                      const open = expandedMemberId === m.id, d = memberDetails[m.id];
                      return (
                        <li key={m.id}>
                          <button type="button" aria-expanded={open} onClick={() => toggleMemberDetail(m.id)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-background-primary-hover sm:px-6">
                            <Avatar size="lg" src={m.profilePhotoPath ? getPhotoUrl(m.profilePhotoPath) : undefined} alt={m.memberName} initials={m.memberName?.charAt(0)} color="blue" />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-body-semibold text-text-primary">{m.memberName}</span>
                                {(m.roles || []).map((r) => <Chip key={r} color="blue">{r}</Chip>)}
                              </span>
                              <span className="block text-caption-1-medium text-text-secondary tabular-nums">{m.primaryMobileNumber || "No mobile"}</span>
                            </span>
                            {open ? <ChevronUp className="h-4 w-4 text-text-tertiary" /> : <ChevronDown className="h-4 w-4 text-text-tertiary" />}
                          </button>
                          {open && (
                            <div className="bg-background-secondary-default px-4 py-4 sm:px-6 sm:ps-[72px]">
                              {loadingDetail === m.id ? <ListSkeleton rows={2} /> : d ? (
                                <dl className="m-0 grid gap-x-6 gap-y-3 text-body-medium sm:grid-cols-2 lg:grid-cols-3">
                                  {[
                                    ["Email", d.emailId], ["Business", d.businessName], ["Designation", d.designation],
                                    ["Classification", d.classificationProfession], ["Rotary ID", d.rotaryId],
                                    ["Blood group", showBloodGroup ? d.bloodGroup : null], ["Business phone", d.businessPhone],
                                    ["Business city", d.businessCity ? [d.businessCity, d.businessState].filter(Boolean).join(", ") : null],
                                  ].filter(([, v]) => v).map(([k, v]) => (
                                    <div key={k} className="min-w-0"><dt className="text-caption-1-medium text-text-tertiary">{k}</dt><dd className="m-0 wrap-break-word text-text-primary">{v}</dd></div>
                                  ))}
                                </dl>
                              ) : <p className="m-0 text-body-regular text-text-secondary">No additional details.</p>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
              {memberFilter === "rotarians" && !loadingMembers && memberTotal > 50 && members.length >= 50 && (
                <div className="flex justify-center border-t border-separator-border p-4">
                  <BButton variant="secondary" size="small" onClick={() => { setMemberPage(p => p + 1); fetchMembers(memberPage + 1); }}>Load more</BButton>
                </div>
              )}

              {/* BOD list */}
              {memberFilter === "bod" && (
                bodMembers.length === 0 ? (
                  <p className="m-0 mt-4 border-t border-separator-border px-4 py-10 text-center text-body-regular text-text-secondary sm:px-6">No board of directors saved for this year.</p>
                ) : (
                  <ul className="m-0 mt-4 grid list-none gap-px border-t border-separator-border bg-separator-border p-0 sm:grid-cols-2 lg:grid-cols-3">
                    {bodMembers.map((b: any) => (
                      <li key={b.id} className="flex items-center gap-3 bg-background-primary-default px-4 py-3 sm:px-6">
                        <Avatar size="lg" src={b.profilePhotoPath ? getPhotoUrl(b.profilePhotoPath) : undefined} alt={b.memberName} initials={b.memberName?.charAt(0)} color="blue" />
                        <span className="min-w-0">
                          <span className="block truncate text-body-semibold text-text-primary">{b.memberName}</span>
                          <span className="block truncate text-caption-1-medium text-text-secondary">{b.designationName}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )
              )}
              <div className="h-2" />
            </AgCard>
            </AgTabSwap>
          </TabsContent>

          {/* ── Communication Tab ── */}
          <TabsContent value="communication" className="mt-4">
            <AgTabSwap>
            {loadingComm ? <ListSkeleton rows={4} /> : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <AgCard className="lg:col-span-7">
                  <AgSectionHead title="Upcoming events" hint={events.length ? `${events.length} on the club calendar` : undefined} />
                  {events.length === 0 ? (
                    <p className="m-0 py-6 text-body-regular text-text-secondary">No upcoming events. Events the club adds in its admin show here.</p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col divide-y divide-separator-border p-0">
                      {events.map((ev: any) => {
                        const dt = ev.eventDate ? new Date(ev.eventDate) : null;
                        return (
                          <li key={ev.id} className="flex items-start gap-4 py-3">
                            <div className="flex w-14 shrink-0 flex-col items-center rounded-lg border border-separator-border py-1.5">
                              <span className="text-caption-1-medium uppercase text-text-tertiary">{dt ? dt.toLocaleDateString(appLocale(), { month: "short" }) : "–"}</span>
                              <span className="text-title-3-medium text-text-primary tabular-nums">{dt ? dt.getDate() : ""}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="m-0 truncate text-body-semibold text-text-primary">{ev.title}</p>
                              <p className="m-0 mt-0.5 truncate text-caption-1-medium text-text-secondary">{[formatDate(ev.eventDate), ev.eventVenue].filter(Boolean).join(". ")}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><Chip color={statusColor(ev.status)}>{ev.status}</Chip><SendStatusBadges item={ev} /></div>
                            </div>
                            {ev.imagePath && <img src={getPhotoUrl(ev.imagePath)} alt="" className="hidden h-14 w-20 shrink-0 rounded-lg object-cover sm:block" />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </AgCard>
                <AgCard className="lg:col-span-5">
                  <AgSectionHead title="Newsletters" hint={newsletters.length ? `${newsletters.length} this Rotary year` : undefined} />
                  {newsletters.length === 0 ? (
                    <p className="m-0 py-6 text-body-regular text-text-secondary">No newsletters this Rotary year.</p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col divide-y divide-separator-border p-0">
                      {newsletters.map((nl: any) => (
                        <li key={nl.id} className="flex items-center gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="m-0 truncate text-body-semibold text-text-primary">{nl.title}</p>
                            <p className="m-0 mt-0.5 flex flex-wrap items-center gap-2 text-caption-1-medium text-text-secondary"><span className="tabular-nums">{formatDate(nl.publishDateTime)}</span><Chip color={statusColor(nl.status)}>{nl.status}</Chip></p>
                          </div>
                          {nl.attachmentType === "file" && nl.filePath && <BButtonLink href={getPhotoUrl(nl.filePath)} target="_blank" rel="noopener noreferrer" variant="ghost" size="xs" leadingIcon={FileText}>PDF</BButtonLink>}
                          {nl.attachmentType === "link" && nl.linkUrl && <BButtonLink href={nl.linkUrl} target="_blank" rel="noopener noreferrer" variant="ghost" size="xs" leadingIcon={ExternalLink}>Open</BButtonLink>}
                        </li>
                      ))}
                    </ul>
                  )}
                </AgCard>
              </div>
            )}
            </AgTabSwap>
          </TabsContent>

          {/* ── Projects Tab ── */}
          <TabsContent value="projects" className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:flex-wrap sm:items-center">
              {projectYears.length > 0 && (
                <BSelect aria-label="Rotary year" className="w-full sm:w-48" selectedKey={projectYearId || null} onSelectionChange={(k) => k != null && setProjectYearId(String(k))}>
                  {projectYears.map((y: any) => <BSelectItem key={y.id} id={String(y.id)}>{`${y.yearLabel}${y.isCurrent ? " (current)" : ""}`}</BSelectItem>)}
                </BSelect>
              )}
              <BSelect aria-label="Avenue of service" className="w-full sm:w-60" selectedKey={projectModuleFilter} onSelectionChange={(k) => k != null && setProjectModuleFilter(String(k))}>
                {AVENUES.map(([id, label]) => <BSelectItem key={id} id={id}>{label}</BSelectItem>)}
              </BSelect>
              {!loadingProjects && projects.length > 0 && <span className="text-body-regular text-text-secondary sm:ms-auto">{projects.length} {projects.length === 1 ? "project" : "projects"}</span>}
            </div>

            <AgTabSwap id={`${projectYearId}-${projectModuleFilter}-${loadingProjects ? "l" : "d"}`}>
            {loadingProjects ? <ListSkeleton rows={4} /> : projects.length === 0 ? (
              <EmptyCard title="No projects for this year and avenue" text="Projects the club reports under this avenue of service show here. Try another year or All avenues." />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.map((p: any) => (
                  <button key={p.id} type="button" onClick={() => setDetailProjectId(p.id)}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2lg border border-border-button-default bg-background-primary-default text-start hover:border-border-focus-ring">
                    {p.primaryPhoto && <img src={getPhotoUrl(p.primaryPhoto)} alt="" className="h-36 w-full object-cover" />}
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex flex-wrap gap-1.5">
                        {p.moduleName && <Chip color="blue">{p.moduleName}</Chip>}
                        {(p.areaOfFocusName || p.otherAreaOfFocus) && <Chip color="neutral">{p.areaOfFocusName || p.otherAreaOfFocus}</Chip>}
                      </div>
                      <p className="m-0 text-body-semibold text-text-primary">{p.title}</p>
                      <p className="m-0 text-caption-1-medium text-text-secondary">{[formatDate(p.projectDate), p.location].filter(Boolean).join(". ")}</p>
                      {p.description && <p className="m-0 line-clamp-2 text-caption-1-medium text-text-secondary">{p.description}</p>}
                      <dl className="m-0 mt-auto grid grid-cols-2 gap-2 border-t border-separator-border pt-3 sm:grid-cols-4">
                        {[["Beneficiaries", p.directBeneficiaries > 0 ? p.directBeneficiaries.toLocaleString() : "–"], ["Hours", p.manHours > 0 ? p.manHours.toLocaleString() : "–"], ["Rotarians", p.rotariansInvolved > 0 ? String(p.rotariansInvolved) : "–"], ["Cost", p.projectCost > 0 ? formatMoney(p.projectCost, p.currency) : "–"]].map(([k, v]) => (
                          <div key={k} className="min-w-0"><dt className="text-caption-1-medium text-text-tertiary">{k}</dt><dd className="m-0 truncate text-body-semibold tabular-nums text-text-primary">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                  </button>
                ))}
              </div>
            )}
            </AgTabSwap>
          </TabsContent>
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
