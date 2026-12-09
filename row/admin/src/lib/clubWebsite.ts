import { getActiveBrand, hostOf } from "@/lib/brand";

/**
 * Build a club-website URL from the stored subdomain.
 *
 * Some clubs have garbage in club_websites.Subdomain ("https//rcthanehills/",
 * "club.example.org/", etc), so strip protocol prefixes, stray slashes
 * and any trailing parent-domain suffix down to the bare subdomain.
 *
 * Mirrors the local helper in settings/global-search/page.tsx — kept identical so the
 * two screens resolve the same club to the same URL.
 */
export function clubWebsiteUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const sub = raw
    .trim()
    .replace(/^https?:?\/+/i, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .replace(/\.(ROW|ROW|ROW)\.org$/i, "")
    .trim()
    .toLowerCase();
  if (!sub) return null;
  return siteUrl(sub.includes(".") ? sub : `${sub}.${siteParent()}`);
}

/**
 * Parent domain of the club and district sites (Brand Domains:ClubSiteParent), else the admin's own host
 * (test.rosteronwheels.com: the *.test wildcard serves the sites). Owner 9 Dec: links used a placeholder domain.
 */
export function siteParent(): string {
  const d = getActiveBrand().domains;
  if (d.clubSiteParent) return d.clubSiteParent;
  if (d.adminOrigin) return hostOf(d.adminOrigin);
  return typeof window !== "undefined" ? window.location.host : "";
}

// shortcut: http, as *.test has no wildcard SSL certificate yet; switch to https when it is installed (prod move).
export function siteUrl(host: string): string {
  return `http://${host}`;
}

/** District sites may store a full url, a custom domain, or a bare subdomain ("d5656"). */
export function districtWebsiteUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().replace(/^https?:?\/+/i, "").replace(/^\/+/, "").replace(/\/+$/, "").trim().toLowerCase();
  if (!v) return null;
  return siteUrl(v.includes(".") ? v : `${v}.${siteParent()}`);
}
