"use client";

// RCC Goals - View all clubs (District Admin). AG design (3 Dec): a fork of the shared RccClubsList UI (same club list
// merged over every goal category, same search, same Download all clubs). View goals opens ./goals.

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { saveAs } from "file-saver";
import { RiArrowLeftLine, RiDownloadLine } from "@remixicon/react";
import { useAuth } from "@/contexts/AuthContext";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { fileTimestamp } from "@/lib/dateUtils";
import { RotaryOrgAsOn } from "@/components/goal-rotary/RotaryOrgSync";
import { getGoalCategories } from "@/services/api";
import { getDistrictClubsGoalList, downloadRotaryAllClubsReport } from "@/services/goalFlowApi";
import { AgCard, AgError, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { ClubAvatar, FilterInput } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";

type Club = { id: number; name: string };

export default function DistrictRccClubsPage() {
  const { selectedDistrictId } = useAuth();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId") ? Number(searchParams.get("yearId")) : null;
  const yq = yearId ? `yearId=${yearId}` : "";
  const dl = useDownloadProgress();
  const [err, setErr] = useState<string | null>(null);
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!selectedDistrictId) return;
    let cancelled = false;
    (async () => {
      try {
        // Every category the role can see, clubs merged by id (as RccClubsList).
        const cats = await getGoalCategories();
        const lists = await Promise.allSettled(cats.map((c) => getDistrictClubsGoalList(c.id, yearId, selectedDistrictId)));
        const map = new Map<number, string>();
        lists.forEach((r) => { if (r.status === "fulfilled") r.value.forEach((c) => map.set(c.clubId, c.clubName)); });
        if (map.size === 0 && lists.every((r) => r.status === "rejected")) throw new Error();
        if (!cancelled) { setLoadErr(null); setClubs(Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))); }
      } catch { if (!cancelled) setLoadErr("Failed to load clubs."); }
    })();
    return () => { cancelled = true; };
  }, [selectedDistrictId, yearId]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (clubs ?? []).filter((c) => !t || c.name.toLowerCase().includes(t));
  }, [clubs, q]);

  const download = () => dl.run("all", async () => {
    if (!selectedDistrictId) return;
    setErr(null);
    try { saveAs(await downloadRotaryAllClubsReport(selectedDistrictId, yearId, false, true), `RCC_Goals_All_Clubs_${fileTimestamp()}.xlsx`); }
    catch { setErr("Could not download the report."); }
  });

  return (
    <AgPage>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <ButtonLink variant="ghost" size="small" leadingIcon={RiArrowLeftLine} href={`/district-admin-dashboard/rcc${yq ? `?${yq}` : ""}`}>District RCC Goals</ButtonLink>
          <h1 className="m-0 mt-2 text-title-1-medium text-text-primary">RCC Goals: all clubs</h1>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">
            Each club&apos;s Rotary.org goals and achievements. Open a club, or download every club in one sheet.
          </p>
          {selectedDistrictId && <RotaryOrgAsOn districtId={selectedDistrictId} className="mt-1 block text-caption-1-medium text-text-tertiary" />}
        </div>
        <Button leadingIcon={RiDownloadLine} disabled={dl.busy || !clubs || clubs.length === 0} onClick={download}>
          {dl.is("all") ? dl.bar("all") : "Download all clubs"}
        </Button>
      </div>

      {err && <AgError message={err} />}
      {!selectedDistrictId ? (
        <AgCard><p className="m-0 text-body-regular text-text-secondary">Select a district first.</p></AgCard>
      ) : (
        <AgCard>
          <AgSectionHead
            title="Clubs"
            hint={clubs ? (q.trim() ? `${shown.length} of ${clubs.length} clubs` : `${clubs.length} clubs`) : "Loading clubs"}
            action={<FilterInput label="Search club" value={q} onChange={setQ} />}
          />
          {loadErr && <AgError message={loadErr} />}
          {!clubs && !loadErr && <div className="flex flex-col gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>}
          {clubs && (
            <AgTable label="Clubs">
              <thead><tr><th className={agTh}>Club</th><th className={`${agTh} text-end`}><span className="sr-only">Goals</span></th></tr></thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={2} className={`${agTd} py-8 text-center text-text-secondary`}>{clubs.length === 0 ? "No clubs to show." : "No clubs match your search."}</td></tr>
                )}
                {shown.map((c, i) => (
                  <tr key={c.id}>
                    <td className={agTd}>
                      <span className="flex items-center gap-3"><ClubAvatar name={c.name} index={i} size={30} /><span className="text-body-medium">{c.name}</span></span>
                    </td>
                    <td className={`${agTd} text-end`}>
                      <ButtonLink variant="secondary" size="small"
                        href={`/district-admin-dashboard/rcc/clubs/goals?clubId=${c.id}&club=${encodeURIComponent(c.name)}${yq ? `&${yq}` : ""}`}>
                        View goals
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      )}
    </AgPage>
  );
}
