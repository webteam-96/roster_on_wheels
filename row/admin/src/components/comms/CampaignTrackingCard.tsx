"use client";

/**
 * Delivery, opens and clicks of one mass email, per recipient (N5 Communication, from Brevo's webhook events).
 * Renders nothing while the "communication" feature is off or the email is still a draft.
 */

import { useEffect, useState } from "react";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { getCampaignTracking, type CampaignTracking, type CommsScope } from "@/services/api";
import { deliveryLabel, rate } from "@/lib/comms";
import { AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default function CampaignTrackingCard({ scope, ownerId, emailId }: { scope: CommsScope; ownerId: number; emailId: number }) {
  const on = useFeatureLoadedOn("communication");
  const [data, setData] = useState<CampaignTracking | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!on || !ownerId || !emailId) return;
    getCampaignTracking(scope, ownerId, emailId).then(setData).catch(() => setFailed(true));
  }, [on, scope, ownerId, emailId]);

  if (!on || failed || data?.status === "Draft") return null;

  // Rates are against messages sent; bounced and skipped are exceptions, shown as plain counts.
  const rates: [string, number][] = data ? [["Delivered", data.delivered], ["Opened", data.opened], ["Clicked", data.clicked]] : [];
  const counts: [string, number][] = data ? [["Bounced or spam", data.bounced + data.complaints], ["Skipped", data.skipped]] : [];

  return (
    <AgCard>
      <AgSectionHead
        title="Delivery and engagement"
        hint="Opens are counted when the reader's mail app loads images, so the real number is usually higher. Skipped members unsubscribed or have an address that bounced before."
      />
      {!data ? (
        <div className="mt-3"><TableSkeleton rows={3} /></div>
      ) : (
        <>
          <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto_auto]">
            {rates.map(([label, n]) => (
              <div key={label} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body-medium text-text-secondary">{label}</span>
                  <span className="text-caption-1-medium text-text-tertiary tabular-nums">{rate(n, data.sent)}</span>
                </div>
                <div className="mt-1 text-title-1-medium text-text-primary tabular-nums">{n}</div>
                <div className="mt-2"><AgProgress value={pct(n, data.sent)} label={`${label}: ${rate(n, data.sent)} of sent`} /></div>
              </div>
            ))}
            {counts.map(([label, n]) => (
              <div key={label} className="min-w-0 lg:border-s lg:border-separator-border lg:ps-6">
                <span className="text-body-medium text-text-secondary">{label}</span>
                <div className="mt-1 text-title-1-medium text-text-primary tabular-nums">{n}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 max-h-96 overflow-auto">
            <AgTable label="Delivery per recipient">
              <thead>
                <tr>
                  <th className={agTh}>Member</th>
                  <th className={agTh}>Language</th>
                  <th className={agTh}>Result</th>
                  <th className={`${agTh} text-end`}>Opens</th>
                  <th className={`${agTh} text-end`}>Clicks</th>
                </tr>
              </thead>
              <tbody>
                {data.recipientRows.map((r, i) => (
                  <tr key={i}>
                    <td className={agTd}>
                      <span className="text-text-primary">{r.memberName ?? "-"}</span>
                      <span className="block text-caption-1-regular text-text-tertiary">{r.email}</span>
                    </td>
                    <td className={agTd}>{r.language ?? "-"}</td>
                    <td className={agTd} title={r.errorMessage ?? undefined}>{deliveryLabel(r.status, r.deliveryStatus, r.openCount, r.clickCount)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{r.openCount}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{r.clickCount}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </div>
        </>
      )}
    </AgCard>
  );
}
