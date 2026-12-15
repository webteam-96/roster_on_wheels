"use client";

// Super Admin > Background jobs: when each job (emails, notifications, renewals and so on) last ran and whether it worked.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import HeroTabs from "@/components/ag/HeroTabs";
import { SYSTEM_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useFormat } from "@/hooks/useFormat";
import { getBackgroundJobs, type BackgroundJob } from "@/services/api";

const STATE: Record<BackgroundJob["state"], { label: string; style: string }> = {
  failed: { label: "Failed", style: "bg-status-rose-background text-status-rose-text" },
  late: { label: "Not running", style: "bg-status-rose-background text-status-rose-text" },
  ok: { label: "Working", style: "bg-status-lime-background text-status-lime-text" },
};

function every(seconds: number): string {
  const [n, unit] = seconds >= 86400 ? [seconds / 86400, "day"] : seconds >= 3600 ? [seconds / 3600, "hour"] : seconds >= 60 ? [seconds / 60, "minute"] : [seconds, "second"];
  return n === 1 ? `Every ${unit}` : `Every ${Math.round(n)} ${unit}s`;
}

export default function BackgroundJobsPage() {
  const { isSuperAdmin } = useAuth();
  const fmt = useFormat();
  const [jobs, setJobs] = useState<BackgroundJob[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => getBackgroundJobs().then((j) => { setJobs(j); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => { if (isSuperAdmin) void load(); }, [isSuperAdmin, load]);

  if (!isSuperAdmin) return <ProtectedRoute><p className="py-20 text-center">Only a Super Admin sees this page.</p></ProtectedRoute>;
  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero tabs={<HeroTabs tabs={SYSTEM_TABS} label="System" />} swapKey="background-jobs" title="Background jobs" />
        {failed ? <p role="alert">Could not load the jobs. Please reload the page.</p>
          : jobs === null ? <TableSkeleton rows={8} />
          : jobs.length === 0 ? <p>No job has run yet. The first ones run within a minute after the server starts.</p> : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="min-w-full text-sm">
                <thead className="border-b text-left">
                  <tr><th className="px-4 py-2.5">Job</th><th className="px-4 py-2.5">Result</th><th className="px-4 py-2.5">Last run</th><th className="px-4 py-2.5">Runs</th><th className="px-4 py-2.5">Last failure</th></tr>
                </thead>
                <tbody className="divide-y">
                  {jobs.map((j) => (
                    <tr key={j.name} className="align-top">
                      <td className="px-4 py-2.5 font-medium">{j.name}</td>
                      <td className="px-4 py-2.5"><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE[j.state].style}`}>{STATE[j.state].label}</span></td>
                      <td className="whitespace-nowrap px-4 py-2.5">{fmt.dateTime(j.lastAt)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{every(j.everySeconds)}</td>
                      <td className="max-w-md break-words px-4 py-2.5">
                        {j.lastFailedAt ? <>{fmt.dateTime(j.lastFailedAt)}{j.failedLast7Days > 0 && `, ${j.failedLast7Days} in 7 days`}<br /><span className="text-muted-foreground">{j.lastError}</span></> : "None"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </ProtectedRoute>
  );
}
