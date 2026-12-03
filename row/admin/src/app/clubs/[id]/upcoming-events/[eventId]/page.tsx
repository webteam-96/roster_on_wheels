"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { UpcomingEventDetail } from "@/types/upcomingEvent";
import { getClub, getUpcomingEvent } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Pencil } from "@/components/icons";
import { appLocale } from "@/lib/appFormat";
import { RecordHero, HeroChip, HeroTile, RecordSplit, RecordCard, Facts, RecordText, YesNo, RecordLoading, RecordNotFound, API_BASE, fmtDate, fmtDateTime } from "../../recordParts";

export default function UpcomingEventViewPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const eventId = Number(params.eventId);
  const { isSuperAdmin, isAdmin } = useAuth();

  const [clubName, setClubName] = useState("");
  const [event, setEvent] = useState<UpcomingEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = isSuperAdmin || isAdmin;

  useEffect(() => {
    async function init() {
      try {
        const [club, evt] = await Promise.all([
          getClub(clubId),
          getUpcomingEvent(clubId, eventId),
        ]);
        setClubName(club.clubName);
        setEvent(evt);
      } catch (err: any) {
        setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load event details.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, eventId]);

  const back = `/clubs/${clubId}/upcoming-events`;
  if (loading) return <ProtectedRoute><RecordLoading /></ProtectedRoute>;
  if (!event) {
    return (
      <ProtectedRoute>
        <RecordNotFound what="Event" back={back} backLabel="Back to upcoming events" />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </ProtectedRoute>
    );
  }
  const loc = appLocale();
  const toneOf = (s: string) => (s === "Published" ? "lime" : s === "Expired" ? "rose" : "yellow");
  const daysToGo = Math.round((new Date(event.eventDate).getTime() - Date.now()) / 86400000);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5 pb-10">
        <RecordHero
          back={back}
          chips={<><HeroChip>Upcoming event</HeroChip><Chip variant="bold" color={toneOf(event.status)}>{event.status}</Chip></>}
          title={event.title}
          lead={event.eventVenue ? `${clubName}, at ${event.eventVenue}` : clubName}
          action={canManage && <ButtonLink href={`/clubs/${clubId}/upcoming-events/${eventId}/edit`} variant="secondary" leadingIcon={Pencil}>Edit</ButtonLink>}
        >
          <HeroTile label="Event date" value={fmtDate(event.eventDate, loc)} sub={daysToGo > 0 ? `In ${daysToGo} ${daysToGo === 1 ? "day" : "days"}` : daysToGo === 0 ? "Today" : "Past"} />
          <HeroTile label="Publishes" value={fmtDate(event.publishDate, loc)} />
          <HeroTile label="Expires" value={fmtDate(event.expiryDate, loc)} />
          <HeroTile label="Reminders" value={event.reminders?.length ?? 0} sub={event.isRepeatNotification ? "Repeat notification on" : "No repeats"} />
        </RecordHero>

        <RecordSplit
          main={<>
            <RecordCard title="About the event">
              <RecordText text={event.description} />
            </RecordCard>
            {event.imagePath && (
              <RecordCard title="Image">
                <img src={`${API_BASE}${event.imagePath}`} alt={event.title} className="max-h-[420px] w-full rounded-2lg border border-separator-border object-contain" />
              </RecordCard>
            )}
          </>}
          side={<>
            <RecordCard title="Details">
              <Facts items={[
                ["Status", <Chip key="s" variant="subtle" color={toneOf(event.status)}>{event.status}</Chip>],
                ["Event date and time", fmtDateTime(event.eventDate, loc)],
                ["Venue", event.eventVenue],
                ["Registration link", event.registrationLink && <a key="r" href={event.registrationLink} target="_blank" rel="noopener noreferrer" className="break-all text-text-primary underline underline-offset-2">{event.registrationLink}</a>],
                ["Publish date", fmtDateTime(event.publishDate, loc)],
                ["Expiry date", fmtDateTime(event.expiryDate, loc)],
                ["Email to members", <YesNo key="e" on={event.isSendEmail} />],
                ["Repeat notification", <YesNo key="n" on={event.isRepeatNotification} />],
              ]} />
            </RecordCard>
            {event.reminders?.length > 0 && (
              <RecordCard title="Reminders" hint={`${event.reminders.length} scheduled`}>
                <ol className="m-0 flex list-none flex-col p-0">
                  {event.reminders.map((r, i) => (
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
