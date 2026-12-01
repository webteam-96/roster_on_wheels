"use client";

import { useEffect, useState } from "react";
import { Award, DollarSign, Heart, TrendingUp, Users, Wallet } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import KpiCard from "@/components/dashboard/KpiCard";
import { getGoalCategories, getClubGoalForm, getGoalRotaryOrgValues, type GoalRotaryOrgValues } from "@/services/api";
import type { GoalCategoryFormDto } from "@/types/goalSetting";

// Club Foundation page (user 2026-10-08): ONLY the Achieved figures, read straight from the club's
// Goal Setting TRF form, so this page and Club Goal Setting can never show different numbers.
// Same KPI cards the (now hidden) Contribution Records section used. "As on" = last imported month.
// SAME FIGURES EVERYWHERE (user 2026-11-25): Annual Fund + PolioPlus come from Rotary.org ("Sync from Rotary.org" by
// the DG or the Club Admin) when the club has those goals in Rotary Club Central, with the sync date; otherwise the
// RISAO import figure is shown (labelled so). Endowment / Other Funds / AF per capita = RISAO monthly import (Super
// Admin). Every box says where its figure comes from and as on when.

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

  if (loading) return <div className="flex justify-center py-10"><RotaryLoader size="md" /></div>;
  if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;

  // Achieved values by field key (the club's Goal Setting TRF "Achieved" rows).
  const val = (key: string) => form?.fields.find((f) => f.fieldKey === key)?.numericValue ?? null;
  // The message on each card (user 2026-11-25: per card, no badge / note box).
  const risao = form?.achievedAsOn ? `Updated from RISAO as on ${form.achievedAsOn}` : "RISAO - not imported yet";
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
  const afVal = af ? af.value : val("club_annual_fund_ytd");
  const ppVal = pp ? pp.value : val("club_polioplus_ytd");
  // Total = the funds as shown (Rotary.org figures included); the stored total when nothing came from Rotary.org.
  // Total = every card added up, AF Per Capita (RISAO figure, as it is) included (user 2026-11-25).
  const total = (afVal ?? 0) + (ppVal ?? 0) + (val("club_endowment_ytd") ?? 0) + (val("club_other_funds_ytd") ?? 0) + (val("club_af_per_capita") ?? 0);
  const src = (r: { on: string } | null) => (r ? `Updated from Rotary.org as on ${r.on}` : risao);

  return (
    <div className="space-y-3">
      {/* Header — the "As on" date must be clearly visible (user 2026-10-08). */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Foundation Achieved</h2>
          {form && <p className="text-xs text-slate-500 mt-0.5">RY {form.yearLabel} · {form.entityName}</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiCard title="Total"         value={fmtUsd(total)}                       subtitle="Annual Fund + PolioPlus + Endowment + Other Funds + AF Per Capita" subtitleWrap icon={DollarSign} color="gold" />
        <KpiCard title="Annual Fund"   value={fmtUsd(afVal)}                       subtitle={src(af)} subtitleWrap          icon={TrendingUp} color="blue" />
        <KpiCard title="PolioPlus"     value={fmtUsd(ppVal)}                       subtitle={src(pp)} subtitleWrap          icon={Heart}      color="purple" />
        <KpiCard title="Endowment"     value={fmtUsd(val("club_endowment_ytd"))}   subtitle={risao} subtitleWrap icon={Award}      color="gold" />
        <KpiCard title="Other Funds"   value={fmtUsd(val("club_other_funds_ytd"))} subtitle={risao} subtitleWrap icon={Wallet}     color="green" />
        <KpiCard title="AF Per Capita" value={fmtUsd(val("club_af_per_capita"))}   subtitle={risao} subtitleWrap icon={Users} color="teal" />
      </div>
    </div>
  );
}
