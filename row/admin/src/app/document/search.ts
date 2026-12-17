// Cross-section search for /document. Pure functions: the page loads the files, these index and match them.

export const SECTIONS = [
  { id: "guide", title: "Guide" },
  { id: "words", title: "Words explained" },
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

/** The plain-language part; every other section is technical reference. */
export const GUIDE_SECTIONS: readonly SectionId[] = ["guide", "words"];

export type SectionId = (typeof SECTIONS)[number]["id"];

export type SearchEntry = {
  section: SectionId;
  /** What the hit shows. */
  title: string;
  /** Second line, also searched (a route, a summary). */
  sub?: string;
  /** Searched, not shown: other words for the same thing. */
  also?: string;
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

// People type questions ("how do I add a member"): these words say nothing about the subject.
const FILLER = new Set("a an and are can do does for how i in is it me my of on or the to we what when where who why".split(" "));

/** The words to look for: no filler, and a plural finds its singular. A query of only filler is searched as typed. */
function queryWords(query: string): string[] {
  const all = query.toLowerCase().replace(/[?!,]/g, " ").split(/\s+/).filter(Boolean);
  const useful = all.filter((w) => !FILLER.has(w));
  return (useful.length > 0 ? useful : all).map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** Every word of the query must appear in the entry. The best hits come first: the words side by side, then the words in the title. Groups follow the section order. */
export function searchIndex(index: SearchEntry[], query: string, perSection = 8): SearchGroup[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const groups = new Map<SectionId, { e: SearchEntry; score: number }[]>();
  for (const e of index) {
    const title = e.title.toLowerCase();
    const text = `${title} ${e.sub ?? ""} ${e.also ?? ""}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) continue;
    const score = (words.length > 1 && text.includes(words.join(" ")) ? words.length : 0) + words.filter((w) => title.includes(w)).length;
    const g = groups.get(e.section);
    if (g) g.push({ e, score }); else groups.set(e.section, [{ e, score }]);
  }
  return SECTIONS.flatMap((s) => {
    const g = groups.get(s.id);
    if (!g) return [];
    const best = [...g].sort((a, b) => b.score - a.score).slice(0, perSection);
    return { section: s.id, title: s.title, total: g.length, hits: best.map((x) => x.e) };
  });
}
