"use client";

// District Set Goals → Questions → "All Questions" (user 2026-11-26, Super Admin only for now): every question of the
// year on ONE screen, category by category - RCC (built in for every district: points only, never added or deleted),
// Auto Fetch and Manual Entry (edit / delete, "+ Add question" inside the category). It saves to the SAME places as the
// "Points for RCC", "Auto Fetch Question" and "Manual Entry Question" tabs, so both views always show the same.

import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, ChevronDown, ChevronRight, Loader2, AlertTriangle, GripVertical } from "@/components/icons";
import { apiClient as api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import AlertModal from "@/components/AlertModal";
import { fmtInt } from "@/components/dashboard/formatters";

export interface RccPointItem {
  itemNo: number; category: string; title: string; points: number; perUnit: number;
  isBonus: boolean; bonusPoints: number; minBonus: number; maxBonus: number;
}

type Kind = "RCC" | "Auto" | "Manual";
interface Row {
  key: string; kind: Kind; title: string; detail: string; onEdit?: () => void; onDelete?: () => void;
  /** The district's own question (Auto / Manual) - can be dragged inside its category; RCC rows have none. */
  order?: { kind: "auto" | "manual"; id: number; sort: number };
}
export type OrderItem = { kind: "auto" | "manual"; id: number; sortOrder: number };

const KIND_STYLE: Record<Kind, string> = {
  RCC: "bg-amber-50 text-amber-800 ring-amber-200",
  Auto: "bg-violet-50 text-violet-700 ring-violet-200",
  Manual: "bg-sky-50 text-sky-700 ring-sky-200",
};
const KIND_LABEL: Record<Kind, string> = { RCC: "RCC", Auto: "Auto Fetch", Manual: "Manual Entry" };
const n0 = (v: any) => Math.round(Number(v) || 0);
// The Rotary.org (RCC) sections, in Rotary.org order - shown first.
// Same order as Goal Setting / the Overview (goalRotaryLayout SECTION_TABS): Membership, Foundation, Public Image, Youth Service.
export const RCC_CATEGORY_ORDER = ["Expand Our Reach", "Increase Our Impact", "Increase Our Ability to Adapt", "Enhance Participant Engagement"];
// Plain name in brackets - many people don't know the Rotary.org section names (user 2026-11-26). Same names as
// Goal Setting's tab headings (goalRotaryLayout SECTION_CATEGORY).
const RCC_PLAIN: Record<string, string> = {
  "expand our reach": "Membership", "increase our impact": "Foundation",
  "enhance participant engagement": "Youth Service", "increase our ability to adapt": "Public Image",
};
export const withPlain = (name: string) => { const p = RCC_PLAIN[(name || "").trim().toLowerCase()]; return p ? `${name} (${p})` : name; };
const ANSWER: Record<string, string> = { number: "Number", yesno: "Yes / No", choose_one: "Options", text: "Text" };

function pointsText(p: any, perUnit?: number, bonus?: { isBonus?: boolean; bonusPoints?: number }) {
  if (!(Number(p) > 0) && !(bonus?.isBonus && Number(bonus.bonusPoints) > 0)) return "No points set";
  let s = `${fmtInt(n0(p))} points${perUnit && perUnit > 1 ? ` for every ${fmtInt(perUnit)}` : ""}`;
  if (bonus?.isBonus) s += ` · Bonus ${fmtInt(n0(bonus.bonusPoints))}`;
  return s;
}

export default function AllQuestionsTab({
  districtId, yearId, canEdit, categories, autoQuestions, manualCriteria, rccItems, rccCanEdit, onRccSaved,
  onAddAuto, onAddManual, onEditAuto, onDeleteAuto, onEditManual, onDeleteManualSub, onReorder,
}: {
  districtId: number; yearId: number | null; canEdit: boolean;
  categories: any[]; autoQuestions: any[]; manualCriteria: any[];
  rccItems: RccPointItem[] | null; rccCanEdit: boolean; onRccSaved: () => void;
  onAddAuto: (categoryId: number) => void; onAddManual: (categoryId: number) => void;
  onEditAuto: (q: any) => void; onDeleteAuto: (q: any) => void;
  onEditManual: (mc: any) => void; onDeleteManualSub: (mc: any, subId: number) => Promise<void>;
  /** Saves the new order of the district's own questions of ONE category (drag and drop). */
  onReorder: (items: OrderItem[]) => Promise<void>;
}) {
  const [filter, setFilter] = useState<"All" | Kind>("All");
  // All categories start closed (user 2026-11-26) - click a category to open it.
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<{ group: string; key: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [ordering, setOrdering] = useState<string | null>(null);
  const [addIn, setAddIn] = useState<{ id: number; name: string } | null>(null);
  const [editRcc, setEditRcc] = useState<RccPointItem | null>(null);
  const [rccBusy, setRccBusy] = useState(false);
  const [rccErr, setRccErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ text: string; run: () => Promise<void> | void } | null>(null);

  // Category by category: the district's categories (sort order), each with its RCC, Auto and Manual questions.
  // An RCC section the district has no category for is still shown (RCC questions are in every district).
  const groups = useMemo(() => {
    const same = (a: string, b: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
    const out: { id: number | null; name: string; rows: Row[] }[] = [];
    // RCC categories first, in Rotary.org order; then the district's own categories in their sort order (user 2026-11-26).
    const rccRank = (name: string) => RCC_CATEGORY_ORDER.findIndex((x) => same(x, name));
    const cats = [...categories].sort((a, b) => {
      const ra = rccRank(a.categoryName), rb = rccRank(b.categoryName);
      if (ra >= 0 || rb >= 0) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
      return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
    });
    const rccRow = (it: RccPointItem): Row => ({
      key: `r${it.itemNo}`, kind: "RCC", title: it.title,
      detail: `${pointsText(it.points, it.perUnit, it)} · from Rotary.org`,
      onEdit: rccCanEdit ? () => { setRccErr(null); setEditRcc({ ...it }); } : undefined,
    });
    const autoRows = (catId: number): Row[] => autoQuestions.filter((q) => Number(q.categoryId) === catId).map((q) => ({
      key: `a${q.id}`, kind: "Auto", title: q.activityName, order: { kind: "auto", id: Number(q.id), sort: Number(q.sortOrder) || 0 },
      detail: (q.subItems?.length ? `${q.subItems.length} sub item(s) · ` : "") + pointsText(q.points, Number(q.perUnit), q),
      onEdit: canEdit ? () => onEditAuto(q) : undefined,
      onDelete: canEdit ? () => onDeleteAuto(q) : undefined,
    }));
    const manualRows = (catId: number): Row[] => manualCriteria.filter((m) => Number(m.categoryId) === catId).flatMap((m) =>
      (m.subCriteria || []).map((sc: any) => ({
        key: `m${m.id}-${sc.id}`, kind: "Manual" as Kind, title: sc.subCriteriaTitle, order: { kind: "manual" as const, id: Number(sc.id), sort: Number(sc.sortOrder) || 0 },
        detail: `${ANSWER[String(sc.answerType)] ?? sc.answerType} · ` + (sc.answerType === "choose_one"
          ? `${fmtInt(sc.options?.length ?? 0)} options` : pointsText(sc.points, 1, sc)),
        onEdit: canEdit ? () => onEditManual(m) : undefined,
        onDelete: canEdit ? () => setConfirm({ text: `Delete the question "${sc.subCriteriaTitle}"? Club answers to it are removed from the points.`, run: () => onDeleteManualSub(m, sc.id) }) : undefined,
      })));
    cats.forEach((c) => out.push({
      id: Number(c.id), name: c.categoryName,
      // RCC questions first (Rotary.org order), then the district's own Auto / Manual questions in their saved order.
      rows: [...(rccItems ?? []).filter((it) => same(it.category, c.categoryName)).map(rccRow),
        ...[...autoRows(Number(c.id)), ...manualRows(Number(c.id))].map((r, i) => ({ r, i }))
          .sort((a, b) => (a.r.order!.sort - b.r.order!.sort) || (a.i - b.i)).map((x) => x.r)],
    }));
    const rest = (rccItems ?? []).filter((it) => !cats.some((c) => same(it.category, c.categoryName)));
    [...new Set(rest.map((it) => it.category))].forEach((name) =>
      out.push({ id: null, name, rows: rest.filter((it) => it.category === name).map(rccRow) }));
    // An RCC section the district has no category for still goes with the RCC ones at the top.
    const rank = (g: { name: string }) => { const r = rccRank(g.name); return r < 0 ? 99 : r; };
    return out.map((g, i) => ({ g, i })).sort((a, b) => (rank(a.g) - rank(b.g)) || (a.i - b.i)).map((x) => x.g);
  }, [categories, autoQuestions, manualCriteria, rccItems, rccCanEdit, canEdit, onEditAuto, onDeleteAuto, onEditManual, onDeleteManualSub]);

  const count = (k: Kind) => groups.reduce((s, g) => s + g.rows.filter((r) => r.kind === k).length, 0);
  const toggle = (name: string) => setOpen((s) => { const x = new Set(s); if (x.has(name)) x.delete(name); else x.add(name); return x; });

  // Drag a question onto another one of the SAME category: it goes to that place; the category's own questions are
  // then numbered 1, 2, 3... and saved (RCC questions always stay on top).
  const dropOn = async (group: { name: string; rows: Row[] }, targetKey: string) => {
    const d = drag; setDrag(null); setOver(null);
    if (!d || d.group !== group.name || d.key === targetKey) return;
    const own = group.rows.filter((r) => r.order);
    const from = own.findIndex((r) => r.key === d.key), to = own.findIndex((r) => r.key === targetKey);
    if (from < 0 || to < 0) return;
    const next = [...own]; const [moved] = next.splice(from, 1); next.splice(to, 0, moved);
    setOrdering(group.name);
    try { await onReorder(next.map((r, i) => ({ kind: r.order!.kind, id: r.order!.id, sortOrder: i + 1 }))); }
    finally { setOrdering(null); }
  };

  const saveRcc = async () => {
    if (!editRcc || !rccItems || !yearId) return;
    setRccBusy(true); setRccErr(null);
    try {
      const items = rccItems.map((x) => (x.itemNo === editRcc.itemNo ? editRcc : x));
      await api.put(`/api/goal-flow/district-set-goals/district/${districtId}/rcc-points`, { yearId, items });
      setEditRcc(null); onRccSaved();
    } catch (e: any) { setRccErr(e?.response?.data?.message || "Failed to save the points."); }
    finally { setRccBusy(false); }
  };
  const num = (v: string) => (v === "" ? 0 : Math.max(0, Math.trunc(Number(v) || 0)));

  if (rccItems == null) return <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 size={14} className="animate-spin" /> Loading questions…</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          All questions of the year by category. <b>RCC</b> questions come from Rotary.org and are in every district - only their points can be changed.
        </p>
        <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          {(["All", "RCC", "Auto", "Manual"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setFilter(k)}
              className={`rounded-md px-3 py-1.5 ${filter === k ? "bg-white text-[#0B2A5E] shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
              {k === "All" ? "All" : KIND_LABEL[k]} <span className="tabular-nums text-slate-400">({k === "All" ? count("RCC") + count("Auto") + count("Manual") : count(k)})</span>
            </button>
          ))}
        </div>
        </div>
      </div>

      {groups.map((g) => {
        const rows = g.rows.filter((r) => filter === "All" || r.kind === filter);
        const isClosed = !open.has(g.name);
        const canDrag = canEdit && filter === "All" && ordering == null;
        return (
          <section key={g.name} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <button type="button" onClick={() => toggle(g.name)} className="flex items-center gap-2 text-left text-sm font-bold text-[#0B2A5E]">
                {isClosed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                {withPlain(g.name)} <span className="font-medium text-slate-400">({fmtInt(g.rows.length)})</span>
                {ordering === g.name && <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"><Loader2 size={12} className="animate-spin" /> Saving order…</span>}
              </button>
              {canEdit && g.id != null && (
                <Button size="sm" variant="outline" onClick={() => setAddIn({ id: g.id!, name: g.name })}><Plus className="mr-1 h-3.5 w-3.5" />Add question</Button>
              )}
            </div>
            {!isClosed && (rows.length === 0 ? (
              <p className="px-4 py-4 text-xs text-slate-400">{filter === "All" ? "No questions in this category yet." : `No ${KIND_LABEL[filter as Kind]} questions in this category.`}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <li key={r.key}
                    draggable={canDrag && !!r.order}
                    onDragStart={(e) => { if (!r.order) return; e.dataTransfer.effectAllowed = "move"; setDrag({ group: g.name, key: r.key }); }}
                    onDragOver={(e) => { if (drag && drag.group === g.name && r.order) { e.preventDefault(); setOver(r.key); } }}
                    onDragLeave={() => setOver((o) => (o === r.key ? null : o))}
                    onDrop={(e) => { e.preventDefault(); if (r.order) dropOn(g, r.key); }}
                    onDragEnd={() => { setDrag(null); setOver(null); }}
                    className={`flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50/40 ${over === r.key && drag?.key !== r.key ? "border-t-2 border-t-[#0B2A5E]" : ""} ${drag?.key === r.key ? "opacity-50" : ""}`}>
                    <span className={`w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ring-1 ${KIND_STYLE[r.kind]}`}>{KIND_LABEL[r.kind]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">{r.title}</p>
                      <p className="text-xs tabular-nums text-slate-500">{r.detail}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {r.onEdit && <Button variant="ghost" size="icon" title={r.kind === "RCC" ? "Edit points" : "Edit"} onClick={r.onEdit}><Pencil className="h-4 w-4" /></Button>}
                      {r.onDelete && <Button variant="ghost" size="icon" title="Delete" className="text-destructive" onClick={r.onDelete}><Trash2 className="h-4 w-4" /></Button>}
                      {/* Drag handle on the right (user 2026-11-26); RCC rows keep the Rotary.org order. */}
                      {canEdit && (r.order
                        ? <span title={canDrag ? "Drag to change the order" : "Show All to change the order"} className={`inline-flex h-9 w-9 items-center justify-center ${canDrag ? "cursor-grab text-slate-400 hover:text-slate-700" : "text-slate-200"}`}><GripVertical size={16} /></span>
                        : <span className="inline-block w-9" title="RCC questions keep the Rotary.org order" />)}
                    </div>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        );
      })}

      {/* + Add question: Auto Fetch or Manual Entry only - RCC questions are already in every district. */}
      <Dialog open={!!addIn} onOpenChange={(o) => !o && setAddIn(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add question - {withPlain(addIn?.name ?? "")}</DialogTitle>
            <DialogDescription>RCC questions are already in every district, so only Auto Fetch or Manual Entry questions can be added.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => { const c = addIn!; setAddIn(null); onAddAuto(c.id); }}
              className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-left hover:border-violet-400">
              <p className="text-sm font-bold text-violet-800">Auto Fetch</p>
              <p className="mt-1 text-xs text-violet-700">Counted by the system from the club&apos;s data (meetings, projects, members…).</p>
            </button>
            <button type="button" onClick={() => { const c = addIn!; setAddIn(null); onAddManual(c.id); }}
              className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-left hover:border-sky-400">
              <p className="text-sm font-bold text-sky-800">Manual Entry</p>
              <p className="mt-1 text-xs text-sky-700">The club answers it: a number, Yes / No or options.</p>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* RCC: edit points only (same fields as the "Points for RCC" tab). */}
      <Dialog open={!!editRcc} onOpenChange={(o) => !o && setEditRcc(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit points - {editRcc?.title}</DialogTitle>
            <DialogDescription>RCC question from Rotary.org - the club earns these points from its Rotary.org Achieved.</DialogDescription>
          </DialogHeader>
          {editRcc && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label className="text-xs">Points</Label><Input type="number" min={0} step="1" value={editRcc.points || ""} onChange={(e) => setEditRcc({ ...editRcc, points: num(e.target.value) })} /></div>
                <div><Label className="text-xs">For every</Label><Input type="number" min={1} step="1" value={editRcc.perUnit || 1} onChange={(e) => setEditRcc({ ...editRcc, perUnit: Math.max(1, num(e.target.value)) })} /></div>
              </div>
              <div className="flex items-center gap-2"><Switch checked={editRcc.isBonus} onCheckedChange={(v) => setEditRcc({ ...editRcc, isBonus: v })} /><Label className="text-sm">Bonus</Label></div>
              {editRcc.isBonus && (
                <div className="grid grid-cols-3 gap-2">
                  <div><Label className="text-xs">Bonus points</Label><Input type="number" min={0} step="1" value={editRcc.bonusPoints || ""} onChange={(e) => setEditRcc({ ...editRcc, bonusPoints: num(e.target.value) })} /></div>
                  <div><Label className="text-xs">Bonus when achieved ≥</Label><Input type="number" min={0} step="1" value={editRcc.minBonus || ""} onChange={(e) => setEditRcc({ ...editRcc, minBonus: num(e.target.value) })} /></div>
                  <div><Label className="text-xs">Count up to</Label><Input type="number" min={0} step="1" value={editRcc.maxBonus || ""} onChange={(e) => setEditRcc({ ...editRcc, maxBonus: num(e.target.value) })} /></div>
                </div>
              )}
              {rccErr && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{rccErr}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRcc(null)}>Cancel</Button>
            <Button onClick={saveRcc} disabled={rccBusy}>{rccBusy ? "Saving..." : "Save points"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertModal open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} icon={AlertTriangle} iconClassName="text-destructive"
        title="Delete question" description={confirm?.text ?? ""} confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={async () => { const c = confirm; setConfirm(null); await c?.run(); }} cancelLabel="Cancel" onCancel={() => setConfirm(null)} />
    </div>
  );
}
