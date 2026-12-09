"use client";

// Settings > Help centre (competitor gap 2026-11-19): Super Admin writes the public help articles shown on the ROW
// website (/help), in the app's Help screen and behind the admin's contextual Help link.

import HeroTabs from "@/components/ag/HeroTabs";
import { SYSTEM_TABS } from "@/components/superadmin/superAdminNav";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaEmpty, SaMobileList } from "@/app/settings/_ag/SaParts";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiDeleteBinLine, RiExternalLinkLine, RiFolderLine, RiPencilLine, RiQuestionAnswerLine } from "@remixicon/react";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import { useFormat } from "@/hooks/useFormat";
import {
  deleteHelpArticle, deleteHelpCategory, getHelpArticles, getHelpCategories, saveHelpCategory,
  type HelpArticleRow, type HelpCategory,
} from "@/services/api";
import { helpArticleUrl } from "@/lib/helpCentre";

const message = (e: unknown, fallback: string): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

interface CategoryDraft { id: number | null; name: string; slug: string; description: string; sortOrder: number }
const EMPTY_CATEGORY: CategoryDraft = { id: null, name: "", slug: "", description: "", sortOrder: 0 };

export default function HelpCentreSettingsPage() {
  const { isSuperAdmin } = useAuth();
  const fmt = useFormat();
  const [articles, setArticles] = useState<HelpArticleRow[] | null>(null);
  const [categories, setCategories] = useState<HelpCategory[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const [busy, setBusy] = useState(false);
  // The app's own confirm dialog, like every other delete (was the browser's window.confirm).
  const [deleting, setDeleting] = useState<HelpArticleRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadArticles = useCallback(() => {
    getHelpArticles(q, status).then(setArticles).catch((e) => { setError(message(e, "Could not load articles.")); setArticles([]); });
  }, [q, status]);
  const loadCategories = useCallback(() => {
    getHelpCategories().then(setCategories).catch((e) => { setError(message(e, "Could not load categories.")); setCategories([]); });
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const t = setTimeout(loadArticles, 250);
    return () => clearTimeout(t);
  }, [isSuperAdmin, loadArticles]);
  useEffect(() => { if (isSuperAdmin) loadCategories(); }, [isSuperAdmin, loadCategories]);

  const act = async (fn: () => Promise<unknown>, after: () => void) => {
    setBusy(true);
    try { await fn(); after(); } catch (e) { setError(message(e, "That did not work.")); } finally { setBusy(false); }
  };

  const published = (articles ?? []).filter((a) => a.status === "published").length;
  const helpfulYes = (articles ?? []).reduce((n, a) => n + a.helpfulYes, 0);
  const helpfulNo = (articles ?? []).reduce((n, a) => n + a.helpfulNo, 0);

  if (!isSuperAdmin) {
    return <ProtectedRoute><p className="py-20 text-center">Only Super Admin can edit the help centre.</p></ProtectedRoute>;
  }

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <AgHero tabs={<HeroTabs tabs={SYSTEM_TABS} label="System" />} swapKey="help-centre"
          chips={<><HeroChip>Super admin</HeroChip><HeroChip>Website, app and admin help</HeroChip></>}
          title="Help centre"
          lead="Articles for the public help pages, the app's Help screen and the Help link on admin pages. Only published articles are shown."
          action={<ButtonLink href="/settings/help-centre/new" leadingIcon={RiAddLine}>New article</ButtonLink>}
        >
          <HeroTile label={q || status ? "Articles shown" : "Articles"} value={articles ? fmtInt(articles.length) : "–"} sub={articles ? `${fmtInt(published)} published, ${fmtInt(articles.length - published)} drafts` : "Loading"} />
          <HeroTile label="Categories" value={categories ? fmtInt(categories.length) : "–"} sub={categories ? `${fmtInt(categories.filter((k) => k.articles === 0).length)} without articles` : "Loading"} />
          <HeroTile label="Found helpful" value={articles ? fmtInt(helpfulYes) : "–"} sub={articles ? `${fmtInt(helpfulNo)} not helpful votes` : "Loading"} />
        </AgHero>

        <div className="grid gap-6 lg:grid-cols-3">
          <AgCard className="lg:col-span-2" ariaLabel="Articles">
            <AgSectionHead title="Articles" hint="Search by title, address or keyword." />
            <div className="mb-4 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <SearchField aria-label="Search articles" placeholder="Search by title, address or keyword" value={q} maxLength={200} onChange={setQ} />
              </div>
              <div className="sm:col-span-4">
                <Select aria-label="Status" selectedKey={status || "all"} onSelectionChange={(k) => setStatus(k == null || k === "all" ? "" : String(k))}>
                  <SelectItem id="all">All</SelectItem>
                  <SelectItem id="published">Published</SelectItem>
                  <SelectItem id="draft">Drafts</SelectItem>
                </Select>
              </div>
            </div>
            {articles === null ? <TableSkeleton rows={6} /> : articles.length === 0 ? (
              <SaEmpty icon={RiQuestionAnswerLine} title={q || status ? "No articles match" : "No articles yet"}
                text={q || status ? "Clear the search or the status filter to see every article." : "Write the first article. Published articles show on the website, in the app and behind Help links."}
                action={!(q || status) && <ButtonLink href="/settings/help-centre/new" size="small" leadingIcon={RiAddLine}>New article</ButtonLink>} />
            ) : (
              <>
              <SaMobileList label="Help articles" rows={articles.map((a) => ({
                key: a.id, title: a.title, meta: <>{a.categoryName} · updated {fmt.date(a.updatedAt)}</>,
                status: a.status === "published" ? <Chip variant="caption" color="lime">Published</Chip> : <Chip variant="caption" color="gray">Draft</Chip>,
                actions: <>
                  {a.status === "published" && (
                    <ButtonLink href={helpArticleUrl(a.slug)} target="_blank" rel="noreferrer" variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} aria-label={`View ${a.title}`} title="View" />
                  )}
                  <ButtonLink href={`/settings/help-centre/${a.id}`} variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${a.title}`} title="Edit" />
                  <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy} aria-label={`Delete ${a.title}`} title="Delete" onClick={() => setDeleting(a)} />
                </>,
              }))} />
              <div className="hidden sm:block">
              <AgTable label="Help articles">
                <thead>
                  <tr>
                    <th scope="col" className={agTh}>Article</th>
                    <th scope="col" className={agTh}>Status</th>
                    <th scope="col" className={cx(agTh, "hidden text-end! md:table-cell")}>Helpful</th>
                    <th scope="col" className={cx(agTh, "hidden md:table-cell")}>Updated</th>
                    <th scope="col" className={cx(agTh, "text-end!")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {articles.map((a) => (
                    <tr key={a.id}>
                      <td className={cx(agTd, "min-w-48")}>
                        <p className="m-0 text-body-medium text-text-primary">{a.title}</p>
                        <p className="m-0 mt-0.5 text-caption-regular text-text-secondary">{a.categoryName} · /help/{a.slug}{a.contextPath && ` · Help link on ${a.contextPath}`}</p>
                      </td>
                      <td className={agTd}>{a.status === "published" ? <Chip variant="caption" color="lime">Published</Chip> : <Chip variant="caption" color="gray">Draft</Chip>}</td>
                      <td className={cx(agTd, "hidden whitespace-nowrap text-end tabular-nums md:table-cell")}>{fmtInt(a.helpfulYes)} <span className="text-text-tertiary">/ {fmtInt(a.helpfulNo)}</span></td>
                      <td className={cx(agTd, "hidden whitespace-nowrap tabular-nums text-text-secondary md:table-cell")}>{fmt.date(a.updatedAt)}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-end")}>
                        <div className="inline-flex gap-1">
                          {a.status === "published" && (
                            <ButtonLink href={helpArticleUrl(a.slug)} target="_blank" rel="noreferrer" variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} aria-label={`View ${a.title}`} title="View" />
                          )}
                          <ButtonLink href={`/settings/help-centre/${a.id}`} variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${a.title}`} title="Edit" />
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy} aria-label={`Delete ${a.title}`} title="Delete" onClick={() => setDeleting(a)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AgTable>
              </div>
              </>
            )}
          </AgCard>

          <div className="flex flex-col gap-6">
            <AgCard ariaLabel="Categories">
              <AgSectionHead title="Categories" hint="Group articles on the help pages."
                action={!draft && <BButton variant="secondary" size="small" leadingIcon={RiAddLine} onClick={() => setDraft(EMPTY_CATEGORY)}>New</BButton>} />
              {draft && (
                <form className="mb-5 grid gap-4 rounded-2lg border border-separator-border p-4"
                  onSubmit={(e) => { e.preventDefault(); act(() => saveHelpCategory(draft.id, draft), () => { setDraft(null); loadCategories(); }); }}>
                  <p className="m-0 text-headline-medium text-text-primary">{draft.id ? "Edit category" : "New category"}</p>
                  <Input label="Name" isRequired maxLength={120} value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
                  <Input label="Web address" placeholder="Made from the name if empty" maxLength={80} value={draft.slug} onChange={(v) => setDraft({ ...draft, slug: v })} />
                  <Input label="Description" maxLength={300} value={draft.description} onChange={(v) => setDraft({ ...draft, description: v })} />
                  <Input label="Order" type="number" value={String(draft.sortOrder)} onChange={(v) => setDraft({ ...draft, sortOrder: Number(v) || 0 })} />
                  <div className="flex flex-wrap justify-end gap-2">
                    <BButton type="button" variant="secondary" size="small" onClick={() => setDraft(null)}>Cancel</BButton>
                    <BButton type="submit" size="small" disabled={busy}>Save category</BButton>
                  </div>
                </form>
              )}
              {categories === null ? <TableSkeleton rows={3} /> : categories.length === 0 ? (
                <SaEmpty icon={RiFolderLine} title="No categories yet" text="Add one before writing articles." className="py-8" />
              ) : (
                <ul className="m-0 list-none divide-y divide-separator-border p-0">
                  {categories.map((k) => (
                    <li key={k.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="m-0 text-body-medium text-text-primary">{k.name}</p>
                        <p className="m-0 text-caption-regular text-text-secondary">{k.description || "No description"} · {k.articles} articles · order {k.sortOrder}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Edit ${k.name}`} title="Edit"
                          onClick={() => setDraft({ id: k.id, name: k.name, slug: k.slug, description: k.description ?? "", sortOrder: k.sortOrder })} />
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy || k.articles > 0} aria-label={`Delete ${k.name}`}
                          title={k.articles > 0 ? "Move or delete its articles first" : "Delete"}
                          onClick={() => act(() => deleteHelpCategory(k.id), loadCategories)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AgCard>
          </div>
        </div>
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
        <AlertModal open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }} icon={AlertTriangle} iconClassName="text-destructive"
          title="Delete article" description={`Delete "${deleting?.title ?? ""}"? This cannot be undone.`} confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90" cancelLabel="Cancel"
          onConfirm={() => { const a = deleting; setDeleting(null); if (a) act(() => deleteHelpArticle(a.id), loadArticles); }} />
      </div>
    </ProtectedRoute>
  );
}
