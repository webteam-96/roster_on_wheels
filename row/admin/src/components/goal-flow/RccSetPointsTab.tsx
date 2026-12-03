"use client";

// District Set Goals → Questions → "RCC Set Points" (user 2026-11-23): the 26 RCC questions by category, and the
// DG sets the points of each one - the same fields as an Auto Fetch question (Points, For every, Bonus, Min / Max).
// The club earns them from its Rotary.org Achieved, worked out live by the API after every sync. SEPARATE from District
// Awards: these points count in District Set Goals only (never in District Awards' Club Points).

// AG design (3 Dec): AgTable, BoardUI Input / Checkbox, Chip status; same load / save calls.

import { Fragment, useEffect, useMemo, useState } from "react";
import { RiSaveLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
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

  if (!items) return msg
    ? <p role="alert" className="m-0 rounded-2lg bg-status-rose-background px-4 py-3 text-body-regular text-status-rose-text">{msg.text}</p>
    : (
      <div className="space-y-3" aria-busy="true" aria-label="Loading RCC questions">
        <Skeleton className="h-12 w-full rounded-2lg" />
        {[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} className="h-14 w-full rounded-2lg" />)}
      </div>
    );

  const thC = cx(agTh, "whitespace-normal text-center leading-tight");
  const box = (label: string, value: number, disabled: boolean, onChange: (v: string) => void) => (
    <Input size="small" type="number" aria-label={label} inputMode="decimal" isDisabled={disabled} inputClassName="text-end tabular-nums"
      value={String(value ?? 0)} onChange={onChange} />
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-headline-semibold text-text-primary">Points for RCC</h2>
          {/* How the points work (RIZones 2026-11-23: Bonus / Min / Max were not clear). */}
          <p className="m-0 mt-1 max-w-3xl text-body-regular text-text-secondary">
            Points = achieved ÷ For every × Points. Bonus points are added once when achieved reaches &quot;Bonus when achieved ≥&quot;.
            &quot;Count up to&quot; caps how many achieved are counted (0 = no limit).
          </p>
        </div>
        {!canEdit && <Chip variant="caption" color="neutral">View only</Chip>}
      </div>
      <AgTable label="Points for RCC">
        {/* Fixed widths: the inputs sit right after the question; scrolls sideways on phones. */}
        <colgroup>
          <col className="w-[400px]" />
          <col className="w-[96px]" /><col className="w-[104px]" /><col className="w-[84px]" />
          <col className="w-[104px]" /><col className="w-[120px]" /><col className="w-[120px]" />
        </colgroup>
        <thead>
          <tr>
            <th className={cx(agTh, "min-w-[18rem]")}>Question</th>
            <th className={thC}>Points</th>
            <th className={thC}>For every (achieved)</th>
            <th className={thC}>Give bonus?</th>
            <th className={thC}>Bonus points</th>
            <th className={thC}>Bonus when achieved ≥</th>
            <th className={thC}>Count up to (max)</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.category}>
              <tr>
                <td colSpan={7} className="border-t border-separator-border bg-background-tertiary-default px-4 py-2 text-headline-medium text-text-primary">
                  {g.category} <span className="ms-1 text-caption-1-medium tabular-nums text-text-tertiary">{g.rows.length}</span>
                </td>
              </tr>
              {g.rows.map((it) => (
                <tr key={it.itemNo}>
                  <td className={agTd}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body-medium text-text-primary">{it.title}</span>
                      <Chip variant="caption" color="blue">Auto Fetch · Rotary.org</Chip>
                    </div>
                    <div className="mt-1 text-caption-1-medium tabular-nums text-text-tertiary">{exampleOf(it)}</div>
                  </td>
                  <td className={cx(agTd, "px-2")}>{box(`Points for ${it.title}`, it.points, !canEdit, (v) => set(it.itemNo, { points: n(v) }))}</td>
                  <td className={cx(agTd, "px-2")}>{box(`For every for ${it.title}`, it.perUnit, !canEdit, (v) => set(it.itemNo, { perUnit: Math.max(1, Math.trunc(n(v)) || 1) }))}</td>
                  <td className={cx(agTd, "px-2")}>
                    <div className="flex justify-center">
                      <Checkbox aria-label={`Give bonus for ${it.title}`} isDisabled={!canEdit} isSelected={it.isBonus} onChange={(v) => set(it.itemNo, { isBonus: v })} />
                    </div>
                  </td>
                  <td className={cx(agTd, "px-2")}>{box(`Bonus points for ${it.title}`, it.bonusPoints, !canEdit || !it.isBonus, (v) => set(it.itemNo, { bonusPoints: n(v) }))}</td>
                  <td className={cx(agTd, "px-2")}>{box(`Bonus when achieved at least for ${it.title}`, it.minBonus, !canEdit || !it.isBonus, (v) => set(it.itemNo, { minBonus: Math.trunc(n(v)) }))}</td>
                  <td className={cx(agTd, "px-2")}>{box(`Count up to for ${it.title}`, it.maxBonus, !canEdit || !it.isBonus, (v) => set(it.itemNo, { maxBonus: Math.trunc(n(v)) }))}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </AgTable>
      {msg && <p role="status" className={cx("m-0 rounded-2lg px-4 py-2 text-body-regular", msg.ok ? "bg-status-lime-background text-status-lime-text" : "bg-status-rose-background text-status-rose-text")}>{msg.text}</p>}
      {canEdit && (
        <div className="sticky bottom-3 flex items-center justify-end gap-3">
          {dirty && <Chip color="orange">Unsaved changes</Chip>}
          <Button leadingIcon={RiSaveLine} onClick={save} disabled={busy || !dirty}>{busy ? "Saving..." : "Save Points for RCC"}</Button>
        </div>
      )}
    </div>
  );
}
