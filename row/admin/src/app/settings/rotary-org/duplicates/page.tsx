"use client";


import { AgCard, AgSectionHead, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiArrowLeftLine, RiDownloadLine } from "@remixicon/react";
import { toast } from "@/hooks/use-toast";
import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2, Smartphone, Mail, StickyNote, Pencil } from "@/components/icons";
import { getDuplicateList, getAllDuplicates, saveDuplicateRemark, getMergeHistory, revertMerge, type DupPair, type MergeHistoryRow } from "@/services/api";
import { exportToCSV } from "@/utils/csvExport";
import MergeDialog from "./MergeDialog";

import { appLocale } from "@/lib/appFormat";
import Pagination from "@/components/Pagination";
import { SkeletonRows } from "@/components/row/AppKit";
const PAGE_SIZE = 20;
type FilterType = "all" | "mobile" | "email" | "both";

function TypeBadge({ matchTypes }: { matchTypes: string }) {
  const hasMobile = matchTypes.includes("Mobile");
  const hasEmail = matchTypes.includes("Email");
  return (
    <div className="flex flex-wrap gap-1">
      {hasMobile && (
        <Chip variant="caption" color="blue">Mobile</Chip>
      )}
      {hasEmail && (
        <Chip variant="caption" color="neutral">Email</Chip>
      )}
    </div>
  );
}

function MemberCell({ rid, name, club }: { rid: string | null; name: string | null; club: string | null }) {
  return (
    <div className="min-w-0">
      <div className="font-medium text-text-primary truncate">{name || "–"}</div>
      <div className="text-xs text-text-secondary">RID {rid || "–"}{club ? ` · ${club}` : ""}</div>
    </div>
  );
}

export default function DuplicatesPage() {
  const { isSuperAdmin } = useAuth();
  const [items, setItems] = useState<DupPair[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<FilterType>("all");
  const [search, setSearch] = useState("");        // committed term (used for the query)
  const [searchInput, setSearchInput] = useState(""); // what's typed in the box
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<DupPair | null>(null);
  const [exporting, setExporting] = useState(false);
  // Remark popup state.
  const [remarkTarget, setRemarkTarget] = useState<DupPair | null>(null);
  const [remarkText, setRemarkText] = useState("");
  const [remarkSaving, setRemarkSaving] = useState(false);
  // "Merged (Undo)" view — recent merges that can be reverted.
  const [merged, setMerged] = useState(false);
  const [history, setHistory] = useState<MergeHistoryRow[]>([]);
  const [reverting, setReverting] = useState<number | null>(null);

  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = await getAllDuplicates(filter === "all" ? undefined : filter, search.trim() || undefined);
      exportToCSV(rows, "rotary_org_duplicates", [
        { key: "matchTypes", label: "Type" },
        { key: "nameA", label: "Member A" }, { key: "ridA", label: "RID A" }, { key: "clubA", label: "Club A" },
        { key: "nameB", label: "Member B" }, { key: "ridB", label: "RID B" }, { key: "clubB", label: "Club B" },
        { key: "sharedMobile", label: "Shared Mobile" }, { key: "sharedEmail", label: "Shared Email" },
        { key: "remark", label: "Remark" },
      ], { title: "Duplicate Mobile / Email", subtitle: `${rows.length} pair(s)` });
    } catch {
      toast({ variant: "destructive", title: "Export failed. Please try again." });
    } finally {
      setExporting(false);
    }
  };

  const openRemark = (p: DupPair) => { setRemarkTarget(p); setRemarkText(p.remark || ""); };
  const handleSaveRemark = async () => {
    if (!remarkTarget) return;
    setRemarkSaving(true);
    try {
      const saved = await saveDuplicateRemark(remarkTarget.memberAId, remarkTarget.memberBId, remarkText);
      // Reflect the new remark locally without a full reload.
      setItems((prev) => prev.map((x) =>
        x.memberAId === remarkTarget.memberAId && x.memberBId === remarkTarget.memberBId
          ? { ...x, remark: saved.remark } : x));
      setRemarkTarget(null);
    } catch {
      toast({ variant: "destructive", title: "Failed to save remark. Please try again." });
    } finally {
      setRemarkSaving(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (merged) {
        setHistory(await getMergeHistory(100));
      } else {
        const res = await getDuplicateList(page, PAGE_SIZE, filter === "all" ? undefined : filter, search.trim() || undefined);
        setItems(res.items);
        setTotal(res.total);
      }
    } catch {
      setItems([]); setTotal(0); setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [page, filter, search, merged]);

  const handleRevert = async (h: MergeHistoryRow) => {
    if (!(await confirmDialog({ message: `Revert this merge?\n\nRestore "${h.deletedName || "–"}" (RID ${h.deletedRid || "–"}) as a separate member. ` +
      `Its profile, clubs and family are restored from the backup. Continue?` }))) return;
    setReverting(h.id);
    try {
      const r = await revertMerge(h.keptId, h.deletedId);
      await load();
      toast({ title: "Reverted: member restored.", description: r.rolesNote ? `Note: ${r.rolesNote}` : undefined });
    } catch {
      toast({ variant: "destructive", title: "Revert failed. Please try again." });
    } finally {
      setReverting(null);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) load();
  }, [isSuperAdmin, load]);

  // Debounce typing → commit the search term (and reset to page 1).
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access this page.</p>
        </div>
      </ProtectedRoute>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filters: { key: FilterType; label: string }[] = [
    { key: "all", label: "All" },
    { key: "mobile", label: "Mobile" },
    { key: "email", label: "Email" },
    { key: "both", label: "Both" },
  ];

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <AgHero
          chips={<><HeroChip>Super Admin</HeroChip><HeroChip>Rotary.org sync</HeroChip><HeroChip>{merged ? "Merged (Undo)" : `Filter: ${filters.find((f) => f.key === filter)?.label}`}</HeroChip></>}
          title="Duplicate Mobile / Email"
          lead="Members sharing a mobile or email: one holds it as primary, the other as secondary. Review each pair, then merge or keep both."
          action={<div className="flex flex-wrap gap-2">
            <BButtonLink href="/settings/rotary-org" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>Rotary.org</BButtonLink>
            {!merged && <BButton variant="secondary" size="small" leadingIcon={RiDownloadLine} onClick={handleExport} disabled={exporting || loading || total === 0} title="Export the full listing to Excel">{exporting ? "Exporting..." : "Export Excel"}</BButton>}
          </div>}
        >
          <HeroTile label={merged ? "Merges recorded" : "Pairs to review"} value={loading ? "–" : fmtInt(merged ? history.length : total)} sub={!merged && search ? `matching "${search}"` : undefined} />
          {!merged && <HeroTile label="Mobile matches" value={loading ? "–" : fmtInt(items.filter((p) => p.matchTypes.includes("Mobile")).length)} sub="on this page" />}
          {!merged && <HeroTile label="Email matches" value={loading ? "–" : fmtInt(items.filter((p) => p.matchTypes.includes("Email")).length)} sub="on this page" />}
          {!merged && <HeroTile label="With a remark" value={loading ? "–" : fmtInt(items.filter((p) => p.remark).length)} sub={`page ${page} of ${totalPages}`} />}
          {merged && <HeroTile label="Can be reverted" value={loading ? "–" : fmtInt(history.filter((h) => h.deletedStillGone).length)} />}
        </AgHero>

        {/* Search + filters: one toolbar row */}
        <AgCard className="flex flex-wrap items-center gap-3">
          <div className="w-full min-w-0 sm:w-96">
            <SearchField aria-label="Search duplicates" value={searchInput} onChange={setSearchInput} placeholder="Search name, mobile, email, club, district or Rotary ID" />
          </div>
          {!merged && (
            <SegmentedControl aria-label="Match type" selectedKeys={[filter]}
              onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) { setFilter(k as FilterType); setPage(1); } }}>
              {filters.map((f) => <SegmentedControlItem key={f.key} id={f.key}>{f.label}</SegmentedControlItem>)}
            </SegmentedControl>
          )}
          {/* Toggle: active list · Merged (Undo). */}
          <BButton
            variant={merged ? "primary" : "secondary"}
            size="medium"
            onClick={() => { setMerged((m) => !m); setPage(1); }}
            title="Recent merges: undo an accidental merge"
          >
            {merged ? "Back to duplicates" : "Merged (Undo)"}
          </BButton>
          <span className="text-body-regular text-text-secondary sm:ms-auto">
            {loading ? "Loading" : merged ? `${history.length} merge${history.length === 1 ? "" : "s"}` : `${total.toLocaleString(appLocale())} pair${total === 1 ? "" : "s"}`}
          </span>
        </AgCard>

        {/* ── Merged (Undo) view — recent merges with a Revert button ── */}
        {merged && (
          <AgCard>
            <AgSectionHead title="Recent merges" hint="Revert restores the deleted member with its profile, clubs and family from the backup." />
              <div className="overflow-x-auto rounded-2lg border border-separator-border">
                <table className="w-full text-body-medium">
                  <thead>
                    <tr className="text-start">
                      <th scope="col" className={cx(agTh, "")}>Merged on</th>
                      <th scope="col" className={cx(agTh, "")}>Kept</th>
                      <th scope="col" className={cx(agTh, "")}>Deleted (restore this)</th>
                      <th scope="col" className={cx(agTh, "w-28")}>Status</th>
                      <th scope="col" className={cx(agTh, "text-end w-28")}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} className={agTd}><SkeletonRows /></td></tr>
                    ) : history.length === 0 ? (
                      <tr><td colSpan={5} className={cx(agTd, "py-14 text-center text-text-secondary")}>No merges recorded yet. Merges made from Review show up here, ready to undo.</td></tr>
                    ) : (
                      history.map((h) => (
                        <tr key={h.id}>
                          <td className={cx(agTd, "align-top text-text-secondary")}>{h.mergedOn ? new Date(h.mergedOn).toLocaleString(appLocale()) : "–"}</td>
                          <td className={cx(agTd, "align-top")}><MemberCell rid={h.keptRid} name={h.keptName} club={null} /></td>
                          <td className={cx(agTd, "align-top")}>
                            <MemberCell rid={h.deletedRid} name={h.deletedName} club={h.deletedMobile ? h.deletedMobile : null} />
                          </td>
                          <td className={cx(agTd, "align-top")}>
                            {h.deletedStillGone ? (
                              <Chip variant="caption" color="rose">Deleted</Chip>
                            ) : (
                              <Chip variant="caption" color="lime">Restored</Chip>
                            )}
                          </td>
                          <td className={cx(agTd, "align-top text-end")}>
                            <Button
                              size="sm"
                              disabled={reverting === h.id || !h.deletedStillGone}
                              onClick={() => handleRevert(h)}
                              title={h.deletedStillGone ? "Undo this merge and restore the deleted member" : "Already restored"}
                            >
                              {reverting === h.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Revert"}
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
          </AgCard>
        )}

        {!merged && (
        <>
        <AgCard>
          <AgSectionHead title="Duplicate pairs" hint="Review opens both members side by side to merge them or keep both." />
            <div className="overflow-x-auto rounded-2lg border border-separator-border">
              <table className="w-full text-body-medium">
                <thead>
                  <tr className="text-start">
                    <th scope="col" className={cx(agTh, "w-28")}>Type</th>
                    <th scope="col" className={cx(agTh, "")}>Member A</th>
                    <th scope="col" className={cx(agTh, "")}>Member B</th>
                    <th scope="col" className={cx(agTh, "")}>Shared value</th>
                    <th scope="col" className={cx(agTh, "w-64")}>Remark</th>
                    <th scope="col" className={cx(agTh, "text-end w-28")}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className={agTd}><SkeletonRows /></td></tr>
                  ) : items.length === 0 ? (
                    <tr><td colSpan={6} className={cx(agTd, "py-14 text-center text-text-secondary")}>{search ? "No duplicate pairs match this search." : "No duplicate pairs found. Every mobile and email belongs to one member."}</td></tr>
                  ) : (
                    items.map((p) => (
                      <tr key={`${p.memberAId}-${p.memberBId}`}>
                        <td className={cx(agTd, "align-top")}><TypeBadge matchTypes={p.matchTypes} /></td>
                        <td className={cx(agTd, "align-top")}><MemberCell rid={p.ridA} name={p.nameA} club={p.clubA} /></td>
                        <td className={cx(agTd, "align-top")}><MemberCell rid={p.ridB} name={p.nameB} club={p.clubB} /></td>
                        <td className={cx(agTd, "align-top")}>
                          {p.sharedMobile && <div className="flex items-center gap-1.5 whitespace-nowrap text-text-primary"><Smartphone className="h-3.5 w-3.5 text-text-secondary" />{p.sharedMobile}</div>}
                          {p.sharedEmail && <div className="flex items-center gap-1.5 text-text-primary break-all"><Mail className="h-3.5 w-3.5 text-text-secondary" />{p.sharedEmail}</div>}
                        </td>
                        <td className={cx(agTd, "align-top")}>
                          {p.remark ? (
                            <div className="flex items-start gap-1.5 max-w-60">
                              <span className="line-clamp-2 whitespace-pre-wrap text-text-primary">{p.remark}</span>
                              <button
                                type="button"
                                onClick={() => openRemark(p)}
                                title="Edit remark"
                                aria-label="Edit remark"
                                className="mt-0.5 shrink-0 cursor-pointer text-text-tertiary hover:text-text-primary"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Button variant="outline" size="sm" className="gap-1" onClick={() => openRemark(p)}>
                              <StickyNote className="h-3.5 w-3.5" /> Add remark
                            </Button>
                          )}
                        </td>
                        <td className={cx(agTd, "align-top text-end")}>
                          <Button size="sm" onClick={() => setActive(p)}>Review</Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
        {total > PAGE_SIZE && (
          <div className="pt-4"><Pagination page={page} totalPages={totalPages} totalCount={total} pageSize={PAGE_SIZE} onPageChange={setPage} /></div>
        )}
        </AgCard>

        {/* Pagination */}
        </>
        )}
      </div>

      {active && (
        <MergeDialog
          pair={active}
          onClose={() => setActive(null)}
          onResolved={() => { setActive(null); load(); }}
        />
      )}

      {/* Remark popup */}
      <Dialog open={!!remarkTarget} onOpenChange={(o) => { if (!o) setRemarkTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remark</DialogTitle>
          </DialogHeader>
          {remarkTarget && (
            <div className="space-y-2 text-sm">
              <p className="text-xs text-text-secondary">
                {remarkTarget.nameA || "–"} (RID {remarkTarget.ridA || "–"}) &amp; {remarkTarget.nameB || "–"} (RID {remarkTarget.ridB || "–"})
              </p>
              <textarea
                value={remarkText}
                onChange={(e) => setRemarkText(e.target.value)}
                rows={4}
                maxLength={1000}
                autoFocus
                placeholder="Add a remark for this duplicate pair…"
                className="w-full rounded-2lg border-0 px-3 py-2 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default outline-none focus:ring-2 focus:ring-border-button-active"
              />
              <p className="text-[11px] text-text-secondary">Leave blank and save to clear the remark. Max 1000 characters.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemarkTarget(null)} disabled={remarkSaving}>Cancel</Button>
            <Button onClick={handleSaveRemark} disabled={remarkSaving}>
              {remarkSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ProtectedRoute>
  );
}
