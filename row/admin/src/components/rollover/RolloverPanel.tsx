"use client";

/**
 * Year-end rollover for a club or a district (API: YearRolloverController). Shows every change before it is made,
 * applies only what is ticked, and lists earlier runs with an Undo for each. Running it twice adds nothing: rows
 * already in the new year show as "Already there" and are never sent.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Undo2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Select, SelectItem } from "@/components/base/select/select";
import { Checkbox } from "@/components/ui/checkbox";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import { Skeleton, TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useFormat } from "@/hooks/useFormat";
import { asUtc } from "@/lib/planning";
import { buildApplyBody, countChanges, defaultSelection, summaryText, type RolloverSelection } from "@/lib/rollover";
import {
  applyRollover, getRolloverPreview, getRotaryYears, undoRollover,
  type RolloverAction, type RolloverPreview, type RolloverScope,
} from "@/services/api";
import type { RotaryYear } from "@/types/rotaryYear";

const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const ACTION_LABEL: Record<RolloverAction, string> = { add: "Will be added", exists: "Already there", left: "No longer in the club" };

function ActionTag({ action }: { action: RolloverAction }) {
  return (
    <span className={`text-xs ${action === "add" ? "font-semibold text-primary" : "text-muted-foreground"}`}>{ACTION_LABEL[action]}</span>
  );
}

export default function RolloverPanel({ scope, scopeId, lead }: { scope: RolloverScope; scopeId: number; lead: string }) {
  const fmt = useFormat();
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [fromYearId, setFromYearId] = useState<number | undefined>(undefined);
  const [preview, setPreview] = useState<RolloverPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sel, setSel] = useState<RolloverSelection | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Only the current year and earlier: a rollover goes into the following year, which must already exist.
  useEffect(() => {
    getRotaryYears().then((all) => {
      const cur = all.find((y) => y.isCurrent);
      setYears(cur ? all.filter((y) => y.yearLabel <= cur.yearLabel) : all);
    }).catch(() => setYears([]));
  }, []);

  const load = useCallback(() => {
    setPreview(null);
    setLoadError(null);
    setConfirming(false);
    getRolloverPreview(scope, scopeId, fromYearId)
      .then((p) => { setPreview(p); setSel(defaultSelection(p)); })
      .catch((err) => setLoadError(message(err, "Could not load the rollover preview.")));
  }, [scope, scopeId, fromYearId]);

  useEffect(() => { load(); }, [load]);

  const body = useMemo(() => (preview && sel ? buildApplyBody(preview, sel) : null), [preview, sel]);
  const changes = preview && body ? countChanges(preview, body) : 0;

  const apply = async () => {
    if (!body) return;
    setBusy(true);
    try {
      const r = await applyRollover(scope, scopeId, body);
      setDone(r.changed === 0 ? "Nothing new to carry over: everything ticked is already in the new year." : `${r.changed} changes made.`);
      load();
    } catch (err) {
      setError(message(err, "The rollover could not be applied."));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const undo = async (runId: number) => {
    setBusy(true);
    try {
      const r = await undoRollover(runId);
      setDone(`Rollover undone: ${r.removed} rows removed from the new year.`);
      load();
    } catch (err: any) {
      const blockers: string[] = err?.response?.data?.blockers ?? [];
      setError(message(err, "The rollover could not be undone.") + (blockers.length ? ` ${blockers.join(". ")}.` : ""));
    } finally {
      setBusy(false);
    }
  };

  const tick = (patch: Partial<RolloverSelection>) => setSel((s) => (s ? { ...s, ...patch } : s));

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip>{scope === "club" ? "Club" : "District"}</HeroChip>
          {preview && <HeroChip>{preview.fromYear.label} to {preview.toYear.label}</HeroChip>}
        </>}
        title="Year-end rollover"
        lead={lead}
        action={
          <Select aria-label="Roll over from" size="sm" className="w-52" selectedKey={fromYearId ? String(fromYearId) : "current"}
            onSelectionChange={(k) => setFromYearId(k == null || k === "current" ? undefined : Number(k))}>
            {[<SelectItem key="current" id="current">Current Rotary year</SelectItem>,
              ...years.map((y) => <SelectItem key={y.id} id={String(y.id)}>{y.yearLabel}</SelectItem>)]}
          </Select>
        }
      >
        <HeroTile label="Committees" value={preview ? preview.committees.length : "-"} sub={preview ? `In ${preview.fromYear.label}` : undefined} />
        <HeroTile label="Changes ticked" value={preview ? changes : "-"} sub="Nothing changes until you apply" />
        <HeroTile label="Already in new year" value={preview ? preview.incoming.length : "-"} sub="Officers entered" />
        <HeroTile label="Earlier runs" value={preview ? preview.runs.length : "-"} sub="Each can be undone" />
      </AgHero>

      {loadError ? (
        <AgCard>
          <AgSectionHead title="Nothing to roll over from this year" hint={loadError} />
          <div className="mt-4"><Button variant="outline" size="sm" onClick={load}>Try again</Button></div>
        </AgCard>
      ) : !preview || !sel ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <TableSkeleton rows={5} />
        </div>
      ) : (
        <>
          <AgCard className="space-y-4">
            <h3 className="m-0 text-headline-semibold text-text-primary">Committees</h3>
            {preview.committees.length === 0 ? (
              <p className="text-sm text-muted-foreground">No committees in {preview.fromYear.label} to carry over.</p>
            ) : <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{preview.committees.map((c) => (
              <div key={c.sourceId} className="min-w-0 space-y-2 rounded-2lg border border-separator-border p-4">
                <label className="flex items-center gap-3">
                  <Checkbox checked={!!sel.committees[c.sourceId]} onCheckedChange={(v) => tick({ committees: { ...sel.committees, [c.sourceId]: v === true } })} />
                  <span className="font-medium" data-no-translate={c.sourceId === 0 ? undefined : true}>{c.name}</span>
                  <ActionTag action={c.action} />
                </label>
                {c.subGroups.length > 0 && <p className="pl-8 text-xs text-muted-foreground">Sub-groups: <span data-no-translate>{c.subGroups.join(", ")}</span></p>}
                {sel.committees[c.sourceId] && (
                  <ul className="grid gap-1 pl-8">
                    {c.members.length === 0 && <li className="text-sm text-muted-foreground">No members.</li>}
                    {c.members.map((m) => (
                      <li key={m.key}>
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox disabled={m.action !== "add"} checked={m.action === "add" && !!sel.members[m.key]}
                            onCheckedChange={(v) => tick({ members: { ...sel.members, [m.key]: v === true } })} />
                          <span data-no-translate>{m.name}</span>
                          {m.action !== "add" && <ActionTag action={m.action} />}
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}</div>}
          </AgCard>

          {scope === "club" && (
            <AgCard className="space-y-4">
              <h3 className="m-0 text-headline-semibold text-text-primary">Officers</h3>
              {preview.ipp ? (
                <label className="flex items-center gap-3">
                  <Checkbox disabled={preview.ipp.action !== "add"} checked={preview.ipp.action === "add" && sel.includeIpp}
                    onCheckedChange={(v) => tick({ includeIpp: v === true })} />
                  <span>Make <span data-no-translate>{preview.ipp.name}</span> Immediate Past President for {preview.toYear.label}</span>
                  <ActionTag action={preview.ipp.action} />
                </label>
              ) : (
                <p className="text-sm text-muted-foreground">No club president is recorded for {preview.fromYear.label}.</p>
              )}
              {preview.officers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">Keep these officers in the same office for {preview.toYear.label}:</p>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {preview.officers.map((o) => (
                      <li key={o.sourceId}>
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox disabled={o.action !== "add"} checked={o.action === "add" && !!sel.officers[o.sourceId]}
                            onCheckedChange={(v) => tick({ officers: { ...sel.officers, [o.sourceId]: v === true } })} />
                          <span><span data-no-translate>{o.name}</span>, {o.designation}</span>
                          {o.action !== "add" && <ActionTag action={o.action} />}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </AgCard>
          )}

          <AgCard className="space-y-3">
            <h3 className="m-0 text-headline-semibold text-text-primary">Already in place for {preview.toYear.label}</h3>
            {preview.incoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">No officers entered for {preview.toYear.label} yet.</p>
            ) : (
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {preview.incoming.map((o, i) => <li key={i}><span data-no-translate>{o.name}</span>, {o.designation}</li>)}
              </ul>
            )}
            {/* Officer progression (PN to PE to P to IPP) lists its pending steps here once that module is connected. */}
            {preview.pendingProgression.connected && (
              <div className="space-y-1 border-t pt-3">
                <p className="text-sm font-medium">Officer progression steps waiting for confirmation</p>
                {preview.pendingProgression.steps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None.</p>
                ) : (
                  <ul className="text-sm">
                    {preview.pendingProgression.steps.map((s, i) => <li key={i}>{s.role}: <span data-no-translate>{s.memberName}</span> ({s.status})</li>)}
                  </ul>
                )}
              </div>
            )}
          </AgCard>

          <div className="flex flex-wrap items-center gap-3">
            {!confirming ? (
              <Button disabled={busy || changes === 0} onClick={() => setConfirming(true)}>
                {changes === 0 ? "Nothing to apply" : `Apply ${changes} changes`}
              </Button>
            ) : (
              <>
                <p className="text-sm">Add {changes} rows to {preview.toYear.label}? You can undo this run later.</p>
                <Button disabled={busy} onClick={apply}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirm</Button>
                <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
              </>
            )}
          </div>

          <AgCard className="space-y-3">
            <h3 className="m-0 text-headline-semibold text-text-primary">Earlier rollovers</h3>
            <p className="text-sm text-muted-foreground">
              Undo removes only what that run added. It is refused while anything added or edited since then hangs off
              it (for example a member added to a committee the run created); remove those first.
            </p>
            {preview.runs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No rollover has been run yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {preview.runs.map((r) => (
                  <li key={r.runId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {fmt.date(asUtc(r.createdUtc), "long")}
                      {r.createdByName && <>, <span data-no-translate>{r.createdByName}</span></>}. {summaryText(r.summary)}
                      {r.status === "undone" && <span className="text-muted-foreground"> Undone {r.undoneUtc ? fmt.date(asUtc(r.undoneUtc), "long") : ""}.</span>}
                    </span>
                    {r.status === "applied" && (
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => undo(r.runId)}>
                        <Undo2 className="mr-2 h-4 w-4" />Undo
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </AgCard>
        </>
      )}

      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      <SuccessAlert open={!!done} title="Rollover" description={done || ""} onOk={() => setDone(null)} />
    </div>
  );
}
