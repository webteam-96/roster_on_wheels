"use client";

// RCC Goals - one club's goals for the District Admin (ported from RIZones rcc/clubs/goals 2026-11-27): the table
// design (RccGoalsTable), read only. District Admin club form + the RCC transform, Quarterly / Month-wise of
// Membership / Foundation on their section's heading bar. ?clubId=&club=<name>[&yearId=]

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { useAuth } from "@/contexts/AuthContext";
import { AgCard, AgPage, AgPill, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BoardButton, ButtonLink } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { V2Select } from "@/app/clubs/[id]/v2/ClubV2Kit";
import { getDistrictClubsGoalList } from "@/services/goalFlowApi";
import { saveAs } from "file-saver";
import { ArrowLeft, Download } from "@/components/icons";
import { SkeletonRows } from "@/components/row/AppKit";
import RccGoalsTable from "../../DistrictRccGoalsTable";
import GoalTargetSplitPanelRotary from "@/components/dashboard/GoalTargetSplitPanelRotary";
import { useDownloadProgress } from "@/lib/downloadProgress";
import { fileTimestamp } from "@/lib/dateUtils";
import { getGoalCategories, getClubGoalForm, getClubMonthlyGoals, type GoalMonthlyForm } from "@/services/api";
import { downloadRotaryClubReport } from "@/services/goalFlowApi";
import { withRotaryFields, withRag, buildSections, sectionByCategory, SECTION_CATEGORY_ID, type SectionView } from "@/lib/goalRotaryLayout";
import { isRccRotaryCard, rccOnlyTransform, rccOnlyMonthlyGoals, rccCardTitle } from "@/lib/rccGoals";

const SPLIT_CATEGORIES = [1, 210];

export default function DistrictRccClubGoalsPage() {
  const sp = useSearchParams();
  const clubId = Number(sp.get("clubId")) || 0;
  const club = sp.get("club") ?? "Club";
  const yearId = sp.get("yearId") ? Number(sp.get("yearId")) : null;
  const yq = yearId ? `yearId=${yearId}` : "";

  const [sections, setSections] = useState<SectionView[] | null>(null);
  const [yearLabel, setYearLabel] = useState<string | null>(null);
  const [monthly, setMonthly] = useState<Record<number, GoalMonthlyForm>>({});
  const [error, setError] = useState<string | null>(null);
  const dl = useDownloadProgress();

  useEffect(() => {
    if (!clubId) { setError("No club picked."); return; }
    let cancelled = false;
    setSections(null); setError(null);
    (async () => {
      try {
        const cats = await getGoalCategories();
        const res = await Promise.allSettled(cats.map(async (c) => rccOnlyTransform(await withRag(withRotaryFields(await getClubGoalForm(c.id, yearId, clubId))))));
        const forms = res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
        if (forms.length === 0) throw new Error();
        if (cancelled) return;
        setYearLabel(forms[0].yearLabel);
        setSections(buildSections(forms, (_f, x) => x.dataType === "Text", sectionByCategory)
          .map((s) => ({ ...s, cards: s.cards.filter(isRccRotaryCard).map((c) => ({ ...c, name: rccCardTitle(c.name) })) }))
          .filter((s) => s.cards.length > 0));
      } catch { if (!cancelled) setError("Failed to load the club's goals."); }
    })();
    Promise.allSettled(SPLIT_CATEGORIES.map((c) => getClubMonthlyGoals(c, yearId, clubId).then(rccOnlyMonthlyGoals))).then((res) => {
      if (cancelled) return;
      const next: Record<number, GoalMonthlyForm> = {};
      res.forEach((r, i) => { if (r.status === "fulfilled") next[SPLIT_CATEGORIES[i]] = r.value; });
      setMonthly(next);
    });
    return () => { cancelled = true; };
  }, [clubId, yearId]);

  const report = () => dl.run("r", async () => {
    try { saveAs(await downloadRotaryClubReport(clubId, yearId, true), `RCC_Club_Goals_${club.replace(/\s+/g, "_")}_${fileTimestamp()}.xlsx`); }
    catch { setError("Could not download the report."); }
  });
  const splitOf = (s: SectionView) => {
    const m = monthly[SECTION_CATEGORY_ID[s.key]];
    return m && m.fields.length > 0 ? <GoalTargetSplitPanelRotary form={m} readOnly noLabel onDownload={report} reloadKey={`${clubId}-${m.categoryId}`} /> : null;
  };

  if (!clubId) return <ClubPicker yearId={yearId} yq={yq} />;

  return (
    <AgPage>
      <AgHero
        chips={<>
          {yearLabel && <HeroChip dot="#4ADE80">RY {yearLabel}</HeroChip>}
          <HeroChip>Rotary.org</HeroChip>
          <HeroChip>Read only</HeroChip>
        </>}
        title={club}
        lead="The club's Rotary.org goals and what it achieved, synced from Rotary.org."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink variant="secondary" leadingIcon={ArrowLeft} href={`/district-admin-dashboard/rcc/clubs${yq ? `?${yq}` : ""}`}>All clubs</ButtonLink>
            <BoardButton variant="secondary" leadingIcon={Download} onClick={report} disabled={dl.busy || !sections}>
              {dl.is("r") ? dl.bar("r") : "Report"}
            </BoardButton>
          </div>
        }
      >
        <HeroTile label="Sections" value={sections ? sections.length : "..."} sub="Membership, Foundation and more" />
        <HeroTile label="Goals" value={sections ? sections.reduce((n, x) => n + x.cards.length, 0) : "..."} sub="tracked on Rotary.org" />
      </AgHero>
      {error && <AgCard className="flex items-center gap-3"><AgPill tone="bad">Error</AgPill><p role="alert" className="m-0 text-body-medium">{error}</p></AgCard>}
      {!sections && !error && <SkeletonRows rows={6} />}
      {sections && <RccGoalsTable sections={sections} headingExtras={splitOf} />}
    </AgPage>
  );
}

/** No ?clubId: pick the club here (same club list as /rcc/clubs); choosing one sets clubId + club in the URL. */
function ClubPicker({ yearId, yq }: { yearId: number | null; yq: string }) {
  const router = useRouter();
  const { selectedDistrictId } = useAuth();
  const [clubs, setClubs] = useState<{ id: number; name: string }[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedDistrictId) return;
    let cancelled = false;
    (async () => {
      try {
        const cats = await getGoalCategories();
        const lists = await Promise.allSettled(cats.map((c) => getDistrictClubsGoalList(c.id, yearId, selectedDistrictId)));
        const map = new Map<number, string>();
        lists.forEach((r) => { if (r.status === "fulfilled") r.value.forEach((c) => map.set(c.clubId, c.clubName)); });
        if (map.size === 0 && lists.every((r) => r.status === "rejected")) throw new Error();
        if (!cancelled) setClubs(Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)));
      } catch { if (!cancelled) setLoadErr("Failed to load clubs."); }
    })();
    return () => { cancelled = true; };
  }, [selectedDistrictId, yearId]);

  const pick = (v: string) => {
    const c = clubs?.find((x) => String(x.id) === v);
    if (c) router.push(`/district-admin-dashboard/rcc/clubs/goals?clubId=${c.id}&club=${encodeURIComponent(c.name)}${yq ? `&${yq}` : ""}`);
  };

  return (
    <AgCard className="mx-auto flex max-w-xl flex-col gap-4">
      <AgSectionHead title="Pick a club" hint="Choose a club to see its RCC goals and achievements for the Rotary year." />
      {!selectedDistrictId ? (
        <p className="m-0 text-body-regular text-text-secondary">Select a district in the top bar first.</p>
      ) : loadErr ? (
        <p role="alert" className="m-0 text-body-regular text-text-secondary">{loadErr}</p>
      ) : !clubs ? (
        <Skeleton className="h-10 rounded-lg" />
      ) : clubs.length === 0 ? (
        <p className="m-0 text-body-regular text-text-secondary">No clubs have RCC goals for this year yet.</p>
      ) : (
        <V2Select aria-label="Club" value="" onChange={(e) => pick(e.target.value)} className="w-full">
          <option value="">Select a club</option>
          {clubs.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </V2Select>
      )}
      <div>
        <ButtonLink href={`/district-admin-dashboard/rcc/clubs${yq ? `?${yq}` : ""}`} variant="secondary" size="small" leadingIcon={ArrowLeft}>All clubs</ButtonLink>
      </div>
    </AgCard>
  );
}
