"use client";

/**
 * Club Admin Dashboard › Service Hours (flagged module "service_hours"). Members log their service hours in the app;
 * the club's admins approve or reject them here, record cash and in-kind contributions per project, and read the
 * year's report (logged hours plus hours recorded on volunteer sheets) with an Excel export.
 */

import { confirmDialog } from "@/lib/confirm";
import { startTransition, useCallback, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { RiAddLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiDownloadLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner, SpinnerGlyph } from "@/components/base/spinner/spinner";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { AgCard, AgKpi, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { PersonMark } from "../clubAvatar";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import ErrorAlert from "@/components/ErrorAlert";
import { FieldInput, FieldSelect } from "../volunteers/boardFields";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat, useToday } from "@/hooks/useFormat";
import { moneyLine, parseAmount, reportFileName, saveBlob } from "@/lib/serviceHours";
import {
  addServiceContribution, deleteServiceContribution, exportServiceReport, getClubServiceReport, getServiceContributions,
  getServiceHours, getServiceProjects, reviewServiceHours,
} from "@/services/api";
import type { Contribution, ServiceHoursEntry, ServiceHoursStatus, ServiceProjectOption, ServiceReport } from "@/types/serviceHours";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const fmtHours = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
const message = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function ServiceHoursPage() {
  const { selectedClubId: clubId } = useAuth();
  const [report, setReport] = useState<ServiceReport | null>(null);
  const [yearId, setYearId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("review");
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    if (!clubId) return;
    setReport(null);
    getClubServiceReport(clubId, yearId)
      .then(setReport)
      .catch((err) => setError(message(err, "Could not load the service report.")));
  }, [clubId, yearId, reload]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  const year = report?.yearId ?? yearId;

  return (
    <div className="flex flex-col gap-6">
      <AgHero
        chips={<>{report && <HeroChip dot="#4ADE80">RY {report.yearLabel}</HeroChip>}<HeroChip>Logged in the app</HeroChip></>}
        title="Service Hours"
        lead="Members log their service hours in the app. Approve them here, record what the club gave in cash and in kind, and see the year's totals. Hours recorded on volunteer sign-up sheets count in too."
        action={report && (
          <FieldSelect aria-label="Rotary year" className="w-40" value={String(report.yearId)} onChange={(v) => setYearId(Number(v))}
            options={report.years.map((y) => ({ value: String(y.id), label: y.label }))} />
        )}
      >
        <HeroTile label="Service hours" value={report ? fmtHours(report.totals.hours) : "-"} sub="Logged this Rotary year" />
        <HeroTile label="Volunteer sheet hours" value={report ? fmtHours(report.totals.volunteerHours) : "-"} sub="From sign-up sheets" />
        <HeroTile label="Members serving" value={report ? report.totals.members : "-"} sub="With hours this year" />
        <HeroTile label="To review" value={report ? report.totals.pendingEntries : "-"} sub={report?.totals.pendingEntries ? "Entries waiting for you" : "Nothing waiting"} />
      </AgHero>

      <Tabs selectedKey={tab} onSelectionChange={(k) => startTransition(() => setTab(String(k)))}>
        <TabList aria-label="Service hours">
          <Tab id="review">To review{report?.totals.pendingEntries ? ` (${report.totals.pendingEntries})` : ""}</Tab>
          <Tab id="report">Report</Tab>
          <Tab id="contributions">Contributions</Tab>
        </TabList>
        <TabPanel id="review">
          <AgTabSwap id="review">
            {year ? <Entries clubId={clubId} yearId={year} onChange={refresh} onError={setError} /> : <Skeleton className="h-56 w-full rounded-2lg" />}
          </AgTabSwap>
        </TabPanel>
        <TabPanel id="report">
          <AgTabSwap id="report"><Report clubId={clubId} report={report} onError={setError} /></AgTabSwap>
        </TabPanel>
        <TabPanel id="contributions">
          <AgTabSwap id="contributions">
            {year ? <Contributions clubId={clubId} yearId={year} onChange={refresh} onError={setError} /> : <Skeleton className="h-56 w-full rounded-2lg" />}
          </AgTabSwap>
        </TabPanel>
      </Tabs>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

interface PartProps {
  clubId: number;
  yearId: number;
  onChange: () => void;
  onError: (message: string) => void;
}

// Last loaded tab data, so switching tabs back shows it at once and refreshes quietly (owner 3 Dec: no skeleton on a tab switch).
const memo = new Map<string, unknown>();

function Entries({ clubId, yearId, onChange, onError }: PartProps) {
  const fmt = useFormat();
  const [status, setStatus] = useState<ServiceHoursStatus | "">("pending");
  const key = `e|${clubId}|${yearId}|${status}`;
  const [entries, setEntries] = useState<ServiceHoursEntry[] | null>(() => (memo.get(key) as ServiceHoursEntry[] | undefined) ?? null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    setEntries((memo.get(key) as ServiceHoursEntry[] | undefined) ?? null);
    getServiceHours(clubId, yearId, status)
      .then((d) => { memo.set(key, d); setEntries(d); })
      .catch((err) => { setEntries([]); onError(message(err, "Could not load the entries.")); });
  }, [clubId, yearId, status, key, onError]);

  const review = async (e: ServiceHoursEntry, approve: boolean) => {
    setBusy(e.id);
    try {
      const saved = await reviewServiceHours(clubId, e.id, approve, notes[e.id]?.trim() || null);
      setEntries((list) => (list ?? []).flatMap((x) => (x.id !== e.id ? [x] : status && saved.status !== status ? [] : [saved])));
      onChange();
    } catch (err) {
      onError(message(err, "Could not save the review."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Logged hours" hint="Approve or reject what members logged in the app. A note goes back to the member."
        action={<FieldSelect aria-label="Show" className="w-full sm:w-52" value={status} onChange={(v) => setStatus(v as ServiceHoursStatus | "")} options={[
          { value: "pending", label: "Waiting for review" },
          { value: "approved", label: "Approved" },
          { value: "rejected", label: "Rejected" },
          { value: "", label: "All entries" },
        ]} />} />
      {!entries ? (
        <div aria-busy="true" className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
      ) : entries.length === 0 ? (
        <div className="rounded-lg bg-background-secondary-default p-6">
          <p className="m-0 text-body-semibold text-text-primary">{status === "pending" ? "Nothing waiting for review" : "No entries here for this Rotary year"}</p>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Members log service hours in the ROW app, with the project, the hours and a photo. New entries wait here for you.</p>
        </div>
      ) : (
        <AgTable label="Service hour entries">
          <thead>
            <tr>
              <th className={agTh}>Member</th>
              <th className={agTh}>Service</th>
              <th className={`${agTh} text-end`}>Hours</th>
              <th className={agTh}>Photo</th>
              <th className={agTh}>Review</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className={agTd}>
                  <span className="flex min-w-[180px] items-center gap-3">
                    <PersonMark name={e.memberName} className="size-8" />
                    <span><span className="block text-body-semibold">{e.memberName}</span><span className="block text-caption-1-medium text-text-secondary">{fmt.date(e.serviceDate.slice(0, 10))}</span></span>
                  </span>
                </td>
                <td className={agTd}>
                  <div className="min-w-[160px]">{e.projectTitle ?? e.otherService ?? ""}</div>
                  {e.note && <div className="text-text-secondary">{e.note}</div>}
                </td>
                <td className={`${agTd} text-end text-body-semibold tabular-nums`}>{fmt.number(e.hours)}</td>
                <td className={agTd}>
                  {e.photoPath ? (
                    <a href={`${API}${e.photoPath}`} target="_blank" rel="noreferrer" className="block size-12 overflow-hidden rounded-lg border border-separator-border bg-background-secondary-default">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${API}${e.photoPath}`} alt={`Service photo from ${e.memberName}`} className="size-full object-cover"
                        onError={(ev) => { ev.currentTarget.style.visibility = "hidden"; }} />
                    </a>
                  ) : <span className="text-text-tertiary">None</span>}
                </td>
                <td className={agTd}>
                  {e.status !== "pending" && (
                    <p className="m-0 mb-2 flex flex-wrap items-center gap-2">
                      <AgPill tone={e.status === "approved" ? "good" : "bad"}>{e.status === "approved" ? "Approved" : "Rejected"}</AgPill>
                      {e.reviewNote && <span className="text-text-secondary">{e.reviewNote}</span>}
                    </p>
                  )}
                  <div className="flex min-w-[300px] flex-wrap items-center gap-2">
                    <Input
                      aria-label={`Note for ${e.memberName}`}
                      placeholder="Note (optional)"
                      maxLength={300}
                      className="w-44"
                      value={notes[e.id] ?? ""}
                      onChange={(v) => setNotes((n) => ({ ...n, [e.id]: v }))}
                    />
                    {busy === e.id ? (
                      <Spinner size="sm" aria-label="Saving" />
                    ) : (
                      <>
                        {e.status !== "approved" && (
                          <Button size="small" leadingIcon={RiCheckLine} onClick={() => review(e, true)}>Approve</Button>
                        )}
                        {e.status !== "rejected" && (
                          <Button size="small" variant="secondary" leadingIcon={RiCloseLine} onClick={() => review(e, false)}>Reject</Button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
    </AgCard>
  );
}

function Report({ clubId, report, onError }: { clubId: number; report: ServiceReport | null; onError: (m: string) => void }) {
  const fmt = useFormat();
  const [downloading, setDownloading] = useState(false);
  if (!report) return <div aria-busy="true"><Skeleton className="h-56 w-full rounded-2lg" /></div>;
  const money = (list: ServiceReport["totals"]["cash"]) => moneyLine(list, (a, c) => fmt.money(a, c)) || "None";

  const download = async () => {
    setDownloading(true);
    try {
      saveBlob(await exportServiceReport("clubs", clubId, report.yearId), reportFileName(report.scopeName, report.yearLabel));
    } catch (err) {
      onError(message(err, "Could not download the report."));
    } finally {
      setDownloading(false);
    }
  };

  const t = report.totals;
  const topProject = Math.max(1, ...report.byProject.map((p) => p.hours + p.volunteerHours));
  const topMember = Math.max(1, ...report.byMember.map((m) => m.hours + m.volunteerHours));
  const empty = (what: string) => (
    <div className="rounded-lg bg-background-secondary-default p-6">
      <p className="m-0 text-body-semibold text-text-primary">Nothing for {report.yearLabel} yet</p>
      <p className="m-0 mt-1 text-body-regular text-text-secondary">{what}</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Hours by project" hint="Logged hours plus volunteer sheet hours, highest first" />
          {report.byProject.length === 0 ? empty("Approved hours and contributions show here per project.") : (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {[...report.byProject].sort((x, y) => (y.hours + y.volunteerHours) - (x.hours + x.volunteerHours)).slice(0, 8).map((p) => (
                <li key={p.projectId ?? "other"} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-body-medium text-text-primary">{p.title}</span>
                    <span className="shrink-0 text-body-semibold tabular-nums">{fmtHours(p.hours + p.volunteerHours)} h</span>
                  </div>
                  <AgProgress value={((p.hours + p.volunteerHours) / topProject) * 100} label={`${p.title}: ${fmtHours(p.hours + p.volunteerHours)} hours`} />
                </li>
              ))}
            </ul>
          )}
        </AgCard>
        <AgCard className="flex flex-col gap-5 lg:col-span-4">
          <AgSectionHead title="The year in figures" hint={report.yearLabel}
            action={<Button variant="secondary" size="small" leadingIcon={downloading ? undefined : RiDownloadLine} onClick={download} disabled={downloading}>
              {downloading && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Excel
            </Button>} />
          <div className="grid grid-cols-2 gap-4">
            <AgKpi label="Approved hours" value={fmt.number(t.hours)} />
            <AgKpi label="Volunteer sheets" value={fmt.number(t.volunteerHours)} />
            <AgKpi label="Members served" value={fmt.number(t.members)} />
            <AgKpi label="To review" value={fmt.number(t.pendingEntries)} />
          </div>
          <dl className="m-0 flex flex-col gap-3 border-t border-separator-border pt-4">
            <div className="flex items-baseline justify-between gap-3"><dt className="text-body-medium text-text-secondary">Cash given</dt><dd className="m-0 text-body-semibold tabular-nums">{money(t.cash)}</dd></div>
            <div className="flex items-baseline justify-between gap-3"><dt className="text-body-medium text-text-secondary">In kind</dt><dd className="m-0 text-body-semibold tabular-nums">{money(t.inKind)}</dd></div>
          </dl>
        </AgCard>
      </div>

      {/* With nothing approved yet the by-project / by-member breakdown would be two more empty cards: skip it. */}
      {(report.byProject.length > 0 || report.byMember.length > 0) && <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="By project" hint="Hours, members and what was given per project" />
          {report.byProject.length === 0 ? empty("No approved hours or contributions yet.") : (
            <AgTable label="Service by project">
              <thead>
                <tr>
                  <th className={agTh}>Project</th>
                  <th className={`${agTh} text-end`}>Logged</th>
                  <th className={`${agTh} text-end`}>Sheets</th>
                  <th className={`${agTh} text-end`}>Man-hours</th>
                  <th className={`${agTh} text-end`}>Members</th>
                  <th className={agTh}>Cash</th>
                  <th className={agTh}>In kind</th>
                </tr>
              </thead>
              <tbody>
                {report.byProject.map((p) => (
                  <tr key={p.projectId ?? "other"}>
                    <td className={`${agTd} min-w-[180px] text-body-semibold`}>{p.title}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmt.number(p.hours)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmt.number(p.volunteerHours)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{p.projectManHours == null ? "" : fmt.number(p.projectManHours)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmt.number(p.members)}</td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{moneyLine(p.cash, (a, c) => fmt.money(a, c))}</td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{moneyLine(p.inKind, (a, c) => fmt.money(a, c))}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
        <AgCard className="lg:col-span-4">
          <AgSectionHead title="By member" hint="Logged plus sheet hours" />
          {report.byMember.length === 0 ? empty("No member has approved hours yet.") : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {report.byMember.map((m) => (
                <li key={m.memberId} className="flex items-center gap-3">
                  <PersonMark name={m.name} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-body-medium">{m.name}</span>
                      <span className="shrink-0 text-body-semibold tabular-nums">{fmtHours(m.hours + m.volunteerHours)} h</span>
                    </div>
                    <AgProgress tone="navy" value={((m.hours + m.volunteerHours) / topMember) * 100} label={`${m.name}: ${fmt.number(m.entries)} entries`} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AgCard>
      </div>}
    </div>
  );
}

function Contributions({ clubId, yearId, onChange, onError }: PartProps) {
  const fmt = useFormat();
  const today = useToday();
  const key = `c|${clubId}|${yearId}`;
  const cached = memo.get(key) as [Contribution[], ServiceProjectOption[]] | undefined;
  const [list, setList] = useState<Contribution[] | null>(cached?.[0] ?? null);
  const [projects, setProjects] = useState<ServiceProjectOption[] | null>(cached?.[1] ?? null);
  const [form, setForm] = useState({ projectId: "", kind: "cash" as "cash" | "in_kind", amount: "", contributor: "", description: "", date: today });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  useEffect(() => {
    const hit = memo.get(key) as [Contribution[], ServiceProjectOption[]] | undefined;
    setList(hit?.[0] ?? null);
    setProjects(hit?.[1] ?? null);
    Promise.all([getServiceContributions(clubId, yearId), getServiceProjects(clubId, yearId)])
      .then(([c, p]) => { memo.set(key, [c, p]); setList(c); setProjects(p); })
      .catch((err) => { setList([]); setProjects([]); onError(message(err, "Could not load the contributions.")); });
  }, [clubId, yearId, key, onError]);

  const add = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = parseAmount(form.amount);
    if (!form.projectId) return onError("Pick the project.");
    if (amount == null) return onError("Enter an amount more than 0, with at most two decimals.");
    setSaving(true);
    try {
      const saved = await addServiceContribution(clubId, {
        projectId: Number(form.projectId), yearId, kind: form.kind, amount, contributionDate: form.date,
        contributor: form.contributor.trim() || null, description: form.description.trim() || null,
      });
      setList((l) => [saved, ...(l ?? [])]);
      setForm((f) => ({ ...f, amount: "", contributor: "", description: "" }));
      onChange();
    } catch (err) {
      onError(message(err, "Could not record the contribution."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Contribution) => {
    if (!(await confirmDialog({ message: "Remove this contribution?", destructive: true }))) return;
    setDeleting(c.id);
    try {
      await deleteServiceContribution(clubId, c.id);
      setList((l) => (l ?? []).filter((x) => x.id !== c.id));
      onChange();
    } catch (err) {
      onError(message(err, "Could not remove the contribution."));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <AgCard className="lg:col-span-4">
        <AgSectionHead title="Record a contribution" hint="Cash or in kind, against one of this year's projects" />
        {!projects ? (
          <div aria-busy="true"><Skeleton className="h-56 w-full rounded-lg" /></div>
        ) : projects.length === 0 ? (
          <p className="m-0 text-body-regular text-text-secondary">The club has no projects in this Rotary year to record contributions against. Add a project first under Service Projects.</p>
        ) : (
          <form onSubmit={add} className="grid grid-cols-1 gap-4">
            <FieldSelect label="Project" isRequired value={form.projectId} onChange={(v) => setForm({ ...form, projectId: v })} options={[
              { value: "", label: "Choose a project" },
              ...projects.map((p) => ({ value: String(p.id), label: p.title })),
            ]} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <FieldSelect label="Kind" value={form.kind} onChange={(v) => setForm({ ...form, kind: v as "cash" | "in_kind" })} options={[
                { value: "cash", label: "Cash" },
                { value: "in_kind", label: "In kind (estimated value)" },
              ]} />
              <Input label={`Amount${(() => { const c = projects.find((p) => String(p.id) === form.projectId)?.currency; return c ? ` (${c})` : ""; })()}`}
                inputMode="decimal" isRequired value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
            </div>
            <FieldInput label="Date" type="date" isRequired max={today} value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
            <Input label="Given by" maxLength={150} value={form.contributor} onChange={(v) => setForm({ ...form, contributor: v })} />
            <Input label={form.kind === "in_kind" ? "What was given" : "Description (optional)"} maxLength={300}
              isRequired={form.kind === "in_kind"} value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <div className="flex justify-end border-t border-separator-border pt-4">
              <Button type="submit" leadingIcon={saving ? undefined : RiAddLine} disabled={saving}>
                {saving && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Record
              </Button>
            </div>
          </form>
        )}
      </AgCard>

      <AgCard className="lg:col-span-8">
        <AgSectionHead title="Contributions this year" hint={list ? `${list.length} recorded` : "Loading"} />
        {!list ? (
          <div aria-busy="true"><Skeleton className="h-56 w-full rounded-lg" /></div>
        ) : list.length === 0 ? (
          <div className="rounded-lg bg-background-secondary-default p-6">
            <p className="m-0 text-body-semibold text-text-primary">No contributions recorded for this Rotary year</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Record the cash and in-kind help the club gave to a project; it adds to the service report.</p>
          </div>
        ) : (
          <AgTable label="Contributions">
            <thead>
              <tr>
                <th className={agTh}>Date</th>
                <th className={agTh}>Project</th>
                <th className={agTh}>Kind</th>
                <th className={`${agTh} text-end`}>Amount</th>
                <th className={agTh}>Given by</th>
                <th className={agTh}><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td className={`${agTd} whitespace-nowrap tabular-nums`}>{fmt.date(c.contributionDate.slice(0, 10))}</td>
                  <td className={agTd}><span className="block min-w-[140px]">{c.projectTitle ?? ""}</span>{c.description && <span className="block text-text-secondary">{c.description}</span>}</td>
                  <td className={agTd}><AgPill tone={c.kind === "cash" ? "info" : "neutral"}>{c.kind === "cash" ? "Cash" : "In kind"}</AgPill></td>
                  <td className={`${agTd} whitespace-nowrap text-end text-body-semibold tabular-nums`}>{fmt.money(c.amount, c.currency)}</td>
                  <td className={agTd}>{c.contributor ?? ""}</td>
                  <td className={`${agTd} text-end`}>
                    {deleting === c.id
                      ? <Spinner size="sm" aria-label="Removing" />
                      : <Button size="small" variant="ghost" iconOnly leadingIcon={RiDeleteBinLine} aria-label="Remove contribution" onClick={() => remove(c)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>
    </div>
  );
}
