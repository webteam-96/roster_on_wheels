"use client";

// One AG-design detail view for every avenue record (club service meetings, community / vocational / international /
// new generation service projects, public image initiatives). Shows only the fields the record has.
import type { ReactNode } from "react";
import type { ProjectDetail } from "@/types/project";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { AgProgress } from "@/components/ag/AgUi";
import { Pencil } from "@/components/icons";
import { formatMoney } from "@/lib/currency";
import { appLocale } from "@/lib/appFormat";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, RecordText, PhotoGrid, FileLink, API_BASE, fmtDate } from "./recordParts";

const MEETING_TYPE_LABELS: Record<string, string> = { regular: "Regular", fellowship: "Fellowship", bod: "BOD", assembly: "Assembly", trust: "Trust" };

export default function ProjectRecordView({ project: p, clubName, avenue, back, editHref, focusLabel = "Area of focus", showType = false }: {
  project: ProjectDetail; clubName: string; avenue: string; back: string; editHref?: string | null; focusLabel?: string; showType?: boolean;
}) {
  const loc = appLocale();
  const num = (v: number | null | undefined) => (v == null ? null : v.toLocaleString(loc));
  const money = (v: number | null | undefined) => (v == null ? null : formatMoney(v, p.currency));
  const isMeeting = !!p.meetingType;
  const focus = p.otherAreaOfFocus ? `Others: ${p.otherAreaOfFocus}` : p.areaOfFocusName;
  const typeLabel = p.projectType === "one_time" ? "One time" : "Ongoing / repeat";
  const people = (p.rotariansInvolved ?? 0) + (p.rotaractorsInvolved ?? 0) + (p.rccInvolved ?? 0);

  // 3-4 figures this record actually has.
  const tiles: ReactNode[] = isMeeting
    ? [
        <HeroTile key="d" label="Date" value={fmtDate(p.projectDate, loc) || "-"} />,
        <HeroTile key="t" label="Meeting type" value={MEETING_TYPE_LABELS[p.meetingType || ""] || p.meetingType} />,
        <HeroTile key="a" label="Attendance" value={num(p.attendance) ?? "-"} />,
        <HeroTile key="p" label="Attendance rate" value={p.attendancePercentage != null ? `${Math.min(100, p.attendancePercentage)}%` : "-"} />,
      ]
    : [
        <HeroTile key="d" label="Date" value={fmtDate(p.projectDate, loc) || "-"} />,
        <HeroTile key="c" label="Project cost" value={money(p.projectCost) ?? "-"} sub={p.fundingName || undefined} />,
        <HeroTile key="b" label="Beneficiaries" value={num(p.directBeneficiaries) ?? "-"} />,
        <HeroTile key="h" label="Man hours" value={num(p.manHours) ?? "-"} sub={people ? `${people.toLocaleString(loc)} people involved` : undefined} />,
      ];

  const grant = p.amountSanctioned != null && p.amountSanctioned > 0;

  return (
    <div className="flex flex-col gap-5 pb-10">
      <RecordHero
        back={back}
        chips={<>
          <HeroChip>{avenue}</HeroChip>
          {p.yearLabel && <HeroChip>RY {p.yearLabel}</HeroChip>}
          {showType && <HeroChip>{typeLabel}</HeroChip>}
          {!p.isActive && <Chip variant="bold" color="rose">Inactive</Chip>}
        </>}
        title={p.title}
        lead={clubName}
        action={editHref && <ButtonLink href={editHref} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>}
      >
        {tiles}
      </RecordHero>

      <RecordSplit
        main={<>
          <RecordCard title="About">
            <RecordText text={p.description} />
          </RecordCard>
          {grant && (
            <RecordCard title="Grant money" hint={p.globalGrantNumber ? `Global grant ${p.globalGrantNumber}` : undefined}>
              <div className="flex flex-col gap-4">
                {([["Received", p.amountReceived, "blue"], ["Spent", p.amountSpent, "gold"]] as const).map(([label, v, tone]) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-body-medium">
                      <span className="text-text-secondary">{label}</span>
                      <span className="tabular-nums text-text-primary">{money(v ?? 0)} of {money(p.amountSanctioned)}</span>
                    </div>
                    <AgProgress label={`${label} of sanctioned amount`} value={((v ?? 0) / p.amountSanctioned!) * 100} tone={tone} />
                  </div>
                ))}
              </div>
            </RecordCard>
          )}
          {!isMeeting && (
            <RecordCard title="Money and impact">
              <Facts cols={2} items={[
                ["Project cost", money(p.projectCost)],
                ["Funding", p.fundingName],
                ["Global grant number", p.globalGrantNumber],
                ["Amount sanctioned", money(p.amountSanctioned)],
                ["Amount received", money(p.amountReceived)],
                ["Amount spent till date", money(p.amountSpent)],
                ["Host clubs / districts", p.hostClubsDistricts],
                ["Global partner clubs / districts", p.globalPartnerClubsDistricts],
                ["CSR company", p.csrCompanyName],
                ["Direct beneficiaries", num(p.directBeneficiaries)],
                ["Man hours", num(p.manHours)],
                ["Rotarians involved", num(p.rotariansInvolved)],
                ["Rotaractors involved", num(p.rotaractorsInvolved)],
                ["RCC involved", num(p.rccInvolved)],
              ]} />
            </RecordCard>
          )}
          <RecordCard title="Photos" hint={p.photos?.length ? `${p.photos.length} uploaded` : undefined}>
            {p.photos?.length
              ? <PhotoGrid photos={p.photos.map((ph) => ({ key: ph.id, src: `${API_BASE}${ph.imagePath}`, alt: ph.description || `${avenue} photo`, caption: ph.description, primary: ph.isPrimary }))} />
              : <p className="m-0 text-body-regular text-text-tertiary">No photos were uploaded for this record.</p>}
          </RecordCard>
        </>}
        side={<>
          <RecordCard title="Details">
            <Facts items={[
              ["Date", fmtDate(p.projectDate, loc)],
              ["Meeting type", isMeeting ? MEETING_TYPE_LABELS[p.meetingType || ""] || p.meetingType : null],
              ["Project type", showType ? typeLabel : null],
              ["Ongoing / repeat title", showType ? p.ongoingGroupTitle : null],
              ["Joint project", showType ? (p.isJointProject ? "Yes" : "No") : null],
              ["Co-host", p.isJointProject ? p.coHostName : null],
              ["Club role", p.isJointProject && p.clubRole ? (p.clubRole === "lead" ? "Lead club" : "Co-host club") : null],
              ["Location", p.location],
              [focusLabel, focus],
              ["Email to members", p.sendEmail ? "Sent" : null],
            ]} />
          </RecordCard>
          {(p.agendaDocument || p.minutesDocument) && (
            <RecordCard title="Documents">
              <div className="flex flex-col gap-2">
                {p.agendaDocument && <FileLink href={`${API_BASE}${p.agendaDocument}`} label="Agenda" sub="Opens in a new tab" />}
                {p.minutesDocument && <FileLink href={`${API_BASE}${p.minutesDocument}`} label="Minutes of meeting" sub="Opens in a new tab" />}
              </div>
            </RecordCard>
          )}
        </>}
      />
    </div>
  );
}
