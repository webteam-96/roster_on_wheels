"use client";

// District Set Goals → Questions → "All Questions" (user 2026-11-26, Super Admin only for now): every question of the
// year on ONE screen, category by category - RCC (built in for every district: points only, never added or deleted),
// Auto Fetch and Manual Entry (edit / delete, "+ Add question" inside the category). It saves to the SAME places as the
// "Points for RCC", "Auto Fetch Question" and "Manual Entry Question" tabs, so both views always show the same.

// AG design (3 Dec): each category is its own card with an AgTable of questions; BoardUI controls in the dialogs.

import { startTransition, useMemo, useState } from "react";
import { RiAddLine, RiArrowDownSLine, RiArrowRightSLine, RiDeleteBinLine, RiDraggable, RiPencilLine } from "@remixicon/react";
import { AlertTriangle } from "@/components/icons";
import { apiClient as api } from "@/services/api";
import { Button } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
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

const KIND_COLOR: Record<Kind, ChipColor> = { RCC: "orange", Auto: "blue", Manual: "neutral" };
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

  if (rccItems == null)
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
        <Skeleton className="h-10 w-80 rounded-2lg" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-2lg" />)}
      </div>
    );

  const total = count("RCC") + count("Auto") + count("Manual");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-headline-semibold text-text-primary">All questions</h2>
          <p className="m-0 mt-1 max-w-2xl text-body-regular text-text-secondary">
            Every question of the year by category. RCC questions come from Rotary.org and are in every district: only their points can be changed.
          </p>
        </div>
        <div className="w-full overflow-x-auto sm:w-auto">
        <SegmentedControl aria-label="Question type" selectedKeys={[filter]} className="w-max"
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setFilter(k as "All" | Kind)); }}>
          {(["All", "RCC", "Auto", "Manual"] as const).map((k) => (
            <SegmentedControlItem key={k} id={k}>
              {k === "All" ? "All" : KIND_LABEL[k]} <span className="ms-1.5 tabular-nums text-text-tertiary">{k === "All" ? total : count(k)}</span>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        </div>
      </div>

      {groups.length === 0 && (
        <p className="m-0 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary">
          No categories this year yet. Add a category in the Categories section, then add its questions here.
        </p>
      )}

      {groups.map((g) => {
        const rows = g.rows.filter((r) => filter === "All" || r.kind === filter);
        const isClosed = !open.has(g.name);
        const canDrag = canEdit && filter === "All" && ordering == null;
        return (
          <AgCard key={g.name} padded={false} className="overflow-hidden">
            <div className={cx("flex flex-wrap items-center justify-between gap-2 px-4 py-3", !isClosed && "border-b border-separator-border")}>
              <button type="button" onClick={() => toggle(g.name)} aria-expanded={!isClosed}
                className="flex min-w-0 items-center gap-2 rounded-md text-start outline-focus-ring focus-visible:outline-2">
                {isClosed ? <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-secondary" /> : <RiArrowDownSLine className="size-5 shrink-0 text-foreground-icon-secondary" />}
                <span className="text-headline-medium text-text-primary">{withPlain(g.name)}</span>
                <Chip variant="caption" color="soft" className="tabular-nums">{fmtInt(g.rows.length)}</Chip>
                {ordering === g.name && <span className="text-caption-1-medium text-text-tertiary">Saving order</span>}
              </button>
              {canEdit && g.id != null && (
                <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => setAddIn({ id: g.id!, name: g.name })}>Add question</Button>
              )}
            </div>
            {!isClosed && (rows.length === 0 ? (
              <p className="m-4 rounded-2lg border border-dashed border-border-button-default px-6 py-6 text-center text-body-regular text-text-secondary">
                {filter === "All" ? "No questions in this category yet." : `No ${KIND_LABEL[filter as Kind]} questions in this category.`}
                {canEdit && g.id != null && filter === "All" && " Use Add question to add one."}
              </p>
            ) : (
              <div className="p-2 pt-2 sm:p-4 sm:pt-3">
                <AgTable label={`${g.name} questions`}>
                  <thead>
                    <tr>
                      <th className={cx(agTh, "hidden w-32 sm:table-cell")}>Type</th>
                      <th className={agTh}>Question</th>
                      {canEdit && <th className={cx(agTh, "w-24 text-end sm:w-36")}><span className="sr-only">Actions</span></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key}
                        draggable={canDrag && !!r.order}
                        onDragStart={(e) => { if (!r.order) return; e.dataTransfer.effectAllowed = "move"; setDrag({ group: g.name, key: r.key }); }}
                        onDragOver={(e) => { if (drag && drag.group === g.name && r.order) { e.preventDefault(); setOver(r.key); } }}
                        onDragLeave={() => setOver((o) => (o === r.key ? null : o))}
                        onDrop={(e) => { e.preventDefault(); if (r.order) dropOn(g, r.key); }}
                        onDragEnd={() => { setDrag(null); setOver(null); }}
                        className={cx(over === r.key && drag?.key !== r.key && "[&>td]:border-t-2 [&>td]:border-t-accent-500", drag?.key === r.key && "opacity-50")}>
                        <td className={cx(agTd, "hidden sm:table-cell")}><Chip variant="caption" color={KIND_COLOR[r.kind]}>{KIND_LABEL[r.kind]}</Chip></td>
                        <td className={cx(agTd, "px-3 sm:px-4")}>
                          {/* Phones: the type chip sits above the title (no Type column). */}
                          <Chip variant="caption" color={KIND_COLOR[r.kind]} className="mb-1 sm:hidden">{KIND_LABEL[r.kind]}</Chip>
                          <div className="text-body-medium text-text-primary">{r.title}</div>
                          <div className="mt-0.5 text-caption-1-medium tabular-nums text-text-tertiary">{r.detail}</div>
                        </td>
                        {canEdit && (
                          <td className={cx(agTd, "whitespace-nowrap px-2 text-end sm:px-4")}>
                            <div className="inline-flex items-center gap-0.5 sm:gap-1">
                              {r.onEdit && <Button size="small" variant="ghost" iconOnly leadingIcon={RiPencilLine} aria-label={r.kind === "RCC" ? `Edit points of ${r.title}` : `Edit ${r.title}`} onClick={r.onEdit} />}
                              {r.onDelete && <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${r.title}`} onClick={r.onDelete} />}
                              {/* Drag handle on the right (user 2026-11-26); RCC rows keep the Rotary.org order. */}
                              {r.order
                                ? <span title={canDrag ? "Drag to change the order" : "Show All to change the order"}
                                    className={cx("inline-flex size-8 items-center justify-center", canDrag ? "cursor-grab text-foreground-icon-secondary" : "text-foreground-icon-tertiary opacity-40")}>
                                    <RiDraggable className="size-4" />
                                  </span>
                                : <span className="inline-block size-8" title="RCC questions keep the Rotary.org order" />}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              </div>
            ))}
          </AgCard>
        );
      })}

      {/* + Add question: Auto Fetch or Manual Entry only - RCC questions are already in every district. */}
      <Dialog open={!!addIn} onOpenChange={(o) => !o && setAddIn(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add question: {withPlain(addIn?.name ?? "")}</DialogTitle>
            <DialogDescription>RCC questions are already in every district, so only Auto Fetch or Manual Entry questions can be added.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {([["Auto Fetch", "Counted by the system from the club's data (meetings, projects, members).", () => onAddAuto(addIn!.id)],
              ["Manual Entry", "The club answers it: a number, Yes / No or options.", () => onAddManual(addIn!.id)]] as const).map(([t, d, run]) => (
              <button key={t} type="button" onClick={() => { run(); setAddIn(null); }}
                className="flex flex-col justify-start rounded-2lg border border-border-button-default bg-background-primary-default p-4 text-start outline-focus-ring hover:bg-background-primary-hover focus-visible:outline-2">
                <span className="block text-headline-medium text-text-primary">{t}</span>
                <span className="mt-1 block text-body-regular text-text-secondary">{d}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* RCC: edit points only (same fields as the "Points for RCC" tab). */}
      <Dialog open={!!editRcc} onOpenChange={(o) => !o && setEditRcc(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit points: {editRcc?.title}</DialogTitle>
            <DialogDescription>RCC question from Rotary.org. The club earns these points from its Rotary.org Achieved.</DialogDescription>
          </DialogHeader>
          {editRcc && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Input label="Points" placeholder="0" inputMode="numeric" inputClassName="text-end tabular-nums" value={editRcc.points ? String(editRcc.points) : ""} onChange={(v) => setEditRcc({ ...editRcc, points: num(v) })} />
                <Input label="For every" hint="1 = each one" inputMode="numeric" inputClassName="text-end tabular-nums" value={String(editRcc.perUnit || 1)} onChange={(v) => setEditRcc({ ...editRcc, perUnit: Math.max(1, num(v)) })} />
              </div>
              <Switch isSelected={editRcc.isBonus} onChange={(v) => setEditRcc({ ...editRcc, isBonus: v })}>Bonus</Switch>
              {editRcc.isBonus && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input label="Bonus points" placeholder="0" inputMode="numeric" inputClassName="text-end tabular-nums" value={editRcc.bonusPoints ? String(editRcc.bonusPoints) : ""} onChange={(v) => setEditRcc({ ...editRcc, bonusPoints: num(v) })} />
                  <Input label="Bonus when achieved ≥" placeholder="0" inputMode="numeric" inputClassName="text-end tabular-nums" value={editRcc.minBonus ? String(editRcc.minBonus) : ""} onChange={(v) => setEditRcc({ ...editRcc, minBonus: num(v) })} />
                  <Input label="Count up to" placeholder="0" inputMode="numeric" inputClassName="text-end tabular-nums" value={editRcc.maxBonus ? String(editRcc.maxBonus) : ""} onChange={(v) => setEditRcc({ ...editRcc, maxBonus: num(v) })} />
                </div>
              )}
              {rccErr && <p role="alert" className="m-0 rounded-2lg bg-status-rose-background px-3 py-2 text-body-regular text-status-rose-text">{rccErr}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditRcc(null)}>Cancel</Button>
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
