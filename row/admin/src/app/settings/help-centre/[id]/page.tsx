"use client";

// Settings > Help centre > article editor. "new" creates; a number edits. The body uses the shared rich editor; the
// API sanitizes it on save.

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import RichTextEditor from "@/components/RichTextEditor";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import { Button as BButton, ButtonLink } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { RiErrorWarningLine, RiFolderLine } from "@remixicon/react";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Textarea } from "@/app/settings/_ag/agUiCompat";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import ErrorAlert from "@/components/ErrorAlert";
import { getHelpArticle, getHelpCategories, saveHelpArticle, type HelpArticleInput, type HelpCategory } from "@/services/api";
import { helpArticleUrl } from "@/lib/helpCentre";

const message = (e: unknown, fallback: string): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const EMPTY: HelpArticleInput = { categoryId: 0, title: "", slug: "", summary: "", body: "", keywords: "", contextPath: "", status: "draft", sortOrder: 0 };

export default function HelpArticleEditorPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id === "new" ? null : Number(params.id);
  const [form, setForm] = useState<HelpArticleInput | null>(id ? null : EMPTY);
  const [categories, setCategories] = useState<HelpCategory[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    getHelpCategories()
      .then((cats) => { setCategories(cats); if (!id) setForm((f) => (f && !f.categoryId && cats[0] ? { ...f, categoryId: cats[0].id } : f)); })
      .catch((e) => setLoadError(message(e, "Could not load categories.")));
    if (id) {
      getHelpArticle(id)
        .then((a) => setForm({
          categoryId: a.categoryId, title: a.title, slug: a.slug, summary: a.summary ?? "", body: a.body, keywords: a.keywords ?? "",
          contextPath: a.contextPath ?? "", status: a.status, sortOrder: a.sortOrder,
        }))
        .catch((e) => setLoadError(message(e, "Could not load the article.")));
    }
  }, [isSuperAdmin, id]);

  const save = async (status: HelpArticleInput["status"]) => {
    if (!form) return;
    setBusy(true);
    try {
      await saveHelpArticle(id, { ...form, status });
      router.push("/settings/help-centre");
    } catch (e) {
      setError(message(e, "Could not save the article."));
    } finally {
      setBusy(false);
    }
  };

  if (!isSuperAdmin) {
    return <ProtectedRoute><p className="py-20 text-center">Only Super Admin can edit the help centre.</p></ProtectedRoute>;
  }
  const set = <K extends keyof HelpArticleInput>(k: K, v: HelpArticleInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SaHeader back="/settings/help-centre" title={id ? "Edit help article" : "New help article"}
          lead={form ? <>Status: {form.status === "published" ? "published" : "draft (not shown to anyone)"}.{form.status === "published" && form.slug && (
            <> <a className="text-text-primary underline" href={helpArticleUrl(form.slug)} target="_blank" rel="noopener noreferrer">View on the website</a></>
          )}</> : "Loading the article."} />
        {loadError ? (
          <AgCard><SaEmpty icon={RiErrorWarningLine} title="Could not load" text={loadError} /></AgCard>
        ) : !form || categories === null ? (
          <AgCard><TableSkeleton rows={5} /></AgCard>
        ) : categories.length === 0 ? (
          <AgCard>
            <SaEmpty icon={RiFolderLine} title="Add a category first" text="Every article sits in a category. Add one on the help centre page."
              action={<ButtonLink href="/settings/help-centre" size="small">Open the help centre</ButtonLink>} />
          </AgCard>
        ) : (
          <form className="grid gap-6 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); save(form.status); }}>
            <AgCard className="lg:col-span-2" ariaLabel="Article">
              <AgSectionHead title="Article" hint="The body is cleaned on save." />
              <div className="grid gap-4">
                <div className="space-y-1">
                  <Label htmlFor="title">Title</Label>
                  <Input id="title" required maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="summary">Summary (shown in lists and search)</Label>
                  <Textarea id="summary" rows={2} maxLength={400} value={form.summary} onChange={(e) => set("summary", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Body</Label>
                  <RichTextEditor value={form.body} onChange={(html) => set("body", html)} height={360} />
                </div>
              </div>
            </AgCard>
            <div className="flex flex-col gap-6">
              <AgCard ariaLabel="Placement">
                <AgSectionHead title="Placement" hint="Where readers find the article." />
                <div className="grid gap-4">
                  <Select label="Category" selectedKey={String(form.categoryId)} onSelectionChange={(k) => { if (k != null) set("categoryId", Number(k)); }}>
                    {categories.map((k) => <SelectItem key={k.id} id={String(k.id)}>{k.name}</SelectItem>)}
                  </Select>
                  <div className="space-y-1">
                    <Label htmlFor="slug">Web address</Label>
                    <Input id="slug" maxLength={120} placeholder="Made from the title if empty" value={form.slug} onChange={(e) => set("slug", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="keywords">Keywords (comma separated)</Label>
                    <Input id="keywords" maxLength={400} value={form.keywords} onChange={(e) => set("keywords", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="context">Help link on admin page</Label>
                    <Input id="context" maxLength={200} placeholder="/club-admin-dashboard/grants" value={form.contextPath} onChange={(e) => set("contextPath", e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="order">Order in category</Label>
                    <Input id="order" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value) || 0)} />
                  </div>
                </div>
              </AgCard>
              <AgCard ariaLabel="Publish">
                <AgSectionHead title="Publish" hint={form.status === "published" ? "Live on the website and in the app." : "Drafts are not shown to anyone."} />
                <div className="flex flex-wrap justify-end gap-2">
                  <BButton type="button" variant="secondary" size="small" disabled={busy} onClick={() => save("draft")}>
                    {form.status === "published" ? "Unpublish and save as draft" : "Save draft"}
                  </BButton>
                  <BButton type="button" size="small" disabled={busy} onClick={() => save("published")}>{form.status === "published" ? "Save and keep published" : "Publish"}</BButton>
                </div>
              </AgCard>
            </div>
          </form>
        )}
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      </div>
    </ProtectedRoute>
  );
}
