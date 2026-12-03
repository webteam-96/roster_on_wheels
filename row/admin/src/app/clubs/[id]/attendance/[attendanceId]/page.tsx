"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { AttendanceDetail } from "@/types/attendance";
import { getClub, getAttendance } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { ButtonLink } from "@/components/base/buttons/button";
import { Avatar } from "@/components/base/avatar/avatar";
import { AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, RecordText, RecordLoading, RecordNotFound } from "../../recordParts";
import ErrorAlert from "@/components/ErrorAlert";

import ProtectedRoute from "@/components/ProtectedRoute";
import { Pencil } from "@/components/icons";

import { useFormat } from "@/hooks/useFormat";
import { useEventZone } from "@/hooks/useEventZone";


export default function AttendanceViewPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const attendanceId = Number(params.attendanceId);
  const { isSuperAdmin, isAdmin } = useAuth();
  const fmt = useFormat();
  const zone = useEventZone({ clubId });

  const [clubName, setClubName] = useState("");
  const [attendance, setAttendance] = useState<AttendanceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, att] = await Promise.all([
          getClub(clubId),
          getAttendance(clubId, attendanceId),
        ]);
        setClubName(club.clubName);
        setAttendance(att);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load attendance details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, attendanceId]);

  const back = `/clubs/${clubId}/attendance`;
  if (loading) return <ProtectedRoute><RecordLoading /></ProtectedRoute>;
  if (!attendance) {
    return (
      <ProtectedRoute>
        <RecordNotFound what="Attendance record" back={back} backLabel="Back to attendance" />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </ProtectedRoute>
    );
  }
  const a = attendance;
  const family = a.anns.length + a.annets.length;
  const guests = a.visitors.length + a.rotarians.length + a.delegates.length;
  const total = a.members.length + family + guests;
  const nameList = (names: { key: number; name: string }[], empty: string) => names.length === 0
    ? <p className="m-0 text-body-regular text-text-tertiary">{empty}</p>
    : (
      <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-2.5 p-0 sm:grid-cols-2">
        {names.map((n) => (
          <li key={n.key} className="flex min-w-0 items-center gap-2.5">
            <Avatar size="sm" initials={n.name.split(" ").map((w) => w[0]).slice(0, 2).join("")} />
            <span className="truncate text-body-medium text-text-primary">{n.name}</span>
          </li>
        ))}
      </ul>
    );
  const table = (label: string, cols: string[], rows: (string | null | undefined)[][], keys: number[], empty: string) => rows.length === 0
    ? <p className="m-0 text-body-regular text-text-tertiary">{empty}</p>
    : (
      <AgTable label={label}>
        <thead><tr>{cols.map((c) => <th key={c} className={agTh}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={keys[i]}>{r.map((c, j) => <td key={j} className={agTd}>{c || "-"}</td>)}</tr>)}</tbody>
      </AgTable>
    );

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5 pb-10">
        <RecordHero
          back={back}
          chips={<><HeroChip>Attendance</HeroChip><HeroChip>{fmt.eventDateTime(a.eventDateTime, zone)}</HeroChip></>}
          title={a.eventName}
          lead={clubName}
          action={canManage && <ButtonLink href={`/clubs/${clubId}/attendance/${attendanceId}/edit`} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>}
        >
          <HeroTile label="Members present" value={a.members.length} />
          <HeroTile label="Anns and Annets" value={family} sub={`${a.anns.length} anns, ${a.annets.length} annets`} />
          <HeroTile label="Guests" value={guests} sub={`${a.visitors.length} visitors, ${a.rotarians.length + a.delegates.length} Rotarians`} />
          <HeroTile label="Total present" value={total} />
        </RecordHero>

        <RecordSplit
          main={<>
            <RecordCard title="Members" hint={`${a.members.length} marked present`}>
              {nameList(a.members.map((m) => ({ key: m.id, name: m.memberName })), "No members recorded.")}
            </RecordCard>
            <RecordCard title="Visitors">
              {table("Visitors", ["Visitor name", "Invited by"], a.visitors.map((v) => [v.visitorName, v.invitedBy]), a.visitors.map((v) => v.id), "No visitors recorded.")}
            </RecordCard>
            <RecordCard title="Rotarians from other clubs">
              {table("Rotarians from other clubs", ["Rotarian name", "Club name"], a.rotarians.map((r) => [r.rotarianName, r.clubName]), a.rotarians.map((r) => r.id), "No Rotarians from other clubs recorded.")}
            </RecordCard>
            <RecordCard title="District delegates">
              {table("District delegates", ["Rotarian name", "District designation", "Club name"], a.delegates.map((d) => [d.rotarianName, d.districtDesignation, d.clubName]), a.delegates.map((d) => d.id), "No district delegates recorded.")}
            </RecordCard>
          </>}
          side={<>
            <RecordCard title="Details">
              <Facts items={[
                ["Event", a.eventName],
                ["Date and time", fmt.eventDateTime(a.eventDateTime, zone)],
                ["Meeting mode", a.meetingMode && ({ in_person: "In person", online: "Online", hybrid: "Hybrid" }[a.meetingMode] ?? a.meetingMode)],
                ["Meeting link", a.meetingLink && <a href={a.meetingLink} target="_blank" rel="noopener noreferrer" className="break-all text-text-primary underline underline-offset-2">{a.meetingLink}</a>],
                ["Club", clubName],
              ]} />
            </RecordCard>
            <RecordCard title="Description">
              <RecordText text={a.description} />
            </RecordCard>
            <RecordCard title="Anns" hint={`${a.anns.length} present`}>
              {nameList(a.anns.map((x) => ({ key: x.id, name: x.annName })), "No anns recorded.")}
            </RecordCard>
            <RecordCard title="Annets" hint={`${a.annets.length} present`}>
              {nameList(a.annets.map((x) => ({ key: x.id, name: x.annetName })), "No annets recorded.")}
            </RecordCard>
          </>}
        />

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
