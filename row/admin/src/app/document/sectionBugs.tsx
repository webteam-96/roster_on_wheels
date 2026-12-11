"use client";

// /document Bug list: the distinct bugs (bugs-grouped.json), then the blocked cases (bugs.json).

import { useMemo, useState } from "react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { Disclosure, DocGate, Empty, EvidenceView, Facts, FilterInput, MarkdownCard, Pick, SEVERITY_ORDER, SeverityChip, mono, severityRank, useDoc, usePaged, words } from "./docParts";
import { tidy } from "./search";

const ALL = "__all__";
const has = (text: string | undefined | null, q: string) => (text ?? "").toLowerCase().includes(q);

type Bug = {
  id: string; severity?: string; title?: string; module?: string; category?: string; route?: string; roles?: string[];
  steps?: string; test_data?: string; expected?: string; actual?: string; api_calls?: string; evidence?: string; notes?: string;
  cases?: string[]; caseCount?: number; pages?: string[]; pageCount?: number;
  /** After the fixing round: fixed, not a bug, owner decision, server or data, not fixed. Empty when no round has run. */
  fixState?: string; fixNote?: string;
};
type Blocked = { case_id: string; module?: string; feature?: string; route?: string; role?: string; notes?: string };

const count = (n: number, noun: string) => `${fmtInt(n)} ${noun}${n === 1 ? "" : "s"}`;
/** "Showing the first 40 of 61" when the file keeps fewer entries than it counted. */
const capped = (shown: number, total?: number) => (total !== undefined && total > shown ? ` (the first ${fmtInt(shown)} of ${fmtInt(total)})` : "");

export function BugsSection({ item }: { item?: string }) {
  const grouped = useDoc<Bug[]>("bugs-grouped");
  const cases = useDoc<{ blocked?: Blocked[]; markdown?: string }>("bugs");
  return (
    <>
      <DocGate doc={grouped} file="bugs-grouped">{(d) => <BugList all={Array.isArray(d) ? d : []} item={item} />}</DocGate>
      <DocGate doc={cases} file="bugs">
        {(d) => (
          <>
            <BlockedList rows={d.blocked ?? []} />
            {d.markdown?.trim() && <MarkdownCard title="Bug notes" source={d.markdown} missingFile="qa/bugs.md" />}
          </>
        )}
      </DocGate>
    </>
  );
}

function BugList({ all, item }: { all: Bug[]; item?: string }) {
  const [severity, setSeverity] = useState(ALL);
  const [module, setModule] = useState(ALL);
  const [state, setState] = useState(ALL);
  // A link from search carries the bug id: the list opens filtered to that one bug.
  const [text, setText] = useState(item ?? "");
  const q = text.trim().toLowerCase();
  const sorted = useMemo(() => [...all].sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || a.id.localeCompare(b.id)), [all]);
  const list = useMemo(() => sorted.filter((b) =>
    (severity === ALL || b.severity === severity) && (module === ALL || b.module === module) && (state === ALL || b.fixState === state)
    && (!q || has(b.id, q) || has(b.title, q) || has(b.route, q) || has(b.notes, q) || has(b.actual, q))), [sorted, severity, module, state, q]);
  const paged = usePaged(list, 20);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const b of all) c[b.severity ?? ""] = (c[b.severity ?? ""] ?? 0) + 1;
    return [...SEVERITY_ORDER.filter((s) => c[s]), ...Object.keys(c).filter((s) => !SEVERITY_ORDER.includes(s))].map((s) => [s, c[s]] as const);
  }, [all]);
  const modules = useMemo(() => [...new Set(all.map((b) => b.module).filter((m): m is string => !!m))].sort(), [all]);
  const states = useMemo(() => {
    const c: Record<string, number> = {};
    for (const b of all) if (b.fixState) c[b.fixState] = (c[b.fixState] ?? 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [all]);
  const onFilter = (set: (v: string) => void) => (v: string) => { set(v); paged.setPage(1); };

  return (
    <AgCard>
      <AgSectionHead title={`Bug list (${fmtInt(list.length)} of ${fmtInt(all.length)})`} action={
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
          <Pick label="Severity" value={severity} onChange={onFilter(setSeverity)} options={[[ALL, "All severities"], ...counts.map(([s]): [string, string] => [s, s || "No severity"])]} className="w-full sm:w-40" />
          <Pick label="Module" value={module} onChange={onFilter(setModule)} options={[[ALL, "All modules"], ...modules.map((m): [string, string] => [m, m])]} className="w-full sm:w-52" />
          {states.length > 0 && <Pick label="State" value={state} onChange={onFilter(setState)} options={[[ALL, "All states"], ...states.map(([s, n]): [string, string] => [s, `${words(s)} (${fmtInt(n)})`])]} className="w-full sm:w-44" />}
          <FilterInput label="Search bugs" value={text} onChange={onFilter(setText)} className="w-full sm:w-52" />
        </div>
      } />
      {all.length === 0 ? <Empty>No distinct bug is recorded yet: qa/bugs.json is empty. Run python -I qa/tools/build_bugs.py after a test run.</Empty> : (
        <>
          <dl className="m-0 mb-4 flex flex-wrap gap-x-8 gap-y-3">
            {counts.map(([s, n]) => (
              <div key={s}>
                <dt><SeverityChip severity={s || "No severity"} /></dt>
                <dd className="m-0 mt-1 text-title-3-semibold tabular-nums text-accent-950">{fmtInt(n)}</dd>
              </div>
            ))}
          </dl>
          {states.length > 0 && (
            <p className="m-0 mb-4 text-body-medium text-text-secondary">
              State after the fixing round: {states.map(([s, n]) => `${fmtInt(n)} ${s}`).join(", ")}. The fixes are on the development PC. They are not on the test site until it is deployed.
            </p>
          )}
          {list.length === 0 ? <Empty>No bug matches these filters.</Empty> : paged.rows.map((b) => (
            <Disclosure key={b.id} defaultOpen={list.length === 1} summary={
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-body-medium font-semibold text-accent-950">{b.id}</span>
                  <SeverityChip severity={b.severity} />
                  {b.fixState && <span className="border border-separator-border px-1.5 py-0.5 text-caption-1-medium text-text-primary">{words(b.fixState)}</span>}
                  <span className="text-caption-1-medium text-text-secondary">
                    {b.module}{b.roles?.length ? `, ${b.roles.map(words).join(", ")}` : ""}, {count(b.caseCount ?? b.cases?.length ?? 0, "failed case")} on {count(b.pageCount ?? b.pages?.length ?? 0, "page")}
                  </span>
                </span>
                <span className="text-body-medium text-text-primary">{tidy(b.title)}</span>
              </span>
            }>
              <Facts items={[
                ["State", b.fixState && `${words(b.fixState)}. ${b.fixNote ?? ""}`],
                ["Route", b.route && <code className={mono}>{b.route}</code>],
                ["Category", b.category],
                ["Steps to reproduce", b.steps], ["Test data", b.test_data], ["Expected", b.expected], ["Actual", b.actual],
                ["API calls", b.api_calls && <code className={mono}>{b.api_calls}</code>],
                ["Evidence", <EvidenceView key="e" screenshot={b.evidence} />],
                ["Notes and fix direction", b.notes],
                [`Failed cases${capped(b.cases?.length ?? 0, b.caseCount)}`, b.cases?.length ? <code className={mono}>{b.cases.join(", ")}</code> : ""],
                [`Affected pages${capped(b.pages?.length ?? 0, b.pageCount)}`, b.pages?.length ? <code className={mono}>{b.pages.join("\n")}</code> : ""],
              ]} />
            </Disclosure>
          ))}
          {paged.pager}
        </>
      )}
    </AgCard>
  );
}

function BlockedList({ rows }: { rows: Blocked[] }) {
  const paged = usePaged(rows, 25);
  return (
    <AgCard>
      <AgSectionHead title={`Blocked cases (${fmtInt(rows.length)})`} />
      {rows.length === 0 ? <Empty>No case is blocked.</Empty> : (
        <AgTable label="Blocked cases">
          <thead><tr><th scope="col" className={agTh}>Case</th><th scope="col" className={agTh}>Module</th><th scope="col" className={agTh}>Feature</th><th scope="col" className={agTh}>Route</th><th scope="col" className={agTh}>Role</th><th scope="col" className={agTh}>Why it is blocked</th></tr></thead>
          <tbody>
            {paged.rows.map((b, i) => (
              <tr key={`${b.case_id}#${i}`}>
                <td className={agTd}><code className={mono}>{b.case_id}</code></td>
                <td className={agTd}>{b.module}</td>
                <td className={cx(agTd, "min-w-40")}>{tidy(b.feature)}</td>
                <td className={agTd}><code className={mono}>{b.route}</code></td>
                <td className={agTd}>{b.role && words(b.role)}</td>
                <td className={cx(agTd, "min-w-64")}>{b.notes}</td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
      {paged.pager}
    </AgCard>
  );
}
