"use client";

// Shared pieces of the /document page: file loading, markdown with Mermaid diagrams, evidence files and small UI parts.

import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { RiArrowRightSLine } from "@remixicon/react";
import { getQaDoc, getQaEvidence } from "@/services/api";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Pagination } from "@/components/base/pagination/pagination";
import { PillTab, PillTabList } from "@/components/base/tabs/pill-tab";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { slugify } from "./search";

// ─── Files ──────────────────────────────────────────────────────────────────────────────────────────

const cache = new Map<string, Promise<unknown>>();

/** One request per file for the life of the page; a failed request is forgotten so Retry asks again. */
export function loadDoc<T>(name: string): Promise<T> {
  let p = cache.get(name);
  if (!p) {
    p = getQaDoc(name);
    cache.set(name, p);
    p.catch(() => cache.delete(name));
  }
  return p as Promise<T>;
}

export type DocState<T> = { data?: T; error?: string; missing?: boolean; retry: () => void };

type Loaded<T> = { name: string | null; data?: T; error?: string; missing?: boolean };

/** Loads `<name>.json` when first asked for. `null` loads nothing. */
export function useDoc<T>(name: string | null): DocState<T> {
  const [state, setState] = useState<Loaded<T>>({ name });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!name) return;
    let live = true;
    loadDoc<T>(name).then(
      (data) => { if (live) setState({ name, data }); },
      (err) => {
        if (!live) return;
        const missing = err?.response?.status === 404;
        setState({ name, missing, error: err?.response?.data?.message || err?.message || "The file could not be loaded." });
      },
    );
    return () => { live = false; };
  }, [name, attempt]);
  const current: Loaded<T> = state.name === name ? state : { name };
  return { data: current.data, error: current.error, missing: current.missing, retry: () => { setState({ name }); setAttempt((a) => a + 1); } };
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 py-8 text-center text-body-regular text-text-secondary">{children}</p>;
}

/** Skeleton while the file loads, the reason and a Retry button when it fails, and which file is missing when it is. */
export function DocGate<T>({ doc, file, children }: { doc: DocState<T>; file: string; children: (data: T) => ReactNode }) {
  if (doc.data !== undefined) return <>{children(doc.data)}</>;
  if (doc.missing) {
    return (
      <AgCard>
        <Empty>
          Nothing to show yet: <code className="font-mono">{file}.json</code> is not in the API&apos;s App_Data/qa-docs folder.
          Run <code className="font-mono">python -I qa/tools/build_doc_data.py</code> to create it.
        </Empty>
      </AgCard>
    );
  }
  if (doc.error) {
    return (
      <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Error">
        <Chip variant="bold" color="rose">Error</Chip>
        <p role="alert" className="m-0 min-w-0 flex-1 text-body-medium text-text-primary">Could not load {file}.json. {doc.error}</p>
        <Button type="button" variant="secondary" size="small" onClick={doc.retry}>Retry</Button>
      </AgCard>
    );
  }
  return <AgCard><div aria-busy="true" aria-label={`Loading ${file}`}><SkeletonText lines={8} /></div></AgCard>;
}

// ─── Markdown and Mermaid ───────────────────────────────────────────────────────────────────────────

const md = new Marked({
  gfm: true,
  renderer: {
    // Headings get the id the flow index links to (slugify gives a-z, 0-9 and "-" only, so it is safe in an attribute).
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${slugify(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
    },
  },
});

function toHtml(source: string): string {
  const html = md.parse(source, { async: false })
    // Tables scroll inside their own box on narrow screens.
    .replaceAll("<table>", '<div class="doc-table" tabindex="0"><table>')
    .replaceAll("</table>", "</table></div>");
  return DOMPurify.sanitize(html);
}

const MD_CLASS = cx(
  "min-w-0 text-body-regular text-text-primary wrap-anywhere",
  "[&_h1]:mt-0 [&_h1]:mb-3 [&_h1]:text-title-2-semibold [&_h1]:text-accent-950",
  "[&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:scroll-mt-24 [&_h2]:text-title-3-semibold [&_h2]:text-accent-950",
  "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:scroll-mt-24 [&_h3]:text-headline-semibold [&_h4]:mt-4 [&_h4]:mb-1 [&_h4]:font-semibold",
  "[&_p]:my-2 [&_p]:text-body-regular [&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-6 [&_li]:my-1",
  "[&_a]:text-accent-700 [&_a]:underline [&_hr]:my-6 [&_hr]:border-separator-border",
  "[&_code]:rounded [&_code]:bg-background-secondary-default [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-2lg [&_pre]:border [&_pre]:border-separator-border [&_pre]:bg-background-secondary-default [&_pre]:p-3",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:[overflow-wrap:normal]",
  "[&_blockquote]:my-3 [&_blockquote]:rounded-2lg [&_blockquote]:bg-background-secondary-default [&_blockquote]:px-4 [&_blockquote]:py-2",
  "[&_.doc-table]:my-3 [&_.doc-table]:overflow-x-auto [&_.doc-table]:rounded-2lg [&_.doc-table]:border [&_.doc-table]:border-separator-border",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-body-medium [&_table]:[overflow-wrap:normal]",
  "[&_th]:bg-accent-950 [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:font-semibold [&_th]:whitespace-nowrap [&_th]:text-white",
  "[&_td]:min-w-32 [&_td]:border-t [&_td]:border-separator-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
);

const PRE_CLASS = "m-0 max-h-96 overflow-auto rounded-2lg border border-separator-border bg-background-secondary-default p-3 font-mono text-caption-1-medium whitespace-pre text-text-primary";

let diagramSeq = 0;

/** One Mermaid diagram. The library loads only here, so no other page carries it. */
export function Mermaid({ code }: { code: string }) {
  const [out, setOut] = useState<{ code: string; svg?: string; failed?: boolean }>({ code });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" });
        await mermaid.parse(code);
        const { svg } = await mermaid.render(`doc-diagram-${++diagramSeq}`, code);
        if (live) setOut({ code, svg });
      } catch {
        if (live) setOut({ code, failed: true });
      }
    })();
    return () => { live = false; };
  }, [code]);

  const current = out.code === code ? out : { code };
  if (current.failed) {
    return (
      <figure className="m-0 my-3">
        <figcaption className="mb-1 text-caption-1-medium text-text-secondary">This diagram could not be drawn. Its source:</figcaption>
        <pre className={PRE_CLASS}>{code}</pre>
      </figure>
    );
  }
  if (!current.svg) return <Skeleton className="my-3 h-48 w-full" />;
  // Mermaid writes the drawing's own width into the SVG as max-width.
  const natural = Number(/max-width:\s*([\d.]+)px/.exec(current.svg)?.[1]) || 560;
  // The SVG comes from Mermaid at securityLevel "strict", which sanitises labels and drops click handlers.
  return (
    <div
      role="img"
      aria-label="Flow diagram"
      tabIndex={0}
      className="my-3 overflow-x-auto rounded-2lg border border-separator-border bg-background-primary-default p-3 [&_svg]:h-auto [&_svg_*]:filter-none!"
    >
      {/* A wide diagram keeps a readable width and scrolls inside its frame; a small one is not blown up past its own size. */}
      <div className="mx-auto" style={{ minWidth: Math.min(natural, 560), maxWidth: natural }} dangerouslySetInnerHTML={{ __html: current.svg }} />
    </div>
  );
}

/**
 * Markdown from the QA files: sanitised HTML, with each ```mermaid block drawn as a diagram.
 * `onDocLink` gets links to other flow files ("members.md#ag"); web links open in a new tab.
 */
export function Markdown({ source, onDocLink }: { source: string; onDocLink?: (target: string) => void }) {
  const parts = useMemo(() => {
    const out: { diagram: boolean; text: string }[] = [];
    let last = 0;
    for (const m of source.matchAll(/```mermaid[^\n]*\n([\s\S]*?)```/g)) {
      if (m.index > last) out.push({ diagram: false, text: toHtml(source.slice(last, m.index)) });
      out.push({ diagram: true, text: m[1] });
      last = m.index + m[0].length;
    }
    if (last < source.length) out.push({ diagram: false, text: toHtml(source.slice(last)) });
    return out;
  }, [source]);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const href = (e.target as HTMLElement).closest("a")?.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    e.preventDefault();
    if (/^https?:\/\//.test(href)) window.open(href, "_blank", "noopener,noreferrer");
    else if (/^[\w-]+\.md(#[\w-]*)?$/.test(href)) onDocLink?.(href);
  };

  return (
    // The links inside take the keyboard; this only routes their clicks.
    <div className="min-w-0" onClick={onClick}>
      {parts.map((p, i) => (p.diagram ? <Mermaid key={i} code={p.text} /> : <div key={i} className={MD_CLASS} dangerouslySetInnerHTML={{ __html: p.text }} />))}
    </div>
  );
}

/** A markdown file inside a card, or which source file is missing when the text is empty. */
export function MarkdownCard({ title, source, missingFile, onDocLink }: { title: string; source?: string; missingFile: string; onDocLink?: (target: string) => void }) {
  return (
    <AgCard ariaLabel={title}>
      {source?.trim()
        ? <Markdown source={source} onDocLink={onDocLink} />
        : <Empty>{title}: nothing yet. <code className="font-mono">{missingFile}</code> has not been written.</Empty>}
    </AgCard>
  );
}

// ─── Evidence ───────────────────────────────────────────────────────────────────────────────────────

const EVIDENCE_PREFIX = "qa/evidence/";
const JSON_PREVIEW_CHARS = 20000;

type Evidence = { path: string; url?: string; text?: string; error?: string };

/** The screenshot or JSON kept for a failed case. Fetched with the sign-in token, so it cannot be a plain image address. */
export function EvidenceView({ screenshot, auto = false }: { screenshot?: string; auto?: boolean }) {
  const path = screenshot?.startsWith(EVIDENCE_PREFIX) ? screenshot.slice(EVIDENCE_PREFIX.length) : "";
  const kind = /\.(png|jpg)$/i.test(path) ? "image" : /\.json$/i.test(path) ? "json" : null;
  const [wanted, setWanted] = useState(auto);
  const [state, setState] = useState<Evidence>({ path });

  useEffect(() => {
    if (!wanted || !kind) return;
    let live = true;
    let url: string | undefined;
    getQaEvidence(path).then(
      async (blob) => {
        if (kind === "image") {
          url = URL.createObjectURL(blob);
          if (live) setState({ path, url });
        } else {
          const text = await blob.text();
          if (live) setState({ path, text });
        }
      },
      (err) => {
        if (live) setState({ path, error: err?.response?.status === 404 ? "No evidence file was kept for this case." : "The evidence file could not be loaded." });
      },
    );
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [wanted, kind, path]);

  if (!screenshot) return <span className="text-text-secondary">None recorded</span>;
  if (!kind) return <code className="font-mono text-caption-1-medium wrap-anywhere">{screenshot}</code>;
  const current: Evidence = state.path === path ? state : { path };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <code className="font-mono text-caption-1-medium wrap-anywhere text-text-secondary">{screenshot}</code>
      {!wanted && <div><Button type="button" variant="secondary" size="small" onClick={() => setWanted(true)}>Show evidence</Button></div>}
      {wanted && !current.url && current.text === undefined && !current.error && <Skeleton className="h-40 w-full" />}
      {current.error && <p role="alert" className="m-0 text-body-medium text-text-secondary">{current.error}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- a blob address made in the browser; next/image cannot load it */}
      {current.url && <img src={current.url} alt={`Screenshot for ${path}`} className="h-auto max-w-full rounded-2lg border border-separator-border" />}
      {current.text !== undefined && (
        <>
          <pre className={PRE_CLASS}>{current.text.slice(0, JSON_PREVIEW_CHARS)}</pre>
          {current.text.length > JSON_PREVIEW_CHARS && <p className="m-0 text-caption-1-medium text-text-secondary">Showing the first {fmtInt(JSON_PREVIEW_CHARS)} of {fmtInt(current.text.length)} characters.</p>}
        </>
      )}
    </div>
  );
}

// ─── Small parts ────────────────────────────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, ChipColor> = { PASS: "lime", FAIL: "rose", BLOCKED: "yellow", ALLOW: "lime", SCOPED: "cyan", DENY: "neutral" };
export const ORIGIN_COLOR: Record<string, ChipColor> = { "From RIZones": "blue", "Matches ClubRunner": "cyan", "Matches DACdb": "cyan", "Matches both": "purple", "ROW-native": "lime" };
const SEVERITY_COLOR: Record<string, ChipColor> = { Critical: "rose", High: "orange", Medium: "yellow", Low: "neutral" };
export const SEVERITY_ORDER = ["Critical", "High", "Medium", "Low"];
export const severityRank = (s?: string) => { const i = SEVERITY_ORDER.indexOf(s ?? ""); return i < 0 ? SEVERITY_ORDER.length : i; };

export function StatusChip({ status, count }: { status: string; count?: number }) {
  const label = status || "No status";
  return <Chip variant="caption" color={STATUS_COLOR[status] ?? "neutral"}>{count === undefined ? label : `${label} ${fmtInt(count)}`}</Chip>;
}

export function SeverityChip({ severity }: { severity?: string }) {
  return severity ? <Chip variant="caption" color={SEVERITY_COLOR[severity] ?? "neutral"}>{severity}</Chip> : null;
}

/** Test counts by status ("PASS 12", "FAIL 1"), or "Not tested". */
export function TestCounts({ tests }: { tests?: Record<string, number> }) {
  const entries = Object.entries(tests ?? {});
  if (entries.length === 0) return <span className="text-caption-1-medium text-text-secondary">Not tested</span>;
  return <span className="inline-flex flex-wrap gap-1">{entries.map(([s, n]) => <StatusChip key={s} status={s} count={n} />)}</span>;
}

/** "uploadEndpoints" and "club_admin" as words. */
export function words(key: string): string {
  const s = key.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A row that opens. The content is only built while open: some lists hold thousands of rows. */
export function Disclosure({ summary, children, defaultOpen = false }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-separator-border first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-start gap-2 rounded-md py-3 text-start outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <RiArrowRightSLine aria-hidden className={cx("mt-0.5 size-4 shrink-0 text-text-secondary", open && "rotate-90")} />
        <span className="min-w-0 flex-1 wrap-anywhere">{summary}</span>
      </button>
      {open && <div className="min-w-0 pb-4 ps-6">{children}</div>}
    </div>
  );
}

/** Label and value pairs; empty values are left out. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false);
  if (shown.length === 0) return null;
  return (
    <dl className="m-0 grid min-w-0 grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-caption-1-medium text-text-secondary sm:pt-0.5">{k}</dt>
          <dd className="m-0 min-w-0 text-body-medium whitespace-pre-wrap wrap-anywhere text-text-primary">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FilterInput({ label, value, onChange, className = "w-full sm:w-64" }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return <div className={className}><Input aria-label={label} placeholder={label} value={value} onChange={onChange} /></div>;
}

export function Pick({ label, value, onChange, options, className = "w-full sm:w-48" }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; className?: string }) {
  return (
    <div className={className}>
      <Select aria-label={label} selectedKey={value} onSelectionChange={(k) => { if (k != null) onChange(String(k)); }}>
        {options.map(([id, text]) => <SelectItem key={id} id={id}>{text}</SelectItem>)}
      </Select>
    </div>
  );
}

/** Pill tabs that scroll sideways inside their own strip when they do not fit (phones). */
export function TabBar<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="max-w-full overflow-x-auto">
      <PillTabList aria-label={label}>{tabs.map(([id, text]) => <PillTab key={id} isSelected={value === id} onSelect={() => onChange(id)}>{text}</PillTab>)}</PillTabList>
    </div>
  );
}

/** One page of a list, and its pager (null when everything fits on one page). */
export function usePaged<T>(rows: T[], size: number) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, totalPages);
  return {
    rows: rows.slice((current - 1) * size, current * size),
    setPage,
    pager: totalPages > 1 ? <div className="mt-4"><Pagination page={current} totalPages={totalPages} onChange={setPage} /></div> : null,
  };
}

/** A table of records whose columns are whatever keys the records carry (files whose shape the page does not fix). */
export function KeyTable({ label, rows }: { label: string; rows: Record<string, unknown>[] }) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => (v == null ? "" : Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : typeof v === "number" ? fmtInt(v) : String(v));
  return (
    <AgTable label={label}>
      <thead><tr>{keys.map((k) => <th key={k} scope="col" className={agTh}>{words(k)}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{keys.map((k) => <td key={k} className={cx(agTd, "wrap-anywhere")}>{cell(r[k])}</td>)}</tr>)}</tbody>
    </AgTable>
  );
}

export const mono = "font-mono text-caption-1-medium wrap-anywhere";
