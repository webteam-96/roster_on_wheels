"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { BookOpen, Building2, MapPin, LayoutGrid, Settings, Calendar, Globe, Palette, Target, Layers, Wallet, CreditCard, QrCode, BadgeDollarSign, Coins, Crown, History, Megaphone, Search, UserCog2, MonitorSmartphone, UserCircle2, FileBarChart, ClipboardList, ShieldCheck, Bell, Smartphone, Wrench, Mail, RefreshCw, type LucideIcon } from "@/components/icons";
import { useRouter } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeature } from "@/contexts/BrandContext";
import { useIsPathOff } from "@/components/FeatureGate";
import { RiSearchLine } from "@remixicon/react";
import { AgCard } from "@/components/ag/AgUi";
import { SearchField } from "@/components/base/search-field/search-field";
import { Spinner } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";

interface SettingsCard {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  disabled?: boolean;
}

// Order is tier-based so daily-use modules sit at the top: search/look-up first,
// then admin diagnostics, then weekly tasks, then setup/admin one-shots, then
// rarely-touched master data. Adjust order here when a new card is added or when
// usage patterns change.
const settingsCards: SettingsCard[] = [
  // ─── Tier 1: Daily-use (search + diagnostics + ops) ──────────────────────────
  {
    title: "Setup",
    description: "Zones, year-wise rights, Rotary years, RI codes, project categories, designations, funding and tenants",
    icon: Layers,
    // Was "/" — the public website took over "/" when the (site) route group landed,
    // and this page moved to /admin, so "/" opened the public site instead of the zones.
    href: "/admin",
  },
  {
    title: "Districts",
    // Owner 8 Dec: District Governor, District Websites and Cross-district access are tabs of this one item.
    description: "Districts, governors, websites, themes, cross-district access, performance report, subscription and email credits",
    icon: MapPin,
    href: "/districts",
  },
  {
    title: "Clubs",
    // Owner 8 Dec: Club Leadership, Club Websites and Club admin limit are tabs of this one item.
    description: "Clubs, leadership, websites, themes, admin limit, project sync, subscription and email credits",
    icon: Building2,
    href: "/clubs",
  },
  {
    title: "Global Search",
    description: "Search zones, districts or clubs and jump straight to the dashboard: empty on load, results appear as you type",
    icon: Search,
    href: "/settings/global-search",
  },
  {
    title: "Global Member Search",
    description: "Search members across all zones, districts and clubs",
    icon: Search,
    href: "/settings/global-member-search",
  },
  {
    title: "App Maintenance",
    description: "Maintenance, sign-in check, push logs, app versions, login announcement and QR attendance",
    icon: Wrench,
    href: "/settings/app-maintenance",
  },
  {
    title: "System",
    description: "Audit log, login logs, help centre, currency, Super Admin roles and translations",
    icon: History,
    href: "/settings/audit-log",
  },
  {
    title: "Email Log",
    description: "Every email sent via Brevo: sign-in codes, credentials, mass emails, citations. Click any row for the full HTML body.",
    icon: Mail,
    href: "/settings/email-log",
  },
  {
    title: "Reports",
    description: "Excel reports for every module, and the daily statistics report",
    icon: FileBarChart,
    href: "/settings/reports",
  },
  {
    title: "Documentation and QA",
    description: "What ROW does, its modules, API, flows and permissions, with the test results, bug list, security report and scaling plan",
    icon: BookOpen,
    href: "/document",
  },

  // ─── Tier 2: Weekly / operational ─────────────────────────────────────────────
  {
    title: "Rotary.org",
    description: "Manually sync clubs and members between ROW and Rotary.org",
    icon: Globe,
    href: "/settings/rotary-org",
  },

  // ─── Tier 3: Admin / Setup (less frequent) ────────────────────────────────────
  {
    title: "Goal Setting | Data Import",
    description: "Foundation (district + club) and District Membership imports for goal setting",
    icon: Target,
    href: "/settings/goal-imports",
  },
  {
    title: "International President",
    description: "Manage RI President info per Rotary year (photo, name, designation, description)",
    icon: UserCircle2,
    href: "/settings/international-president",
  },
  {
    title: "Wallet",
    description: "Email credits (Offline, Online) and club-website pricing & pay-link reminders",
    icon: Wallet,
    href: "/settings/wallet",
  },
  {
    title: "Razorpay Route Accounts",
    description: "Manage Razorpay Route linked accounts used for club-website payments",
    icon: CreditCard,
    href: "/settings/razorpay-route-accounts",
  },

  // ─── Tier 4: Master data (rarely edited) ─────────────────────────────────────
  {
    title: "Modules and Features",
    description: "Modules, platform features, editions and the module master",
    icon: ShieldCheck,
    href: "/settings/features",
  },
  {
    title: "Booth sign-ups",
    description: "Governors-elect who signed up at the booth: mark paid to set the district up",
    icon: ClipboardList,
    href: "/settings/booth-signups",
  },
  // Hidden from Settings menu — page + API still work via direct URL `/settings/website-data-modules`.
  // Uncomment to restore the card.
  // {
  //   title: "Website Data Modules",
  //   description: "Manage website sub-module master list",
  //   icon: Globe,
  //   href: "/settings/website-data-modules",
  // },
  {
    title: "Payments & Dues",
    description: "Payment gateway, event payments and Club Dues",
    icon: CreditCard,
    href: "/settings/payments-and-dues",
  },
  {
    // Hidden by isPathOff while the events_qr platform switch is off (FeatureGate adminPaths).
    title: "Events and QR",
    description: "Registered and ticketed events for every district and club with the Events and QR module",
    icon: Calendar,
    href: "/events/manage",
  },
];

// Hidden cards (page still exists, just not listed).
// Never on ROW: Razorpay Route is an India-only payout provider.
const HIDDEN_HREFS = new Set<string>(["/settings/razorpay-route-accounts"]);

export default function SettingsPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);
  const walletOn = useFeature("modules.wallet");
  const isPathOff = useIsPathOff();
  // Modules switched off for this instance are hidden as well.
  const hidden = new Set<string>([
    ...HIDDEN_HREFS,
    // Email Credits (offline grants) also lives inside Wallet; list it on its own only while Wallet is off.
    ...(walletOn ? ["/settings/email-credits"] : ["/settings/wallet"]),
    ...settingsCards.map((c) => c.href).filter(isPathOff),
  ]);

  // Pinned quick-access modules — always shown as small cards in one row above the listing (in this
  // exact order), and removed from the main (searchable) listing below.
  const PINNED_HREFS = [
    "/settings/global-search",
    "/settings/global-member-search",
    "/settings/rotary-org",
    "/settings/email-log",
    "/settings/payments-and-dues",
  ];
  const pinnedCards = PINNED_HREFS
    .map((href) => settingsCards.find((c) => c.href === href && !hidden.has(c.href)))
    .filter((c): c is SettingsCard => !!c);
  const pinnedSet = new Set(PINNED_HREFS);

  const q = query.trim().toLowerCase();
  const filtered = settingsCards
    .filter((c) => !hidden.has(c.href))
    .filter((c) => !pinnedSet.has(c.href))
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
    .sort((a, b) => a.title.localeCompare(b.title));

  const open = (card: SettingsCard) => {
    if (card.disabled) return;
    setNavigatingHref(card.href);
    router.push(card.href);
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <AgCard className="flex flex-col items-center py-14 text-center">
          <h2 className="m-0 text-headline-semibold text-text-primary">Access denied</h2>
          <p className="m-0 mt-1 text-body-regular text-text-secondary">Only SuperAdmin can access settings.</p>
        </AgCard>
      </ProtectedRoute>
    );
  }

  // RIZones layout (owner 8 Dec): quick tiles, a search box, then every module numbered across three columns.
  // Filled column by column (owner 8 Dec: 10 items as 4, 4, 2; 8 sits under 7).
  const perCol = Math.ceil(filtered.length / 3);
  const columns = [0, 1, 2]
    .map((n) => ({ items: filtered.slice(n * perCol, (n + 1) * perCol), offset: n * perCol }))
    .filter((c) => c.items.length > 0);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        {/* No navy header on the Settings page (owner 8 Dec); the heading stays for screen readers. */}
        <h1 className="sr-only">Settings</h1>

        {pinnedCards.length > 0 && (
          <nav aria-label="Quick access" className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(160px, 100%), 1fr))" }}>
            {pinnedCards.map((card) => (
              <button
                key={card.href}
                type="button"
                onClick={() => open(card)}
                disabled={navigatingHref === card.href}
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border-button-default bg-background-primary-default px-3 py-4 text-center outline-none hover:border-border-button-hover hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-wait"
              >
                <span className="flex size-11 items-center justify-center rounded-full bg-background-secondary-default text-accent-700">
                  {navigatingHref === card.href ? <Spinner size="sm" aria-label={`Opening ${card.title}`} /> : <card.icon className="size-5" aria-hidden />}
                </span>
                <span className="text-headline-medium text-accent-700">{card.title}</span>
              </button>
            ))}
          </nav>
        )}

        <SearchField
          aria-label="Search settings"
          placeholder="Search settings by name"
          value={query}
          onChange={setQuery}
          autoFocus
          className="w-full sm:max-w-[448px]"
        />

        {columns.length === 0 && (
          <AgCard className="flex flex-col items-center py-14 text-center">
            <RiSearchLine className="mb-3 size-8 text-foreground-icon-tertiary" aria-hidden />
            <p className="m-0 text-body-medium text-text-primary">No settings match &ldquo;{query}&rdquo;</p>
            <p className="m-0 mt-1 text-body-regular text-text-secondary">Try a different word.</p>
          </AgCard>
        )}

        {columns.length > 0 && (
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {columns.map((col) => (
              <AgCard key={col.offset} padded={false} className="overflow-hidden">
                <table className="w-full text-start">
                  <thead className="bg-background-secondary-default">
                    <tr className="text-body-semibold uppercase text-text-secondary">
                      <th scope="col" className="w-12 px-4 py-3 text-start">#</th>
                      <th scope="col" className="w-[4.5rem] px-2 py-3 text-start">Icon</th>
                      <th scope="col" className="px-4 py-3 text-start">Title</th>
                    </tr>
                  </thead>
                  <tbody>
                    {col.items.map((card, i) => (
                      <tr
                        key={card.href}
                        onClick={() => open(card)}
                        className={cx("h-[152px] min-[1440px]:h-[128px] 2xl:h-[104px] border-t border-separator-border", !card.disabled && "cursor-pointer hover:bg-background-primary-hover")}
                      >
                        <td className="px-4 py-3 align-middle text-headline-medium tabular-nums text-text-secondary">{col.offset + i + 1}</td>
                        <td className="px-2 py-3 align-middle">
                          <span className="flex size-11 items-center justify-center rounded-full bg-background-secondary-default text-accent-700">
                            {navigatingHref === card.href ? <Spinner size="sm" aria-label={`Opening ${card.title}`} /> : <card.icon className="size-6" aria-hidden />}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {/* Keyboard stop for the row; its click bubbles to the row's onClick. */}
                          <button
                            type="button"
                            disabled={card.disabled || navigatingHref === card.href}
                            className={cx(
                              "block w-full rounded-sm text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                              card.disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:underline",
                            )}
                          >
                            <span className="block text-title-3-medium text-accent-700">{card.title}</span>
                            <span className="mt-1 line-clamp-4 min-[1440px]:line-clamp-3 2xl:line-clamp-2 text-body-regular text-text-secondary" title={card.description}>{card.description}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </AgCard>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
