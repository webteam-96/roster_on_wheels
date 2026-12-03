"use client";

/**
 * District Admin Dashboard › Grants (flagged module "grants"): one cycle per Rotary year with its DDF budget and
 * qualification rules, the applications by status, the archive, the cash flow of recorded payments and a CSV export.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RiAddLine, RiDownload2Line, RiEditLine, RiSaveLine } from "@remixicon/react";
import { AgBento, AgCard, AgPage, AgPageSkeleton, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, ClubAvatar, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { PillTab, PillTabList } from "@/components/base/tabs/pill-tab";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ErrorAlert from "@/components/ErrorAlert";
import { StatusBadge } from "@/components/grants/GrantParts";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import {
  downloadGrantsCsv, getDistrictGrantApplications, getGrantCashFlow, getGrantCycles, getGrantYearSummary, getRotaryYears,
  saveGrantCycle, sendGrantReportReminders,
} from "@/services/api";
import { REVIEW_ORDER, STATUS_LABEL, dayInput, orNull } from "@/lib/grants";
import { GrantEmailTemplates, MonthlyCashFlow, QualifiedClubs } from "@/components/grants/GrantExtras";
import type { GrantApplicationListItem, GrantCashFlow, GrantCycle, GrantStatus, GrantYearSummary, SaveGrantCycle } from "@/types/grants";
import type { RotaryYear } from "@/types/rotaryYear";

const SELECT = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;

export default function DistrictGrantsPage() {
  const { selectedDistrictId: districtId } = useAuth();
  const fmt = useFormat();
  const [cycles, setCycles] = useState<GrantCycle[] | null>(null);
  const [cycleId, setCycleId] = useState<number | null>(null);
  const [editing, setEditing] = useState<GrantCycle | "new" | null>(null);
  const [status, setStatus] = useState<GrantStatus | "">("");
  const [archived, setArchived] = useState(false);
  const [apps, setApps] = useState<GrantApplicationListItem[] | null>(null);
  const [flow, setFlow] = useState<GrantCashFlow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [summary, setSummary] = useState<GrantYearSummary[] | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCycles = useCallback(async (select?: number) => {
    if (!districtId) return;
    try {
      const list = await getGrantCycles(districtId);
      setCycles(list);
      setCycleId((current) => select ?? (list.some((c) => c.id === current) ? current : list[0]?.id ?? null));
    } catch (err) {
      setCycles([]);
      setError(message(err, "Could not load the grant cycles."));
    }
  }, [districtId]);

  useEffect(() => { setCycles(null); loadCycles(); }, [loadCycles]);

  useEffect(() => {
    if (!districtId || !cycleId) { setApps([]); setFlow(null); return; }
    setApps(null);
    getDistrictGrantApplications(districtId, { cycleId, status: status || undefined, archived: status ? undefined : archived })
      .then(setApps)
      .catch((err) => { setApps([]); setError(message(err, "Could not load the applications.")); });
  }, [districtId, cycleId, status, archived]);

  useEffect(() => {
    if (!districtId || !cycleId) return;
    setFlow(null);
    getGrantCashFlow(districtId, cycleId).then(setFlow).catch(() => setFlow({ budget: 0, committed: 0, paid: 0, rows: [] }));
  }, [districtId, cycleId, cycles]);

  useEffect(() => {
    if (!districtId) return;
    setSummary(null);
    setSummaryFailed(false);
    getGrantYearSummary(districtId).then(setSummary).catch(() => setSummaryFailed(true));
  }, [districtId, cycles]);

  if (!districtId) return <p className="m-0 text-body-regular text-text-secondary">Choose a district first.</p>;
  const cycle = cycles?.find((c) => c.id === cycleId) ?? null;

  const exportCsv = async () => {
    if (!cycle) return;
    setExporting(true);
    try {
      await downloadGrantsCsv(districtId, cycle.id, cycle.yearLabel);
    } catch (err) {
      setError(message(err, "Could not export."));
    } finally {
      setExporting(false);
    }
  };

  const remind = async () => {
    setReminding(true);
    setNotice(null);
    try {
      const { sent } = await sendGrantReportReminders(districtId);
      setNotice(sent === 0
        ? "No reminders were due. Each club gets one reminder a week before a report is due and one once it is overdue."
        : `${sent} report reminder${sent === 1 ? "" : "s"} sent to the clubs (in the app and by email).`);
    } catch (err) {
      setError(message(err, "Could not send the reminders."));
    } finally {
      setReminding(false);
    }
  };

  const actions = (
    <div className="flex flex-wrap gap-2">
      {cycle && (
        <Button variant="secondary" onClick={exportCsv} disabled={exporting} leadingIcon={RiDownload2Line}>
          {exporting ? "Exporting..." : "Export CSV"}
        </Button>
      )}
      {cycles && cycles.length > 0 && (
        <Button variant="secondary" onClick={remind} disabled={reminding}>
          {reminding ? "Sending..." : "Send report reminders"}
        </Button>
      )}
      <Button onClick={() => setEditing("new")} leadingIcon={RiAddLine}>New cycle</Button>
    </div>
  );
  const usedPct = cycle && cycle.ddfBudget > 0 ? Math.round((cycle.committed / cycle.ddfBudget) * 100) : 0;
  const paidPct = cycle && cycle.ddfBudget > 0 ? Math.round((cycle.paid / cycle.ddfBudget) * 100) : 0;

  return (
    <AgPage>
      {cycle ? (
        <AgHero
          chips={<>
            <HeroChip>RY {cycle.yearLabel}</HeroChip>
            <HeroChip dot={cycle.status === "open" ? "#4ADE80" : undefined}>Cycle {cycle.status}</HeroChip>
            <HeroChip>{apps?.length ?? 0} applications shown</HeroChip>
          </>}
          title="Grants"
          lead="District grant cycles, club applications, payments and final reports."
          action={actions}
        >
          <HeroTile label="DDF budget" value={fmt.money(cycle.ddfBudget)} sub="For this cycle" />
          <HeroTile label="Approved" value={fmt.money(cycle.committed)} sub={`${usedPct}% of the budget`} />
          <HeroTile label="Paid" value={fmt.money(cycle.paid)} sub={`${paidPct}% of the budget`} />
          <HeroTile label="Not yet committed" value={fmt.money(cycle.ddfBudget - cycle.committed)} sub="Still available" />
        </AgHero>
      ) : (
        <AgHero
          chips={<>
            <HeroChip>District grants</HeroChip>
            <HeroChip dot={cycles === null ? undefined : "#F7A81B"}>{cycles === null ? "Loading cycles" : "No cycle open yet"}</HeroChip>
          </>}
          title="Grants"
          lead="District grant cycles, club applications, payments and final reports."
          action={actions}
        >
          <HeroTile label="Cycles" value={cycles ? cycles.length : "-"} sub="Grant cycles set up" />
          <HeroTile label="DDF budget" value={summary ? fmt.money(summary.reduce((s, y) => s + y.budget, 0)) : "-"} sub="All years" />
          <HeroTile label="Approved" value={summary ? fmt.money(summary.reduce((s, y) => s + y.approved, 0)) : "-"} sub="All years" />
          <HeroTile label="Paid" value={summary ? fmt.money(summary.reduce((s, y) => s + y.paid, 0)) : "-"} sub="All years" />
        </AgHero>
      )}
      {notice && <p className="m-0 text-body-medium text-status-green-text" role="status">{notice}</p>}

      {editing && (
        <CycleForm districtId={districtId} cycle={editing === "new" ? null : editing} onError={setError}
          onClose={() => setEditing(null)} onSaved={(c) => { setEditing(null); loadCycles(c.id); }} />
      )}

      {cycles === null ? (
        <div aria-busy="true"><AgPageSkeleton /></div>
      ) : cycles.length === 0 ? (
        !editing && (
          <AgBento>
            <AgCard className="lg:col-span-8">
              <AgSectionHead title="No grant cycle yet" hint="Open one for the Rotary year the clubs will apply in" />
              <p className="m-0 max-w-xl text-body-regular text-text-secondary">
                A cycle sets the DDF budget, the largest grant per application, the qualification rules and the dates for
                applications and reports. Once it is open, clubs apply from their dashboard and their applications,
                payments and final reports show up here.
              </p>
              <div className="mt-5"><Button onClick={() => setEditing("new")} leadingIcon={RiAddLine}>Open a grant cycle</Button></div>
            </AgCard>
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="What this page will show" />
              <ul className="m-0 list-disc space-y-1.5 ps-5 text-body-regular text-text-secondary">
                <li>Budget used, approved and paid</li>
                <li>Applications by status, with the archive</li>
                <li>Payments and monthly cash flow</li>
                <li>Qualified clubs and the yearly summary</li>
              </ul>
            </AgCard>
          </AgBento>
        )
      ) : (
        <>
          <AgCard>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-56">
                <Select label="Rotary year" selectedKey={cycleId != null ? String(cycleId) : null}
                  onSelectionChange={(k) => { if (k != null) { setCycleId(Number(k)); setStatus(""); } }}>
                  {cycles.map((c) => <SelectItem key={c.id} id={String(c.id)}>{`${c.yearLabel} (${c.status})`}</SelectItem>)}
                </Select>
              </div>
              {cycle && <Button variant="secondary" onClick={() => setEditing(cycle)} leadingIcon={RiEditLine}>Edit cycle</Button>}
              {cycle && (
                <div className="flex min-w-[240px] flex-1 flex-col gap-2 sm:ms-auto sm:max-w-md">
                  <AgProgress value={usedPct} label={`Approved ${usedPct}% of the DDF budget`} />
                  <AgProgress value={paidPct} label={`Paid ${paidPct}%`} tone="navy" />
                </div>
              )}
            </div>
          </AgCard>

          {cycle && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="overflow-x-auto">
                  <PillTabList aria-label="Application status" className="rounded-2lg bg-background-secondary-default p-1">
                    <PillTab variant="gray" isSelected={status === ""} onSelect={() => startTransition(() => setStatus(""))}>All</PillTab>
                    {REVIEW_ORDER.filter((s) => cycle.statusCounts[s]).map((s) => (
                      <PillTab key={s} variant="gray" isSelected={status === s} onSelect={() => startTransition(() => setStatus(s))}>
                        {STATUS_LABEL[s]} ({cycle.statusCounts[s]})
                      </PillTab>
                    ))}
                  </PillTabList>
                </div>
                {!status && (
                  <label className="ms-auto flex items-center gap-2 text-body-regular text-text-primary">
                    <Checkbox checked={archived} onCheckedChange={(v) => setArchived(v === true)} />
                    Show the archive (closed, rejected, cancelled)
                  </label>
                )}
              </div>
              {apps === null ? (
                <AgCard><SkeletonText lines={5} /></AgCard>
              ) : apps.length === 0 ? (
                <AgCard className="text-body-regular text-text-secondary">No applications here.</AgCard>
              ) : (
                <AgTable label="Grant applications">
                  <thead>
                    <tr>
                      <th scope="col" className={agTh}>Club</th>
                      <th scope="col" className={agTh}>Project</th>
                      <th scope="col" className={agTh}>Status</th>
                      <th scope="col" className={`${agTh} text-end`}>Requested</th>
                      <th scope="col" className={`${agTh} text-end`}>Approved</th>
                      <th scope="col" className={`${agTh} text-end`}>Paid</th>
                      <th scope="col" className={agTh}>Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apps.map((a, i) => (
                      <tr key={a.id}>
                        <td className={agTd}><span className="flex items-center gap-2.5 whitespace-nowrap"><ClubAvatar name={a.clubName} index={i} size={28} />{a.clubName}</span></td>
                        <td className={agTd}><Link href={`/district-admin-dashboard/grants/${a.id}`} className="text-body-medium text-accent-500 hover:underline">{a.title}</Link></td>
                        <td className={agTd}><StatusBadge status={a.status} /></td>
                        <td className={`${agTd} text-end tabular-nums`}>{fmt.money(a.amountRequested)}</td>
                        <td className={`${agTd} text-end tabular-nums`}>{a.amountApproved != null ? fmt.money(a.amountApproved) : ""}</td>
                        <td className={`${agTd} text-end tabular-nums`}>{a.paid ? fmt.money(a.paid) : ""}</td>
                        <td className={`${agTd} whitespace-nowrap`}>{fmt.date(a.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </section>
          )}

          <AgBento>
            <AgCard padded={false} className="overflow-hidden lg:col-span-6">
              <div className="px-5 pt-5"><AgSectionHead title="By Rotary year" hint="Budget, approvals, payments and reported spend" /></div>
              {summaryFailed ? (
                <p className="m-0 px-5 pb-5 text-body-regular text-text-destructive" role="alert">Could not load the yearly summary.</p>
              ) : summary === null ? (
                <div className="px-5 pb-5"><SkeletonText lines={3} /></div>
              ) : summary.length === 0 ? (
                <p className="m-0 px-5 pb-5 text-body-regular text-text-secondary">No grant years yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] border-collapse">
                    <thead>
                      <tr>
                        <th scope="col" className={agTh}>Year</th>
                        <th scope="col" className={`${agTh} text-end`}>DDF budget</th>
                        <th scope="col" className={`${agTh} text-end`}>Approved</th>
                        <th scope="col" className={`${agTh} text-end`}>Paid</th>
                        <th scope="col" className={`${agTh} text-end`}>Outstanding</th>
                        <th scope="col" className={`${agTh} text-end`}>Reported spent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.map((y) => (
                        <tr key={y.cycleId}>
                          <td className={`${agTd} whitespace-nowrap`}>{y.yearLabel}</td>
                          <td className={`${agTd} text-end tabular-nums`}>{fmt.money(y.budget)}</td>
                          <td className={`${agTd} text-end tabular-nums`}>{fmt.money(y.approved)}</td>
                          <td className={`${agTd} text-end tabular-nums`}>{fmt.money(y.paid)}</td>
                          <td className={`${agTd} text-end tabular-nums`}>{fmt.money(y.outstanding)}</td>
                          <td className={`${agTd} text-end tabular-nums`}>{fmt.money(y.reportedSpent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AgCard>
            {cycle && (
              <AgCard padded={false} className="overflow-hidden lg:col-span-6">
                <div className="px-5 pt-5"><AgSectionHead title="Cash flow" hint="Payments recorded in this cycle" /></div>
                {flow === null ? (
                  <div className="px-5 pb-5"><SkeletonText lines={3} /></div>
                ) : flow.rows.length === 0 ? (
                  <p className="m-0 px-5 pb-5 text-body-regular text-text-secondary">No payments recorded in this cycle yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[620px] border-collapse">
                      <thead>
                        <tr>
                          <th scope="col" className={agTh}>Paid on</th>
                          <th scope="col" className={agTh}>Club and project</th>
                          <th scope="col" className={`${agTh} text-end`}>Amount</th>
                          <th scope="col" className={`${agTh} text-end`}>Paid so far</th>
                          <th scope="col" className={`${agTh} text-end`}>Budget left</th>
                        </tr>
                      </thead>
                      <tbody>
                        {flow.rows.map((r, i) => (
                          <tr key={i}>
                            <td className={`${agTd} whitespace-nowrap`}>{fmt.date(r.paidOn)}</td>
                            <td className={agTd}>{r.clubName}<span className="block text-caption-1-medium text-text-secondary">{r.title}{r.reference ? `, ${r.reference}` : ""}</span></td>
                            <td className={`${agTd} text-end tabular-nums`}>{fmt.money(r.amount)}</td>
                            <td className={`${agTd} text-end tabular-nums`}>{fmt.money(r.cumulativePaid)}</td>
                            <td className={`${agTd} text-end tabular-nums`}>{fmt.money(r.balance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </AgCard>
            )}
          </AgBento>
          {cycle && (
            <>
              <MonthlyCashFlow key={`flow-${cycle.id}`} districtId={districtId} cycleId={cycle.id} yearLabel={cycle.yearLabel} onError={setError} />
              <QualifiedClubs key={`qual-${cycle.yearId}`} districtId={districtId} yearId={cycle.yearId} yearLabel={cycle.yearLabel} onError={setError} />
            </>
          )}
          <GrantEmailTemplates districtId={districtId} onError={setError} />
        </>
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}

function CycleForm({ districtId, cycle, onSaved, onClose, onError }: {
  districtId: number;
  cycle: GrantCycle | null;
  onSaved: (c: GrantCycle) => void;
  onClose: () => void;
  onError: (m: string) => void;
}) {
  const [years, setYears] = useState<RotaryYear[] | null>(cycle ? [] : null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<SaveGrantCycle>(() => ({
    yearId: cycle?.yearId ?? 0,
    status: cycle?.status ?? "draft",
    ddfBudget: cycle?.ddfBudget ?? 0,
    maxRequest: cycle?.maxRequest ?? null,
    minQualifiedMembers: cycle?.minQualifiedMembers ?? 0,
    opensOn: dayInput(cycle?.opensOn) || null,
    closesOn: dayInput(cycle?.closesOn) || null,
    reportDueOn: dayInput(cycle?.reportDueOn) || null,
    interimDueOn: dayInput(cycle?.interimDueOn) || null,
    rules: cycle?.rules ?? null,
  }));
  const set = <K extends keyof SaveGrantCycle>(k: K, v: SaveGrantCycle[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (cycle) return;
    getRotaryYears()
      .then((ys) => {
        // The current year and the ones after it: the usual case is next year's cycle.
        const current = ys.find((y) => y.isCurrent);
        const open = ys.filter((y) => !current || y.startDate >= current.startDate).sort((a, b) => a.startDate.localeCompare(b.startDate));
        setYears(open);
        setForm((f) => ({ ...f, yearId: open.find((y) => !y.isCurrent)?.id ?? open[0]?.id ?? 0 }));
      })
      .catch(() => setYears([]));
  }, [cycle]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      onSaved(await saveGrantCycle(districtId, form, cycle?.id));
    } catch (err) {
      onError(message(err, "Could not save the cycle."));
    } finally {
      setBusy(false);
    }
  };

  const date = (k: "opensOn" | "closesOn" | "interimDueOn" | "reportDueOn", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`cy-${k}`}>{label}</Label>
      <Input id={`cy-${k}`} type="date" value={form[k] ?? ""} onChange={(e) => set(k, orNull(e.target.value))} />
    </div>
  );

  return (
    <AgCard>
        <form className="space-y-4" onSubmit={save}>
          <AgSectionHead title={cycle ? `Grant cycle ${cycle.yearLabel}` : "New grant cycle"} hint="Budget, limits, dates and the rules clubs must meet" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="cy-year">Rotary year</Label>
              {cycle ? (
                <Input id="cy-year" value={cycle.yearLabel} disabled />
              ) : years === null ? (
                <div className="h-10 animate-pulse rounded-md bg-muted" aria-busy="true" />
              ) : (
                <select id="cy-year" className={SELECT} value={form.yearId} onChange={(e) => set("yearId", Number(e.target.value))}>
                  {years.map((y) => <option key={y.id} value={y.id}>{y.yearLabel}{y.isCurrent ? " (current)" : ""}</option>)}
                </select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cy-status">Status</Label>
              <select id="cy-status" className={SELECT} value={form.status} onChange={(e) => set("status", e.target.value as SaveGrantCycle["status"])}>
                <option value="draft">Draft (clubs do not see it)</option>
                <option value="open">Open for applications</option>
                <option value="closed">Closed to new applications</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cy-budget">DDF budget</Label>
              <Input id="cy-budget" type="number" min={0} step="0.01" value={form.ddfBudget} onChange={(e) => set("ddfBudget", Number(e.target.value) || 0)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cy-max">Largest grant per application</Label>
              <Input id="cy-max" type="number" min={0} step="0.01" value={form.maxRequest ?? ""} placeholder="No limit"
                onChange={(e) => set("maxRequest", e.target.value === "" ? null : Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cy-members">Qualified members needed</Label>
              <Input id="cy-members" type="number" min={0} max={50} value={form.minQualifiedMembers} onChange={(e) => set("minQualifiedMembers", Number(e.target.value) || 0)} />
            </div>
            {date("opensOn", "Applications open")}
            {date("closesOn", "Applications close")}
            {date("interimDueOn", "Interim reports due")}
            {date("reportDueOn", "Final reports due")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cy-rules">Qualification rules</Label>
            <Textarea id="cy-rules" rows={4} maxLength={4000} value={form.rules ?? ""} onChange={(e) => set("rules", orNull(e.target.value))}
              placeholder="For example: the club has signed the district MOU and two members attended the grant management seminar." />
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || !form.yearId} leadingIcon={RiSaveLine}>
              {busy ? "Saving..." : "Save cycle"}
            </Button>
          </div>
        </form>
    </AgCard>
  );
}
