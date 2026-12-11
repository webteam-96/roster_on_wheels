"use client";

// /document sections 1 to 5: what the system is (overview, modules, API, flows, feature catalog).

import { useEffect, useMemo, useState } from "react";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { tidy } from "./search";
import { ModuleDesign } from "./sectionsDesign";
import { Disclosure, DocGate, Empty, Facts, FilterInput, KeyTable, Markdown, MarkdownCard, ORIGIN_COLOR, Pick, TabBar, TestCounts, mono, severityRank, useDoc, usePaged, words } from "./docParts";

export type SectionProps = {
  /** What search (or a link) asked this section to open on. */
  item?: string;
  /** Opens another section, optionally on one item. */
  go: (section: string, item?: string) => void;
};

const ALL = "__all__";
const has = (text: string | undefined | null, q: string) => (text ?? "").toLowerCase().includes(q);

// ─── 1. Overview ────────────────────────────────────────────────────────────────────────────────────

type Overview = {
  generatedAt?: string; target?: string; counts?: Record<string, number | Record<string, number>>;
  roles?: string[]; hierarchy?: string[]; stack?: Record<string, string>; systemFlow?: string;
  totals?: Record<string, number>; bySeverity?: Record<string, number>;
};

export function OverviewSection({ go }: SectionProps) {
  const doc = useDoc<Overview>("overview");
  return (
    <DocGate doc={doc} file="overview">
      {(o) => {
        const counts = Object.entries(o.counts ?? {}).flatMap(([k, v]): [string, number][] =>
          typeof v === "number" ? [[words(k), v]] : Object.entries(v ?? {}).map(([k2, n]) => [`${words(k)}: ${words(k2)}`, n]));
        const totals = Object.entries(o.totals ?? {});
        const tested = totals.reduce((sum, [, n]) => sum + n, 0);
        return (
          <>
            <AgCard>
              <AgSectionHead title="What ROW is" />
              <p className="m-0 max-w-[75ch] text-body-regular text-text-primary">
                Roster On Wheels (ROW) is the membership and administration system for Rotary zones, districts and clubs.
                One web admin, one member app and a public website per club and district share the same data.
                Each level sees and manages only what belongs to it.
              </p>
              <div className="mt-5">
                <Facts items={[
                  ["Roles", (o.roles ?? []).join(", ")],
                  ["Hierarchy", (o.hierarchy ?? []).join(", then ")],
                  ["Tested against", o.target],
                  ["Data generated", o.generatedAt],
                ]} />
              </div>
            </AgCard>

            <AgCard>
              <AgSectionHead title="Tech stack" />
              <Facts items={Object.entries(o.stack ?? {})} />
            </AgCard>

            <AgCard>
              <AgSectionHead title="What was counted" />
              {counts.length === 0 ? <Empty>overview.json holds no counts.</Empty> : (
                <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-2lg border border-separator-border bg-separator-border sm:grid-cols-3 xl:grid-cols-4">
                  {counts.map(([label, n]) => (
                    <div key={label} className="bg-background-primary-default px-4 py-3">
                      <dt className="text-caption-1-medium text-text-secondary">{label}</dt>
                      <dd className="m-0 text-title-3-semibold tabular-nums text-accent-950">{fmtInt(n)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </AgCard>

            <AgCard>
              <AgSectionHead title={`Test totals (${fmtInt(tested)})`} action={<Button type="button" variant="secondary" size="small" onClick={() => go("results")}>Open test results</Button>} />
              {totals.length === 0 ? <Empty>No test has been recorded yet: qa/results.csv is empty.</Empty> : (
                <Facts items={[
                  ["By status", <TestCounts key="s" tests={o.totals} />],
                  ["Failures by severity", Object.keys(o.bySeverity ?? {}).length > 0 && Object.entries(o.bySeverity!).sort(([a], [b]) => severityRank(a) - severityRank(b)).map(([s, n]) => `${s} ${fmtInt(n)}`).join(", ")],
                ]} />
              )}
            </AgCard>

            <MarkdownCard title="System flow" source={o.systemFlow} missingFile="qa/flows/system-flow.md" onDocLink={(t) => go("flows", t)} />
          </>
        );
      }}
    </DocGate>
  );
}

// ─── 2. Modules and Features ────────────────────────────────────────────────────────────────────────

type Page = {
  route: string; area?: string; file?: string; forms?: number; tables?: number; exports?: string[]; uploads?: number;
  actions?: { k: string; l: string }[]; fields?: { n: string; t: string; r: boolean; max: number | null; accept: string | null }[];
  api?: { v: string; p: string; e: string | null }[];
};
type Module = { name: string; pages?: Page[]; actions?: number; fields?: number; endpoints?: number; feature?: string | null; flow?: string | null; tests?: Record<string, number> };
type NavItem = { label: string; to: string; section: string | null; moduleKey: string | null; defaultOff: boolean; feature: string | null };
type Modules = {
  modules?: Module[]; nav?: Record<string, NavItem[]>; jobs?: Record<string, unknown>[]; webhooks?: string[];
  tables?: { name: string; columns: number; indexes: number; tenantKeys: string[]; softDelete: string[]; foreignKeys: number }[]; configFlags?: string[];
};

const MODULE_TABS = [["modules", "Modules"], ["nav", "Side menus"], ["jobs", "Background jobs"], ["webhooks", "Webhooks"], ["tables", "Database tables"], ["flags", "Config flags"]] as const;

function PageDetail({ page, go }: { page: Page; go: SectionProps["go"] }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Facts items={[
        ["Area", page.area && words(page.area)],
        ["Source file", page.file && <code className={mono}>{page.file}</code>],
        ["Forms and tables", `${fmtInt(page.forms ?? 0)} forms, ${fmtInt(page.tables ?? 0)} tables, ${fmtInt(page.uploads ?? 0)} uploads`],
        ["Exports", (page.exports ?? []).join(", ")],
      ]} />
      <div>
        <h4 className="m-0 mb-2 text-body-medium font-semibold text-text-primary">Actions ({fmtInt(page.actions?.length ?? 0)})</h4>
        {page.actions?.length ? (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {page.actions.map((a, i) => <li key={i} className="rounded-md border border-separator-border px-2 py-0.5 text-caption-1-medium wrap-anywhere"><span className="text-text-secondary">{a.k}</span> {a.l}</li>)}
          </ul>
        ) : <p className="m-0 text-body-medium text-text-secondary">No action was found on this page.</p>}
      </div>
      <div>
        <h4 className="m-0 mb-2 text-body-medium font-semibold text-text-primary">Form fields ({fmtInt(page.fields?.length ?? 0)})</h4>
        {page.fields?.length ? (
          <AgTable label={`Form fields of ${page.route}`}>
            <thead><tr><th scope="col" className={agTh}>Name</th><th scope="col" className={agTh}>Type</th><th scope="col" className={agTh}>Required</th><th scope="col" className={agTh}>Max length</th></tr></thead>
            <tbody>
              {page.fields.map((f, i) => (
                <tr key={i}>
                  <td className={cx(agTd, "wrap-anywhere")}>{f.n}</td>
                  <td className={agTd}>{f.t}{f.accept ? ` (${f.accept})` : ""}</td>
                  <td className={agTd}>{f.r ? "Yes" : "No"}</td>
                  <td className={cx(agTd, "tabular-nums")}>{f.max ?? "Not set"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        ) : <p className="m-0 text-body-medium text-text-secondary">This page has no form field.</p>}
      </div>
      <div>
        <h4 className="m-0 mb-2 text-body-medium font-semibold text-text-primary">API calls ({fmtInt(page.api?.length ?? 0)})</h4>
        {page.api?.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {page.api.map((c, i) => (
              <li key={i} className={mono}>
                {c.e
                  ? <button type="button" className="cursor-pointer text-start text-accent-700 underline" onClick={() => go("api", c.e!)}>{c.e}</button>
                  : <span>{c.v} {c.p} <span className="font-sans text-text-secondary">(no matching endpoint found)</span></span>}
              </li>
            ))}
          </ul>
        ) : <p className="m-0 text-body-medium text-text-secondary">This page calls no API.</p>}
      </div>
    </div>
  );
}

export function ModulesSection({ item, go }: SectionProps) {
  const doc = useDoc<Modules>("modules");
  const [tab, setTab] = useState<(typeof MODULE_TABS)[number][0]>("modules");
  const [filter, setFilter] = useState(item ?? "");
  const [role, setRole] = useState("");
  return (
    <DocGate doc={doc} file="modules">
      {(d) => (
        <AgCard>
          <AgSectionHead title="Modules and Features" action={<FilterInput label="Filter by name" value={filter} onChange={setFilter} />} />
          <div className="mb-4"><TabBar label="What to list" tabs={MODULE_TABS} value={tab} onChange={setTab} /></div>
          <ModulesTab d={d} tab={tab} q={filter.trim().toLowerCase()} exact={filter === item ? item : undefined} role={role} setRole={setRole} go={go} />
        </AgCard>
      )}
    </DocGate>
  );
}

function ModulesTab({ d, tab, q, exact, role, setRole, go }: { d: Modules; tab: string; q: string; exact?: string; role: string; setRole: (r: string) => void; go: SectionProps["go"] }) {
  const modules = useMemo(() => (d.modules ?? []).filter((m) => (exact ? m.name === exact : !q || has(m.name, q) || (m.pages ?? []).some((p) => has(p.route, q)))), [d, q, exact]);
  const tables = useMemo(() => (d.tables ?? []).filter((t) => !q || has(t.name, q)), [d, q]);
  const pagedModules = usePaged(modules, 25);
  const pagedTables = usePaged(tables, 25);
  const roles = Object.keys(d.nav ?? {});
  const navRole = roles.includes(role) ? role : roles[0];

  if (tab === "modules") {
    if (modules.length === 0) return <Empty>No module or page route matches this filter.</Empty>;
    return (
      <>
        <p className="m-0 mb-2 text-caption-1-medium text-text-secondary">{fmtInt(modules.length)} of {fmtInt(d.modules?.length ?? 0)} modules</p>
        {pagedModules.rows.map((m) => (
          <Disclosure key={m.name} defaultOpen={modules.length === 1} summary={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-body-medium font-semibold text-text-primary">{m.name}</span>
              <span className="text-caption-1-medium text-text-secondary">{fmtInt(m.pages?.length ?? 0)} pages, {fmtInt(m.actions ?? 0)} actions, {fmtInt(m.fields ?? 0)} fields, {fmtInt(m.endpoints ?? 0)} endpoints</span>
              <TestCounts tests={m.tests} />
            </span>
          }>
            <ModuleDesign name={m.name} go={go} />
            <h3 className="m-0 mb-3 mt-8 border-b border-separator-border pb-1 text-headline-semibold text-accent-950">Pages, actions, fields and API calls</h3>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-body-medium text-text-secondary">Test status: <TestCounts tests={m.tests} /></div>
            {(m.pages ?? []).length === 0 ? <p className="m-0 text-body-medium text-text-secondary">This module has no page in the admin.</p> : m.pages!.map((p) => (
              <Disclosure key={p.route} summary={
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <code className={mono}>{p.route}</code>
                  <span className="text-caption-1-medium text-text-secondary">{fmtInt(p.actions?.length ?? 0)} actions, {fmtInt(p.fields?.length ?? 0)} fields, {fmtInt(p.api?.length ?? 0)} API calls</span>
                </span>
              }>
                <PageDetail page={p} go={go} />
              </Disclosure>
            ))}
          </Disclosure>
        ))}
        {pagedModules.pager}
      </>
    );
  }

  if (tab === "nav") {
    const items = (d.nav?.[navRole] ?? []).filter((n) => !q || has(n.label, q) || has(n.to, q));
    if (roles.length === 0) return <Empty>modules.json holds no side menu.</Empty>;
    return (
      <>
        <div className="mb-3"><Pick label="Role" value={navRole} onChange={setRole} options={roles.map((r) => [r, words(r)])} /></div>
        {items.length === 0 ? <Empty>No menu item matches this filter.</Empty> : (
          <AgTable label={`Side menu of ${words(navRole)}`}>
            <thead><tr><th scope="col" className={agTh}>Label</th><th scope="col" className={agTh}>Opens</th><th scope="col" className={agTh}>Menu section</th><th scope="col" className={agTh}>Module key</th><th scope="col" className={agTh}>Shown by default</th></tr></thead>
            <tbody>
              {items.map((n) => (
                <tr key={n.to + n.label}>
                  <td className={agTd}>{n.label}</td>
                  <td className={agTd}><code className={mono}>{n.to}</code></td>
                  <td className={agTd}>{n.section ?? ""}</td>
                  <td className={agTd}>{n.moduleKey ?? n.feature ?? ""}</td>
                  <td className={agTd}>{n.defaultOff ? "No" : "Yes"}</td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </>
    );
  }

  if (tab === "jobs") {
    const jobs = (d.jobs ?? []).filter((j) => !q || has(String(j.name ?? ""), q));
    return jobs.length === 0 ? <Empty>No background job matches.</Empty> : <KeyTable label="Background jobs" rows={jobs} />;
  }

  if (tab === "webhooks" || tab === "flags") {
    const list = ((tab === "webhooks" ? d.webhooks : d.configFlags) ?? []).filter((w) => !q || has(w, q));
    if (list.length === 0) return <Empty>{tab === "webhooks" ? "No webhook matches." : "No config flag matches."}</Empty>;
    return <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-1.5 p-0 md:grid-cols-2">{list.map((w) => <li key={w}><code className={mono}>{w}</code></li>)}</ul>;
  }

  if (tables.length === 0) return <Empty>No database table matches.</Empty>;
  return (
    <>
      <AgTable label="Database tables">
        <thead><tr><th scope="col" className={agTh}>Table</th><th scope="col" className={agTh}>Columns</th><th scope="col" className={agTh}>Indexes</th><th scope="col" className={agTh}>Foreign keys</th><th scope="col" className={agTh}>Tenant keys</th><th scope="col" className={agTh}>Soft delete</th></tr></thead>
        <tbody>
          {pagedTables.rows.map((t) => (
            <tr key={t.name}>
              <td className={agTd}><code className={mono}>{t.name}</code></td>
              <td className={cx(agTd, "tabular-nums")}>{fmtInt(t.columns)}</td>
              <td className={cx(agTd, "tabular-nums")}>{fmtInt(t.indexes)}</td>
              <td className={cx(agTd, "tabular-nums")}>{fmtInt(t.foreignKeys)}</td>
              <td className={agTd}>{(t.tenantKeys ?? []).join(", ")}</td>
              <td className={agTd}>{(t.softDelete ?? []).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </AgTable>
      {pagedTables.pager}
    </>
  );
}

// ─── 3. API reference ───────────────────────────────────────────────────────────────────────────────

type Endpoint = { id: string; c: string; s?: string; auth?: string; g?: string[]; rl?: string | null; kind?: string; src?: string; params?: string[]; body?: string[]; admin?: boolean };

export function ApiSection({ item }: SectionProps) {
  const doc = useDoc<{ endpoints?: Endpoint[] }>("api");
  const [filter, setFilter] = useState(item ?? "");
  return (
    <DocGate doc={doc} file="api">
      {(d) => <ApiList all={d.endpoints ?? []} filter={filter} setFilter={setFilter} exact={filter === item ? item : undefined} />}
    </DocGate>
  );
}

function ApiList({ all, filter, setFilter, exact }: { all: Endpoint[]; filter: string; setFilter: (v: string) => void; exact?: string }) {
  const q = filter.trim().toLowerCase();
  const list = useMemo(() => {
    const hit = exact ? all.filter((e) => e.id === exact) : [];
    const rows = hit.length > 0 ? hit : all.filter((e) => !q || has(e.id, q) || has(e.s, q) || has(e.c, q));
    return [...rows].sort((a, b) => a.c.localeCompare(b.c));
  }, [all, q, exact]);
  const paged = usePaged(list, 30);
  return (
    <AgCard>
      <AgSectionHead title={`API reference (${fmtInt(list.length)} of ${fmtInt(all.length)})`} action={<FilterInput label="Filter by path, summary or controller" value={filter} onChange={(v) => { setFilter(v); paged.setPage(1); }} className="w-full sm:w-80" />} />
      {list.length === 0 ? <Empty>No endpoint matches this filter.</Empty> : paged.rows.map((e, i) => (
        <div key={e.id}>
          {(i === 0 || paged.rows[i - 1].c !== e.c) && <h3 className="m-0 mt-4 border-b border-separator-border pb-1 text-headline-semibold text-accent-950 first:mt-0">{e.c}</h3>}
          <Disclosure defaultOpen={list.length === 1} summary={
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <code className={cx(mono, "text-body-medium text-text-primary")}>{e.id}</code>
                <Chip variant="caption" color={e.auth === "anonymous" ? "yellow" : "neutral"}>{e.auth === "anonymous" ? "No sign-in" : "Sign-in"}</Chip>
                {e.kind && e.kind !== "api" && <Chip variant="caption" color="cyan">{e.kind}</Chip>}
              </span>
              {tidy(e.s) && <span className="text-body-medium text-text-secondary">{tidy(e.s)}</span>}
            </span>
          }>
            <Facts items={[
              ["Auth", e.auth],
              ["Guards", e.g?.length ? e.g.join(", ") : "None found in the action"],
              ["Rate limit", e.rl],
              ["Parameters", e.params?.length ? <ul className="m-0 list-none p-0">{e.params.map((p) => <li key={p} className={mono}>{p}</li>)}</ul> : "None"],
              ["Body fields", e.body?.length ? <ul className="m-0 list-none p-0">{e.body.map((p) => <li key={p} className={mono}>{p}</li>)}</ul> : "None"],
              ["Source", e.src && <code className={mono}>{e.src}</code>],
              ["Called by the admin", e.admin ? "Yes" : "No"],
            ]} />
          </Disclosure>
        </div>
      ))}
      {paged.pager}
    </AgCard>
  );
}

// ─── 4. Flows ───────────────────────────────────────────────────────────────────────────────────────

type Flows = { index?: { system?: string; roles?: Record<string, string>; modules?: Record<string, string> }; files?: Record<string, string> };

export function FlowsSection({ item, go }: SectionProps) {
  const doc = useDoc<Flows>("flows");
  const [file, anchor] = (item ?? "").split("#");
  return (
    <DocGate doc={doc} file="flows">
      {(d) => <FlowView d={d} file={file} anchor={anchor} go={go} />}
    </DocGate>
  );
}

function FlowView({ d, file, anchor, go }: { d: Flows; file: string; anchor?: string; go: SectionProps["go"] }) {
  const files = d.files ?? {};
  const roleFiles = Object.entries(d.index?.roles ?? {});
  const named = new Set([d.index?.system, ...roleFiles.map(([, f]) => f)]);
  const options: [string, string][] = [
    ...(d.index?.system && files[d.index.system] ? [[d.index.system, "System flow"] as [string, string]] : []),
    ...roleFiles.filter(([, f]) => files[f]).map(([r, f]): [string, string] => [f, `Journey: ${words(r)}`]),
    ...Object.keys(files).filter((f) => !named.has(f)).map((f): [string, string] => [f, `Modules: ${words(f.replace(/\.md$/, "").replace(/-/g, " "))}`]),
  ];
  const current = files[file] !== undefined ? file : options[0]?.[0];

  // After the file is drawn, bring the linked heading into view.
  useEffect(() => {
    if (!anchor) return;
    const t = setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ block: "start" }), 50);
    return () => clearTimeout(t);
  }, [anchor, current]);

  if (options.length === 0) return <AgCard><Empty>No flow file yet: qa/flows holds no .md file.</Empty></AgCard>;
  return (
    <AgCard>
      <AgSectionHead title="Flows" action={<Pick label="Flow" value={current} onChange={(f) => go("flows", f)} options={options} className="w-full sm:w-80" />} />
      {file && files[file] === undefined && <p role="alert" className="m-0 mb-3 text-body-medium text-text-secondary">The flow file {file} is not in flows.json. Showing {current} instead.</p>}
      <Markdown key={current} source={files[current]} onDocLink={(t) => go("flows", t)} />
    </AgCard>
  );
}

// ─── 5. Feature Catalog ─────────────────────────────────────────────────────────────────────────────

type Feature = {
  id: string; name: string; area?: string; modules?: string[]; roles?: string[]; whatItDoes?: string; benefit?: string; origin?: string;
  originEvidence?: string; vsClubRunner?: string; vsDACdb?: string; status?: string; tests?: Record<string, number>;
};
type Catalog = { generated?: string; note?: string; hidden?: string; features?: Feature[]; gaps?: Record<string, unknown>[]; differentiators?: Record<string, unknown>[] };


export function CatalogSection({ item, go }: SectionProps) {
  const doc = useDoc<Catalog>("catalog");
  return <DocGate doc={doc} file="catalog">{(d) => <CatalogView d={d} item={item} go={go} />}</DocGate>;
}

function CatalogView({ d, item, go }: { d: Catalog } & SectionProps) {
  const all = useMemo(() => d.features ?? [], [d]);
  const [origin, setOrigin] = useState(ALL);
  const [area, setArea] = useState(ALL);
  // A link may carry the feature's id (from a module) or its name (from search).
  const [filter, setFilter] = useState(() => all.find((f) => f.id === item)?.name ?? item ?? "");
  const q = filter.trim().toLowerCase();
  const list = useMemo(() => all.filter((f) => (origin === ALL || f.origin === origin) && (area === ALL || f.area === area) && (!q || has(f.name, q) || has(f.whatItDoes, q))), [all, origin, area, q]);
  const paged = usePaged(list, 10);
  const uniq = (key: "origin" | "area"): [string, string][] => [...new Set(all.map((f) => f[key]).filter((v): v is string => !!v))].sort().map((v) => [v, v]);
  const onFilter = <T,>(set: (v: T) => void) => (v: T) => { set(v); paged.setPage(1); };

  return (
    <>
      <AgCard>
        <AgSectionHead title={`Feature Catalog (${fmtInt(list.length)} of ${fmtInt(all.length)})`} action={
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            <Pick label="Origin" value={origin} onChange={onFilter(setOrigin)} options={[[ALL, "All origins"], ...uniq("origin")]} />
            <Pick label="Area" value={area} onChange={onFilter(setArea)} options={[[ALL, "All areas"], ...uniq("area")]} className="w-full sm:w-56" />
            <FilterInput label="Filter by name" value={filter} onChange={onFilter(setFilter)} className="w-full sm:w-52" />
          </div>
        } />
        {d.note && <p className="m-0 mb-4 max-w-[90ch] text-caption-1-medium text-text-secondary">{d.note}</p>}
        {list.length === 0 ? <Empty>{all.length === 0 ? "No feature yet: qa/feature-catalog.json has not been written." : "No feature matches these filters."}</Empty> : paged.rows.map((f) => (
          <article key={f.id} className="border-t border-separator-border py-5 first:border-t-0 first:pt-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-headline-semibold text-accent-950">{f.name}</h3>
              {f.origin && <Chip variant="caption" color={ORIGIN_COLOR[f.origin] ?? "neutral"}>{f.origin}</Chip>}
              {f.status && <Chip variant="caption" color={f.status === "live" ? "lime" : "neutral"}>{words(f.status)}</Chip>}
              <TestCounts tests={f.tests} />
            </div>
            <Facts items={[
              ["Area", f.area],
              ["What it does", f.whatItDoes],
              ["Benefit", f.benefit],
              ["Origin evidence", f.originEvidence],
              ["Against ClubRunner", f.vsClubRunner],
              ["Against DACdb", f.vsDACdb],
              ["Roles", (f.roles ?? []).map(words).join(", ")],
              ["Modules", f.modules?.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{f.modules.map((m) => <button key={m} type="button" className={cx(mono, "cursor-pointer text-accent-700 underline")} onClick={() => go("modules", m)}>{m}</button>)}</span> : ""],
            ]} />
          </article>
        ))}
        {paged.pager}
      </AgCard>

      <AgCard>
        <AgSectionHead title={`Gap list (${fmtInt(d.gaps?.length ?? 0)})`} />
        {d.gaps?.length ? <KeyTable label="Gap list" rows={d.gaps} /> : <Empty>No gap is listed in catalog.json.</Empty>}
      </AgCard>

      <AgCard>
        <AgSectionHead title={`Differentiators (${fmtInt(d.differentiators?.length ?? 0)})`} />
        {d.differentiators?.length ? <KeyTable label="Differentiators" rows={d.differentiators} /> : <Empty>No differentiator is listed in catalog.json.</Empty>}
      </AgCard>
    </>
  );
}

// ─── ClubRunner and DACdb features ──────────────────────────────────────────────────────────────────

type CompetitorFeature = {
  n: number; name: string; source?: string; foundIn?: string; built?: boolean; menu?: string; whatItDoes?: string; benefit?: string;
  where?: string; howToShow?: string; detailed?: string; tests?: Record<string, number>; module?: string;
};
type Competitor = { intro?: string; features?: CompetitorFeature[] };
const MENU_STATES: [string, string][] = [["on", "On a menu"], ["off", "Switched off on the menu"], ["none", "No menu entry of its own"], ["notbuilt", "Not built"]];
const menuState = (f: CompetitorFeature) => (!f.built ? "notbuilt" : f.menu?.startsWith("On") ? "on" : f.menu?.includes("switched off") ? "off" : "none");

export function CompetitorSection({ go }: SectionProps) {
  const doc = useDoc<Competitor>("competitor");
  const hidden = useDoc<Catalog>("catalog");
  return (
    <>
      <DocGate doc={doc} file="competitor">{(d) => <CompetitorView d={d} go={go} />}</DocGate>
      <AgCard>
        <Disclosure summary="Modules no menu shows">
          {hidden.data?.hidden ? <Markdown source={hidden.data.hidden} /> : <Empty>qa/hidden-modules.md has not been written.</Empty>}
        </Disclosure>
      </AgCard>
    </>
  );
}

function CompetitorView({ d, go }: { d: Competitor; go: SectionProps["go"] }) {
  const all = useMemo(() => d.features ?? [], [d]);
  const [state, setState] = useState(ALL);
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const list = useMemo(() => all.filter((f) => (state === ALL || menuState(f) === state) && (!q || has(f.name, q) || has(f.whatItDoes, q))), [all, state, q]);
  const paged = usePaged(list, 10);
  const onFilter = <T,>(set: (v: T) => void) => (v: T) => { set(v); paged.setPage(1); };

  return (
    <>
      {d.intro && <AgCard ariaLabel="Why these do not show as modules"><Markdown source={d.intro} /></AgCard>}
      <AgCard>
        <AgSectionHead title={`ClubRunner and DACdb features (${fmtInt(list.length)} of ${fmtInt(all.length)})`} action={
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
            <Pick label="Menu state" value={state} onChange={onFilter(setState)} options={[[ALL, "All menu states"], ...MENU_STATES]} className="w-full sm:w-60" />
            <FilterInput label="Filter by name" value={filter} onChange={onFilter(setFilter)} className="w-full sm:w-52" />
          </div>
        } />
        {list.length === 0 ? <Empty>{all.length === 0 ? "No feature yet: qa/competitor-features.json has not been written." : "No feature matches these filters."}</Empty> : paged.rows.map((f) => (
          <article key={f.n} className="border-t border-separator-border py-5 first:border-t-0 first:pt-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-headline-semibold text-accent-950">{f.n}. {f.name}</h3>
              <Chip variant="caption" color={f.built ? "lime" : "neutral"}>{f.built ? "Built" : "Not built"}</Chip>
              <TestCounts tests={f.tests} />
            </div>
            <Facts items={[
              ["What it does", f.whatItDoes],
              ["Benefit", f.benefit],
              ["Found in", f.foundIn ? `${f.foundIn}, ${f.source}` : f.source],
              ["Menu", f.menu],
              ["Where in ROW", f.where],
              ["How to show it", f.howToShow],
              ["Detailed test", f.detailed],
              ["Module", f.module ? <button type="button" className={cx(mono, "cursor-pointer text-accent-700 underline")} onClick={() => go("modules", f.module)}>{f.module}</button> : ""],
            ]} />
          </article>
        ))}
        {paged.pager}
      </AgCard>
    </>
  );
}
