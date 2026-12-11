"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import { SearchField } from "@/components/base/search-field/search-field";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { Empty, Pick, loadDoc } from "./docParts";
import { SECTIONS, buildSearchIndex, searchIndex, type SearchSources, type SectionId } from "./search";
import { BugsSection } from "./sectionBugs";
import { DesignSection } from "./sectionsDesign";
import { ApiSection, CatalogSection, CompetitorSection, FlowsSection, ModulesSection, OverviewSection, type SectionProps } from "./sectionsDocs";
import { CoverageSection, MatrixSection, ResultsSection, ScalingSection, SecuritySection } from "./sectionsQa";

const VIEWS: Record<SectionId, ComponentType<SectionProps>> = {
  overview: OverviewSection, design: DesignSection, modules: ModulesSection, api: ApiSection, flows: FlowsSection, catalog: CatalogSection, competitor: CompetitorSection, matrix: MatrixSection,
  results: ResultsSection, bugs: BugsSection, security: SecuritySection, scaling: ScalingSection, coverage: CoverageSection,
};

// The files search reads. They load the first time something is typed, not with the page.
const SEARCH_FILES = ["modules", "api", "flows", "catalog", "design", "bugs-grouped"] as const;
const MIN_QUERY = 2;

function DocumentView() {
  const params = useSearchParams();
  const wanted = params.get("s");
  const section: SectionId = SECTIONS.find((s) => s.id === wanted)?.id ?? "overview";
  const item = params.get("i") ?? undefined;
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [sources, setSources] = useState<{ data: SearchSources; failed: string[] } | null>(null);
  const content = useRef<HTMLDivElement>(null);

  // ?s= section, ?i= the item it opens on, ?q= the search: a copied address opens the same view.
  const address = (s: SectionId, i: string | undefined, q: string) => {
    const p = new URLSearchParams();
    if (s !== "overview") p.set("s", s);
    if (i) p.set("i", i);
    if (q.trim()) p.set("q", q.trim());
    const qs = p.toString();
    return `${window.location.pathname}${qs ? `?${qs}` : ""}`;
  };
  const go = (s: string, i?: string) => {
    window.history.pushState(null, "", address(s as SectionId, i, query));
    content.current?.scrollIntoView({ block: "start" });
  };
  const onQuery = (q: string) => {
    setQuery(q);
    window.history.replaceState(null, "", address(section, item, q));
  };

  const active = query.trim().length >= MIN_QUERY;
  useEffect(() => {
    if (!active || sources) return;
    let live = true;
    Promise.allSettled(SEARCH_FILES.map((f) => loadDoc<unknown>(f))).then((results) => {
      if (!live) return;
      const data: Record<string, unknown> = {};
      const failed: string[] = [];
      results.forEach((r, i) => { if (r.status === "fulfilled") data[SEARCH_FILES[i]] = r.value; else failed.push(`${SEARCH_FILES[i]}.json`); });
      setSources({ data: data as SearchSources, failed });
    });
    return () => { live = false; };
  }, [active, sources]);

  const index = useMemo(() => buildSearchIndex(sources?.data ?? {}), [sources]);
  const groups = useMemo(() => (active ? searchIndex(index, query) : []), [active, index, query]);
  const View = VIEWS[section];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AgHero title="Documentation and QA" />

      <SearchField aria-label="Search the documentation" placeholder="Search modules, routes, endpoints, features, flows, design and bugs" value={query} onChange={onQuery} isLoading={active && !sources} />

      {active && (
        <AgCard ariaLabel="Search results">
          <AgSectionHead title={sources ? `Search results (${fmtInt(groups.reduce((n, g) => n + g.total, 0))})` : "Search results"} />
          {!sources ? <div aria-busy="true"><SkeletonText lines={5} /></div> : (
            <>
              {sources.failed.length > 0 && <p role="alert" className="m-0 mb-3 text-body-medium text-text-secondary">Not searched, because the file did not load: {sources.failed.join(", ")}.</p>}
              {groups.length === 0 ? <Empty>Nothing matches &quot;{query.trim()}&quot;.</Empty> : (
                <div className="flex max-h-96 flex-col gap-4 overflow-y-auto">
                  {groups.map((g) => (
                    <section key={g.section} aria-label={g.title}>
                      <h3 className="m-0 mb-1 text-body-medium font-semibold text-accent-950">
                        {g.title} <span className="font-normal text-text-secondary">({g.total > g.hits.length ? `first ${fmtInt(g.hits.length)} of ${fmtInt(g.total)}` : fmtInt(g.total)})</span>
                      </h3>
                      <ul className="m-0 list-none p-0">
                        {g.hits.map((h, i) => (
                          <li key={i}>
                            <button type="button" onClick={() => go(h.section, h.item)} className="flex w-full cursor-pointer flex-wrap items-baseline gap-x-3 rounded-md px-2 py-1.5 text-start outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                              <span className="text-body-medium text-accent-700 wrap-anywhere">{h.title}</span>
                              {h.sub && <span className="text-caption-1-medium text-text-secondary wrap-anywhere">{h.sub}</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </AgCard>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Sections" className="sticky top-24 hidden lg:block">
          <AgCard padded={false} className="p-2" as="div">
            <ol className="m-0 list-none p-0">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={s.id === section ? "page" : undefined}
                    onClick={() => go(s.id)}
                    className={cx(
                      "flex w-full cursor-pointer gap-2 rounded-md px-3 py-2 text-start text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                      s.id === section ? "bg-accent-950 font-semibold text-white" : "text-text-primary hover:bg-background-secondary-default",
                    )}
                  >
                    <span className="w-5 shrink-0 tabular-nums opacity-70">{i + 1}</span>{s.title}
                  </button>
                </li>
              ))}
            </ol>
          </AgCard>
        </nav>
        <div className="lg:hidden">
          <Pick label="Section" value={section} onChange={(s) => go(s)} options={SECTIONS.map((s, i) => [s.id, `${i + 1}. ${s.title}`])} className="w-full" />
        </div>
        <div ref={content} className="flex min-w-0 scroll-mt-24 flex-col gap-6">
          <View key={`${section}:${item ?? ""}`} item={item} go={go} />
        </div>
      </div>
    </div>
  );
}

export default function DocumentPage() {
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <AgCard className="flex flex-col items-center py-14 text-center">
          <h2 className="m-0 text-headline-semibold text-text-primary">Access denied</h2>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Only SuperAdmin can view the documentation.</p>
        </AgCard>
      </ProtectedRoute>
    );
  }
  return (
    <ProtectedRoute>
      {/* useSearchParams needs a Suspense boundary above it. */}
      <Suspense fallback={null}>
        <DocumentView />
      </Suspense>
    </ProtectedRoute>
  );
}
