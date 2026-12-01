"use client";

// District Set Goals → Questions → "RCC Set Points" (user 2026-11-23): the 26 RCC questions by category, and the
// DG sets the points of each one - the same fields as an Auto Fetch question (Points, For every, Bonus, Min / Max).
// The club earns them from its Rotary.org Achieved, worked out live by the API after every sync. SEPARATE from District
// Awards: these points count in District Set Goals only (never in District Awards' Club Points).

import { Table } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Loader2, Save } from "@/components/icons";
import { apiClient as api } from "@/services/goalFlowApi";

interface RccPointItem {
  itemNo: number; category: string; title: string; points: number; perUnit: number;
  isBonus: boolean; bonusPoints: number; minBonus: number; maxBonus: number;
}

// The example under each question - the SAME formula as the API (GoalFlowController.RccPointsOf), on a sample figure.
export function pointsFor(it: RccPointItem, achieved: number): { base: number; bonus: number } {
  const count = Math.floor(achieved), per = Math.max(1, it.perUnit || 1);
  if (count <= 0) return { base: 0, bonus: 0 };
  if (!it.isBonus) return { base: Math.trunc(count / per) * it.points, bonus: 0 };
  if (!it.minBonus && !it.maxBonus) return { base: Math.trunc(count / per) * it.points, bonus: it.bonusPoints };
  const capped = it.maxBonus > 0 && count > it.maxBonus ? it.maxBonus : count;
  return { base: Math.trunc(capped / per) * it.points, bonus: it.minBonus > 0 && count >= it.minBonus ? it.bonusPoints : 0 };
}
function exampleOf(it: RccPointItem): string {
  if (!(it.points > 0) && !(it.isBonus && it.bonusPoints > 0)) return "No points set - this question gives 0 points.";
  const sample = Math.max(12, it.minBonus || 0, it.perUnit || 1);
  const { base, bonus } = pointsFor(it, sample);
  const f = (v: number) => v.toLocaleString();
  return `Example: ${f(sample)} achieved → ${f(base)} points${it.isBonus ? ` + ${f(bonus)} bonus = ${f(base + bonus)} points` : ""}`;
}

export default function RccSetPointsTab({ districtId, yearId }: { districtId: number; yearId: number | null }) {
  const [items, setItems] = useState<RccPointItem[] | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!districtId || !yearId) return;
    setItems(null); setDirty(false); setMsg(null);
    api.get(`/api/goal-flow/district-set-goals/district/${districtId}/rcc-points`, { params: { yearId } })
      .then((r) => { setItems(r.data.items); setCanEdit(!!r.data.canEdit); })
      .catch(() => setMsg({ ok: false, text: "Failed to load the Points for RCC." }));
  }, [districtId, yearId]);

  const groups = useMemo(() => {
    const out: { category: string; rows: RccPointItem[] }[] = [];
    (items ?? []).forEach((it) => {
      const g = out.find((x) => x.category === it.category);
      if (g) g.rows.push(it); else out.push({ category: it.category, rows: [it] });
    });
    return out;
  }, [items]);

  const set = (no: number, patch: Partial<RccPointItem>) => {
    setItems((xs) => (xs ?? []).map((x) => (x.itemNo === no ? { ...x, ...patch } : x)));
    setDirty(true); setMsg(null);
  };
  const n = (v: string) => (v === "" ? 0 : Math.max(0, Number(v) || 0));

  const save = async () => {
    if (!items || !yearId) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api.put(`/api/goal-flow/district-set-goals/district/${districtId}/rcc-points`, { yearId, items });
      setMsg({ ok: true, text: r.data?.message || "Points for RCC saved." }); setDirty(false);
    } catch (e: any) {
      setMsg({ ok: false, text: e?.response?.data?.message || "Failed to save the Points for RCC." });
    } finally { setBusy(false); }
  };

  if (!items) return msg ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{msg.text}</p>
    : <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 size={14} className="animate-spin" /> Loading RCC questions…</div>;

  const inp = "h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-right text-sm tabular-nums disabled:bg-slate-50 disabled:text-slate-400";
  // Two clean lines at most - never overlapping (user 2026-11-23).
  const th = "px-2 py-2 text-center align-bottom leading-tight whitespace-normal";
  return (
    <div className="space-y-4">
      {/* How the points work (RIZones 2026-11-23: Bonus / Min / Max were not clear). */}
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <b>Points</b> = achieved ÷ <b>For every</b> × Points. <b>Bonus points</b> are added once when achieved reaches
        <b> Bonus when achieved ≥</b>. <b>Count up to</b> caps how many achieved are counted (0 = no limit).
      </p>
      <div className="w-fit max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {/* Fixed widths, not stretched to the screen: the inputs sit right after the question. */}
        <Table bare className="w-[1010px] table-fixed text-sm">
          <colgroup>
            <col className="w-[400px]" />
            <col className="w-[90px]" /><col className="w-[100px]" /><col className="w-[80px]" />
            <col className="w-[100px]" /><col className="w-[120px]" /><col className="w-[120px]" />
          </colgroup>
          <thead>
            <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2 text-left align-bottom">Question</th>
              <th className={th}>Points</th>
              <th className={th}>For every (achieved)</th>
              <th className={th}>Give bonus?</th>
              <th className={th}>Bonus points</th>
              <th className={th}>Bonus when achieved ≥</th>
              <th className={th}>Count up to (max)</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.category}>
                <tr><td colSpan={7} className="bg-[#0B2A5E] px-4 py-2 text-sm font-bold text-white">{g.category}</td></tr>
                {g.rows.map((it) => (
                  <tr key={it.itemNo} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-800">{it.title}</span>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">Auto Fetch · Rotary.org</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">{exampleOf(it)}</div>
                    </td>
                    <td className="px-2 py-2"><input className={inp} type="number" min={0} step="any" disabled={!canEdit} value={it.points}
                      onChange={(e) => set(it.itemNo, { points: n(e.target.value) })} aria-label={`Points for ${it.title}`} /></td>
                    <td className="px-2 py-2"><input className={inp} type="number" min={1} step={1} disabled={!canEdit} value={it.perUnit}
                      onChange={(e) => set(it.itemNo, { perUnit: Math.max(1, Math.trunc(n(e.target.value)) || 1) })} aria-label={`For every for ${it.title}`} /></td>
                    <td className="px-2 py-2 text-center"><input type="checkbox" className="mt-2.5 h-4 w-4" disabled={!canEdit} checked={it.isBonus}
                      onChange={(e) => set(it.itemNo, { isBonus: e.target.checked })} aria-label={`Give bonus for ${it.title}`} /></td>
                    <td className="px-2 py-2"><input className={inp} type="number" min={0} step="any" disabled={!canEdit || !it.isBonus} value={it.bonusPoints}
                      onChange={(e) => set(it.itemNo, { bonusPoints: n(e.target.value) })} aria-label={`Bonus points for ${it.title}`} /></td>
                    <td className="px-2 py-2"><input className={inp} type="number" min={0} step={1} disabled={!canEdit || !it.isBonus} value={it.minBonus}
                      onChange={(e) => set(it.itemNo, { minBonus: Math.trunc(n(e.target.value)) })} aria-label={`Bonus when achieved at least for ${it.title}`} /></td>
                    <td className="px-2 py-2"><input className={inp} type="number" min={0} step={1} disabled={!canEdit || !it.isBonus} value={it.maxBonus}
                      onChange={(e) => set(it.itemNo, { maxBonus: Math.trunc(n(e.target.value)) })} aria-label={`Count up to for ${it.title}`} /></td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </Table>
      </div>
      {msg && <p className={`rounded-lg px-4 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      {canEdit && (
        <div className="sticky bottom-3 flex items-center justify-end gap-3">
          {dirty && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 shadow">Unsaved changes</span>}
          <Button type="button" onClick={save} disabled={busy || !dirty}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save Points for RCC
          </Button>
        </div>
      )}
    </div>
  );
}
