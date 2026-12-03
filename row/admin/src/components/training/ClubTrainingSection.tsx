"use client";

/**
 * "Website Training" card for the club-admin My Club Website tab. Shown only when the club has an
 * active subscription. Lets the admin request a training date (Calendly-style dialog) and shows
 * the next upcoming session with its Zoom link + a reschedule option.
 */

import { useCallback, useEffect, useState } from "react";
import { Video } from "@/components/icons";
import { Button } from "@/components/base/buttons/button";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { getClubTrainingAppointments } from "@/services/api";
import TrainingBookingDialog from "./TrainingBookingDialog";

import { appLocale, appTimeZone } from "@/lib/appFormat";
export default function ClubTrainingSection({ clubId, active }: { clubId: number; active: boolean }) {
  const [appts, setAppts] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!clubId || !active) return;
    try { setAppts((await getClubTrainingAppointments(clubId)) || []); } catch { setAppts([]); }
  }, [clubId, active]);

  useEffect(() => { load(); }, [load]);

  if (!active) return null;

  const upcoming = appts[0]; // service returns upcoming sessions ascending

  return (
    <AgCard>
      <AgSectionHead
        title="Website Training"
        hint="Book a free 30-minute session with our team to learn to manage your website."
        action={<Button size="small" variant="secondary" onClick={() => { setRescheduleId(null); setOpen(true); }}>Request a Training Date</Button>}
      />

      {upcoming && (
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-2lg bg-background-secondary-default p-4">
          <div className="min-w-0">
            <p className="m-0 text-body-semibold text-text-primary">Upcoming session</p>
            <p className="m-0 mt-0.5 text-body-medium text-text-secondary">{new Date(upcoming.slotStart).toLocaleString(appLocale(), { dateStyle: "full", timeStyle: "short", timeZone: appTimeZone() })} ({appTimeZone()})</p>
            {upcoming.zoomJoinUrl && (
              <a href={upcoming.zoomJoinUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-body-medium text-text-primary underline underline-offset-2">
                <Video size={14} /> Join Zoom
              </a>
            )}
          </div>
          <Button size="small" variant="secondary" onClick={() => { setRescheduleId(upcoming.id); setOpen(true); }}>Reschedule</Button>
        </div>
      )}

      <TrainingBookingDialog
        open={open}
        onOpenChange={setOpen}
        clubId={clubId}
        mode={rescheduleId ? "reschedule" : "book"}
        appointmentId={rescheduleId ?? undefined}
        onDone={load}
      />
    </AgCard>
  );
}
