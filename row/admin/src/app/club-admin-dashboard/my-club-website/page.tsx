"use client";

/**
 * My Club Website — Club Admin dashboard tab.
 *
 * Reads website status + counts from the dashboard cache (prefetched by the
 * layout). Surfaces 4 KPI tiles, two large media tiles (Banner Photos +
 * Advertisement Area) with progress bars, and an 8-card grid linking to v2
 * Website Data sub-modules under /clubs/[clubId]/website-data/*.
 *
 * v2 sub-pages are built in a follow-up phase; these links may 404 until then.
 */

import { siteParent, siteUrl } from "@/lib/clubWebsite";
import Link from "next/link";
import { RiAddLine, RiArrowRightSLine, RiExternalLinkLine } from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink } from "@/components/base/buttons/button";
import { AgCard, AgPill, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { fmtInt, fmtDate } from "@/components/dashboard/formatters";
import ClubTrainingSection from "@/components/training/ClubTrainingSection";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
// ───────────────────────────────────────────────────────────────────────────
// Status chip config

type StatusKey =
  | "active"
  | "trial"
  | "trial_expired"
  | "expired"
  | "inactive"
  | "killed"
  | "not_configured";

const STATUS_CHIP: Record<
  StatusKey,
  { label: string; live: boolean }
> = {
  active:         { label: "Live",          live: true  },
  trial:          { label: "Trial",         live: true  },
  trial_expired:  { label: "Trial Expired", live: false },
  expired:        { label: "Expired",       live: false },
  inactive:       { label: "Inactive",      live: false },
  killed:         { label: "Disabled",      live: false },
  not_configured: { label: "Not Set Up",    live: false },
};

function chipFor(status: string) {
  return (STATUS_CHIP as Record<string, (typeof STATUS_CHIP)[StatusKey]>)[status] ?? STATUS_CHIP.not_configured;
}

// ───────────────────────────────────────────────────────────────────────────
// Management cards config

type MgmtCard = {
  title: string;
  description: string;
  href: (clubId: number, qs: string) => string;
};

// Encode current tab so v2 pages can route their back arrow back here.
// The query-suffix is built INSIDE the component so the currently-selected
// yearId (from ?yearId= URL) can be propagated to sub-listings — otherwise
// banners/ads etc. would forget the year context.
const RETURN_TO = "/club-admin-dashboard/my-club-website";

const MGMT_CARDS: MgmtCard[] = [
  {
    title: "Banner Photos",
    description: "Hero banners shown on the homepage carousel.",
    href: (id, qs) => `/clubs/${id}/website-data/banners/v2${qs}`,
  },
  {
    title: "Advertisement Area",
    description: "Sponsor and promo blocks displayed on the site.",
    href: (id, qs) => `/clubs/${id}/website-data/advertisements/v2${qs}`,
  },
  {
    title: "Social Media Links",
    description: "Connect your club's social channels to the site.",
    href: (id, qs) => `/clubs/${id}/website-data/social_media_links/v2${qs}`,
  },
  {
    title: "Logos",
    description: "Upload Club Logo + Rotary Logo (3:1 horizontal crop). Same Club Logo column as the profile page: change here reflects everywhere.",
    href: (id, qs) => `/clubs/${id}/website-data/logos${qs}`,
  },
  {
    title: "Menu List",
    description: "Reorder, rename, and toggle visible menu items.",
    href: (id, qs) => `/clubs/${id}/website-data/menu_list/v2${qs}`,
  },
  {
    title: "Change Theme",
    description: "Pick a colour palette and visual style.",
    href: (id, qs) => `/clubs/${id}/website-data/theme/v2${qs}`,
  },
  {
    title: "Contact Details",
    description: "Phone, email, address shown in the footer.",
    href: (id, qs) => `/clubs/${id}/website-data/contact_details/v2${qs}`,
  },
  {
    title: "About",
    description: "Edit the About section that introduces your club.",
    href: (id, qs) => `/clubs/${id}/website-data/about/v2${qs}`,
  },
  {
    // flag website_languages: FeatureGate hides this link while the module is off
    title: "Languages",
    description: "Offer the site in more languages; translate pages by hand or by machine.",
    href: (id, qs) => `/clubs/${id}/website-data/languages${qs}`,
  },
  {
    title: "Website extras",
    description: "Social media feeds, Google Analytics, search engines and QR codes.",
    href: (id, qs) => `/clubs/${id}/website-data/extras${qs}`,
  },
];

// ───────────────────────────────────────────────────────────────────────────
// Small helpers

// Strip scheme + trailing slash + whitespace; reject obvious placeholders ("NA", "N/A", etc.).
// Mirrors the backend NormalizeHost so we never produce links like https://NA or https://https://x/.
function normalizeHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let h = raw.trim();
  const schemeIdx = h.indexOf("//");
  if (schemeIdx >= 0 && schemeIdx <= 8) h = h.slice(schemeIdx + 2);
  const slash = h.indexOf("/");
  if (slash >= 0) h = h.slice(0, slash);
  h = h.replace(/^\.+|\.+$/g, "").trim().toLowerCase();
  if (!h) return null;
  if (["na", "n/a", "none", "null", "-", "tbd", "tba"].includes(h)) return null;
  if (/[\s\\@:?#"']/.test(h)) return null;
  return h;
}

function publicUrlFor(subdomain: string | null | undefined, thirdParty: string | null | undefined) {
  // 1. ClientDomain (third party) wins — but only if it's a real domain (has a dot).
  const tp = normalizeHost(thirdParty);
  if (tp && tp.includes(".")) return tp;
  // 2. Otherwise fall back to {subdomain}.{parent}.
  const sub = normalizeHost(subdomain);
  if (sub) return sub.includes(".") ? sub : `${sub}.${siteParent()}`;
  return null;
}

function externalHref(url: string | null) {
  if (!url) return null;
  return url.startsWith("http") ? url : siteUrl(url);
}

function fmtShortDate(s?: string | null) {
  if (!s) return "–";
  try {
    return new Date(s).toLocaleDateString(appLocale(), { day: "2-digit", month: "short" });
  } catch {
    return "–";
  }
}

// ───────────────────────────────────────────────────────────────────────────

export default function ClubAdminMyClubWebsitePage() {
  const { website, status: cacheStatus, yearId } = useClubAdminCache();
  // returnTo brings the user back here; yearId propagates the global-topbar
  // year selection into sub-listings (banners, ads, etc.) so they filter
  // by the same year the dashboard is showing.
  const RETURN_TO_QS = `?returnTo=${encodeURIComponent(RETURN_TO)}${yearId ? `&yearId=${yearId}` : ""}`;

  if (cacheStatus === "loading" && !website) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }

  if (!website) {
    return (
      <div className="rounded-2lg bg-status-rose-background p-4 text-body-regular text-status-rose-text">
        Failed to load website data. Please refresh the page.
      </div>
    );
  }

  const chip = chipFor(website.status);
  const clubId = website.club.clubId;
  // Renewal opens 30 days before expiry (matches the backend's purchase-window
  // check) — so the button must show before the site actually expires, not just after.
  const daysUntilExpiry = website.expiryDate
    ? Math.ceil((new Date(website.expiryDate).getTime() - Date.now()) / 86_400_000)
    : null;
  const withinRenewalWindow = daysUntilExpiry !== null && daysUntilExpiry <= 30;
  const showRenewButton =
    website.configured &&
    (website.status === "expired" || website.status === "trial_expired" || withinRenewalWindow);
  // Prefer the backend-resolved URL (handles probe + sanitisation). Fall back to local construction
  // for older API responses or if backend couldn't resolve.
  const publicHref =
    externalHref(website.visitUrl ?? null)
    ?? externalHref(publicUrlFor(website.subdomain, website.thirdPartyDomain));
  const publicUrl = publicHref ? publicHref.replace(/^https?:\/\//, "") : null;

  // Banner / Ad progress metrics — we don't have a hard cap from the API,
  // so visualise occupancy against a reasonable target (10 for banners,
  // 6 for ads). Caps at 100%.
  const BANNER_TARGET = 10;
  const AD_TARGET = 6;
  const bannerPct = Math.min(100, Math.round((website.bannerCount / BANNER_TARGET) * 100));
  // Reuse announcementCount as a proxy "ad slots filled" until a dedicated
  // ad count is exposed by the API — keeps the visual but stays accurate.
  const adCount = website.announcementCount;
  const adPct = Math.min(100, Math.round((adCount / AD_TARGET) * 100));

  // Simplified Yes / Expired / No per user request 2026-06-12.
  const expired = website.status === "expired" || website.status === "trial_expired";
  const noSite  = website.status === "not_configured" || !website.configured;
  const yesLabel = noSite ? "No" : expired ? "Expired" : "Yes";

  const statusDot = noSite ? "#94A3B8" : expired ? "#F87171" : "#4ADE80";
  const expiryLine = noSite
    ? "No website set up"
    : expired
      ? "Subscription expired"
      : "Set up and active"; // the expiry date shows once, on the Subscription tile

  return (
    <div className="flex flex-col gap-5">
      {/* Lead card, same design as the club Overview (owner 3 Dec). */}
      <AgHero
        chips={<>
          <HeroChip dot={statusDot}>{chip.label}</HeroChip>
          {website.killSwitchOn && <HeroChip dot="#F87171">Hidden by district</HeroChip>}
        </>}
        title="My Club Website"
        lead={publicUrl ? (
          publicHref ? (
            <a href={publicHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-200 underline underline-offset-2">
              {publicUrl}
              <RiExternalLinkLine className="size-3.5" aria-hidden />
            </a>
          ) : publicUrl
        ) : "Website not yet configured"}
        action={showRenewButton ? (
          <ButtonLink href="/club-admin-dashboard/website-purchase" variant="secondary" leadingIcon={RiAddLine}>
            Renew Club Website
          </ButtonLink>
        ) : undefined}
      >
        {/* Simplified Website Status per user request 2026-06-12: Yes / Expired / No. Menus card removed. */}
        <HeroTile label="Website Status" value={yesLabel} sub={expiryLine} />
        <HeroTile
          label="Subscription"
          value={chip.live ? "Active" : chip.label}
          sub={website.expiryDate
            ? (daysUntilExpiry !== null && daysUntilExpiry >= 0 ? `${fmtInt(daysUntilExpiry)} days left, expires ${fmtShortDate(website.expiryDate)}` : `Expired ${fmtShortDate(website.expiryDate)}`)
            : "No expiry set"}
        />
        <HeroTile label="Last Updated" value={fmtShortDate(website.activatedDate)} sub={website.activatedDate ? fmtDate(website.activatedDate) : "–"} />
      </AgHero>

      {website.killSwitchOn && (
        <AgCard className="flex flex-wrap items-center gap-3" ariaLabel="Kill switch">
          <AgPill tone="bad">Kill switch enabled</AgPill>
          <p className="m-0 text-body-medium text-text-primary">Your website is hidden by district administration.</p>
        </AgCard>
      )}

      {!website.configured ? (
        <AgCard className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">Your club website is not yet set up</h2>
            <p className="m-0 mt-1 max-w-[640px] text-body-regular text-text-secondary">
              Get your club its own website on your own domain: manage banners, menus,
              events and more, renewed yearly. Once it is live, banner and advert usage show here.
            </p>
          </div>
          <ButtonLink href="/club-admin-dashboard/website-purchase" leadingIcon={RiAddLine}>
            Buy Club Website
          </ButtonLink>
        </AgCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <MediaTile
            title="Banner Photos"
            hint="Hero banners on the homepage carousel"
            count={website.bannerCount}
            target={BANNER_TARGET}
            percent={bannerPct}
            addLabel="Add Banner"
            addHref={`/clubs/${clubId}/website-data/banners/v2/add${RETURN_TO_QS}`}
          />
          <MediaTile
            title="Advertisement Area"
            hint="Sponsor and promo blocks on the site"
            count={adCount}
            target={AD_TARGET}
            percent={adPct}
            tone="navy"
            addLabel="Add Ad"
            addHref={`/clubs/${clubId}/website-data/advertisements/v2/add${RETURN_TO_QS}`}
          />
        </div>
      )}

      {/* Website Training: book/reschedule a 30-min session (active subscription only) */}
      <ClubTrainingSection clubId={clubId} active={(website.status === "active" || website.status === "trial") && website.configured} />

      <AgCard>
        <AgSectionHead
          title="Website Management"
          hint="Configure every section of your club site."
          action={<Chip variant="subtle" color="gray">Sections <span className="ms-1 tabular-nums">{MGMT_CARDS.length}</span></Chip>}
        />
        <ul className="m-0 grid list-none grid-cols-1 gap-x-8 p-0 md:grid-cols-2">
          {MGMT_CARDS.map((card) => (
            <li key={card.title} className="border-t border-separator-border">
              <Link
                href={card.href(clubId, RETURN_TO_QS)}
                className="flex items-center gap-3 rounded-lg px-2 py-3.5 outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body-medium text-text-primary">{card.title}</span>
                  <span className="mt-0.5 block text-body-2-medium text-text-secondary">{card.description}</span>
                </span>
                <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </AgCard>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// MediaTile: banner / ad usage card with a meter and the add action

interface MediaTileProps {
  title: string;
  hint: string;
  count: number;
  target: number;
  percent: number;
  tone?: "blue" | "navy";
  addLabel: string;
  addHref: string;
}

function MediaTile({ title, hint, count, target, percent, tone = "blue", addLabel, addHref }: MediaTileProps) {
  return (
    <AgCard>
      <AgSectionHead
        title={title}
        hint={hint}
        action={<ButtonLink href={addHref} variant="secondary" size="small" leadingIcon={RiAddLine} className="shrink-0">{addLabel}</ButtonLink>}
      />
      <div className="flex items-baseline gap-2">
        <span className="text-display-4-medium tabular-nums text-text-primary">{fmtInt(count)}</span>
        <span className="text-body-medium text-text-secondary">
          {count > target ? `used, ${fmtInt(count - target)} over the ${target} suggested` : `of ${target} suggested slots used`}
        </span>
        <span className="ms-auto text-body-semibold tabular-nums text-text-primary">{percent}%</span>
      </div>
      <div className="mt-3">
        <AgProgress value={percent} label={`${title} slots used`} tone={tone} />
      </div>
    </AgCard>
  );
}
