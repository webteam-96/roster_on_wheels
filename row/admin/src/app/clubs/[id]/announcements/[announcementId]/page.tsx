"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { AnnouncementDetail } from "@/types/announcement";
import { getClub, getAnnouncement } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, RecordText, YesNo, RecordLoading, RecordNotFound, API_BASE, fmtDate, fmtDateTime } from "../../recordParts";
import ErrorAlert from "@/components/ErrorAlert";

import ProtectedRoute from "@/components/ProtectedRoute";
import { Pencil } from "@/components/icons";

import { appLocale } from "@/lib/appFormat";





export default function AnnouncementViewPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const announcementId = Number(params.announcementId);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [announcement, setAnnouncement] = useState<AnnouncementDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, ann] = await Promise.all([
          getClub(clubId),
          getAnnouncement(clubId, announcementId),
        ]);
        setClubName(club.clubName);
        setAnnouncement(ann);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load announcement details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, announcementId]);

  const back = `/clubs/${clubId}/announcements`;
  if (loading) return <ProtectedRoute><RecordLoading /></ProtectedRoute>;
  if (!announcement) {
    return (
      <ProtectedRoute>
        <RecordNotFound what="Announcement" back={back} backLabel="Back to announcements" />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </ProtectedRoute>
    );
  }
  const loc = appLocale();
  const tone = announcement.status === "Published" ? "lime" : announcement.status === "Expired" ? "rose" : "yellow";
  const days = Math.max(0, Math.round((new Date(announcement.expiryDateTime).getTime() - new Date(announcement.publishDateTime).getTime()) / 86400000));

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5 pb-10">
        <RecordHero
          back={back}
          chips={<><HeroChip>Announcement</HeroChip><Chip variant="bold" color={tone}>{announcement.status}</Chip></>}
          title={announcement.title}
          lead={clubName}
          action={canManage && announcement.status !== "Expired" && (
            <ButtonLink href={`/clubs/${clubId}/announcements/${announcementId}/edit`} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>
          )}
        >
          <HeroTile label="Publishes" value={fmtDate(announcement.publishDateTime, loc)} sub={new Date(announcement.publishDateTime).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })} />
          <HeroTile label="Expires" value={fmtDate(announcement.expiryDateTime, loc)} sub={new Date(announcement.expiryDateTime).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })} />
          <HeroTile label="Live for" value={`${days} ${days === 1 ? "day" : "days"}`} />
          <HeroTile label="Reminders" value={announcement.reminders?.length ?? 0} sub={announcement.isRepeatNotification ? "Repeat notification on" : "No repeats"} />
        </RecordHero>

        <RecordSplit
          main={<>
            <RecordCard title="Message">
              <RecordText text={announcement.description} />
            </RecordCard>
            {announcement.imagePath && (
              <RecordCard title="Image">
                <img src={`${API_BASE}${announcement.imagePath}`} alt={announcement.title} className="max-h-[420px] w-full rounded-2lg border border-separator-border object-contain" />
              </RecordCard>
            )}
          </>}
          side={<>
            <RecordCard title="Details">
              <Facts items={[
                ["Status", <Chip key="s" variant="subtle" color={tone}>{announcement.status}</Chip>],
                ["Publish date and time", fmtDateTime(announcement.publishDateTime, loc)],
                ["Expiry date and time", fmtDateTime(announcement.expiryDateTime, loc)],
                ["Display on banner", <YesNo key="b" on={announcement.isDisplayOnBanner} />],
                ["Email to members", <YesNo key="e" on={announcement.isSendEmail} />],
                ["Repeat notification", <YesNo key="r" on={announcement.isRepeatNotification} />],
              ]} />
            </RecordCard>
            {announcement.reminders?.length > 0 && (
              <RecordCard title="Reminders" hint={`${announcement.reminders.length} scheduled`}>
                <ol className="m-0 flex list-none flex-col p-0">
                  {announcement.reminders.map((r, i) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 border-t border-separator-border py-2.5 first:border-t-0 first:pt-0">
                      <span className="text-body-regular text-text-secondary tabular-nums">#{i + 1}</span>
                      <span className="text-body-medium text-text-primary tabular-nums">{fmtDateTime(r.reminderDateTime, loc)}</span>
                    </li>
                  ))}
                </ol>
              </RecordCard>
            )}
          </>}
        />

        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
