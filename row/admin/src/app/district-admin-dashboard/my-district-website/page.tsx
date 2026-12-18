"use client";

/**
 * My District Website — District Admin dashboard landing (built 2026-07-04).
 * -------------------------------------------------------------------------
 * 6-card grid linking to the V2 website-data sub-pages built under
 * /district-admin-dashboard/my-district-website/*:
 *   - banners            (Banner Photos)
 *   - advertisements     (Advertisement Area)
 *   - social-media-links (Social Media Links)
 *   - contact-details    (Contact Details)
 *   - menu-list          (Menu List)
 *   - about              (About)
 *
 * districtId comes from useAuth().selectedDistrictId — the page lives under
 * the DA dashboard shell, no /districts/[id] URL param.
 *
 * Back button honours ?returnTo=; otherwise falls back to overview. Each
 * sub-page card carries returnTo forward pointing back at this landing so
 * Save/Cancel/Back on any sub-page lands here.
 */

import { siteUrl } from "@/lib/clubWebsite";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { useAuth } from "@/contexts/AuthContext";
import { getDistrictWebsiteStatus } from "@/services/api";
import {
  ImageIcon, Megaphone, Share2, Phone, List, Info,
  ExternalLink, Languages, LayoutGrid, Palette,
} from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import { useIsPathOff } from "@/components/FeatureGate";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AgCard, AgError, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";

type ModuleKey = "banners" | "advertisements" | "social-media-links" | "contact-details" | "menu-list" | "about" | "languages" | "pages" | "extras" | "theme";

interface Mod {
  key: ModuleKey;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "content" | "reach";
}

const MODULES: Mod[] = [
  { key: "banners",            name: "Banner Photos",       description: "Homepage banner rotation & captions",   icon: ImageIcon, group: "content" },
  { key: "advertisements",     name: "Advertisement Area",  description: "Sponsored slots displayed on the site",  icon: Megaphone, group: "content" },
  { key: "social-media-links", name: "Social Media Links",  description: "Facebook, X, LinkedIn, YouTube, etc.",   icon: Share2,    group: "reach" },
  { key: "contact-details",    name: "Contact Details",     description: "Phone, email, address on Contact page",  icon: Phone,     group: "reach" },
  { key: "menu-list",          name: "Menu List",           description: "Top navigation & footer menu items",     icon: List,      group: "content" },
  { key: "about",              name: "About",               description: "About-us content on the public site",    icon: Info,      group: "content" },
  { key: "languages",          name: "Languages",           description: "The site in more languages, with machine translation", icon: Languages, group: "reach" },
  { key: "pages",              name: "Pages and Layout",    description: "Custom pages and the home page layout",  icon: LayoutGrid, group: "content" },
  { key: "extras",             name: "Website extras",      description: "Social feeds, Google Analytics and QR codes", icon: Share2, group: "reach" },
  { key: "theme",              name: "Website Theme",       description: "Which of the seven designs the public site uses", icon: Palette, group: "reach" },
];

export default function MyDistrictWebsitePage() {
  const { selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  // returnTo removed from local state — back button was removed on user
  // request; the sub-pages still get an explicit returnTo=/my-district-website
  // in `suffix` below.
  const currentYearId = searchParams.get("yearId");

  // Back button removed on user's request 2026-07-04 — goBack no longer needed.

  // Forward returnTo + yearId to the sub-pages so their own Back button
  // returns HERE (landing) and their yearId stays in sync with the top bar.
  const forwardParams = new URLSearchParams();
  forwardParams.set("returnTo", "/district-admin-dashboard/my-district-website");
  if (currentYearId) forwardParams.set("yearId", currentYearId);
  const suffix = `?${forwardParams.toString()}`;

  const [websiteUrl, setWebsiteUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingKey, setNavigatingKey] = useState<ModuleKey | null>(null);
  const isPathOff = useIsPathOff(); // the cards navigate with router.push, so FeatureGate cannot hide them itself

  useEffect(() => {
    if (!districtId) return;
    async function fetchData() {
      try {
        // Pull the district's website subdomain/URL from the district_websites
        // table (via /api/districts/{id}/website-status). Prefers ClientDomain
        // if configured, else falls back to {Subdomain}.example.org
        // resolved on the backend.
        const ws = await getDistrictWebsiteStatus(districtId).catch(() => null);
        // visitUrl comes back like "https://club.example.org/" — for
        // display, strip the scheme AND any trailing slash. We re-add https://
        // on the <a href>. Note: some district_websites rows store the FULL
        // URL (with scheme + slash) in both Subdomain and ClientDomain
        // columns, so we sanitize on the frontend to survive either shape.
        const raw = ws?.visitUrl ?? null;
        setWebsiteUrl(raw ? raw.replace(/^https?:\/\//, "").replace(/\/+$/, "") : null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load website info");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [districtId]);

  // URL displayed in the header — sourced from district_websites via the
  // API when configured; otherwise nothing (banner-card shows "not yet
  // configured" text).
  const publicUrl = websiteUrl;

  if (!districtId) return null;

  const visible = MODULES.filter((mod) => !isPathOff(`/district-admin-dashboard/my-district-website/${mod.key}`));
  const GROUPS: { key: Mod["group"]; title: string; hint: string; span: string }[] = [
    { key: "content", title: "Content", hint: "What visitors read on the public site.", span: "lg:col-span-7" },
    { key: "reach", title: "Reach and design", hint: "How people find and reach the district, and how the site looks.", span: "lg:col-span-5" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<>
          <HeroChip dot={publicUrl ? "#4ADE80" : "#F7A81B"}>{publicUrl ? "Live" : "Not configured"}</HeroChip>
          <HeroChip>Included with ROW</HeroChip>
        </>}
        title="My District Website"
        lead="Edit what the public district website shows: banners, pages, menus, contact details and the design."
        action={publicUrl ? (
          <a
            href={siteUrl(publicUrl)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-body-medium text-accent-950 hover:bg-accent-50"
          >
            Open District Website <ExternalLink size={15} />
          </a>
        ) : undefined}
      >
        <HeroTile label="Public address" value={<span className="block truncate text-title-2-medium">{loading ? "…" : publicUrl ?? "Not set"}</span>} sub={publicUrl ? "opens in a new tab" : "Website not yet configured"} />
        <HeroTile label="Sections to edit" value={visible.length} sub="on this page" />
      </AgHero>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <ListPageSkeleton />
        </div>
      )}

      {error && <AgError message={error} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {GROUPS.map((g) => {
            const mods = visible.filter((m) => m.group === g.key);
            if (mods.length === 0) return null;
            return (
              <AgCard key={g.key} className={g.span}>
                <AgSectionHead title={g.title} hint={g.hint} />
                <ul className="m-0 list-none divide-y divide-separator-border p-0">
                  {mods.map((mod) => {
                    const Icon = mod.icon;
                    const busy = navigatingKey === mod.key;
                    return (
                      <li key={mod.key}>
                        <button
                          type="button"
                          onClick={() => {
                            setNavigatingKey(mod.key);
                            router.push(`/district-admin-dashboard/my-district-website/${mod.key}${suffix}`);
                          }}
                          disabled={busy}
                          className={`flex w-full items-center gap-3 rounded-lg px-2 py-3 text-start hover:bg-background-secondary-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring ${busy ? "pointer-events-none opacity-60" : ""}`}
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center text-foreground-icon-secondary">
                            {busy ? <RotaryLoader size="sm" /> : <Icon className="h-5 w-5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-body-medium text-text-primary">{mod.name}</span>
                            <span className="block text-caption-1-medium text-text-secondary">{mod.description}</span>
                          </span>
                          <span className="shrink-0 text-caption-1-medium text-text-tertiary">Edit</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </AgCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
