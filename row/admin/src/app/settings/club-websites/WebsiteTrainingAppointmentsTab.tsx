"use client";

/**
 * SuperAdmin view of all website-training appointments (Settings → Club Websites tab).
 * Lists every appointment with its Zoom link + reschedule action (reuses the booking dialog).
 */

import { useCallback, useEffect, useState } from "react";
import { Video } from "@/components/icons";
import { RiRefreshLine } from "@remixicon/react";
import { AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button as BButton } from "@/components/base/buttons/button";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import { getAllTrainingAppointments } from "@/services/api";
import TrainingBookingDialog from "@/components/training/TrainingBookingDialog";

import { appLocale, appTimeZone } from "@/lib/appFormat";
export default function WebsiteTrainingAppointmentsTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [resc, setResc] = useState<{ id: number; clubId: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows((await getAllTrainingAppointments()) || []); }
    catch { setRows([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const fmt = (s?: string) => (s ? new Date(s).toLocaleString(appLocale(), { dateStyle: "medium", timeStyle: "short" }) : "–");

  return (
    <div className="flex flex-col gap-4">
      <AgSectionHead
        title="Training appointments"
        hint="All booked training sessions with their Zoom links."
        action={<BButton variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={load}>Refresh</BButton>}
      />
      {loading ? <SkeletonText lines={4} /> : rows.length === 0 ? (
        <p className="m-0 text-body-regular text-text-secondary">No training appointments yet.</p>
      ) : (
        <AgTable label="Training appointments">
          <thead>
            <tr>
              <th scope="col" className={agTh}>Club</th>
              <th scope="col" className={agTh}>Date and time ({appTimeZone()})</th>
              <th scope="col" className={agTh}>Status</th>
              <th scope="col" className={agTh}>Booked by</th>
              <th scope="col" className={agTh}>Zoom</th>
              <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className={cx(agTd, "text-start text-body-semibold")}>{r.clubName}</th>
                <td className={agTd}>{fmt(r.slotStart)}</td>
                <td className={agTd}><AgPill tone={r.status === "Cancelled" ? "neutral" : "good"}>{r.status}</AgPill></td>
                <td className={agTd}>{r.bookedByName || "–"}</td>
                <td className={agTd}>
                  {r.zoomJoinUrl ? (
                    <a href={r.zoomJoinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-700 hover:underline">
                      <Video size={14} /> Join
                    </a>
                  ) : <span className="text-text-tertiary">–</span>}
                </td>
                <td className={cx(agTd, "text-end")}>
                  <BButton variant="secondary" size="small" onClick={() => setResc({ id: r.id, clubId: r.clubId })}>Reschedule</BButton>
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}

      {resc && (
        <TrainingBookingDialog
          open={!!resc}
          onOpenChange={(o) => { if (!o) setResc(null); }}
          clubId={resc.clubId}
          mode="reschedule"
          appointmentId={resc.id}
          onDone={load}
        />
      )}
    </div>
  );
}
