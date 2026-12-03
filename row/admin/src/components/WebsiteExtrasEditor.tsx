"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  downloadWebsiteQr, getWebsiteExtras, saveWebsiteExtras, type WebsiteExtrasView, type WebsiteScope,
} from "@/services/api";
import { EMPTY_EXTRAS_FORM, qrFileName, toForm, toSettings, type WebsiteExtrasForm } from "@/lib/websiteExtras";
import { ErrorState } from "@/components/row/AppKit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Download } from "@/components/icons";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { ListSkeleton } from "@/app/districts/agAdminParts";
import { RecordHero, HeroChip, HeroTile } from "@/app/clubs/[id]/recordParts";

const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

interface Props {
  scope: WebsiteScope;
  ownerId: number;
  /** The back arrow's target when the page was not opened with a ?returnTo= path. */
  fallbackBack: string;
}

const FIELDS: { key: keyof WebsiteExtrasForm; label: string; hint: string; placeholder: string }[] = [
  { key: "facebookPageUrl", label: "Facebook page", hint: "The page's link. Its timeline shows on the Social media page.", placeholder: "https://www.facebook.com/yourclub" },
  { key: "instagramUsername", label: "Instagram account", hint: "The account name or its link.", placeholder: "yourclub" },
  { key: "xUsername", label: "X account", hint: "The account name or its link.", placeholder: "yourclub" },
  { key: "gaMeasurementId", label: "Google Analytics measurement ID", hint: "From Google Analytics: Admin, Data streams. Counts visits once a visitor allows cookies.", placeholder: "G-XXXXXXXXXX" },
];

/**
 * Website extras: social feed embeds and the Google Analytics ID of a club or district website, what search engines
 * get (sitemap.xml, robots.txt, site search), and a QR code for every public page.
 */
export default function WebsiteExtrasEditor({ scope, ownerId, fallbackBack }: Props) {
  const returnTo = useSearchParams().get("returnTo");
  const back = returnTo && /^\/(?!\/)/.test(returnTo) ? returnTo : fallbackBack;

  const [view, setView] = useState<WebsiteExtrasView | null>(null);
  const [form, setForm] = useState<WebsiteExtrasForm>(EMPTY_EXTRAS_FORM);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyQr, setBusyQr] = useState<string | null>(null);

  useEffect(() => {
    setLoadError(null);
    getWebsiteExtras(scope, ownerId)
      .then((v) => { setView(v); setForm(toForm(v.settings)); })
      .catch((err) => setLoadError(apiMessage(err, "Could not load the website extras.")));
  }, [scope, ownerId, reload]);

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const v = await saveWebsiteExtras(scope, ownerId, toSettings(form));
      setView(v);
      setForm(toForm(v.settings));
      setNotice("Saved. The public website shows the changes at once.");
    } catch (err) {
      setError(apiMessage(err, "Could not save the website extras."));
    } finally {
      setSaving(false);
    }
  }

  async function downloadQr(path: string, format: "png" | "svg") {
    setBusyQr(path + format);
    setError(null);
    try {
      const blob = await downloadWebsiteQr(scope, ownerId, path, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = qrFileName(path, format);
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(apiMessage(err, "Could not make the QR code."));
    } finally {
      setBusyQr(null);
    }
  }

  const siteUrl = view?.siteUrl?.replace(/\/+$/, "") ?? null;
  const changed = !!view && JSON.stringify(toSettings(form)) !== JSON.stringify(toSettings(toForm(view.settings)));

  return (
    <AgPage>
      <RecordHero
        back={back}
        chips={<><HeroChip>{scope === "districts" ? "District website" : "Club website"}</HeroChip>{view && <HeroChip dot={siteUrl ? "#4ADE80" : "#F7A81B"}>{siteUrl ? "Live" : "No address yet"}</HeroChip>}</>}
        title="Website extras"
        lead="Social media feeds, visitor statistics, search engines and QR codes for the public website."
      >
        <HeroTile label="Social feeds" value={view ? [view.settings.facebookPageUrl, view.settings.instagramUsername, view.settings.xUsername].filter(Boolean).length : "..."} sub="of 3 switched on" />
        <HeroTile label="Analytics" value={view ? (view.settings.gaMeasurementId ? "On" : "Off") : "..."} sub="Google Analytics" />
        <HeroTile label="QR codes" value={view ? (siteUrl ? view.pages.length : 0) : "..."} sub={siteUrl ? "pages to print" : "need a website address"} />
      </RecordHero>

      {loadError ? (
        <ErrorState message={loadError} onRetry={() => setReload((n) => n + 1)} retryLabel="Try again" />
      ) : !view ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          {error && <ErrorState message={error} />}
          {notice && <p role="status" className="m-0 rounded-lg border border-border-button-default bg-background-secondary-default px-4 py-3 text-body-medium text-text-primary">{notice}</p>}

          <AgCard>
            <AgSectionHead title="Social media and analytics"
              hint={scope === "clubs" ? "Feeds show on the website's Social media page (/social). Leave a field empty to turn it off." : "Leave a field empty to turn it off."} />
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.key} className="flex flex-col gap-1.5">
                  <Label htmlFor={`we-${f.key}`}>{f.label}</Label>
                  <Input id={`we-${f.key}`} value={form[f.key]} placeholder={f.placeholder} maxLength={300}
                    onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))} />
                  <p className="m-0 text-caption-1-medium text-text-tertiary">{f.hint}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-col gap-3 border-t border-separator-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-caption-1-medium text-text-secondary">Feeds and analytics load only for visitors who allow cookies.</span>
              <Button size="small" onClick={save} disabled={saving || !changed}>{saving ? "Saving" : "Save"}</Button>
            </div>
          </AgCard>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {scope === "clubs" && (
              <AgCard className="lg:col-span-4">
                <AgSectionHead title="Search engines and site search" hint="Made automatically from the website's pages, events and projects." />
                {siteUrl ? (
                  <ul className="m-0 flex list-none flex-col gap-3 p-0 text-body-medium text-text-primary">
                    <li><span className="block text-caption-1-medium text-text-tertiary">Sitemap</span><a className="break-all underline" href={`${siteUrl}/sitemap.xml`} target="_blank" rel="noopener noreferrer">{siteUrl}/sitemap.xml</a></li>
                    <li><span className="block text-caption-1-medium text-text-tertiary">Robots file</span><a className="break-all underline" href={`${siteUrl}/robots.txt`} target="_blank" rel="noopener noreferrer">{siteUrl}/robots.txt</a></li>
                    <li><span className="block text-caption-1-medium text-text-tertiary">Site search</span><a className="break-all underline" href={`${siteUrl}/search`} target="_blank" rel="noopener noreferrer">{siteUrl}/search</a>. Add it to the menu with the link value &quot;search&quot;, and the feeds page with &quot;social&quot;.</li>
                  </ul>
                ) : (
                  <p className="m-0 text-body-regular text-text-secondary">The website has no address yet, so there is nothing for search engines to read.</p>
                )}
              </AgCard>
            )}

            <AgCard className={scope === "clubs" ? "lg:col-span-8" : "lg:col-span-12"}>
              <AgSectionHead title="QR codes" hint="Print one on a poster or flyer: scanning it opens that page of the website." />
              {!siteUrl ? (
                <p className="m-0 text-body-regular text-text-secondary">The website has no address yet. QR codes are ready once it has one.</p>
              ) : view.pages.length === 0 ? (
                <p className="m-0 text-body-regular text-text-secondary">No pages yet.</p>
              ) : (
                <AgTable label="QR codes per page">
                  <thead>
                    <tr><th scope="col" className={agTh}>Page</th><th scope="col" className={agTh}>Address</th><th scope="col" className={`${agTh} text-end`}>Download</th></tr>
                  </thead>
                  <tbody>
                    {view.pages.map((p) => (
                      <tr key={p.path}>
                        <td className={agTd}>{p.title}</td>
                        <td className={`${agTd} break-all text-text-secondary`}>{siteUrl}{p.path === "/" ? "" : p.path}</td>
                        <td className={agTd}>
                          <div className="flex justify-end gap-2">
                            {(["png", "svg"] as const).map((fmt) => (
                              <Button key={fmt} variant="secondary" size="xs" disabled={busyQr !== null}
                                onClick={() => downloadQr(p.path, fmt)} aria-label={`Download the ${p.title} QR code as ${fmt.toUpperCase()}`}>
                                <Download size={14} /> {busyQr === p.path + fmt ? "Making" : fmt.toUpperCase()}
                              </Button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              )}
            </AgCard>
          </div>
        </>
      )}
    </AgPage>
  );
}
