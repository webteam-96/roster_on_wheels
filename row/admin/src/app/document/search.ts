// Cross-section search for /document. Pure functions: the page loads the files, these index and match them.

export const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "design", title: "System design" },
  { id: "modules", title: "Modules and Features" },
  { id: "api", title: "API reference" },
  { id: "flows", title: "Flows" },
  { id: "catalog", title: "Feature Catalog" },
  { id: "competitor", title: "ClubRunner and DACdb features" },
  { id: "matrix", title: "Role and Permission matrix" },
  { id: "results", title: "Test results" },
  { id: "bugs", title: "Bug list" },
  { id: "security", title: "Security report" },
  { id: "scaling", title: "Scaling plan" },
  { id: "coverage", title: "Coverage" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export type SearchEntry = {
  section: SectionId;
  /** What the hit shows. */
  title: string;
  /** Second line, also searched (a route, a summary). */
  sub?: string;
  /** What the section opens on: a module name, an endpoint id, a feature name, "file.md#anchor", a case id. */
  item?: string;
};

export type SearchGroup = { section: SectionId; title: string; total: number; hits: SearchEntry[] };

/** The files search reads. Each is optional: a file that has not loaded (or is missing) adds nothing. */
export type SearchSources = {
  modules?: { modules?: { name: string; pages?: { route: string }[] }[] };
  api?: { endpoints?: { id: string; s?: string }[] };
  flows?: { files?: Record<string, string> };
  catalog?: { features?: { name: string; area?: string }[] };
  design?: { hld?: string; lldCommon?: string };
  "bugs-grouped"?: { id: string; title?: string; module?: string }[];
};

/** The two documents of the System design section: the key in design.json, the source file and the title. */
export const DESIGN_DOCS = [
  { id: "hld", key: "hld", file: "qa/design/hld.md", title: "High level design" },
  { id: "lld", key: "lldCommon", file: "qa/design/lld-common.md", title: "Low level design: shared building blocks" },
] as const;

export type Heading = { depth: number; title: string; anchor: string };

/** The headings of a markdown text, leaving out lines inside code fences (a "# comment" in a diagram is not a heading). */
export function markdownHeadings(text: string): Heading[] {
  const out: Heading[] = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    const h = fenced ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (h) out.push({ depth: h[1].length, title: h[2], anchor: slugify(h[2]) });
  }
  return out;
}

/** One section of a markdown text: from the heading with this anchor up to the next heading of the same or a higher level. */
export function markdownSection(text: string, anchor: string): string | null {
  const lines = text.split("\n");
  let fenced = false;
  let start = -1;
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("```")) fenced = !fenced;
    const h = fenced ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(lines[i]);
    if (!h) continue;
    if (start < 0) {
      if (slugify(h[2]) === anchor) { start = i; depth = h[1].length; }
    } else if (h[1].length <= depth) {
      return lines.slice(start, i).join("\n");
    }
  }
  return start < 0 ? null : lines.slice(start).join("\n");
}

/** Some summaries and feature names are section-divider comments from the source ("──── web: second step ────"): drop the rules. */
export function tidy(text?: string | null): string {
  return (text ?? "").replace(/[\u2500-\u257F]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Heading text to its anchor, the way the flow files link to themselves ("## about-us" is "#about-us"). */
export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function buildSearchIndex(src: SearchSources): SearchEntry[] {
  const out: SearchEntry[] = SECTIONS.map((s) => ({ section: s.id, title: s.title }));
  for (const m of src.modules?.modules ?? []) {
    out.push({ section: "modules", title: m.name, item: m.name });
    for (const p of m.pages ?? []) out.push({ section: "modules", title: p.route, sub: m.name, item: m.name });
  }
  for (const e of src.api?.endpoints ?? []) out.push({ section: "api", title: e.id, sub: tidy(e.s) || undefined, item: e.id });
  for (const [file, text] of Object.entries(src.flows?.files ?? {})) {
    for (const h of markdownHeadings(text)) out.push({ section: "flows", title: h.title, sub: file, item: `${file}#${h.anchor}` });
  }
  for (const d of DESIGN_DOCS) {
    for (const h of markdownHeadings(src.design?.[d.key] ?? "")) out.push({ section: "design", title: h.title, sub: d.title, item: `${d.id}#${h.anchor}` });
  }
  for (const f of src.catalog?.features ?? []) out.push({ section: "catalog", title: f.name, sub: f.area, item: f.name });
  for (const b of src["bugs-grouped"] ?? []) out.push({ section: "bugs", title: `${b.id}: ${tidy(b.title)}`, sub: b.module, item: b.id });
  return out;
}

/** Every word of the query must appear in the title or the second line. Groups follow the section order. */
export function searchIndex(index: SearchEntry[], query: string, perSection = 8): SearchGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const groups = new Map<SectionId, SearchGroup>();
  for (const e of index) {
    const text = `${e.title} ${e.sub ?? ""}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) continue;
    let g = groups.get(e.section);
    if (!g) groups.set(e.section, (g = { section: e.section, title: SECTIONS.find((s) => s.id === e.section)!.title, total: 0, hits: [] }));
    g.total++;
    if (g.hits.length < perSection) g.hits.push(e);
  }
  return SECTIONS.flatMap((s) => groups.get(s.id) ?? []);
}
