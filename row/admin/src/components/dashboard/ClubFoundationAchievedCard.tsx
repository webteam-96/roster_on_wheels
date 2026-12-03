"use client";

import { useEffect, useState } from "react";
import { getGoalCategories, getClubGoalForm, getGoalRotaryOrgValues, type GoalRotaryOrgValues } from "@/services/api";
import type { GoalCategoryFormDto } from "@/types/goalSetting";
import { AG, AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";

// Club Foundation page (user 2026-10-08): ONLY the Achieved figures, read straight from the club's
// Goal Setting TRF form, so this page and Club Goal Setting can never show different numbers.
// "As on" = last imported month.
// SAME FIGURES EVERYWHERE (user 2026-11-25): Annual Fund + PolioPlus come from Rotary.org ("Sync from Rotary.org" by
// the DG or the Club Admin) when the club has those goals in Rotary Club Central, with the sync date; otherwise the
// RISAO import figure is shown (labelled so). Endowment / Other Funds / AF per capita = RISAO monthly import (Super
// Admin). Every fund says where its figure comes from and as on when.
// AG design (owner 3 Dec): lead card, fund share bar, goal vs achieved per fund (the same form's Target rows), and a
// designed "not imported yet" state instead of six $0 boxes.

function fmtUsd(n: number | null | undefined): string {
  return "$" + Math.round(n || 0).toLocaleString("en-US");   // whole dollars (user 2026-11-25: round off)
}

export default function ClubFoundationAchievedCard({ clubId, yearId }: { clubId: number; yearId: number | null }) {
  const [form, setForm] = useState<GoalCategoryFormDto | null>(null);
  const [rcc, setRcc] = useState<GoalRotaryOrgValues | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const cats = await getGoalCategories();
        // Shown as "Foundation" since 2026-10-09 (stored as "TRF") - accept either.
        const trf = cats.find((c) => ["TRF", "FOUNDATION"].includes(c.name.trim().toUpperCase()));
        if (!trf) throw new Error("Foundation category not found.");
        const f = await getClubGoalForm(trf.id, yearId, clubId);
        if (alive) setForm(f);
        // Rotary.org figures of this club for the same year (none / no access = RISAO only).
        try { const r = await getGoalRotaryOrgValues(f.yearId, null, clubId); if (alive) setRcc(r); } catch { if (alive) setRcc(null); }
      } catch (e: any) {
        if (alive) setError(e?.response?.data?.message || e?.message || "Failed to load Foundation figures.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [clubId, yearId]);

  if (loading) return <AgPageSkeleton />;
  if (error) return <AgError message={error} />;

  // Achieved values by field key (the club's Goal Setting TRF "Achieved" rows); goals are the "<key>_target" rows.
  const val = (key: string) => form?.fields.find((f) => f.fieldKey === key)?.numericValue ?? null;
  const asOn = form?.achievedAsOn ?? null;
  const risao = asOn ? `RISAO as on ${asOn}` : "RISAO, not imported yet";
  const fmtDate = (iso?: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  };
  // Rotary.org Achieved of a goal (Annual Fund / PolioPlus contributions), with its sync date; null = not in RCC.
  const fromRcc = (item: string) => {
    const v = rcc?.values.find((x) => x.itemName === item && x.kind === "Achieved" && x.value != null);
    return v ? { value: Number(v.value), on: fmtDate(v.updatedAt) } : null;
  };
  const af = fromRcc("Annual Fund contributions");
  const pp = fromRcc("PolioPlus Fund contributions");
  const src = (r: { on: string } | null) => (r ? `Rotary.org as on ${r.on}` : risao);

  const funds = [
    { id: "af", name: "Annual Fund", key: "club_annual_fund_ytd", value: af ? af.value : val("club_annual_fund_ytd"), source: src(af) },
    { id: "pp", name: "PolioPlus", key: "club_polioplus_ytd", value: pp ? pp.value : val("club_polioplus_ytd"), source: src(pp) },
    { id: "en", name: "Endowment", key: "club_endowment_ytd", value: val("club_endowment_ytd"), source: risao },
    { id: "ot", name: "Other Funds", key: "club_other_funds_ytd", value: val("club_other_funds_ytd"), source: risao },
    { id: "pc", name: "AF Per Capita", key: "club_af_per_capita", value: val("club_af_per_capita"), source: risao },
  ].map((f) => ({ ...f, goal: val(`${f.key}_target`) ?? 0 }));
  // Total = every fund added up, AF Per Capita (RISAO figure, as it is) included (user 2026-11-25).
  const total = funds.reduce((s, f) => s + (f.value ?? 0), 0);
  const totalGoal = funds.reduce((s, f) => s + f.goal, 0);
  const pct = totalGoal > 0 ? Math.round((total / totalGoal) * 100) : 0;
  const hasGoals = totalGoal > 0;
  const q = yearId ? `?yearId=${yearId}` : "";
  const [fAf, fPp, fEn] = funds;
  // Nothing imported: the goal says more than "not imported" three times over.
  const tileSub = (f: (typeof funds)[number]) => (total === 0 && f.goal > 0 ? `Goal ${fmtUsd(f.goal)}` : f.source);

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          {form && <HeroChip dot="#5EEAD4">RY {form.yearLabel}</HeroChip>}
          <HeroChip dot={asOn ? "#4ADE80" : AG.gold}>{asOn ? `RISAO imported, as on ${asOn}` : "RISAO not imported yet"}</HeroChip>
          {(af || pp) && <HeroChip dot="#4ADE80">Rotary.org synced</HeroChip>}
        </>}
        title="The Rotary Foundation"
        lead={<>What {form?.entityName ?? "the club"} has given to the Foundation this Rotary year, fund by fund, against the club&apos;s goals.</>}
      >
        <HeroTile
          label="Total Achieved"
          value={fmtUsd(total)}
          sub={hasGoals ? (
            <span className="flex flex-col gap-2">
              <span>{pct}% of {fmtUsd(totalGoal)} goal</span>
              <AgProgress dark value={pct} label="Foundation total against goal" />
            </span>
          ) : "No Foundation goal set"}
        />
        <HeroTile label="Annual Fund" value={fmtUsd(fAf.value)} sub={tileSub(fAf)} />
        <HeroTile label="PolioPlus" value={fmtUsd(fPp.value)} sub={tileSub(fPp)} />
        <HeroTile label="Endowment" value={fmtUsd(fEn.value)} sub={tileSub(fEn)} />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {total === 0 ? (
          <AgCard className="lg:col-span-7">
            <AgSectionHead
              title="No contributions on record yet"
              action={<Chip variant="subtle" color="orange">Waiting for data</Chip>}
            />
            <p className="m-0 max-w-[560px] text-body-regular text-text-secondary">
              This page shows the club&apos;s giving to The Rotary Foundation: Annual Fund, PolioPlus, Endowment, Other
              Funds and Annual Fund per capita, each measured against the club&apos;s goal.
            </p>
            <ol className="m-0 mt-5 flex list-none flex-col p-0">
              {[
                { t: "Monthly RISAO import", d: "The ROW team imports Rotary's monthly club contribution report (RISAO) for every club. Endowment, Other Funds and per capita come only from it." },
                { t: "Sync from Rotary.org", d: "Annual Fund and PolioPlus can be refreshed any time from Rotary Club Central, by the club admin or the DG, on the RCC & District Goals page." },
                { t: "Figures appear here", d: "As soon as either source has data for this year, the totals, fund split and goal progress fill in." },
              ].map((s, i) => (
                <li key={s.t} className="flex gap-4 border-t border-separator-border py-4 first:border-t-0 first:pt-0">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-body-semibold tabular-nums text-text-primary">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="m-0 text-body-semibold text-text-primary">{s.t}</p>
                    <p className="m-0 mt-0.5 text-body-2-medium text-text-secondary">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-2 flex flex-wrap gap-2">
              <ButtonLink href={`/club-admin-dashboard/rcc-goals${q}`}>Sync from Rotary.org</ButtonLink>
              <ButtonLink variant="secondary" href={`/club-admin-dashboard/goal-setting${q}`}>Open Goal Setting</ButtonLink>
            </div>
          </AgCard>
        ) : (
          <AgCard className="lg:col-span-7">
            <AgSectionHead title="Fund split" hint="Each fund's share of the total achieved" />
            <AgShareBar
              metric="Achieved"
              total={fmtUsd(total)}
              items={funds.map((f) => ({ id: f.id, name: f.name, value: f.value ?? 0, display: fmtUsd(f.value) }))}
            />
          </AgCard>
        )}

        <AgCard className="lg:col-span-5">
          <AgSectionHead
            title="Goal vs achieved"
            hint={hasGoals ? "Each fund against the club's goal for the year" : "No goals set for this year yet"}
            action={hasGoals ? <Chip variant="subtle" color="gray">Goal <span className="ms-1 tabular-nums">{fmtUsd(totalGoal)}</span></Chip> : undefined}
          />
          {total === 0 && <p className="m-0 mb-4 text-body-2-medium text-text-tertiary">{risao}</p>}
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {funds.map((f) => (
              <li key={f.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-body-medium text-text-primary">{f.name}</span>
                  <span className="shrink-0 text-body-semibold tabular-nums text-text-primary">
                    {fmtUsd(f.value)}
                    <span className="text-body-medium text-text-secondary"> / {f.goal > 0 ? fmtUsd(f.goal) : "no goal"}</span>
                  </span>
                </div>
                <AgProgress value={f.goal > 0 ? ((f.value ?? 0) / f.goal) * 100 : 0} label={`${f.name}: ${fmtUsd(f.value)} of ${fmtUsd(f.goal)} goal`} />
                {total > 0 && <span className="text-caption-1-medium text-text-tertiary">{f.source}</span>}
              </li>
            ))}
          </ul>
          {!hasGoals && (
            <div className="mt-5">
              <ButtonLink size="small" variant="secondary" href={`/club-admin-dashboard/goal-setting${q}`}>Set Foundation goals</ButtonLink>
            </div>
          )}
        </AgCard>
      </div>
    </div>
  );
}
