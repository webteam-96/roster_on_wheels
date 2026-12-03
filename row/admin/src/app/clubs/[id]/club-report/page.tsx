"use client";

import { useState, useEffect } from "react";
import { useFeature } from "@/contexts/BrandContext";
import { useParams, useSearchParams } from "next/navigation";
import { getClubReport, getClubReportAvailableYears } from "@/services/api";
import { exportToCSV } from "@/utils/csvExport";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiDownloadLine } from "@remixicon/react";
import { AG, AgCard, AgProgress, AgSectionHead, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaTableCard, SaToolbar, SaYearSelect } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import { ListPageSkeleton } from "@/components/row/AppKit";

function ReportSection({ title, count, onExport }: { title: string; count: number; onExport: () => void }) {
  const hasData = count > 0;
  return (
    <tr>
      <td className={agTd}><span className={hasData ? "text-body-semibold text-text-primary" : "text-body-medium text-text-tertiary"}>{title}</span></td>
      <td className={cx(agTd, "text-end tabular-nums")}>{count}</td>
      <td className={agTd}>
        <div className="flex justify-end">
          <IconButton size="small" icon={RiDownloadLine} aria-label={`Download ${title}`} onClick={onExport} disabled={!hasData} />
        </div>
      </td>
    </tr>
  );
}

export default function ClubReportPage() {
  const params = useParams();
  const showBloodGroup = useFeature("member.bloodGroup");
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const urlYearId = searchParams.get("yearId");

  const [years, setYears] = useState<any[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const yrs = await getClubReportAvailableYears(clubId);
        setYears(yrs || []);
        if (urlYearId) setSelectedYearId(urlYearId);
        else if (yrs.length > 0) {
          const cur = yrs.find((y: any) => y.isCurrent);
          setSelectedYearId(String(cur?.id || yrs[0].id));
        }
      } catch { setErrorMessage("Failed to load years."); }
      finally { setLoading(false); }
    })();
  }, [clubId, urlYearId]);

  useEffect(() => {
    if (!selectedYearId) return;
    (async () => {
      setReportLoading(true);
      try {
        const data = await getClubReport(clubId, Number(selectedYearId));
        setReport(data);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || "Failed to load report.");
      } finally { setReportLoading(false); }
    })();
  }, [clubId, selectedYearId]);

  const yearLabel = years.find((y: any) => String(y.id) === selectedYearId)?.yearLabel || "";
  const clubName = report?.club?.clubName || "";

  const exportSection = (data: any[], sectionName: string, columns: { key: string; label: string; width?: number; hyperlink?: boolean; linkText?: string; numeric?: boolean }[]) => {
    if (!data || data.length === 0) return;
    exportToCSV(data, `${clubName}_${sectionName.replace(/\s+/g, "_")}`, columns, {
      title: `${sectionName} | ${clubName}`,
      subtitle: `Rotary Year: ${yearLabel}`,
    });
    setSuccessMessage(`${sectionName} exported.`);
  };

  const activity = report ? [
    { label: "Projects", value: Number(report.summary.totalProjects) || 0 },
    { label: "Meetings", value: Number(report.summary.totalMeetings) || 0 },
    { label: "Announcements", value: Number(report.summary.totalAnnouncements) || 0 },
    { label: "Events", value: Number(report.summary.totalEvents) || 0 },
    { label: "Newsletters", value: Number(report.summary.totalNewsletters) || 0 },
    { label: "Documents", value: Number(report.summary.totalDocuments) || 0 },
  ].sort((x, y) => y.value - x.value) : [];
  const activityMax = Math.max(0, ...activity.map((a) => a.value));

  if (loading) return <ProtectedRoute><div className="flex justify-center py-20"><ListPageSkeleton /></div></ProtectedRoute>;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{yearLabel && <HeroChip dot={AG.gold}>RY {yearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip></>}
          title="Club Report"
          lead="Everything the club recorded in the year, with a spreadsheet download for each part."
        >
          <HeroTile label="Projects" value={report ? report.summary.totalProjects : "-"} sub="All service avenues" />
          <HeroTile label="Meetings" value={report ? report.summary.totalMeetings : "-"} sub={report ? `${report.summary.avgAttendancePercent}% average attendance` : undefined} />
          <HeroTile label="Active members" value={report ? report.summary.activeMembers : "-"} sub={report ? `${report.summary.bodCount} on the board` : undefined} />
          <HeroTile label="TRF giving (USD)" value={report ? `$${Number(report.summary.totalTrfAmount).toLocaleString("en-US")}` : "-"} sub={report ? `${report.summary.totalTrfContributions} contributions` : undefined} />
        </AgHero>

        {years.length > 0 && (
          <SaToolbar>
            <SaYearSelect years={years} value={selectedYearId ? Number(selectedYearId) : null} onChange={(id) => setSelectedYearId(String(id))} />
          </SaToolbar>
        )}

        {reportLoading ? (
          <ListPageSkeleton />
        ) : !report ? (
          <SaEmpty title="No report data available" body="The report for this year could not be built. Pick another Rotary year above, or check that the club has recorded activity." />
        ) : (
          <>
            <div className="grid items-start gap-5 lg:grid-cols-3">
              <AgCard>
                <AgSectionHead title="Activity mix" hint={`Records in ${yearLabel}`} />
                <div className="flex flex-col gap-4">
                  {activity.map((a) => (
                    <div key={a.label} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-body-medium text-text-primary">{a.label}</span>
                        <span className="text-body-semibold tabular-nums text-text-primary">{a.value}</span>
                      </div>
                      <AgProgress label={`${a.label}: ${a.value}`} value={activityMax ? Math.round((a.value / activityMax) * 100) : 0} />
                    </div>
                  ))}
                </div>
              </AgCard>
              <div className="min-w-0 lg:col-span-2">
                <SaTableCard title="Downloads" hint="One spreadsheet per part of the report" label="Report downloads">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Section</th>
                      <th scope="col" className={cx(agTh, "text-end")}>Records</th>
                      <th scope="col" className={agTh}><span className="sr-only">Download</span></th>
                    </tr>
                  </thead>
                  <tbody>
            {/* Projects grouped by module — Club Service has no Area of Focus, omit that column. */}
            {Object.entries(report.projectsByModule || {}).map(([moduleKey, projects]: any) => {
              const moduleName = projects[0]?.moduleName || moduleKey;
              const isClubService = moduleKey === "club_service";
              const projectCols = isClubService
                ? [
                    { key: "title", label: "Title", width: 25 }, { key: "projectDate", label: "Date", width: 15 },
                    { key: "location", label: "Location", width: 20 }, { key: "projectCost", label: "Cost", width: 12, numeric: true },
                    { key: "directBeneficiaries", label: "Beneficiaries", width: 14, numeric: true }, { key: "manHours", label: "Man Hours", width: 12, numeric: true },
                    { key: "funding", label: "Funding", width: 15 },
                    { key: "publicPhotoUrl", label: "Photos", width: 12, hyperlink: true, linkText: "Photos" },
                  ]
                : [
                    { key: "title", label: "Title", width: 25 }, { key: "projectDate", label: "Date", width: 15 },
                    { key: "areaOfFocus", label: "Area of Focus", width: 20 },
                    { key: "location", label: "Location", width: 20 }, { key: "projectCost", label: "Cost", width: 12, numeric: true },
                    { key: "directBeneficiaries", label: "Beneficiaries", width: 14, numeric: true }, { key: "manHours", label: "Man Hours", width: 12, numeric: true },
                    { key: "funding", label: "Funding", width: 15 },
                    { key: "publicPhotoUrl", label: "Photos", width: 12, hyperlink: true, linkText: "Photos" },
                  ];
              return (
                <ReportSection
                  key={moduleKey}
                  title={moduleName}
                 
                  count={projects.length}
                  onExport={() => exportSection(projects, moduleName, projectCols)}
                />
              );
            })}

            <ReportSection title="Announcements" count={report.announcements?.length || 0}
              onExport={() => exportSection(report.announcements, "Announcements", [
                { key: "title", label: "Title", width: 25 }, { key: "description", label: "Description", width: 30 },
                { key: "imagePath", label: "Image", width: 14, hyperlink: true, linkText: "Image" },
                { key: "publishDate", label: "Publish Date", width: 18 }, { key: "expiryDate", label: "Expiry Date", width: 18 },
                { key: "status", label: "Status", width: 14 },
              ])} />

            <ReportSection title="Upcoming Events" count={report.events?.length || 0}
              onExport={() => exportSection(report.events, "Upcoming_Events", [
                { key: "title", label: "Title", width: 25 }, { key: "description", label: "Description", width: 30 },
                { key: "eventDate", label: "Event Date", width: 18 }, { key: "eventVenue", label: "Venue", width: 20 },
                { key: "imagePath", label: "Image", width: 14, hyperlink: true, linkText: "Image" },
                { key: "registrationLink", label: "Registration", width: 14, hyperlink: true, linkText: "Link" },
                { key: "publishDate", label: "Publish Date", width: 18 }, { key: "status", label: "Status", width: 14 },
              ])} />

            <ReportSection title="Newsletters" count={report.newsletters?.length || 0}
              onExport={() => exportSection(report.newsletters, "Newsletters", [
                { key: "title", label: "Title", width: 25 }, { key: "publishDate", label: "Publish Date", width: 18 },
                { key: "expiryDate", label: "Expiry", width: 18 }, { key: "attachmentType", label: "Type", width: 12 },
                { key: "status", label: "Status", width: 14 },
              ])} />

            <ReportSection title="Documents" count={report.documents?.length || 0}
              onExport={() => exportSection(report.documents, "Documents", [
                { key: "title", label: "Title", width: 25 }, { key: "accessType", label: "Access", width: 14 },
                { key: "publishDate", label: "Publish", width: 18 }, { key: "expiryDate", label: "Expiry", width: 18 },
              ])} />

            <ReportSection title="Attendance" count={report.attendance?.length || 0}
              onExport={() => exportSection(report.attendance, "Attendance", [
                { key: "eventName", label: "Event", width: 25 }, { key: "eventDateTime", label: "Date", width: 18 },
                { key: "membersPresent", label: "Members Present", width: 16, numeric: true }, { key: "visitors", label: "Visitors", width: 10, numeric: true },
                { key: "rotarians", label: "Rotarians", width: 10, numeric: true }, { key: "totalMembers", label: "Total Active", width: 12, numeric: true },
                { key: "attendancePercent", label: "Attendance %", width: 14, numeric: true },
              ])} />

            <ReportSection title="Board of Directors" count={report.bod?.length || 0}
              onExport={() => exportSection(report.bod, "Board_of_Directors", [
                { key: "designation", label: "Designation", width: 25 }, { key: "memberName", label: "Name", width: 25 },
                { key: "mobile", label: "Mobile", width: 15 }, { key: "email", label: "Email", width: 25 },
              ])} />

            <ReportSection title="Active Members" count={report.members?.length || 0}
              onExport={() => exportSection(report.members, "Members", [
                { key: "memberName", label: "Name", width: 25 }, { key: "mobile", label: "Mobile", width: 15 },
                { key: "email", label: "Email", width: 25 }, { key: "rotaryId", label: "Rotary ID", width: 15 },
                { key: "joinedDate", label: "Joined", width: 15 }, ...(showBloodGroup ? [{ key: "bloodGroup", label: "Blood Group", width: 12 }] : []), { key: "tshirtSize", label: "T-Shirt Size", width: 12 },
              ])} />

            <ReportSection title="TRF Contributions" count={report.trf?.length || 0}
              onExport={() => exportSection(report.trf, "TRF_Contributions", [
                { key: "donorName", label: "Donor", width: 25 }, { key: "fundName", label: "Fund", width: 20 },
                { key: "fundType", label: "Type", width: 15 }, { key: "amountUsd", label: "Amount (USD)", width: 15, numeric: true },
                { key: "trfDate", label: "Date", width: 18 },
              ])} />
                  </tbody>
                </SaTableCard>
              </div>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
