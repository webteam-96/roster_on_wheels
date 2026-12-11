"use client";

// /document section 2 (System design) and the joined design view of one module (inside Modules and Features).

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { DocGate, Empty, Facts, Markdown, Mermaid, ORIGIN_COLOR, TabBar, useDoc, usePaged, words } from "./docParts";
import { DESIGN_DOCS, markdownHeadings, markdownSection, tidy } from "./search";

type Go = (section: string, item?: string) => void;

// ─── 2. System design ───────────────────────────────────────────────────────────────────────────────

type Design = { hld?: string; lldCommon?: string };
type DesignId = (typeof DESIGN_DOCS)[number]["id"];

export function DesignSection({ item, go }: { item?: string; go: Go }) {
  const doc = useDoc<Design>("design");
  const [linked, anchor] = (item ?? "").split("#");
  const [tab, setTab] = useState<DesignId>(DESIGN_DOCS.find((d) => d.id === linked)?.id ?? "hld");
  const current = DESIGN_DOCS.find((d) => d.id === tab)!;
  return (
    <>
      <TabBar label="Design documents" tabs={DESIGN_DOCS.map((d) => [d.id, d.title] as const)} value={tab} onChange={setTab} />
      <DocGate doc={doc} file="design">
        {(d) => <DesignDoc key={tab} title={current.title} file={current.file} source={d[current.key] ?? ""} anchor={tab === linked ? anchor : undefined} go={go} />}
      </DocGate>
    </>
  );
}

function DesignDoc({ title, file, source, anchor, go }: { title: string; file: string; source: string; anchor?: string; go: Go }) {
  const headings = useMemo(() => markdownHeadings(source).filter((h) => h.depth === 2), [source]);
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });
  useEffect(() => {
    if (!anchor) return;
    const t = setTimeout(() => jump(anchor), 50);
    return () => clearTimeout(t);
  }, [anchor]);

  // The two design files link to each other by file name; any other .md link is a flow file.
  const openLink = (target: string) => {
    const [name, hash] = target.split("#");
    const doc = DESIGN_DOCS.find((d) => d.file.endsWith(`/${name.split("/").pop()}`));
    if (doc) go("design", hash ? `${doc.id}#${hash}` : doc.id);
    else go("flows", target);
  };

  if (!source.trim()) {
    return <AgCard ariaLabel={title}><Empty>{title}: <code className="font-mono">{file}</code> has not been written yet.</Empty></AgCard>;
  }
  return (
    <>
      {headings.length > 0 && (
        <AgCard as="div">
          <nav aria-label={`Headings of ${title}`}>
            <h2 className="m-0 mb-2 text-body-medium font-semibold text-accent-950">On this page</h2>
            <ol className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-1 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {headings.map((h) => (
                <li key={h.anchor}><button type="button" className="cursor-pointer text-start text-body-medium text-accent-700 underline wrap-anywhere" onClick={() => jump(h.anchor)}>{h.title}</button></li>
              ))}
            </ol>
          </nav>
        </AgCard>
      )}
      <AgCard ariaLabel={title}><Markdown source={source} onDocLink={openLink} /></AgCard>
    </>
  );
}

// ─── The design of one module ───────────────────────────────────────────────────────────────────────

type Feature = {
  id: string; name: string; modules?: string[]; roles?: string[]; whatItDoes?: string; benefit?: string; origin?: string; alsoIn?: string[];
  originEvidence?: string; vsClubRunner?: string; vsDACdb?: string;
};
type Flows = { index?: { modules?: Record<string, string> }; files?: Record<string, string> };
type LldPage = { route: string; file?: string; area?: string; forms?: number; tables?: number; actions?: number; fields?: number; exports?: number; uploads?: number; roleChecks?: string[] };
type LldEndpoint = { id: string; auth?: string; guards?: string[]; rateLimit?: string | null; dto?: string | null; action?: string; src?: string; summary?: string; body?: string[] };
type LldClass = { kind: string; name: string; file?: string; reads?: string[]; writes?: string[]; endpointsInModule?: number };
type LldTable = { name: string; access?: string; columns?: number; indexes?: number; tenantKeys?: string[]; softDelete?: string[] };
type LldJob = { name: string; file?: string; sharedTables?: string[] };
type Lld = { pages?: LldPage[]; endpoints?: LldEndpoint[]; classes?: LldClass[]; tables?: LldTable[]; jobs?: LldJob[]; sequence?: string; notes?: string[] };

const partHead = "m-0 mb-3 border-b border-separator-border pb-1 text-headline-semibold text-accent-950";
const subHead = "m-0 mb-2 mt-5 text-body-medium font-semibold text-text-primary";
const none = "m-0 text-body-medium text-text-secondary";
// In the design tables a path or a name stays on one line and the table scrolls inside its frame; lists wrap at their commas.
const path = "font-mono text-caption-1-medium whitespace-nowrap";
const list = (items?: string[]) => (items?.length ? <span className="block min-w-48 font-mono text-caption-1-medium">{items.join(", ")}</span> : "");

/** A table with its own pager: some modules have over a hundred endpoints or tables. */
function PagedTable<T>({ label, head, rows, cells, size = 10, empty }: { label: string; head: string[]; rows: T[]; cells: (row: T) => ReactNode[]; size?: number; empty: string }) {
  const paged = usePaged(rows, size);
  return (
    <>
      <h4 className={subHead}>{label} ({fmtInt(rows.length)})</h4>
      {rows.length === 0 ? <p className={none}>{empty}</p> : (
        <AgTable label={label}>
          <thead><tr>{head.map((h) => <th key={h} scope="col" className={agTh}>{h}</th>)}</tr></thead>
          <tbody>{paged.rows.map((r, i) => <tr key={i}>{cells(r).map((c, j) => <td key={j} className={cx(agTd, "align-top")}>{c}</td>)}</tr>)}</tbody>
        </AgTable>
      )}
      {paged.pager}
    </>
  );
}

/** Parts (a) to (d) of an opened module: what it is, where it comes from, how it works and its low level design. */
export function ModuleDesign({ name, go }: { name: string; go: Go }) {
  const catalog = useDoc<{ features?: Feature[] }>("catalog");
  const flows = useDoc<Flows>("flows");
  const lld = useDoc<Record<string, Lld>>("lld");
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <DocGate doc={catalog} file="catalog">
        {(c) => {
          const f = (c.features ?? []).find((x) => x.modules?.includes(name));
          return (
            <>
              <section aria-label="What it is">
                <h3 className={partHead}>What it is</h3>
                {!f ? <p className={none}>No feature in the catalog lists this module, so there is no description of it yet (qa/feature-catalog.json).</p> : (
                  <Facts items={[
                    ["Feature", <button key="f" type="button" className="cursor-pointer text-start text-accent-700 underline" onClick={() => go("catalog", f.id)}>{f.name}</button>],
                    ["What it does", f.whatItDoes],
                    ["How it is useful", f.benefit],
                    ["Who uses it", (f.roles ?? []).map(words).join(", ")],
                  ]} />
                )}
              </section>
              <section aria-label="Where it comes from">
                <h3 className={partHead}>Where it comes from</h3>
                {!f ? <p className={none}>The origin is recorded per catalog feature, and this module has none.</p> : (
                  <Facts items={[
                    ["Origin", f.origin ? <Chip key="o" variant="caption" color={ORIGIN_COLOR[f.origin] ?? "neutral"}>{f.origin}</Chip> : "Not recorded"],
                    ["Also in", (f.alsoIn ?? []).join(", ")],
                    ["Origin evidence", f.originEvidence],
                    ["Against ClubRunner", f.vsClubRunner],
                    ["Against DACdb", f.vsDACdb],
                  ]} />
                )}
              </section>
            </>
          );
        }}
      </DocGate>

      <section aria-label="How it works">
        <h3 className={partHead}>How it works</h3>
        <DocGate doc={flows} file="flows">
          {(d) => {
            const target = d.index?.modules?.[name];
            const [file, anchor] = (target ?? "").split("#");
            const text = target ? markdownSection(d.files?.[file] ?? "", anchor) : null;
            if (!target) return <p className={none}>No flow is written for this module (qa/flows/index.json has no entry for it).</p>;
            if (!text) return <p className={none}>The flow index points to {target}, but that section is not in the flow files.</p>;
            return (
              <>
                <Markdown source={text} onDocLink={(t) => go("flows", t)} />
                <div className="mt-2"><Button type="button" variant="secondary" size="small" onClick={() => go("flows", target)}>Open the whole flow file</Button></div>
              </>
            );
          }}
        </DocGate>
      </section>

      <section aria-label="Low level design">
        <h3 className={partHead}>Low level design</h3>
        <p className="m-0 mb-3 text-body-medium text-text-secondary">
          Generated from the code of this module. The parts every module shares are in{" "}
          <button type="button" className="inline cursor-pointer text-start text-accent-700 underline" onClick={() => go("design", "lld")}>System design, shared building blocks</button>.
        </p>
        <DocGate doc={lld} file="lld">
          {(all) => {
            const d = all[name];
            if (!d) return <p className={none}>lld.json has no entry for this module. Run python -I qa/tools/build_lld.py.</p>;
            return (
              <>
                <h4 className={cx(subHead, "mt-0")}>Sequence</h4>
                {d.sequence?.trim() ? <Mermaid code={d.sequence} /> : <p className={none}>No sequence diagram: no API endpoint was found for this module&apos;s pages.</p>}

                <PagedTable label="Pages" head={["Route", "File", "Forms", "Tables", "Actions", "Fields"]} rows={d.pages ?? []} empty="This module has no page in the admin."
                  cells={(p) => [<code key="r" className={path}>{p.route}</code>, <code key="f" className={path}>{p.file}</code>, fmtInt(p.forms ?? 0), fmtInt(p.tables ?? 0), fmtInt(p.actions ?? 0), fmtInt(p.fields ?? 0)]} />

                <PagedTable label="Endpoints" head={["Endpoint", "Summary", "Auth", "Guards", "Request body", "Source"]} rows={d.endpoints ?? []} empty="No API endpoint was found for this module's pages."
                  cells={(e) => [
                    <button key="i" type="button" className={cx(path, "block cursor-pointer text-start text-accent-700 underline")} onClick={() => go("api", e.id)}>{e.id}</button>,
                    <span key="s" className="block min-w-56">{tidy(e.summary)}</span>,
                    <span key="a" className="whitespace-nowrap">{e.auth === "anonymous" ? "No sign-in" : "Sign-in"}</span>,
                    list(e.guards),
                    e.body?.length ? <span key="b" className="block min-w-48 font-mono text-caption-1-medium whitespace-pre-line">{e.body.join("\n")}</span> : (e.dto ?? ""),
                    <code key="c" className={path}>{e.src}</code>,
                  ]} />

                <PagedTable label="Classes" head={["Kind", "Name", "File", "Tables read", "Tables written"]} rows={d.classes ?? []} empty="No controller or service class was found for this module."
                  cells={(c) => [words(c.kind), <code key="n" className={path}>{c.name}</code>, <code key="f" className={path}>{c.file}</code>, list(c.reads), list(c.writes)]} />

                <PagedTable label="Database tables" head={["Table", "Access", "Columns", "Indexes", "Tenant keys", "Soft delete"]} rows={d.tables ?? []} empty="No database table is read or written by this module's classes."
                  cells={(t) => [<code key="n" className={path}>{t.name}</code>, <span key="a" className="whitespace-nowrap">{t.access}</span>, fmtInt(t.columns ?? 0), fmtInt(t.indexes ?? 0), list(t.tenantKeys), list(t.softDelete)]} />

                <PagedTable label="Background jobs that touch the same tables" head={["Job", "File", "Shared tables"]} rows={d.jobs ?? []} empty="No background job touches this module's tables."
                  cells={(j) => [<code key="n" className={path}>{j.name}</code>, <code key="f" className={path}>{j.file}</code>, list(j.sharedTables)]} />

                <h4 className={subHead}>Notes ({fmtInt(d.notes?.length ?? 0)})</h4>
                {d.notes?.length ? <ul className="m-0 list-disc ps-6 text-body-medium text-text-primary">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul> : <p className={none}>No note was generated for this module.</p>}
              </>
            );
          }}
        </DocGate>
      </section>
    </div>
  );
}
