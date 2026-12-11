"use client";

// /document sections 6 to 11: what was tested (permission matrix, results, bugs, security, scaling, coverage).

import { Fragment, useMemo, useState } from "react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Switch } from "@/components/base/switch/switch";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { DocGate, Empty, EvidenceView, Facts, FilterInput, KeyTable, MarkdownCard, Pick, SeverityChip, StatusChip, TabBar, mono, severityRank, useDoc, usePaged, words } from "./docParts";
import { tidy } from "./search";

const ALL = "__all__";
const has = (text: string | undefined | null, q: string) => (text ?? "").toLowerCase().includes(q);
const rowButton = "cursor-pointer text-start font-mono text-caption-1-medium text-accent-700 underline wrap-anywhere";

// ─── 6. Role and Permission matrix ──────────────────────────────────────────────────────────────────

type MatrixRow = { id: string; c: string; exp: Record<string, string>; basis?: string; act?: Record<string, { s: string; a: string; n?: string }>; mismatch?: boolean };
type Matrix = { roles?: string[]; rows?: MatrixRow[] };

export function MatrixSection() {
  const doc = useDoc<Matrix>("matrix");
  return <DocGate doc={doc} file="matrix">{(d) => <MatrixView d={d} />}</DocGate>;
}

function MatrixView({ d }: { d: Matrix }) {
  const [filter, setFilter] = useState("");
  const [onlyMismatch, setOnlyMismatch] = useState(false);
  const roles = d.roles ?? [];
  const q = filter.trim().toLowerCase();
  const all = useMemo(() => d.rows ?? [], [d]);
  const mismatches = useMemo(() => all.filter((r) => r.mismatch).length, [all]);
  const list = useMemo(() => all.filter((r) => (!onlyMismatch || r.mismatch) && (!q || has(r.id, q) || has(r.c, q))), [all, onlyMismatch, q]);
  const paged = usePaged(list, 40);
  return (
    <AgCard>
      <AgSectionHead title={`Role and Permission matrix (${fmtInt(list.length)} of ${fmtInt(all.length)})`} action={
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <Switch isSelected={onlyMismatch} onChange={(v) => { setOnlyMismatch(v); paged.setPage(1); }}>Mismatches only ({fmtInt(mismatches)})</Switch>
          <FilterInput label="Filter by path or controller" value={filter} onChange={(v) => { setFilter(v); paged.setPage(1); }} />
        </div>
      } />
      <p className="m-0 mb-3 text-caption-1-medium text-text-secondary">
        Each cell shows what the code says the role should get. Where a test ran, its result is under it. Tinted rows are endpoints where a test did not match.
      </p>
      {list.length === 0 ? <Empty>{onlyMismatch && mismatches === 0 ? "No mismatch was recorded." : "No endpoint matches this filter."}</Empty> : (
        <AgTable label="Role and Permission matrix">
          <thead><tr><th scope="col" className={agTh}>Endpoint</th>{roles.map((r) => <th key={r} scope="col" className={agTh}>{words(r)}</th>)}</tr></thead>
          <tbody>
            {paged.rows.map((r) => (
              <tr key={r.id} className={r.mismatch ? "bg-status-rose-background" : undefined}>
                <th scope="row" className={cx(agTd, "min-w-44 text-start font-normal sm:min-w-64")}>
                  <code className={cx(mono, "text-text-primary")}>{r.id}</code>
                  {r.basis && <div className="mt-0.5 text-caption-1-medium text-text-secondary wrap-anywhere">{r.basis}</div>}
                  {r.mismatch && <div className="mt-1"><Chip variant="bold" color="rose">Mismatch</Chip></div>}
                </th>
                {roles.map((role) => {
                  const act = r.act?.[role];
                  return (
                    <td key={role} className={cx(agTd, "min-w-32 align-top")}>
                      <StatusChip status={r.exp?.[role] ?? ""} />
                      {act && (
                        <div className="mt-1.5 text-caption-1-medium text-text-secondary" title={act.n || undefined}>
                          <span className={cx("font-semibold", act.s === "FAIL" ? "text-status-rose-text" : "text-text-primary")}>{act.s || "No status"}</span>: {act.a}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
      {paged.pager}
    </AgCard>
  );
}

// ─── 7. Test results ────────────────────────────────────────────────────────────────────────────────

type Counts = Record<string, number>;
type Summary = { roles?: string[]; total?: number; byStatus?: Counts; byRole?: Record<string, Counts>; byCategory?: Record<string, Counts>; byModule?: Record<string, Counts> };
type Case = {
  case_id: string; module?: string; feature?: string; route?: string; role?: string; category?: string; status?: string; severity?: string; screenshot?: string;
  steps?: string; test_data?: string; expected?: string; actual?: string; api_calls?: string; notes?: string;
};

const percent = (part: number, whole: number) => (whole > 0 ? `${(Math.round((part / whole) * 1000) / 10).toFixed(1)}%` : "No cases");

function CountTable({ title, first, data, statuses }: { title: string; first: string; data: Record<string, Counts>; statuses: string[] }) {
  const rows = Object.entries(data);
  const paged = usePaged(rows, 12);
  return (
    <AgCard>
      <AgSectionHead title={`${title} (${fmtInt(rows.length)})`} />
      {rows.length === 0 ? <Empty>No result yet.</Empty> : (
        <AgTable label={title}>
          <thead><tr><th scope="col" className={agTh}>{first}</th>{statuses.map((s) => <th key={s} scope="col" className={agTh}>{s || "No status"}</th>)}<th scope="col" className={agTh}>Pass rate</th></tr></thead>
          <tbody>
            {paged.rows.map(([name, c]) => {
              const total = Object.values(c).reduce((a, b) => a + b, 0);
              return (
                <tr key={name}>
                  <th scope="row" className={cx(agTd, "max-w-80 text-start font-normal wrap-anywhere")}>{name}</th>
                  {statuses.map((s) => <td key={s} className={cx(agTd, "tabular-nums", s === "FAIL" && c[s] ? "font-semibold text-status-rose-text" : "")}>{fmtInt(c[s] ?? 0)}</td>)}
                  <td className={cx(agTd, "tabular-nums")}>{percent(c.PASS ?? 0, total)}</td>
                </tr>
              );
            })}
          </tbody>
        </AgTable>
      )}
      {paged.pager}
    </AgCard>
  );
}

export function ResultsSection() {
  const doc = useDoc<Summary>("results-summary");
  return <DocGate doc={doc} file="results-summary">{(d) => <ResultsView d={d} />}</DocGate>;
}

function ResultsView({ d }: { d: Summary }) {
  const roles = d.roles ?? [];
  const statuses = Object.keys(d.byStatus ?? {});
  const total = d.total ?? 0;
  const [role, setRole] = useState(roles[0] ?? "");
  if (total === 0) return <AgCard><Empty>No test has been recorded yet: qa/results.csv is empty.</Empty></AgCard>;
  return (
    <>
      <AgCard>
        <AgSectionHead title="Test results" />
        <dl className="m-0 flex flex-wrap gap-x-10 gap-y-4">
          <div><dt className="text-caption-1-medium text-text-secondary">Cases</dt><dd className="m-0 text-title-2-semibold tabular-nums text-accent-950">{fmtInt(total)}</dd></div>
          <div><dt className="text-caption-1-medium text-text-secondary">Passed</dt><dd className="m-0 text-title-2-semibold tabular-nums text-accent-950">{percent(d.byStatus?.PASS ?? 0, total)}</dd></div>
          <div><dt className="mb-1.5 text-caption-1-medium text-text-secondary">By status</dt><dd className="m-0 flex flex-wrap gap-1">{statuses.map((s) => <StatusChip key={s} status={s} count={d.byStatus![s]} />)}</dd></div>
        </dl>
      </AgCard>
      <CountTable title="By role" first="Role" data={d.byRole ?? {}} statuses={statuses} />
      <CountTable title="By category" first="Category" data={d.byCategory ?? {}} statuses={statuses} />
      <CountTable title="By module" first="Module" data={d.byModule ?? {}} statuses={statuses} />
      {roles.length === 0 ? <AgCard><Empty>results-summary.json names no role, so there is no case file to open.</Empty></AgCard> : <Cases key={role} role={role} roles={roles} setRole={setRole} />}
    </>
  );
}

function Cases({ role, roles, setRole }: { role: string; roles: string[]; setRole: (r: string) => void }) {
  const file = `results-${role}`;
  const doc = useDoc<Case[]>(file);
  const [module, setModule] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [severity, setSeverity] = useState(ALL);
  const [text, setText] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const all = useMemo(() => doc.data ?? [], [doc.data]);
  const q = text.trim().toLowerCase();
  const list = useMemo(() => all.filter((c) =>
    (module === ALL || c.module === module) && (status === ALL || (c.status ?? "") === status) && (severity === ALL || (c.severity ?? "") === severity)
    && (!q || has(c.case_id, q) || has(c.feature, q) || has(c.route, q) || has(c.actual, q) || has(c.notes, q))), [all, module, status, severity, q]);
  const paged = usePaged(list, 25);
  const uniq = (key: "module" | "status" | "severity"): [string, string][] => [...new Set(all.map((c) => c[key] ?? ""))].sort().map((v) => [v || "__none__", v || "None"]);
  const pick = (set: (v: string) => void) => (v: string) => { set(v === "__none__" ? "" : v); paged.setPage(1); };
  const shown = (v: string) => (v === "" ? "__none__" : v);

  return (
    <AgCard>
      <AgSectionHead title={doc.data ? `Cases (${fmtInt(list.length)} of ${fmtInt(all.length)})` : "Cases"} action={
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
          <Pick label="Role" value={role} onChange={setRole} options={roles.map((r) => [r, words(r)])} className="w-full sm:w-40" />
          <Pick label="Module" value={shown(module)} onChange={pick(setModule)} options={[[ALL, "All modules"], ...uniq("module")]} className="w-full sm:w-44" />
          <Pick label="Status" value={shown(status)} onChange={pick(setStatus)} options={[[ALL, "All statuses"], ...uniq("status")]} className="w-full sm:w-36" />
          <Pick label="Severity" value={shown(severity)} onChange={pick(setSeverity)} options={[[ALL, "All severities"], ...uniq("severity")]} className="w-full sm:w-36" />
          <FilterInput label="Search cases" value={text} onChange={(v) => { setText(v); paged.setPage(1); }} className="w-full sm:w-48" />
        </div>
      } />
      <DocGate doc={doc} file={file}>
        {() => list.length === 0 ? <Empty>No case matches these filters.</Empty> : (
          <AgTable label={`Cases of ${words(role)}`} flush>
            <thead><tr><th scope="col" className={agTh}>Case</th><th scope="col" className={agTh}>Module</th><th scope="col" className={agTh}>Feature</th><th scope="col" className={agTh}>Category</th><th scope="col" className={agTh}>Status</th><th scope="col" className={agTh}>Severity</th></tr></thead>
            <tbody>
              {paged.rows.map((c, i) => {
                const key = `${c.case_id}#${i}`;
                const isOpen = open === key;
                return (
                  <Fragment key={key}>
                    <tr>
                      <td className={agTd}><button type="button" aria-expanded={isOpen} className={rowButton} onClick={() => setOpen(isOpen ? null : key)}>{c.case_id || "No id"}</button></td>
                      <td className={cx(agTd, "max-w-48 wrap-anywhere")}>{c.module}</td>
                      <td className={cx(agTd, "max-w-96 min-w-48 wrap-anywhere")}>{tidy(c.feature)}</td>
                      <td className={cx(agTd, "max-w-48 wrap-anywhere")}>{c.category}</td>
                      <td className={agTd}><StatusChip status={c.status ?? ""} /></td>
                      <td className={agTd}><SeverityChip severity={c.severity} /></td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={6} className={cx(agTd, "bg-background-secondary-default")}>
                          <div className="sticky start-0 max-w-[min(100%,calc(100vw-5rem))]">
                            <Facts items={[
                              ["Route", c.route && <code className={mono}>{c.route}</code>],
                              ["Steps", c.steps], ["Test data", c.test_data], ["Expected", c.expected], ["Actual", c.actual],
                              ["API calls", c.api_calls && <code className={mono}>{c.api_calls}</code>], ["Notes", c.notes],
                              ["Evidence", c.status === "FAIL" ? <EvidenceView screenshot={c.screenshot} auto /> : c.screenshot && <code className={mono}>{c.screenshot}</code>],
                            ]} />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </AgTable>
        )}
      </DocGate>
      {paged.pager}
    </AgCard>
  );
}

// ─── 9. Security report ─────────────────────────────────────────────────────────────────────────────

type Finding = { id: string; title?: string; severity?: string; cvss?: number; owasp?: string; endpoints?: string[]; file?: string; line?: number; evidence?: string; liveTest?: string; fix?: string };
type Security = { report?: string; static?: string; findings?: Finding[] };

const SECURITY_TABS = [["findings", "Findings"], ["report", "Report"], ["static", "Static review"]] as const;

export function SecuritySection() {
  const doc = useDoc<Security>("security");
  const [tab, setTab] = useState<(typeof SECURITY_TABS)[number][0]>("findings");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <DocGate doc={doc} file="security">
      {(d) => {
        const findings = [...(d.findings ?? [])].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
        return (
          <>
            <TabBar label="Security documents" tabs={SECURITY_TABS} value={tab} onChange={setTab} />
            {tab === "report" && <MarkdownCard title="Security report" source={d.report} missingFile="qa/security-report.md" />}
            {tab === "static" && <MarkdownCard title="Static review" source={d.static} missingFile="qa/security-static.md" />}
            {tab === "findings" && (
              <AgCard>
                <AgSectionHead title={`Findings (${fmtInt(findings.length)})`} />
                {findings.length === 0 ? <Empty>No structured finding yet: qa/security-static.json has not been written.</Empty> : (
                  <AgTable label="Security findings">
                    <thead><tr><th scope="col" className={agTh}>Id</th><th scope="col" className={agTh}>Finding</th><th scope="col" className={agTh}>Severity</th><th scope="col" className={agTh}>CVSS</th><th scope="col" className={agTh}>OWASP</th><th scope="col" className={agTh}>Source</th></tr></thead>
                    <tbody>
                      {findings.map((f) => (
                        <Fragment key={f.id}>
                          <tr>
                            <td className={cx(agTd, "whitespace-nowrap")}><button type="button" aria-expanded={open === f.id} className={rowButton} onClick={() => setOpen(open === f.id ? null : f.id)}>{f.id}</button></td>
                            <td className={cx(agTd, "min-w-72")}>{f.title}</td>
                            <td className={agTd}><SeverityChip severity={f.severity} /></td>
                            <td className={cx(agTd, "tabular-nums")}>{f.cvss ?? ""}</td>
                            <td className={cx(agTd, "min-w-48")}>{f.owasp}</td>
                            <td className={agTd}><code className={mono}>{f.file}{f.line ? `:${f.line}` : ""}</code></td>
                          </tr>
                          {open === f.id && (
                            <tr>
                              <td colSpan={6} className={cx(agTd, "bg-background-secondary-default")}>
                                <div className="sticky start-0 max-w-[min(100%,calc(100vw-5rem))]">
                                  <Facts items={[
                                    ["Endpoints", f.endpoints?.length ? <code className={mono}>{f.endpoints.join("\n")}</code> : ""],
                                    ["Evidence", f.evidence], ["Live test", f.liveTest], ["Fix", f.fix],
                                  ]} />
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </AgTable>
                )}
              </AgCard>
            )}
          </>
        );
      }}
    </DocGate>
  );
}

// ─── 10. Scaling plan ───────────────────────────────────────────────────────────────────────────────

type Scaling = { plan?: string; load?: string; review?: string; steps?: Record<string, unknown>[] };
const SCALING_TABS = [["plan", "Scaling plan"], ["load", "Load test"], ["review", "Code review for scale"]] as const;

export function ScalingSection() {
  const doc = useDoc<Scaling>("scaling");
  const [tab, setTab] = useState<(typeof SCALING_TABS)[number][0]>("plan");
  return (
    <DocGate doc={doc} file="scaling">
      {(d) => (
        <>
          <TabBar label="Scaling documents" tabs={SCALING_TABS} value={tab} onChange={setTab} />
          {tab === "plan" && <MarkdownCard title="Scaling plan" source={d.plan} missingFile="qa/scaling-plan.md" />}
          {tab === "review" && <MarkdownCard title="Code review for scale" source={d.review} missingFile="qa/scale-review.md" />}
          {tab === "load" && (
            <>
              <MarkdownCard title="Load test" source={d.load} missingFile="qa/load-test-results.md" />
              {Array.isArray(d.steps) && d.steps.length > 0 && (
                <AgCard>
                  <AgSectionHead title={`Load test steps (${fmtInt(d.steps.length)})`} />
                  <KeyTable label="Load test steps" rows={d.steps} />
                </AgCard>
              )}
            </>
          )}
        </>
      )}
    </DocGate>
  );
}

// ─── 11. Coverage ───────────────────────────────────────────────────────────────────────────────────

type Coverage = { categories?: Record<string, unknown>[]; ok?: boolean; note?: string };

export function CoverageSection() {
  const doc = useDoc<Coverage>("coverage");
  return (
    <DocGate doc={doc} file="coverage">
      {(d) => {
        const ran = (d.categories?.length ?? 0) > 0;
        return (
          <AgCard>
            <AgSectionHead title="Coverage" action={ran ? <Chip variant="bold" color={d.ok ? "lime" : "rose"}>{d.ok ? "Gate passed" : "Gate not passed"}</Chip> : <Chip variant="bold" color="neutral">Not run yet</Chip>} />
            {d.note && <p className="m-0 mb-3 text-body-medium text-text-secondary">{d.note}</p>}
            {ran
              ? <KeyTable label="Inventory against tested, by category" rows={d.categories!} />
              : <Empty>The coverage check has not run, so the gate has not passed: <code className="font-mono">qa/reconcile.json</code> is missing. It compares what the inventory lists with what was tested, per category.</Empty>}
          </AgCard>
        );
      }}
    </DocGate>
  );
}
