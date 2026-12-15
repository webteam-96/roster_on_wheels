"use client";

// District E-Governance ▸ Reports — download-only goal reports (no on-screen detail), styled to match
// the other report rows (Card + outline Download button). mode "district" → the district's report;
// mode "club" → a club picker (list + "All") + download. Each Excel = all four categories, 2 sheets.

import { useContext, useEffect, useState } from "react";
import ClubGoalComingSoon from "@/components/ClubGoalComingSoon";
import { CLUB_GOAL_SETTING_COMING_SOON } from "@/lib/clubGoalSetting";
import { BarChart3, FileSpreadsheet } from "@/components/icons";
import { saveAs } from "file-saver";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDownloadProgress, DownloadProgressContext } from "@/lib/downloadProgress";
import { downloadDistrictGoalExcel, downloadClubGoalExcel, downloadAllClubsGoalExcel, getDistrictClubs } from "@/services/api";
import { downloadRotaryClubReport, downloadRotaryAllClubsReport } from "@/services/goalFlowApi";
import { downloadDistrictSetGoalsAllClubsReport, downloadClubSetGoalsReport } from "@/services/dishaApi";
import { downloadDishaReport } from "@/lib/dishaReport";
import { fileTimestamp } from "@/lib/dateUtils";
import { useFeatureOn } from "@/components/FeatureGate";

// The old Goal Setting reports (District / Club Goal Setting) - hidden (user 2026-11-19); true shows them again.
const SHOW_OLD_GOAL_REPORTS = false;

// forAg: the AG's Reports page. The RCC Goals report is for district managers only (the API refuses an AG, as in
// RIZones), so the AG gets no card rather than a button that always fails (live QA 14 Dec).
export default function DistrictGoalReports({ districtId, yearId, mode = "both", forAg = false }: { districtId?: number | null; yearId?: number | null; mode?: "both" | "district" | "club"; forAg?: boolean }) {
  const [clubs, setClubs] = useState<Array<{ clubId: number; clubName: string }>>([]);
  const [clubId, setClubId] = useState<number | null>(null); // null = All
  const ownDl = useDownloadProgress();
  const dl = useContext(DownloadProgressContext) ?? ownDl;   // the page's one-at-a-time tracker (user 2026-11-23)
  // Reports of the new goal flow (user 2026-11-19, live for everyone who opens this tab):
  //   Club section     RCC Goals (the club admin's RCC report) + District Set Goals - one club = tabular,
  //                    All clubs = clubs down the left, questions across. Sheets: YTD (Till Date) · Quarter · Month wise.
  //   District section Disha Goals (the DG's Disha report). The old Goal Setting reports are hidden.
  const [rClubId, setRClubId] = useState<number | null>(null);   // RCC Goals: null = All clubs
  const [sClubId, setSClubId] = useState<number | null>(null);   // District Set Goals: null = All clubs
  // ROW: Disha Goals (disha_goals) and RCC Goals (goal_setting_rotary) are flagged modules - no card while off.
  const dishaOn = useFeatureOn("disha_goals");
  const rccOn = useFeatureOn("goal_setting_rotary");

  useEffect(() => {
    if (mode === "district" || !districtId) { setClubs([]); return; }
    let cancelled = false;
    // The district's club list every district manager and AG may read; the download checks each club again.
    getDistrictClubs(districtId)
      .then((cs) => { if (!cancelled) setClubs(cs.map((c) => ({ clubId: c.id, clubName: c.clubName }))); })
      .catch(() => { if (!cancelled) setClubs([]); });
    return () => { cancelled = true; };
  }, [districtId, mode]);

  async function dlDistrict() {
    const blob = await downloadDistrictGoalExcel(yearId, districtId);
    saveAs(blob, `District_Goal_Setting_${fileTimestamp()}.xlsx`);
  }
  async function dlClub() {
    // A specific club → that club's report. "All" → EVERY club in the district (not the
    // district's own goals — that's the District Goal Setting card).
    const blob = clubId ? await downloadClubGoalExcel(yearId, clubId) : await downloadAllClubsGoalExcel(yearId, districtId);
    const name = clubId ? (clubs.find((c) => c.clubId === clubId)?.clubName ?? "club") : "All-Clubs";
    saveAs(blob, `Club_Goal_Setting_${name.replace(/\s+/g, "-")}_${fileTimestamp()}.xlsx`);
  }

  // Disha Goals = the DG's Disha report (one district, with points).
  async function dlDisha() {
    if (!districtId || !yearId) return;
    await downloadDishaReport({ yearId, yearLabel: null, districtId, dg: true });
  }
  // RCC Goals = the club admin's RCC report; All = every club down the left, the RCC goals across.
  async function dlRcc() {
    if (!districtId) return;
    if (rClubId) {
      const name = clubs.find((c) => c.clubId === rClubId)?.clubName ?? "club";
      saveAs(await downloadRotaryClubReport(rClubId, yearId, true), `RCC_Goals_${name.replace(/\s+/g, "-")}_${fileTimestamp()}.xlsx`);
    } else {
      saveAs(await downloadRotaryAllClubsReport(districtId, yearId, false, true), `RCC_Goals_All-Clubs_${fileTimestamp()}.xlsx`);
    }
  }
  // District Set Goals: one club = its report (tabular); All = every club down the left, the questions across.
  async function dlDsg() {
    if (!districtId) return;
    if (sClubId) {
      const name = clubs.find((c) => c.clubId === sClubId)?.clubName ?? "club";
      saveAs(await downloadClubSetGoalsReport(sClubId, yearId), `District_Set_Goals_${name.replace(/\s+/g, "-")}_${fileTimestamp()}.xlsx`);
    } else {
      saveAs(await downloadDistrictSetGoalsAllClubsReport(districtId, yearId), `District_Set_Goals_All-Clubs_${fileTimestamp()}.xlsx`);
    }
  }
  // Same club dropdown as the other report rows (owner 9 Dec: the browser's own select looked out of place).
  const clubPicker = (value: number | null, set: (v: number | null) => void) => (
    <Select value={value == null ? "all" : String(value)} onValueChange={(v) => set(v === "all" ? null : Number(v))}>
      <SelectTrigger className="w-40 h-8 text-xs"><SelectValue placeholder="All clubs" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All clubs</SelectItem>
        {clubs.map((c) => <SelectItem key={c.clubId} value={String(c.clubId)}>{c.clubName}</SelectItem>)}
      </SelectContent>
    </Select>
  );

  // key = unique per button; only one report downloads at a time (all buttons disabled meanwhile).
  const dlBtn = (key: string, on: () => Promise<void>, disabled = false) => (
    <Button variant="outline" size="sm" className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700" onClick={() => { void dl.run(key, on); }} disabled={dl.busy || disabled}>
      {dl.is(key) ? dl.bar(key) : <><FileSpreadsheet className="mr-2 h-3 w-3" />Excel</>}
    </Button>
  );

  const iconBox = (
    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
      <BarChart3 className="h-5 w-5 text-primary" />
    </div>
  );

  return (
    <>
      {/* Old District Goal Setting report - HIDDEN (user 2026-11-19), kept for later. */}
      {mode !== "club" && SHOW_OLD_GOAL_REPORTS && (
        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium truncate">District Goal Setting</p>
                <p className="text-xs text-muted-foreground">Month wise &amp; Till date · all categories</p>
              </div>
            </div>
            {dlBtn("district", dlDistrict)}
          </CardContent>
        </Card>
      )}
      {mode !== "club" && districtId && dishaOn && (
        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium">Disha Goals</p>
                <p className="text-xs text-muted-foreground">Your district · YTD (Till Date) · Quarter · Month wise</p>
              </div>
            </div>
            {dlBtn("disha", dlDisha)}
          </CardContent>
        </Card>
      )}
      {mode !== "district" && districtId && rccOn && !forAg && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium">RCC Goals</p>
                <p className="text-xs text-muted-foreground">One club (tabular), or All clubs (clubs down, goals across) · YTD (Till Date) · Quarter · Month wise</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {clubPicker(rClubId, setRClubId)}
              {dlBtn("rcc", dlRcc)}
            </div>
          </CardContent>
        </Card>
      )}
      {/* HIDDEN (user 2026-11-26): "District Set Goal" (+ Extended) further down = District Awards + the RCC questions. */}
      {false && mode !== "district" && districtId && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium">District Set Goals</p>
                <p className="text-xs text-muted-foreground">One club (tabular), or All clubs (clubs down, questions across) · YTD (Till Date) · Quarter · Month wise</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {clubPicker(sClubId, setSClubId)}
              {dlBtn("dsg", dlDsg)}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Old Club Goal Setting report - REMOVED from this tab (user 2026-11-19); the code is kept, switched off. */}
      {mode !== "district" && SHOW_OLD_GOAL_REPORTS && CLUB_GOAL_SETTING_COMING_SOON && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium truncate">Club Goal Setting</p>
                <p className="text-xs text-muted-foreground">Month wise &amp; Till date · all categories</p>
              </div>
            </div>
            <ClubGoalComingSoon compact />
          </CardContent>
        </Card>
      )}

      {mode !== "district" && SHOW_OLD_GOAL_REPORTS && !CLUB_GOAL_SETTING_COMING_SOON && (
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {iconBox}
              <div className="min-w-0">
                <p className="font-medium truncate">Club Goal Setting</p>
                <p className="text-xs text-muted-foreground">Month wise &amp; Till date · all categories</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-ring"
                value={clubId ?? ""} onChange={(e) => setClubId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">All</option>
                {clubs.map((c) => <option key={c.clubId} value={c.clubId}>{c.clubName}</option>)}
              </select>
              {dlBtn("club", dlClub)}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
